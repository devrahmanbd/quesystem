import { createFileRoute } from "@tanstack/react-router";
import { runHealthCheck } from "@/lib/health-check";

export const Route = createFileRoute("/api/public/healthz")({
  server: {
    handlers: {
      GET: async () => {
        const body = await runHealthCheck();
        return new Response(JSON.stringify(body), {
          status: body.db === "ok" ? 200 : 503,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
