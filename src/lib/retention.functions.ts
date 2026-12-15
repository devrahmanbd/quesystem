import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function assertAdmin(ctx: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "super_admin",
  });
  if (!data) throw new Response("Forbidden", { status: 403 });
}

export type RetentionStatus = {
  tables: {
    name: string;
    rows: number;
    oldest: string | null;
    retentionDays: number;
    cap?: number;
  }[];
  lastPrune: {
    ran_at: string;
    analytics_deleted: number;
    errors_deleted: number;
    notifications_deleted: number;
    duration_ms: number;
    ok: boolean;
    error: string | null;
  } | null;
  recentPrunes: Array<{
    ran_at: string;
    analytics_deleted: number;
    errors_deleted: number;
    notifications_deleted: number;
    ok: boolean;
  }>;
  security: {
    ran_at: string | null;
    passed: number | null;
    failed: number | null;
    output: string | null;
  };
};

export const getRetentionStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }): Promise<RetentionStatus> => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const admin = supabaseAdmin;
    // The prune tables are dynamic; the typed client cannot express
    // a column filter over a union of tables, so these count queries
    // use the unparameterized client.
    const dynAdmin: SupabaseClient = admin;
    const tablesMeta = [
      { name: "analytics_events", ts: "created_at", retentionDays: 90, cap: 10_000_000 },
      { name: "platform_errors", ts: "occurred_at", retentionDays: 30 },
      { name: "notification_log", ts: "created_at", retentionDays: 90 },
    ];

    const tables = await Promise.all(
      tablesMeta.map(async (t) => {
        const [count, oldest] = await Promise.all([
          dynAdmin.from(t.name).select("*", { count: "exact", head: true }),
          dynAdmin
            .from(t.name)
            .select(t.ts)
            .order(t.ts, { ascending: true })
            .limit(1)
            .maybeSingle(),
        ]);
        return {
          name: t.name,
          rows: (count.count as number | null) ?? 0,
          oldest: (oldest.data as unknown as Record<string, string | null> | null)?.[t.ts] ?? null,
          retentionDays: t.retentionDays,
          cap: t.cap,
        };
      }),
    );

    const { data: log } = await supabaseAdmin
      .from("observability_prune_log")
      .select(
        "ran_at, analytics_deleted, errors_deleted, notifications_deleted, duration_ms, ok, error",
      )
      .order("ran_at", { ascending: false })
      .limit(10);

    const { data: sec } = await supabaseAdmin
      .from("platform_settings")
      .select("value, updated_at")
      .eq("key", "security_audit_last")
      .maybeSingle();

    let security: RetentionStatus["security"] = {
      ran_at: null,
      passed: null,
      failed: null,
      output: null,
    };
    if (sec?.value) {
      try {
        const parsed = JSON.parse(sec.value);
        security = {
          ran_at: parsed.ran_at ?? sec.updated_at ?? null,
          passed: parsed.passed ?? null,
          failed: parsed.failed ?? null,
          output: parsed.output ?? null,
        };
      } catch {
        /* ignore */
      }
    }

    return {
      tables,
      lastPrune: log?.[0] ?? null,
      recentPrunes: (log ?? []).map((r) => ({
        ran_at: r.ran_at,
        analytics_deleted: r.analytics_deleted,
        errors_deleted: r.errors_deleted,
        notifications_deleted: r.notifications_deleted,
        ok: r.ok,
      })),
      security,
    };
  });

export const runPruneNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase.rpc("prune_observability", {
      _analytics_days: 90,
      _errors_days: 30,
      _notifications_days: 90,
    });
    if (error) throw new Response(error.message, { status: 500 });
    // prune_observability RETURNS TABLE(table_name text, deleted_rows
    // bigint); the generated Returns is the untyped Record fallback,
    // which is not server-function serializable.
    const results = data as Array<{ table_name: string; deleted_rows: number }>;
    return { ok: true, results };
  });
