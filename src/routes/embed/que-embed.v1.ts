import { createFileRoute } from "@tanstack/react-router";

/**
 * Phase 6 retirement endpoint. The former v1 SDK permitted default-allow
 * origin behavior and wildcard messaging; it must not bootstrap new frames.
 */
export const Route = createFileRoute("/embed/que-embed/v1")({
  server: {
    handlers: {
      GET: async () =>
        new Response("// QUE Embed v1 is retired; use a governed publication snippet.", {
          status: 410,
          headers: {
            "Content-Type": "application/javascript; charset=utf-8",
            "Cache-Control": "no-store",
            "X-Content-Type-Options": "nosniff",
          },
        }),
    },
  },
});
