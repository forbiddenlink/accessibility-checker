import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const limit = vi.hoisted(() => vi.fn());

vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: () => ({}) } }));
vi.mock("@upstash/ratelimit", () => {
  class Ratelimit {
    static slidingWindow() {
      return {};
    }
    limit = limit;
  }
  return { Ratelimit };
});

describe("proxy rate limit timeout", () => {
  beforeEach(() => {
    vi.resetModules();
    limit.mockReset();
    process.env.UPSTASH_REDIS_REST_URL = "https://example.invalid";
    process.env.UPSTASH_REDIS_REST_TOKEN = "x";
  });

  const run = async (path: string) => {
    const { proxy } = await import("./proxy");
    return proxy(new NextRequest(`https://example.com${path}`));
  };

  it("fails closed with 503 on analyzer routes when the limiter times out", async () => {
    limit.mockResolvedValue({
      success: true,
      reason: "timeout",
      limit: 5,
      reset: 0,
    });
    expect((await run("/api/analyze-forms")).status).toBe(503);
  });

  it("keeps the cheap public API fail-open on timeout", async () => {
    limit.mockResolvedValue({
      success: true,
      reason: "timeout",
      limit: 20,
      reset: 0,
    });
    expect((await run("/api/contrast")).status).toBe(200);
  });

  it("still returns 429 over the limit", async () => {
    limit.mockResolvedValue({
      success: false,
      limit: 5,
      reset: Date.now() + 1000,
    });
    expect((await run("/api/analyze-forms")).status).toBe(429);
  });

  it("returns 429 when the global analyzer budget is spent", async () => {
    limit.mockImplementation(async (key: string) =>
      key === "analyze:global"
        ? { success: false, limit: 30, reset: Date.now() + 1000 }
        : { success: true, limit: 5, reset: Date.now() + 1000 },
    );
    expect((await run("/api/analyze-forms")).status).toBe(429);
    expect((await run("/api/contrast")).status).toBe(200);
  });
});

describe("proxy without Redis", () => {
  beforeEach(() => {
    vi.resetModules();
    limit.mockReset();
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  const run = async (path: string, ip = "203.0.113.7") => {
    const { proxy } = await import("./proxy");
    return proxy(
      new NextRequest(`https://example.com${path}`, {
        headers: { "x-vercel-forwarded-for": ip },
      }),
    );
  };

  it("still caps analyzer routes with the in-memory fallback", async () => {
    for (let i = 0; i < 5; i++) {
      expect((await run("/api/analyze-forms")).status).toBe(200);
    }
    const blocked = await run("/api/analyze-forms");
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).not.toBeNull();
  });

  it("keeps buckets separate per client", async () => {
    for (let i = 0; i < 5; i++) await run("/api/analyze-forms", "198.51.100.1");
    expect((await run("/api/analyze-forms", "198.51.100.2")).status).toBe(200);
  });

  it("caps analyzer launches across clients on one instance", async () => {
    for (let i = 0; i < 20; i++) {
      expect((await run("/api/analyze-forms", `192.0.2.${i}`)).status).toBe(
        200,
      );
    }
    expect((await run("/api/analyze-forms", "192.0.2.200")).status).toBe(429);
  });

  it("keeps the global cap when callers rotate through many IPs", async () => {
    for (let i = 0; i < 20; i++) await run("/api/analyze-forms", `10.1.0.${i}`);
    // Just enough distinct IPs to fill the 5000-key map and evict its
    // oldest entries, without refilling a recreated shared counter.
    for (let i = 0; i < 4_985; i++) {
      await run("/api/analyze-forms", `10.2.${i >> 8}.${i & 255}`);
    }
    expect((await run("/api/analyze-forms", "10.3.0.1")).status).toBe(429);
  }, 30_000);

  it("does not throttle the cheap public API", async () => {
    for (let i = 0; i < 30; i++) {
      expect((await run("/api/contrast")).status).toBe(200);
    }
  });
});

describe("proxy rate limit key", () => {
  beforeEach(() => {
    vi.resetModules();
    limit.mockReset();
    limit.mockResolvedValue({ success: true, limit: 20, reset: 0 });
    process.env.UPSTASH_REDIS_REST_URL = "https://example.invalid";
    process.env.UPSTASH_REDIS_REST_TOKEN = "x";
  });

  const keyFor = async (headers: Record<string, string>) => {
    const { proxy } = await import("./proxy");
    await proxy(
      new NextRequest("https://example.com/api/contrast", { headers }),
    );
    return limit.mock.calls[0][0];
  };

  it("keys on the platform IP and ignores spoofable headers", async () => {
    expect(
      await keyFor({
        "x-vercel-forwarded-for": "203.0.113.9",
        "x-real-ip": "1.1.1.1",
        "x-forwarded-for": "2.2.2.2",
      }),
    ).toBe("203.0.113.9");
  });

  it("does not let x-forwarded-for or x-real-ip pick the bucket", async () => {
    const a = await keyFor({ "x-forwarded-for": "2.2.2.2" });
    limit.mockClear();
    const b = await keyFor({ "x-real-ip": "3.3.3.3" });
    expect(a).toBe(b);
    expect(a).not.toBe("2.2.2.2");
  });
});
