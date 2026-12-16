import { createServer, request } from "node:http";

// Loopback proxy fronting the disposable QUE app + Supabase stack on a
// single origin, so the browser build can use one VITE_SUPABASE_URL.
// Ports default to the release gate's (8080 proxy, 8081 app, 54321
// Supabase); the Phase 01 disposable runner overrides them via
// QUE_PROXY_PORT / QUE_APP_PORT / QUE_SUPABASE_PORT when those ports
// are taken on a shared host. Binding is loopback-only, always.
const proxyPort = Number(process.env.QUE_PROXY_PORT || "8080");
const appPort = Number(process.env.QUE_APP_PORT || "8081");
const supabasePort = Number(process.env.QUE_SUPABASE_PORT || "54321");
for (const [name, port] of [
  ["QUE_PROXY_PORT", proxyPort],
  ["QUE_APP_PORT", appPort],
  ["QUE_SUPABASE_PORT", supabasePort],
]) {
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`${name} is not a valid port.`);
  }
}

const providerPrefix = /^\/(auth|rest|storage|functions|realtime)\/v1(?:\/|\?|$)/;
const proxy = createServer((incoming, outgoing) => {
  const port = providerPrefix.test(incoming.url ?? "") ? supabasePort : appPort;
  const upstream = request(
    {
      hostname: "127.0.0.1",
      port,
      path: incoming.url,
      method: incoming.method,
      headers: incoming.headers,
    },
    (response) => {
      outgoing.writeHead(response.statusCode ?? 502, response.headers);
      response.pipe(outgoing);
    },
  );
  upstream.on("error", () => outgoing.writeHead(502).end());
  incoming.pipe(upstream);
});
proxy.listen(proxyPort, "127.0.0.1");
