import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function getOwnedCompanyId(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<string | null> {
  const { data } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  return data?.id ?? null;
}

/** Tenant admin = owner OR has 'integrations.manage' permission for the tenant. */
async function getAdminCompanyId(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<string | null> {
  const owned = await getOwnedCompanyId(supabase, userId);
  if (owned) return owned;
  const { data: mem } = await supabase
    .from("company_members")
    .select("company_id,role")
    .eq("user_id", userId);
  for (const m of mem ?? []) {
    if (["admin", "owner"].includes((m.role ?? "").toLowerCase())) return m.company_id;
  }

  const checks = await Promise.all(
    (mem ?? []).map(async (m) => {
      const { data: ok } = await supabase.rpc("has_permission", {
        _user_id: userId,
        _permission: "integrations.manage",
        _company_id: m.company_id,
      });
      return { company_id: m.company_id, ok };
    }),
  );

  for (const c of checks) {
    if (c.ok) return c.company_id;
  }

  return null;
}

/** Any membership (staff included) — view-only. */
async function getViewerCompanyId(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<string | null> {
  const admin = await getAdminCompanyId(supabase, userId);
  if (admin) return admin;
  const { data: mem } = await supabase
    .from("company_members")
    .select("company_id")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();
  return mem?.company_id ?? null;
}

async function audit(
  supabase: SupabaseClient<Database>,
  userId: string,
  action: string,
  companyId: string,
  metadata: Record<string, unknown> = {},
) {
  await supabase.from("audit_log").insert({
    actor_id: userId,
    action,
    target_type: "integration",
    target_id: companyId,
    metadata: { ...metadata, at: new Date().toISOString() },
  });
}

export const getIntegrationStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const companyId = await getViewerCompanyId(supabase, userId);
    const canManage = !!(await getAdminCompanyId(supabase, userId));
    if (!companyId)
      return {
        companyId: null,
        canManage: false,
        calendars: [],
        feeds: [],
        webhooks: [],
        secrets: null,
      };

    const [cal, feeds, hooks, secrets] = await Promise.all([
      supabase
        .from("staff_calendar_connections")
        .select(
          "id,provider,google_email,sync_status,last_sync_at,last_sync_error,last_sync_event_count",
        )
        .eq("company_id", companyId)
        .order("last_sync_at", { ascending: false, nullsFirst: false }),
      supabase
        .from("external_calendar_feeds")
        .select("id,label,kind,sync_status,last_sync_at,last_event_count")
        .eq("company_id", companyId)
        .order("last_sync_at", { ascending: false, nullsFirst: false }),
      supabase
        .from("company_secrets")
        .select("stripe_secret_key,stripe_webhook_secret,updated_at")
        .eq("company_id", companyId)
        .maybeSingle(),
    ]);

    const mask = (v: string | null | undefined) => (v ? `••••${v.slice(-4)}` : null);

    return {
      companyId,
      canManage,
      calendars: cal.data ?? [],
      feeds: feeds.data ?? [],
      webhooks: [],
      secrets: secrets.data
        ? {
            stripe_secret_key: mask(secrets.data.stripe_secret_key),
            stripe_webhook_secret: mask(secrets.data.stripe_webhook_secret),
            updated_at: secrets.data.updated_at,
          }
        : null,
    };
  });

/**
 * Truthful catalogue for /dashboard/integrations: every status derives
 * from a real signal for this workspace / platform configuration, or is
 * an honest not-available (see integration-catalogue.ts). Presence
 * booleans only — credential values never leave the server.
 */
export const getIntegrationCatalogue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const companyId = await getViewerCompanyId(supabase, userId);
    const { deriveIntegrationCatalogue } = await import("./integration-catalogue");
    const { getPlatformSetting } = await import("./platform-settings.server");
    const { isProviderEnabledValue, PROVIDER_ENABLE_KEYS } = await import("./notification-router");
    const { isSmtpConfigured } = await import("./notifications.server");

    const [cal, feeds, payments, email, sms, whatsapp, zoomId, zoomClient, zoomSecret, smtp, gtm] =
      await Promise.all([
        companyId
          ? supabase
              .from("staff_calendar_connections")
              .select("provider")
              .eq("company_id", companyId)
          : Promise.resolve({ data: [] as { provider: string }[] }),
        companyId
          ? supabase.from("external_calendar_feeds").select("kind").eq("company_id", companyId)
          : Promise.resolve({ data: [] as { kind: string }[] }),
        companyId
          ? supabase.from("payment_accounts").select("provider").eq("company_id", companyId)
          : Promise.resolve({ data: [] as { provider: string }[] }),
        getPlatformSetting(PROVIDER_ENABLE_KEYS.email),
        getPlatformSetting(PROVIDER_ENABLE_KEYS.sms),
        getPlatformSetting(PROVIDER_ENABLE_KEYS.whatsapp),
        getPlatformSetting("ZOOM_ACCOUNT_ID"),
        getPlatformSetting("ZOOM_CLIENT_ID"),
        getPlatformSetting("ZOOM_CLIENT_SECRET"),
        isSmtpConfigured().catch(() => false),
        (async (): Promise<string | null> => {
          try {
            const r = (await supabase.rpc("get_gtm_id" as never)) as { data?: unknown };
            return typeof r.data === "string" && r.data.length > 0 ? r.data : null;
          } catch {
            return null;
          }
        })(),
      ]);

    return {
      companyId,
      entries: deriveIntegrationCatalogue({
        calendarProviders: ((cal.data ?? []) as { provider: string }[]).map((row) => row.provider),
        feedKinds: ((feeds.data ?? []) as { kind: string }[]).map((row) => row.kind),
        paymentProviders: ((payments.data ?? []) as { provider: string }[]).map(
          (row) => row.provider,
        ),
        channels: {
          email: isProviderEnabledValue(email),
          sms: isProviderEnabledValue(sms),
          whatsapp: isProviderEnabledValue(whatsapp),
        },
        smtpConfigured: smtp,
        zoomConfigured: Boolean(zoomId && zoomClient && zoomSecret),
        gtmConfigured: Boolean(gtm),
      }),
    };
  });

