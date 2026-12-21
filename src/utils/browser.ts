import chromiumPack from "@sparticuz/chromium";
import {
  chromium,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
} from "playwright-core";
import {
  DEFAULT_ALLOWED_PORTS,
  resolvePinned,
  startEgressProxy,
  type EgressPolicy,
} from "./egressProxy";

/**
 * Vercel/Lambda ship no Chromium binary, so the serverless build needs the
 * @sparticuz pack. Locally and in CI, Playwright's own install is used.
 */
const isServerless = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_VERSION,
);

/**
 * @sparticuz/chromium ships these by default. The browser loads arbitrary
 * third-party pages, so same-origin policy and site isolation stay on.
 */
const UNSAFE_ARGS = new Set([
  "--disable-web-security",
  "--disable-site-isolation-trials",
]);

export function safeChromiumArgs(args: readonly string[]): string[] {
  return args.filter((arg) => !UNSAFE_ARGS.has(arg.split("=")[0] ?? arg));
}

export async function launchBrowser(): Promise<Browser> {
  if (isServerless) {
    // The analyzers only read the DOM, so skip the WebGL/swiftshader
    // stack: it avoids extracting swiftshader.tar.br into /tmp, which is
    // both a cold-start cost and a scarce resource on Lambda.
    chromiumPack.setGraphicsMode = false;

    return chromium.launch({
      args: safeChromiumArgs(chromiumPack.args),
      executablePath: await chromiumPack.executablePath(),
      headless: true,
    });
  }

  return chromium.launch({ channel: "chromium", headless: true });
}

/**
 * A context whose traffic cannot reach private, loopback, link-local or
 * metadata addresses.
 *
 * Validating only the URL the user submitted is not enough: the page can 302
 * to 169.254.169.254, and every crawled link and subresource is a fresh
 * request that never passed validateUrl. Two layers enforce it:
 *
 * 1. The egress proxy (the real control). All traffic goes through it, it
 *    resolves each host once and connects to the address it checked, so a
 *    DNS-rebinding answer cannot slip in between check and connect. It also
 *    sees service-worker and WebSocket traffic that context.route() does not.
 * 2. context.route(), an early abort that also rejects non-http(s) schemes
 *    before they leave the browser.
 *
 * `policy` exists for tests; production callers pass nothing.
 */
export async function createGuardedContext(
  browser: Browser,
  options?: BrowserContextOptions,
  policy: EgressPolicy = {},
): Promise<BrowserContext> {
  const allowedPorts = policy.allowedPorts ?? DEFAULT_ALLOWED_PORTS;
  const proxy = await startEgressProxy(policy);

  let context: BrowserContext;
  try {
    context = await browser.newContext({
      ...options,
      serviceWorkers: "block",
      // "<-loopback>" removes Chromium's implicit proxy bypass for localhost
      // and 127.0.0.1, so loopback targets also hit the proxy and get refused.
      proxy: { server: proxy.url, bypass: "<-loopback>" },
    });
  } catch (error) {
    await proxy.close();
    throw error;
  }
  context.on("close", () => void proxy.close());

  // The analyzers never need a live socket; answer every WebSocket locally so
  // none is ever opened.
  await context.routeWebSocket(/.*/, (ws) => ws.close());

  await context.route("**/*", async (route) => {
    let url: URL;
    try {
      url = new URL(route.request().url());
    } catch {
      return route.abort("blockedbyclient");
    }

    // data:/blob: never touch the network.
    if (url.protocol === "data:" || url.protocol === "blob:") {
      return route.continue();
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return route.abort("blockedbyclient");
    }

    const port = Number(url.port || (url.protocol === "https:" ? 443 : 80));
    if (!allowedPorts.has(port)) return route.abort("blockedbyclient");

    if (!(await resolvePinned(url.hostname, policy))) {
      return route.abort("blockedbyclient");
    }

    return route.continue();
  });

  return context;
}
