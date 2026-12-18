import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import type { Json } from "@/integrations/supabase/types";

export const getObservability = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { data, error } = await context.supabase
      .from("platform_observability")
      .select("*")
      .eq("id", true)
      .maybeSingle();
    if (error) throw new Response(error.message, { status: 500 });
    if (!data) return data;
    // Secret values are never returned to the browser: presence only.
    // The config form sends a replacement only when the operator types
    // a new value; the masked placeholder is stripped on save.
    return {
      ...data,
      sentry_dsn: data.sentry_dsn ? "••••••••" : null,
      prometheus_scrape_token: data.prometheus_scrape_token ? "••••••••" : null,
      has_sentry_dsn: !!data.sentry_dsn,
      has_scrape_token: !!data.prometheus_scrape_token,
    };
  });

const settingsSchema = z.object({
  sentry_dsn: z.string().nullable().optional(),
  sentry_org_slug: z.string().nullable().optional(),
  sentry_project_slug: z.string().nullable().optional(),
  sentry_environment: z.string().nullable().optional(),
  sentry_traces_sample_rate: z.number().min(0).max(1).nullable().optional(),
  grafana_url: z.string().nullable().optional(),
  grafana_dashboard_url: z.string().nullable().optional(),
  prometheus_url: z.string().nullable().optional(),
  prometheus_pushgateway_url: z.string().nullable().optional(),
  prometheus_scrape_token: z.string().nullable().optional(),
  tracking_enabled: z.boolean().optional(),
  gtm_container_id: z.string().nullable().optional(),
});

export const saveObservability = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d) => settingsSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const patch = { ...data } as Record<string, unknown>;
    // Masked placeholders mean "unchanged" — never overwrite a secret
    // with its mask.
    if (patch.sentry_dsn === "••••••••") delete patch.sentry_dsn;
    if (patch.prometheus_scrape_token === "••••••••") delete patch.prometheus_scrape_token;
    const { error } = await context.supabase
      .from("platform_observability")
      .update({ ...patch, updated_at: new Date().toISOString(), updated_by: context.userId })
      .eq("id", true);
    if (error) throw new Response(error.message, { status: 500 });
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "platform.observability_update",
      targetType: "platform_observability",
      targetId: null,
      metadata: { keys: Object.keys(data) },
    });
    return { ok: true };
  });

export const listPlatformErrors = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { data, error } = await context.supabase
      .from("platform_errors")
      .select("*")
      .order("occurred_at", { ascending: false })
      .limit(100);
    if (error) throw new Response(error.message, { status: 500 });
    return data ?? [];
  });

export const getErrorMetrics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data, error } = await context.supabase
      .from("platform_errors")
      .select("level, occurred_at")
      .gte("occurred_at", since);
    if (error) throw new Response(error.message, { status: 500 });
    const total = data?.length ?? 0;
    const byLevel: Record<string, number> = {};
    for (const row of data ?? []) byLevel[row.level] = (byLevel[row.level] ?? 0) + 1;
    return { total, byLevel, since };
  });

export const reportClientError = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        message: z.string().max(2000),
        stack: z.string().max(8000).optional(),
        url: z.string().max(500).optional(),
        level: z.enum(["error", "warning", "info"]).default("error"),
        context: z.record(z.string(), z.any()).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    // 9.17: strip internal dev URLs (localhost, 127.0.0.1, :3000) from anything
    // that could surface in admin UIs or external error sinks.
    const scrub = (s: string | undefined | null) =>
      s == null
        ? s
        : s
            .replace(/https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0)(?::\d+)?/gi, "[internal]")
            .replace(/\b(?:localhost|127\.0\.0\.1):\d+\b/gi, "[internal]");
    // Context was NULL on every row until now. The client payload is fixed
    // (message/stack/url/level — it sends no context and no user agent), so
    // the server derives what it legitimately knows: a hydration-vs-other
    // classification of the error, the reported route, and the class of
    // the request's User-Agent header. Client-supplied context keys are
    // preserved; the derived fields are authoritative.
    const { buildClientErrorContext } = await import("@/lib/client-error-context.server");
    let userAgent: string | undefined;
    try {
      const { getRequestHeader } = await import("@tanstack/react-start/server");
      userAgent = getRequestHeader("user-agent") ?? undefined;
    } catch {
      userAgent = undefined;
    }
    // Client-supplied context is untrusted: run it through the same
    // scrubber server errors use (secrets/PII never reach a sink), and
    // strip any query string from the reported route — query values can
    // carry magic-link tokens or customer search terms.
    const { sanitizeErrorContext } = await import("@/lib/adapters/errors");
    const safeClientContext = sanitizeErrorContext(data.context ?? {}) as Record<string, unknown>;
    const routeOnly = (u: string | null) => (u == null ? null : u.split(/[?#]/)[0]);
    const context = buildClientErrorContext({
      message: data.message,
      stack: data.stack ?? null,
      url: routeOnly(scrub(data.url ?? null) ?? null),
      userAgent,
      clientContext: safeClientContext,
    });
    await supabaseAdmin.from("platform_errors").insert({
      message: scrub(data.message) ?? data.message,
      stack: scrub(data.stack ?? null),
      url: routeOnly(scrub(data.url ?? null) ?? null),
      level: data.level,
      source: "client",
      context: context as Json,
    });
    // Forward real (non-hydration) client errors to GlitchTip so client
    // and server errors live in one project. The platform_errors row
    // above remains the metric source; skipDbFallback prevents a second
    // row if GlitchTip rejects the event. Hydration noise stays DB-only.
    if (context.kind === "other" && data.level === "error") {
      try {
        const { captureServerError } = await import("@/lib/adapters/errors");
        await captureServerError({
          message: scrub(data.message) ?? data.message,
          stack: scrub(data.stack ?? null) ?? undefined,
          path: routeOnly(scrub(data.url ?? null) ?? null) ?? undefined,
          level: "error",
          context: { ...context, origin: "client-error-report" },
          skipDbFallback: true,
        });
      } catch {
        /* forwarding is best-effort */
      }
    }
    return { ok: true };
  });