const SecretsSchema = z
  .object({
    stripe_secret_key: z.string().optional().nullable(),
    stripe_webhook_secret: z.string().optional().nullable(),
  })
  .strict();

export const saveCompanySecrets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => SecretsSchema.parse(d))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const companyId = await getAdminCompanyId(supabase, userId);
    if (!companyId) throw new Response("Forbidden: tenant admin only", { status: 403 });
    const patch: Record<string, string | null> = {};
    const changedKeys: string[] = [];
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined) continue;
      if (typeof v === "string" && v.startsWith("••••")) continue;
      patch[k] = v === "" ? null : (v as string | null);
      changedKeys.push(k);
    }
    const { error } = await supabase
      .from("company_secrets")
      .upsert({ company_id: companyId, ...patch }, { onConflict: "company_id" });
    if (error) throw new Response(error.message, { status: 400 });
    await audit(supabase, userId, "integration.credentials.updated", companyId, {
      keys: changedKeys,
    });
    return { ok: true };
  });

export const disconnectStaffCalendar = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const companyId = await getAdminCompanyId(supabase, userId);
    if (!companyId) throw new Response("Forbidden: tenant admin only", { status: 403 });
    const { data: row } = await supabase
      .from("staff_calendar_connections")
      .select("provider,google_email")
      .eq("id", data.id)
      .eq("company_id", companyId)
      .maybeSingle();
    const { error } = await supabase
      .from("staff_calendar_connections")
      .delete()
      .eq("id", data.id)
      .eq("company_id", companyId);
    if (error) throw new Response(error.message, { status: 400 });
    await audit(supabase, userId, "integration.calendar.disconnected", companyId, {
      connection_id: data.id,
      provider: row?.provider,
      account: row?.google_email,
    });
    return { ok: true };
  });

