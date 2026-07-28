import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

async function getOwnedCompanyId(supabase: any, userId: string): Promise<string | null> {
  const { data } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  return data?.id ?? null;
}

/** Tenant admin = owner OR has 'integrations.manage' permission for the tenant. */
async function getAdminCompanyId(supabase: any, userId: string): Promise<string | null> {
  const owned = await getOwnedCompanyId(supabase, userId);
  if (owned) return owned;
  const { data: mem } = await supabase
    .from("company_members")
    .select("company_id,role")
    .eq("user_id", userId);
  for (const m of mem ?? []) {
    if (["admin", "owner"].includes((m.role ?? "").toLowerCase())) return m.company_id;
    const { data: ok } = await supabase.rpc("has_permission", {
      _user_id: userId,
      _permission: "integrations.manage",
      _company_id: m.company_id,
    });
    if (ok) return m.company_id;
  }
  return null;
}

/** Any membership (staff included) — view-only. */
async function getViewerCompanyId(supabase: any, userId: string): Promise<string | null> {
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
  supabase: any,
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
  .middleware([requireSupabaseAuth])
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
        .select("id,label,kind,url,sync_status,last_sync_at,last_sync_error,last_sync_event_count")
        .eq("company_id", companyId)
        .order("last_sync_at", { ascending: false, nullsFirst: false }),
      supabase
        .from("outbound_webhooks")
        .select(
          "id,name,url,enabled,kind,events,webhook_deliveries(status_code,delivered_at,error,created_at,attempts)",
        )
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(20),
      supabase
        .from("company_secrets")
        .select(
          "resend_api_key,twilio_account_sid,twilio_from_number,ultramsg_instance_id,stripe_secret_key,stripe_webhook_secret,updated_at",
        )
        .eq("company_id", companyId)
        .maybeSingle(),
    ]);

    const mask = (v: string | null | undefined) => (v ? `••••${v.slice(-4)}` : null);

    return {
      companyId,
      canManage,
      calendars: cal.data ?? [],
      feeds: feeds.data ?? [],
      webhooks: (hooks.data ?? []).map((h: any) => {
        const latest = (h.webhook_deliveries ?? []).sort(
          (a: any, b: any) => +new Date(b.created_at) - +new Date(a.created_at),
        )[0];
        return {
          id: h.id,
          name: h.name,
          url: h.url,
          enabled: h.enabled,
          kind: h.kind,
          events: h.events,
          last_delivery: latest ?? null,
        };
      }),
      secrets: secrets.data
        ? {
            resend_api_key: mask(secrets.data.resend_api_key),
            twilio_account_sid: mask(secrets.data.twilio_account_sid),
            twilio_from_number: secrets.data.twilio_from_number,
            ultramsg_instance_id: secrets.data.ultramsg_instance_id,
            stripe_secret_key: mask(secrets.data.stripe_secret_key),
            stripe_webhook_secret: mask(secrets.data.stripe_webhook_secret),
            updated_at: secrets.data.updated_at,
          }
        : null,
    };
  });

const SecretsSchema = z.object({
  resend_api_key: z.string().optional().nullable(),
  twilio_account_sid: z.string().optional().nullable(),
  twilio_auth_token: z.string().optional().nullable(),
  twilio_from_number: z.string().optional().nullable(),
  ultramsg_instance_id: z.string().optional().nullable(),
  ultramsg_token: z.string().optional().nullable(),
  stripe_secret_key: z.string().optional().nullable(),
  stripe_webhook_secret: z.string().optional().nullable(),
});

export const saveCompanySecrets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
  .middleware([requireSupabaseAuth])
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

// In-process concurrency guard: prevents the same tenant from firing the same
// connector action in parallel within one Worker instance. Postgres rate_limits
// handles cross-instance/window enforcement.
const inflight = new Set<string>();
async function withGuards<T>(opts: {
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
  const { data: ok, error } = await supabaseAdmin.rpc("check_rate_limit", {
    _bucket: opts.bucket,
    _key: opts.key,
    _limit: opts.limit,
    _window_seconds: opts.windowSec,
  });
  if (error) console.warn("[integrations] rate-limit rpc failed", error.message);
  if (ok === false) {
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
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const companyId = await getAdminCompanyId(supabase, userId);
    if (!companyId) throw new Response("Forbidden: tenant admin only", { status: 403 });
    return withGuards({
      bucket: "integration.webhook.test",
      key: `${companyId}:${data.id}`,
      limit: 5,
      windowSec: 60,
      run: async () => {
        const { data: hook, error } = await supabase
          .from("outbound_webhooks")
          .select("*")
          .eq("id", data.id)
          .eq("company_id", companyId)
          .maybeSingle();
        if (error || !hook) throw new Response("Webhook not found", { status: 404 });
        const { deliverWebhook } = await import(/* @vite-ignore */ "./webhooks.server");
        const result = await deliverWebhook({
          webhook: {
            id: hook.id,
            url: hook.url,
            secret: hook.secret,
            headers: (hook.headers as Record<string, string>) ?? {},
            kind: (hook.kind as never) ?? "generic",
            events: ["*", ...(hook.events as string[])],
          },
          event: "test.ping",
          payload: { hello: "world", at: new Date().toISOString() },
        });
        await audit(supabase, userId, "integration.webhook.tested", companyId, {
          webhook_id: hook.id,
          name: hook.name,
          status_code: (result as any)?.status_code ?? null,
          error: (result as any)?.error ?? null,
        });
        return result;
      },
    });
  });

export const triggerIntegrationSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
          .update({ sync_status: "queued", last_sync_error: null })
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
