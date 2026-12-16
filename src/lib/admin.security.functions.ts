import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { z } from "zod";

export interface SecurityEventRow {
  id: string;
  tenant_id: string;
  event: string;
  severity: number;
  ip: string | null;
  user_agent: string | null;
  payload: Record<string, string | number | boolean | null> | null;
  created_at: string;
  correlation: string | null;
  chain_hash: string | null;
}

export const listSecurityEvents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(d ?? {}),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    // Verify super_admin role before exposing audit surface
    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role: "super_admin",
    });
    if (!isAdmin) throw new Response("Forbidden", { status: 403 });

    const { data: rows, error } = await supabase
      .from("security_events")
      .select(
        "id, tenant_id, event, severity, ip, user_agent, payload, created_at, correlation, chain_hash",
      )
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) {
      console.error("[admin.security] fetch failed", error.message);
      throw error;
    }
    const safe: SecurityEventRow[] = (rows ?? []).map((r) => ({
      id: r.id,
      tenant_id: r.tenant_id,
      event: r.event,
      severity: r.severity,
      ip: r.ip,
      user_agent: r.user_agent,
      payload: r.payload
        ? Object.fromEntries(
            Object.entries(r.payload).map(([k, v]) => [
              k,
              typeof v === "string" || typeof v === "number" || typeof v === "boolean"
                ? v
                : String(v ?? ""),
            ]),
          )
        : null,
      created_at: r.created_at,
      correlation: r.correlation,
      chain_hash: r.chain_hash,
    }));
    return safe;
  });
