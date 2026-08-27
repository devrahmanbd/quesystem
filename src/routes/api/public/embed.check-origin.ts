import { createFileRoute } from "@tanstack/react-router";

/**
 * Phase 6 retirement endpoint. A caller-reported preflight origin cannot
 * authorize framing; active publication CSP is resolved at the booking route.
 */
export const Route = createFileRoute("/api/public/embed/check-origin")({
  server: {
    handlers: {
      GET: async () =>
        Response.json(
          {
            allowed: false,
            code: "governed_publication_required",
            message: "A governed embed publication is required.",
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
