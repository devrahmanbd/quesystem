import { createServer, request } from "node:http";

const providerPrefix = /^\/(auth|rest|storage|functions|realtime)\/v1(?:\/|\?|$)/;
const proxy = createServer((incoming, outgoing) => {
  const port = providerPrefix.test(incoming.url ?? "") ? 54321 : 8081;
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
proxy.listen(8080, "127.0.0.1");
