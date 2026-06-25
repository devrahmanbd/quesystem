import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const Route = createFileRoute("/api/public/healthz")({
  server: {
    handlers: {
      GET: async () => {
        const started = Date.now();
        let db: "ok" | "fail" = "ok";
        let dbMs = 0;
        try {
          const sb = createClient<Database>(
            process.env.SUPABASE_URL!,
            process.env.SUPABASE_PUBLISHABLE_KEY!,
            { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
          );
          const t = Date.now();
          const { error } = await sb.from("plans").select("id").limit(1);
          dbMs = Date.now() - t;
          if (error) db = "fail";
        } catch {
          db = "fail";
        }
        const body = {
          status: db === "ok" ? "ok" : "degraded",
          db,
          db_ms: dbMs,
          uptime_ms: Date.now() - started,
          ts: new Date().toISOString(),
        };
        return new Response(JSON.stringify(body), {
          status: db === "ok" ? 200 : 503,
          headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        });
      },
    },
  },
});
