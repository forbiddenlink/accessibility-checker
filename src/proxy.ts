import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { NextRequest, NextResponse } from "next/server";

const redisConfigured = Boolean(
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN,
);

if (!redisConfigured && process.env.NODE_ENV === "production") {
  // Without Redis, `limiter` below is null and every request skips rate
  // limiting entirely, including the browser-launching analyzer routes, with
  // nothing in the logs to say so.
  console.error(
    "UPSTASH_REDIS_REST_URL/TOKEN not set: rate limiting is disabled for /api/*",
  );
}

const publicApiLimit = redisConfigured
  ? new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(20, "10 s"),
      analytics: true,
      prefix: "rl:api",
      // Default is 5s and a timeout resolves { success: true, reason: "timeout" }
      // instead of throwing, so keep it short (see analyzer fail-closed below).
      timeout: 1500,
    })
  : null;

// An analyzer request costs a browser launch, so it gets a far smaller budget
// than the pure-maths endpoints.
const analyzerLimit = redisConfigured
  ? new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(5, "60 s"),
      analytics: true,
      prefix: "rl:analyze",
      timeout: 1500,
    })
  : null;

// Per-IP limits do not bound total cost: many IPs (or a spoofed header) can
// each take their own budget. This caps browser launches across all callers.
const GLOBAL_ANALYZER_KEY = "analyze:global";
const GLOBAL_ANALYZER_MAX = 30;
const analyzerGlobalLimit = redisConfigured
  ? new Ratelimit({
      redis: Redis.fromEnv(),
      limiter: Ratelimit.slidingWindow(GLOBAL_ANALYZER_MAX, "60 s"),
      analytics: true,
      prefix: "rl:analyze-global",
      timeout: 1500,
    })
  : null;

/**
 * Per-instance fixed-window counter used for analyzer routes when Redis is
 * not configured. It is not shared across serverless instances, so it is a
 * floor rather than a guarantee, but it stops one client from launching an
 * unbounded number of browsers against a single warm instance.
 */
const FALLBACK_MAX = 5;
// Per instance, so lower than the Redis-backed global cap.
const FALLBACK_GLOBAL_MAX = 20;
const FALLBACK_WINDOW_MS = 60_000;
const FALLBACK_MAX_KEYS = 5_000;
type Buckets = Map<string, { count: number; reset: number }>;
const fallbackBuckets: Buckets = new Map();
// Separate map: per-IP keys evict the oldest entry when full, and the shared
// counter must never be evicted by a caller rotating through IPs.
const fallbackGlobalBuckets: Buckets = new Map();

function fallbackLimit(
  key: string,
  max = FALLBACK_MAX,
  buckets: Buckets = fallbackBuckets,
  now = Date.now(),
) {
  if (buckets.size >= FALLBACK_MAX_KEYS) {
    for (const [k, v] of buckets) {
      if (v.reset <= now) buckets.delete(k);
    }
    // Still full of live buckets: drop the oldest so memory stays bounded.
    if (buckets.size >= FALLBACK_MAX_KEYS) {
      const oldest = buckets.keys().next().value;
      if (oldest !== undefined) buckets.delete(oldest);
    }
  }
  let bucket = buckets.get(key);
  if (!bucket || bucket.reset <= now) {
    bucket = { count: 0, reset: now + FALLBACK_WINDOW_MS };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  return {
    success: bucket.count <= max,
    limit: max,
    reset: bucket.reset,
    reason: undefined as string | undefined,
  };
}

function clientIp(request: NextRequest): string {
  // Only the platform-set header is trusted: Vercel overwrites
  // x-vercel-forwarded-for, whereas x-real-ip and x-forwarded-for pass through
  // client-supplied values, so a caller could mint a fresh bucket per request.
  const platform = request.headers
    .get("x-vercel-forwarded-for")
    ?.split(",")[0]
    ?.trim();
  if (platform) return platform;
  // Local dev has no platform header. Anywhere else, a missing header means
  // the proxy chain is unknown, so share one bucket rather than trust input.
  return process.env.NODE_ENV === "production" ? "unknown" : "127.0.0.1";
}

export async function proxy(request: NextRequest) {
  const isAnalyzer = request.nextUrl.pathname.startsWith("/api/analyze-");

  const limiter = isAnalyzer ? analyzerLimit : publicApiLimit;
  // Without Redis the analyzer routes (one browser launch each) would be
  // completely unthrottled, so they fall back to a local counter.
  const useFallback = !limiter && isAnalyzer;
  if (limiter || useFallback) {
    let { success, limit, reset, reason } = limiter
      ? await limiter.limit(clientIp(request))
      : fallbackLimit(clientIp(request));
    // Only spend the shared budget once this caller is within its own.
    if (isAnalyzer && success && reason !== "timeout") {
      ({ success, limit, reset, reason } = analyzerGlobalLimit
        ? await analyzerGlobalLimit.limit(GLOBAL_ANALYZER_KEY)
        : fallbackLimit(
            GLOBAL_ANALYZER_KEY,
            FALLBACK_GLOBAL_MAX,
            fallbackGlobalBuckets,
          ));
    }
    if (isAnalyzer && reason === "timeout") {
      // A stalled Redis resolves success:true. Each analyzer call launches a
      // browser, so fail closed instead of allowing everything.
      return NextResponse.json(
        { error: "Service temporarily unavailable" },
        { status: 503, headers: { "Retry-After": "5" } },
      );
    }
    if (!success) {
      return NextResponse.json(
        { error: "Too Many Requests" },
        {
          status: 429,
          headers: {
            "RateLimit-Limit": String(limit),
            "RateLimit-Reset": String(reset),
            "Retry-After": String(
              Math.max(0, Math.ceil((reset - Date.now()) / 1000)),
            ),
          },
        },
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
