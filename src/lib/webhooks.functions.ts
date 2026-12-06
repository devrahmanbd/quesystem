import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCompanyAccess, ForbiddenError } from "./company-access";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/** Loads a webhook's owning company and verifies the caller belongs to it. */
async function assertWebhookAccess(
  supabase: SupabaseClient<Database>,
  userId: string,
  webhookId: string,
) {
  const { data: row } = await supabase
    .from("outbound_webhooks")
    .select("company_id")
    .eq("id", webhookId)
    .maybeSingle();
  if (!row) throw new ForbiddenError("Webhook not found.");
  await requireCompanyAccess(supabase, userId, row.company_id as string);
}

/** Prevents re-parenting an existing webhook into another tenant via update. */
async function assertWebhookInCompany(
  supabase: SupabaseClient<Database>,
  webhookId: string,
  companyId: string,
) {
  const { data: row } = await supabase
    .from("outbound_webhooks")
    .select("company_id")
    .eq("id", webhookId)
    .maybeSingle();
  if (!row || row.company_id !== companyId) throw new ForbiddenError("Webhook not found.");
}

const KINDS = ["generic", "zapier", "make", "n8n", "hubspot", "salesforce", "slack"] as const;

export const listWebhooks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => d)
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    const { data: rows, error } = await context.supabase
      .from("outbound_webhooks")
      .select("*")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return rows ?? [];
  });

export const upsertWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator(
    (d: {
      id?: string;
      companyId: string;
      name: string;
      url: string;
      events: string[];
      secret?: string | null;
      headers?: Record<string, string> | null;
      kind: (typeof KINDS)[number];
      enabled: boolean;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    await requireCompanyAccess(context.supabase, context.userId, data.companyId);
    if (data.id) await assertWebhookInCompany(context.supabase, data.id, data.companyId);
    const payload = {
      company_id: data.companyId,
      name: data.name,
      url: data.url,
      events: data.events,
      secret: data.secret ?? null,
      headers: (data.headers ?? {}) as never,
      kind: data.kind,
      enabled: data.enabled,
    };
    if (data.id) {
      const { error } = await context.supabase
        .from("outbound_webhooks")
        .update(payload)
        .eq("id", data.id);
      if (error) throw error;
      return { id: data.id };
    }
    const { data: row, error } = await context.supabase
      .from("outbound_webhooks")
      .insert(payload)
      .select("id")
      .single();
    if (error) throw error;
    return { id: row.id };
  });

export const deleteWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await assertWebhookAccess(context.supabase, context.userId, data.id);
    const { error } = await context.supabase.from("outbound_webhooks").delete().eq("id", data.id);
    if (error) throw error;
    return { ok: true };
  });

export const testWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    await assertWebhookAccess(context.supabase, context.userId, data.id);
    const { data: hook, error } = await context.supabase
      .from("outbound_webhooks")
      .select("*")
      .eq("id", data.id)
      .single();
    if (error || !hook) throw error ?? new Error("Not found");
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
    return result;
  });

export const listDeliveries = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { webhookId: string }) => d)
  .handler(async ({ data, context }) => {
    await assertWebhookAccess(context.supabase, context.userId, data.webhookId);
    const { data: rows, error } = await context.supabase
      .from("webhook_deliveries")
      .select("*")
      .eq("webhook_id", data.webhookId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return rows ?? [];
  });
