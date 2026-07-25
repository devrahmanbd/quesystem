// src/routes/api/public/domain-allowed.ts
// Called by OpenResty `lua-resty-auto-ssl` allow_domain hook to decide
// whether to attempt ACME issuance for an inbound hostname.
// Returns 200 for verified tenant custom domains or <slug>.<WILDCARD_BASE_DOMAIN>,
// 404 otherwise. Never returns PII.
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const HOST_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)+$/i;

export const Route = createFileRoute("/api/public/domain-allowed")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const host = (url.searchParams.get("host") || "").toLowerCase().trim();
        if (!host || host.length > 253 || !HOST_RE.test(host)) {
          return new Response("bad host", { status: 400 });
        }

        const base = (process.env.WILDCARD_BASE_DOMAIN || "").toLowerCase();
        if (base && (host === base || host.endsWith("." + base))) {
          const slug = host === base ? "" : host.slice(0, -1 - base.length);
          if (slug && /^[a-z0-9-]+$/.test(slug)) {
            const sb = publicClient();
            const { data } = await sb
              .from("companies")
              .select("id")
              .eq("slug", slug)
              .maybeSingle();
            if (data) return new Response("ok", { status: 200 });
          }
        }

        const sb = publicClient();
        const { data } = await sb
          .from("companies")
          .select("id")
          .eq("custom_domain", host)
          .eq("custom_domain_status", "verified")
          .maybeSingle();

        return new Response(data ? "ok" : "not allowed", {
          status: data ? 200 : 404,
        });
      },
    },
  },
});

function publicClient() {
  const key = process.env.SUPABASE_PUBLISHABLE_KEY!;
  return createClient<Database>(process.env.SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const h = new Headers(init?.headers);
        if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) {
          h.delete("Authorization");
        }
        h.set("apikey", key);
        return fetch(input, { ...init, headers: h });
      },
    },
  });
}
