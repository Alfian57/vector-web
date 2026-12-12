type Target = "a" | "b" | "previous";

const port = Number(process.env.VECTOR_PROXY_PORT);
const token = process.env.VECTOR_PROXY_CONTROL_TOKEN;
const targets: Record<Target, string | undefined> = {
  a: process.env.VECTOR_PROXY_TARGET_A,
  b: process.env.VECTOR_PROXY_TARGET_B,
  previous: process.env.VECTOR_PROXY_TARGET_PREVIOUS,
};

if (!Number.isInteger(port) || port < 1024 || port > 65535 || !token) {
  throw new Error("Release proxy requires a loopback port and a test-only control token.");
}
for (const value of Object.values(targets)) {
  if (!value) continue;
  const target = new URL(value);
  if (target.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(target.hostname)) {
    throw new Error("Release proxy targets must use HTTP loopback addresses.");
  }
}

let activeTarget: Target = "a";
const server = Bun.serve({
  hostname: "127.0.0.1",
  port,
  async fetch(request) {
    const requestUrl = new URL(request.url);
    if (requestUrl.pathname === "/__vector-test/switch") {
      if (request.method !== "POST" || request.headers.get("x-vector-proxy-token") !== token) {
        return Response.json({ message: "Not found" }, { status: 404 });
      }
      const input: unknown = await request.json().catch(() => null);
      if (!input || typeof input !== "object" || !("target" in input) ||
        typeof input.target !== "string" || !(input.target in targets) || !targets[input.target as Target]) {
        return Response.json({ message: "Invalid target" }, { status: 400 });
      }
      activeTarget = input.target as Target;
      return Response.json({ ok: true });
    }

    const targetOrigin = targets[activeTarget];
    if (!targetOrigin) return new Response("Release target unavailable.", { status: 503 });
    const destination = new URL(requestUrl.pathname + requestUrl.search, targetOrigin);
    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.delete("connection");
    headers.delete("content-length");
    headers.set("accept-encoding", "identity");
    const body = request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer();
    try {
      const upstream = await fetch(destination, {
        method: request.method,
        headers,
        body,
        cache: "no-store",
        redirect: "manual",
        signal: AbortSignal.timeout(60_000),
      });
      const responseHeaders = new Headers(upstream.headers);
      for (const header of ["connection", "content-encoding", "content-length", "keep-alive", "transfer-encoding"]) {
        responseHeaders.delete(header);
      }
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders,
      });
    } catch {
      return Response.json({ message: "Release target is unavailable." }, { status: 503 });
    }
  },
});

console.log(`Loopback release proxy ready on port ${server.port}.`);
