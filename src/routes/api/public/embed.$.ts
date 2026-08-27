import { createFileRoute } from "@tanstack/react-router";

/**
 * Phase 6 retirement endpoint. Legacy slug-addressed SDKs had no opaque
 * publication identity and therefore cannot satisfy governed frame authority.
 */
export const Route = createFileRoute("/api/public/embed/$")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(
          {
            code: "governed_publication_required",
            message: "Legacy booking embed loaders are retired.",
          },
          {
            status: 410,
            headers: {
              "Cache-Control": "no-store",
              "X-Content-Type-Options": "nosniff",
            },
          },
        ),
    },
  },
});
