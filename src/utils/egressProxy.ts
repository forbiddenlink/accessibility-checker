import dns from "node:dns/promises";
import http from "node:http";
import net from "node:net";
import { isBlockedAddress } from "./security";

/**
 * A loopback HTTP proxy that every guarded browser context sends its traffic
 * through.
 *
 * Checking a hostname in Node and then letting Chromium connect is not enough:
 * Chromium resolves the name again, so a DNS-rebinding host can answer the
 * check with a public IP and Chromium's lookup with 127.0.0.1. Here the proxy
 * resolves once, rejects the request if any answer is blocked, and connects
 * to the exact address it checked. Chromium never resolves target hostnames
 * itself while a proxy is set, and this path also covers traffic that
 * context.route() never sees (service workers, WebSocket tunnels).
 */

export type Resolver = (hostname: string) => Promise<string[]>;

export interface EgressPolicy {
  resolve?: Resolver;
  isBlocked?: (address: string) => boolean;
  allowedPorts?: ReadonlySet<number>;
}

export interface EgressProxy {
  url: string;
  close(): Promise<void>;
}

export const DEFAULT_ALLOWED_PORTS: ReadonlySet<number> = new Set([80, 443]);

const UPSTREAM_TIMEOUT_MS = 30_000;

const systemResolve: Resolver = async (hostname) =>
  (await dns.lookup(hostname, { all: true })).map(({ address }) => address);

/**
 * Resolve `hostname` once and return the address to connect to, or null when
 * it is unresolvable or any answer is blocked. A name with one public and one
 * private answer is a rebinding attempt, so it is refused outright.
 */
export async function resolvePinned(
  hostname: string,
  policy: EgressPolicy = {},
): Promise<string | null> {
  const resolve = policy.resolve ?? systemResolve;
  const isBlocked = policy.isBlocked ?? isBlockedAddress;
  const host = hostname.replace(/^\[|\]$/g, "");

  let addresses: string[];
  if (net.isIP(host)) {
    addresses = [host];
  } else {
    try {
      addresses = await resolve(host);
    } catch {
      return null;
    }
  }

  if (addresses.length === 0 || addresses.some(isBlocked)) return null;
  return addresses[0] ?? null;
}

/** Parse a CONNECT authority ("host:port" or "[v6]:port"). */
function parseAuthority(
  authority: string,
): { hostname: string; port: number } | null {
  const match = /^(\[[^\]]+\]|[^:[\]]+):(\d{1,5})$/.exec(authority);
  if (!match) return null;
  const port = Number(match[2]);
  if (port < 1 || port > 65535) return null;
  return { hostname: match[1] as string, port };
}

export async function startEgressProxy(
  policy: EgressPolicy = {},
): Promise<EgressProxy> {
  const allowedPorts = policy.allowedPorts ?? DEFAULT_ALLOWED_PORTS;
  const sockets = new Set<net.Socket>();

  // Plain http:// requests arrive in absolute form: "GET http://host/path".
  const server = http.createServer(async (req, res) => {
    let target: URL;
    try {
      target = new URL(req.url ?? "");
    } catch {
      res.writeHead(400).end();
      return;
    }
    const port = Number(target.port || 80);
    if (target.protocol !== "http:" || !allowedPorts.has(port)) {
      res.writeHead(403).end();
      return;
    }
    const address = await resolvePinned(target.hostname, policy);
    if (!address) {
      res.writeHead(403).end();
      return;
    }

    const headers = { ...req.headers };
    delete headers["proxy-connection"];
    delete headers["proxy-authorization"];

    const upstream = http.request(
      {
        host: address,
        port,
        method: req.method,
        path: `${target.pathname}${target.search}`,
        headers,
        setHost: false, // keep the original Host header from the browser
        timeout: UPSTREAM_TIMEOUT_MS,
      },
      (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.headers);
        upstreamRes.pipe(res);
      },
    );
    upstream.on("timeout", () => upstream.destroy());
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502);
      res.end();
    });
    req.pipe(upstream);
  });

  // https:// and every WebSocket are tunnelled with CONNECT host:port.
  server.on("connect", async (req, clientSocket: net.Socket, head: Buffer) => {
    clientSocket.on("error", () => clientSocket.destroy());
    const refuse = (status: string) =>
      clientSocket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);

    const authority = parseAuthority(req.url ?? "");
    if (!authority) return refuse("400 Bad Request");
    if (!allowedPorts.has(authority.port)) return refuse("403 Forbidden");

    const address = await resolvePinned(authority.hostname, policy);
    if (!address) return refuse("403 Forbidden");

    const upstream = net.connect({ host: address, port: authority.port });
    let tunnelled = false;
    sockets.add(upstream);
    upstream.setTimeout(UPSTREAM_TIMEOUT_MS, () => upstream.destroy());
    upstream.on("close", () => sockets.delete(upstream));
    upstream.on("error", () => {
      if (tunnelled) clientSocket.destroy();
      else refuse("502 Bad Gateway");
    });
    upstream.on("connect", () => {
      tunnelled = true;
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length) upstream.write(head);
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    });
    clientSocket.on("close", () => upstream.destroy());
  });

  // A plain-HTTP WebSocket upgrade sent in absolute form: refuse it. The
  // analyzers only read the DOM and never need a socket.
  server.on("upgrade", (_req, socket: net.Socket) => socket.destroy());

  server.on("connection", (socket) => {
    sockets.add(socket);
    socket.on("close", () => sockets.delete(socket));
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const { port } = server.address() as net.AddressInfo;

  let closed: Promise<void> | null = null;
  return {
    url: `http://127.0.0.1:${port}`,
    close() {
      closed ??= new Promise<void>((resolve) => {
        for (const socket of sockets) socket.destroy();
        server.close(() => resolve());
      });
      return closed;
    },
  };
}
