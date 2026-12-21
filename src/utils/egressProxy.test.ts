// @vitest-environment node
import net from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  resolvePinned,
  startEgressProxy,
  type EgressProxy,
} from "./egressProxy";
import { safeChromiumArgs } from "./browser";

const resolveTo =
  (...addresses: string[]) =>
  async () =>
    addresses;

describe("resolvePinned", () => {
  it("returns the first address when every answer is public", async () => {
    await expect(
      resolvePinned("example.test", { resolve: resolveTo("93.184.216.34") }),
    ).resolves.toBe("93.184.216.34");
  });

  it("refuses a name with any private answer (rebinding pair)", async () => {
    await expect(
      resolvePinned("example.test", {
        resolve: resolveTo("93.184.216.34", "127.0.0.1"),
      }),
    ).resolves.toBeNull();
  });

  it("refuses metadata and loopback literals without resolving", async () => {
    const resolve = () => {
      throw new Error("must not resolve a literal");
    };
    await expect(
      resolvePinned("169.254.169.254", { resolve }),
    ).resolves.toBeNull();
    await expect(resolvePinned("[::1]", { resolve })).resolves.toBeNull();
  });

  it("fails closed when resolution throws or is empty", async () => {
    await expect(
      resolvePinned("x.test", {
        resolve: async () => {
          throw new Error("ENOTFOUND");
        },
      }),
    ).resolves.toBeNull();
    await expect(
      resolvePinned("x.test", { resolve: resolveTo() }),
    ).resolves.toBeNull();
  });
});

describe("egress proxy CONNECT", () => {
  let echo: net.Server;
  let echoPort: number;
  const proxies: EgressProxy[] = [];

  beforeAll(async () => {
    echo = net.createServer((socket) => socket.pipe(socket));
    await new Promise<void>((r) => echo.listen(0, "127.0.0.1", r));
    echoPort = (echo.address() as net.AddressInfo).port;
  });

  afterAll(async () => {
    await Promise.all(proxies.map((p) => p.close()));
    await new Promise((r) => echo.close(r));
  });

  // A raw CONNECT over net: the test setup's MSW interceptor patches
  // http.request and cannot parse a CONNECT authority.
  function connect(proxy: EgressProxy, authority: string) {
    const { port } = new URL(proxy.url);
    return new Promise<{ status: number; socket: net.Socket }>(
      (resolve, reject) => {
        const socket = net.connect(Number(port), "127.0.0.1", () =>
          socket.write(
            `CONNECT ${authority} HTTP/1.1\r\nHost: ${authority}\r\n\r\n`,
          ),
        );
        socket.once("error", reject);
        socket.once("data", (chunk) => {
          const status = Number(
            /^HTTP\/1\.1 (\d{3})/.exec(chunk.toString())?.[1] ?? 0,
          );
          resolve({ status, socket });
        });
      },
    );
  }

  it("refuses a host that resolves to loopback, even on an allowed port", async () => {
    const proxy = await startEgressProxy({
      resolve: resolveTo("127.0.0.1"),
      allowedPorts: new Set([echoPort]),
    });
    proxies.push(proxy);
    const { status, socket } = await connect(proxy, `rebind.test:${echoPort}`);
    socket.destroy();
    expect(status).toBe(403);
  });

  it("refuses ports outside the allowlist", async () => {
    const proxy = await startEgressProxy({
      resolve: resolveTo("93.184.216.34"),
    });
    proxies.push(proxy);
    const { status, socket } = await connect(proxy, "example.test:6379");
    socket.destroy();
    expect(status).toBe(403);
  });

  it("tunnels to the pinned address when policy allows it", async () => {
    const proxy = await startEgressProxy({
      resolve: resolveTo("127.0.0.1"),
      isBlocked: () => false,
      allowedPorts: new Set([echoPort]),
    });
    proxies.push(proxy);
    const { status, socket } = await connect(proxy, `ok.test:${echoPort}`);
    expect(status).toBe(200);
    const echoed = await new Promise<string>((resolve) => {
      socket.once("data", (d) => resolve(d.toString()));
      socket.write("ping");
    });
    socket.destroy();
    expect(echoed).toBe("ping");
  });
});

describe("safeChromiumArgs", () => {
  it("drops the flags that turn off same-origin policy and site isolation", () => {
    expect(
      safeChromiumArgs([
        "--no-sandbox",
        "--disable-web-security",
        "--disable-site-isolation-trials",
        "--headless=shell",
      ]),
    ).toEqual(["--no-sandbox", "--headless=shell"]);
  });
});
