// @vitest-environment node
import http from "node:http";
import type { AddressInfo } from "node:net";
import { chromium, type Browser } from "playwright-core";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createGuardedContext } from "./browser";

/**
 * Drives real Chromium through createGuardedContext against a localhost
 * server that counts every request it receives.
 *
 * --host-resolver-rules makes Chromium's own DNS answer 127.0.0.1 for the
 * test hostnames. That is the rebinding case: if Chromium ever resolved a
 * target itself instead of going through the egress proxy, it would reach
 * this server.
 */
let server: http.Server;
let port: number;
let hits = 0;
let upgrades = 0;
let browser: Browser;

beforeAll(async () => {
  server = http.createServer((_req, res) => {
    hits += 1;
    res.writeHead(200, { "content-type": "text/html" });
    res.end("<!doctype html><title>internal</title><h1>internal</h1>");
  });
  server.on("upgrade", (_req, socket) => {
    upgrades += 1;
    socket.destroy();
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
  browser = await chromium.launch({
    channel: "chromium",
    headless: true,
    args: ["--host-resolver-rules=MAP *.test 127.0.0.1"],
  });
}, 60_000);

afterAll(async () => {
  await browser?.close();
  await new Promise((r) => server.close(r));
});

beforeEach(() => {
  hits = 0;
  upgrades = 0;
});

describe("createGuardedContext", () => {
  it("does not reach a rebinding host that passed the first lookup", async () => {
    let calls = 0;
    const context = await createGuardedContext(browser, undefined, {
      // First answer (the request check) is public; every later answer
      // (the proxy's connect-time lookup) is loopback.
      resolve: async () => (calls++ === 0 ? ["93.184.216.34"] : ["127.0.0.1"]),
      allowedPorts: new Set([port]),
    });
    const page = await context.newPage();
    const response = await page
      .goto(`http://rebind.test:${port}/`, { timeout: 15_000 })
      .catch(() => null);
    await context.close();

    expect(hits).toBe(0);
    expect(response?.status() ?? 0).not.toBe(200);
  }, 30_000);

  it("blocks a literal loopback target", async () => {
    const context = await createGuardedContext(browser, undefined, {
      allowedPorts: new Set([port]),
    });
    const page = await context.newPage();
    await page
      .goto(`http://127.0.0.1:${port}/`, { timeout: 15_000 })
      .catch(() => null);
    await context.close();

    expect(hits).toBe(0);
  }, 30_000);

  it("loads an allowed host through the proxy and never opens a WebSocket", async () => {
    const context = await createGuardedContext(browser, undefined, {
      resolve: async () => ["127.0.0.1"],
      isBlocked: () => false,
      allowedPorts: new Set([port]),
    });
    const page = await context.newPage();
    const response = await page.goto(`http://ok.test:${port}/`, {
      timeout: 15_000,
    });
    expect(response?.status()).toBe(200);
    expect(await page.textContent("h1")).toBe("internal");

    await page.evaluate(
      (wsPort) =>
        new Promise<void>((resolve) => {
          const ws = new WebSocket(`ws://127.0.0.1:${wsPort}/`);
          ws.onclose = () => resolve();
          ws.onerror = () => resolve();
          setTimeout(resolve, 3_000);
        }),
      port,
    );
    await context.close();

    expect(hits).toBe(1);
    expect(upgrades).toBe(0);
  }, 30_000);

  it("refuses ports outside the default 80/443 allowlist", async () => {
    const context = await createGuardedContext(browser, undefined, {
      resolve: async () => ["127.0.0.1"],
      isBlocked: () => false,
    });
    const page = await context.newPage();
    await page
      .goto(`http://ok.test:${port}/`, { timeout: 15_000 })
      .catch(() => null);
    await context.close();

    expect(hits).toBe(0);
  }, 30_000);
});