export type IntegrationRateLimitDecision =
  { allowed: true } | { allowed: false; reason: "exceeded" | "unavailable" };

/**
 * Pure decision core for the withGuards rate limit, driven by an
 * injected RPC so the semantics are unit-testable (same shape as
 * evaluateCustomerRateLimit / evaluateAuthRateLimit). Fail-closed
 * (WS19, owner decision 2026-11-28): if the RPC throws, the operation
 * is denied as "unavailable". The previous withGuards code logged a
 * returned RPC error and let the call proceed (fail-open), which
 * disabled the guard exactly when the limiter was unhealthy.
 */
export async function evaluateIntegrationRateLimit(opts: {
  bucket: string;
  key: string;
  limit: number;
  windowSec: number;
  rpc: (bucket: string, key: string, limit: number, windowSeconds: number) => Promise<boolean>;
}): Promise<IntegrationRateLimitDecision> {
  try {
    const ok = await opts.rpc(opts.bucket, opts.key, opts.limit, opts.windowSec);
    if (!ok) return { allowed: false, reason: "exceeded" };
    return { allowed: true };
  } catch {
    return { allowed: false, reason: "unavailable" };
  }
}

// In-process concurrency guard: prevents the same tenant from firing the same
// connector action in parallel within one Worker instance. Postgres rate_limits
// handles cross-instance/window enforcement.
const inflight = new Set<string>();
export async function withGuards<T>(opts: {
  bucket: string;
  key: string;
  limit: number;
  windowSec: number;
  run: () => Promise<T>;
}): Promise<T> {
  const lockKey = `${opts.bucket}:${opts.key}`;
  if (inflight.has(lockKey)) {
    throw new Response("Another request is already in progress for this connector", {
      status: 429,
    });
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const decision = await evaluateIntegrationRateLimit({
    bucket: opts.bucket,
    key: opts.key,
    limit: opts.limit,
    windowSec: opts.windowSec,
    rpc: async (bucket, key, limit, windowSeconds) => {
      const { data: ok, error } = await supabaseAdmin.rpc("check_rate_limit", {
        _bucket: bucket,
        _key: key,
        _limit: limit,
        _window_seconds: windowSeconds,
      });
      if (error) {
        console.warn("[integrations] rate-limit rpc failed", error.message);
        throw error;
      }
      return ok !== false;
    },
  });
  if (!decision.allowed) {
    if (decision.reason === "unavailable") {
      throw new Response("Rate limit check unavailable. Please try again shortly.", {
        status: 429,
      });
    }
    throw new Response("Rate limit exceeded. Please wait before retrying.", { status: 429 });
  }
  inflight.add(lockKey);
  try {
    return await opts.run();
  } finally {
    inflight.delete(lockKey);
  }
}

export const testIntegrationWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async () => {
    throw new Response("Webhook testing is disabled pending governed delivery controls.", {
      status: 410,
      headers: { "Cache-Control": "no-store" },
    });
  });

export const triggerIntegrationSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) =>
    z.object({ kind: z.enum(["calendar", "feed"]), id: z.string().uuid() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const companyId = await getAdminCompanyId(supabase, userId);
    if (!companyId) throw new Response("Forbidden: tenant admin only", { status: 403 });
    return withGuards({
      bucket: `integration.sync.${data.kind}`,
      key: `${companyId}:${data.id}`,
      limit: 3,
      windowSec: 60,
      run: async () => {
        const table =
          data.kind === "calendar" ? "staff_calendar_connections" : "external_calendar_feeds";
        const { error } = await supabase
          .from(table)
          .update(
            data.kind === "calendar"
              ? { sync_status: "queued", last_sync_error: null }
              : { sync_status: "queued" },
          )
          .eq("id", data.id)
          .eq("company_id", companyId);
        if (error) throw new Response(error.message, { status: 400 });
        await audit(supabase, userId, `integration.${data.kind}.sync.requested`, companyId, {
          id: data.id,
        });
        return { ok: true, queued: true };
      },
    });
  });
