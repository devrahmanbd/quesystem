import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const RangeSchema = z.object({ days: z.number().int().min(1).max(90).default(30) });

async function resolveTenantId(context: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data } = await context.supabase
    .from("companies")
    .select("id")
    .eq("owner_id", context.userId)
    .maybeSingle();
  return data?.id as string | undefined;
}

export const getTenantAnalytics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => RangeSchema.parse(d ?? {}))
  .handler(async ({ context, data }) => {
    const tenantId = await resolveTenantId(context);
    if (!tenantId) return null;
    const since = new Date(Date.now() - data.days * 86400_000).toISOString();

    const {
      data: rows,
      count: eventCount,
      error,
    } = await context.supabase
      .from("analytics_events")
      .select("event_type, path, referrer, utm_source, country, session_id, created_at, props", {
        count: "exact",
      })
      .eq("tenant_id", tenantId)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(5000);
    if (error) throw new Response(error.message, { status: 500 });

    const { data: checkoutRows } = await context.supabase
      .from("checkout_sessions")
      .select("step, abandoned_at, completed_at, amount_cents, created_at, updated_at")
      .eq("tenant_id", tenantId)
      .gte("created_at", since);
    const checkouts = checkoutRows ?? [];
    const abandoned = checkouts.filter((c) => c.abandoned_at && !c.completed_at);
    const completed = checkouts.filter((c) => c.completed_at);
    const inProgress = checkouts.filter((c) => !c.abandoned_at && !c.completed_at);
    const lostRevenueCents = abandoned.reduce((s, c) => s + (c.amount_cents ?? 0), 0);
    const abandonByStep: Record<string, number> = {};
    for (const c of abandoned)
      abandonByStep[c.step ?? "unknown"] = (abandonByStep[c.step ?? "unknown"] ?? 0) + 1;

    const events = rows ?? [];
    const totals: Record<string, number> = {};
    const sessions = new Set<string>();
    const byDay: Record<string, { views: number; sessions: Set<string> }> = {};
    const topPaths: Record<string, number> = {};
    const topReferrers: Record<string, number> = {};
    const topCountries: Record<string, number> = {};
    const utm: Record<string, number> = {};
    const funnel: Record<string, number> = {
      checkout_started: 0,
      service: 0,
      staff: 0,
      slot: 0,
      details: 0,
      checkout_completed: 0,
    };

    for (const e of events) {
      totals[e.event_type] = (totals[e.event_type] ?? 0) + 1;
      sessions.add(e.session_id);
      const day = e.created_at.slice(0, 10);
      byDay[day] ??= { views: 0, sessions: new Set() };
      if (e.event_type === "page_view") byDay[day].views += 1;
      byDay[day].sessions.add(e.session_id);
      if (e.event_type === "page_view" && e.path) topPaths[e.path] = (topPaths[e.path] ?? 0) + 1;
      if (e.referrer) {
        try {
          const host = new URL(e.referrer).host;
          topReferrers[host] = (topReferrers[host] ?? 0) + 1;
        } catch {
          /* Unparseable referrer URL; skip it rather than dropping the event. */
        }
      }
      if (e.country) topCountries[e.country] = (topCountries[e.country] ?? 0) + 1;
      if (e.utm_source) utm[e.utm_source] = (utm[e.utm_source] ?? 0) + 1;

      if (e.event_type === "checkout_started") funnel.checkout_started += 1;
      if (e.event_type === "checkout_completed") funnel.checkout_completed += 1;
      if (e.event_type === "checkout_step") {
        const step = (e.props as unknown as { step?: string } | null)?.step;
        if (step && step in funnel) funnel[step] += 1;
      }
    }

    const series = Object.entries(byDay)
      .sort(([a], [b]) => (a < b ? -1 : 1))
      .map(([day, v]) => ({ day, views: v.views, sessions: v.sessions.size }));

    const top = (obj: Record<string, number>, n = 8) =>
      Object.entries(obj)
        .sort((a, b) => b[1] - a[1])
        .slice(0, n)
        .map(([key, count]) => ({ key, count }));

    return {
      tenantId,
      days: data.days,
      eventsComplete: eventCount !== null && eventCount === events.length,
      totals,
      uniqueSessions: sessions.size,
      pageViews: totals["page_view"] ?? 0,
      checkoutStarts: funnel.checkout_started,
      checkoutCompletes: funnel.checkout_completed,
      conversionRate:
        funnel.checkout_started > 0
          ? Math.round((funnel.checkout_completed / funnel.checkout_started) * 1000) / 10
          : 0,
      funnel,
      series,
      topPaths: top(topPaths),
      topReferrers: top(topReferrers),
      topCountries: top(topCountries),
      utm: top(utm),
      abandonment: {
        total: checkouts.length,
        abandoned: abandoned.length,
        completed: completed.length,
        inProgress: inProgress.length,
        rate:
          checkouts.length > 0 ? Math.round((abandoned.length / checkouts.length) * 1000) / 10 : 0,
        lostRevenueCents,
        byStep: Object.entries(abandonByStep)
          .sort((a, b) => b[1] - a[1])
          .map(([key, count]) => ({ key, count })),
      },
    };
  });
