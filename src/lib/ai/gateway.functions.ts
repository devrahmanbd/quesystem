/**
 * AI gateway server functions: /root console administration (LiteLLM
 * model deployments + per-company credit grants) and tenant AI settings
 * (bring-your-own provider keys + model choice).
 *
 * Security boundaries:
 * - Console fns require the common super-admin boundary (auth +
 *   active session + AAL2 + role + allowlist; control-plane/super-admin.server).
 * - Tenant fns resolve the viewer's company from membership; writes
 *   require a company admin (owner, admin/owner member, or the
 *   integrations.manage permission — same pattern as
 *   integrations.functions.ts).
 * - Provider keys supplied by an operator or tenant are passed straight
 *   to the LiteLLM gateway and are NEVER stored in QUE. The only key
 *   material QUE stores is the per-company gateway virtual key, AES-256-GCM
 *   encrypted in company_ai_settings.
 * - The gateway master key lives in LITELLM_MASTER_KEY (deployment env
 *   only) and is never exposed to any client.
 */

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import {
  addGatewayModel,
  deleteGatewayModel,
  deleteVirtualKey,
  generateVirtualKey,
  getGatewayLiveliness,
  getVirtualKeyInfo,
  listGatewayModels,
  updateVirtualKeyBudget,
} from "@/lib/ai/gateway-admin.server";
import { decryptSecret, encryptSecret } from "@/lib/secret-encryption.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

/**
 * company_ai_settings is absent from the generated Database type
 * (stale types.ts): the selected columns, as the console reads them.
 */
interface CompanyAiSettingsRow {
  company_id: string;
  gateway_key_prefix: string | null;
  gateway_key_encrypted: string | null;
  chat_model: string | null;
  embedding_model: string | null;
  byo_provider: string | null;
  byo_base_url: string | null;
  credit_budget: number | null;
}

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
  const owned = await getOwnedCompanyId(supabase, userId);
  if (owned) return owned;
  const { data: mem } = await supabase
    .from("company_members")
    .select("company_id")
    .eq("user_id", userId)
    .limit(1);
  return mem?.[0]?.company_id ?? null;
}

const BYO_PROVIDERS = ["openrouter", "openai", "anthropic", "custom"] as const;
type ByoProvider = (typeof BYO_PROVIDERS)[number];

const CUSTOM_LLM_PROVIDER: Record<ByoProvider, string> = {
  openrouter: "openrouter",
  openai: "openai",
  anthropic: "anthropic",
  custom: "openai",
};

function byoDeploymentName(companyId: string, provider: string): string {
  return `byo-${companyId}-${provider}`;
}

function keyPrefix(key: string): string {
  return key.length > 12 ? `${key.slice(0, 7)}…${key.slice(-4)}` : "sk-…";
}

// ---------------------------------------------------------------------------
// Console: gateway state, models, grants
// ---------------------------------------------------------------------------

export const getGatewayConsoleState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getPlatformSetting } = await import("@/lib/platform-settings.server");
    const { DEFAULT_CHAT_MODEL, DEFAULT_EMBEDDING_MODEL } =
      await import("@/lib/ai/openrouter-client.server");

    const gatewayConfigured = Boolean((process.env.AI_GATEWAY_URL ?? "").trim());
    const [companiesRes, settingsRes] = await Promise.all([
      supabaseAdmin.from("companies").select("id, name").order("name"),
      supabaseAdmin
        .from("company_ai_settings" as never)
        .select(
          "company_id, gateway_key_prefix, gateway_key_encrypted, chat_model, embedding_model, byo_provider, byo_base_url, credit_budget",
        ),
    ]);
    if (companiesRes.error) throw companiesRes.error;
    if (settingsRes.error) throw settingsRes.error;

    const settingsRows = (settingsRes.data ?? []) as unknown as CompanyAiSettingsRow[];
    const settingsByCompany = new Map<string, CompanyAiSettingsRow>(
      settingsRows.map((r) => [r.company_id, r]),
    );
    const [platformChat, platformEmbedding] = await Promise.all([
      getPlatformSetting("AI_DEFAULT_CHAT_MODEL"),
      getPlatformSetting("AI_DEFAULT_EMBEDDING_MODEL"),
    ]);

    let live = false;
    let models: Array<{
      id: string;
      name: string;
      providerModel: string;
      apiBase: string | null;
    }> = [];
    if (gatewayConfigured) {
      live = await getGatewayLiveliness();
      if (live) {
        try {
          models = await listGatewayModels();
        } catch {
          models = [];
        }
      }
    }

    // Spend is best-effort per key: one unreadable key must not fail the list.
    const grants = await Promise.all(
      (companiesRes.data ?? []).map(async (company) => {
        const row = settingsByCompany.get(company.id);
        let spend: number | null = null;
        if (row?.gateway_key_encrypted) {
          try {
            const key = decryptSecret(row.gateway_key_encrypted);
            if (key) spend = (await getVirtualKeyInfo(key)).spend;
          } catch {
            spend = null;
          }
        }
        return {
          companyId: company.id as string,
          companyName: (company.name as string | null) ?? null,
          keyPrefix: (row?.gateway_key_prefix as string | null) ?? null,
          creditBudget: (row?.credit_budget as number | null) ?? null,
          spend,
          chatModel: (row?.chat_model as string | null) ?? null,
          embeddingModel: (row?.embedding_model as string | null) ?? null,
          byoProvider: (row?.byo_provider as string | null) ?? null,
        };
      }),
    );

    return {
      gatewayConfigured,
      live,
      models,
      grants,
      platformChatModel: platformChat?.trim() || DEFAULT_CHAT_MODEL,
      platformEmbeddingModel: platformEmbedding?.trim() || DEFAULT_EMBEDDING_MODEL,
    };
  });

const addModelSchema = z.object({
  modelName: z
    .string()
    .min(1)
    .max(128)
    .regex(
      /^[A-Za-z0-9][A-Za-z0-9._/-]*$/,
      "Model name must start alphanumeric and contain only letters, digits, ., _, -, /",
    ),
  providerModel: z.string().min(1).max(256),
  apiKey: z.string().min(1).max(512),
  apiBase: z.string().url().max(512).optional().nullable(),
  customProvider: z.string().min(1).max(64).optional().nullable(),
});

export const addGatewayModelFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => addModelSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const result = await addGatewayModel({
      modelName: data.modelName,
      providerModel: data.providerModel,
      apiKey: data.apiKey,
      apiBase: data.apiBase ?? undefined,
      customProvider: data.customProvider ?? undefined,
    });
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "gateway.model_add",
      targetType: "gateway_model",
      targetId: null, // gateway model ids are not uuids; see metadata
      metadata: { model_id: result.id, model_name: data.modelName },
    });
    return { id: result.id, modelName: data.modelName };
  });

export const deleteGatewayModelFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => z.object({ modelId: z.string().min(1).max(256) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    await deleteGatewayModel(data.modelId);
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "gateway.model_delete",
      targetType: "gateway_model",
      targetId: null,
      metadata: { model_id: data.modelId },
    });
    return { deleted: data.modelId };
  });

const grantSchema = z.object({
  companyId: z.string().uuid(),
  budgetUsd: z.number().positive().max(10_000),
});

export const grantCompanyCreditFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => grantSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rowData, error } = await supabaseAdmin
      .from("company_ai_settings" as never)
      .select("gateway_key_encrypted")
      .eq("company_id", data.companyId)
      .maybeSingle();
    const row = rowData as unknown as CompanyAiSettingsRow | null;
    if (error) throw error;

    let previousKeyOrphaned = false;
    if (row?.gateway_key_encrypted) {
      let existingKey: string | null = null;
      try {
        existingKey = decryptSecret(row.gateway_key_encrypted);
      } catch {
        existingKey = null;
      }
      if (existingKey) {
        await updateVirtualKeyBudget(existingKey, data.budgetUsd);
        const { error: upErr } = await supabaseAdmin
          .from("company_ai_settings" as never)
          .update({ credit_budget: data.budgetUsd } as never)
          .eq("company_id", data.companyId);
        if (upErr) throw upErr;
        await recordAdminAudit(context.supabase, {
          actorId: context.userId,
          action: "gateway.credit_grant",
          targetType: "company",
          targetId: data.companyId,
          metadata: { company_id: data.companyId, budget_usd: data.budgetUsd, rotated: false },
        });
        return {
          companyId: data.companyId,
          budgetUsd: data.budgetUsd,
          rotated: false,
          previousKeyOrphaned: false,
        };
      }
      // Stored key is undecryptable: it cannot be revoked (its value is
      // unknown), so it stays orphaned in the gateway. Replace it.
      previousKeyOrphaned = true;
    }

    const generated = await generateVirtualKey({
      maxBudget: data.budgetUsd,
      companyId: data.companyId,
      keyAlias: `que-company-${data.companyId.slice(0, 8)}`,
    });
    const { error: upsertErr } = await supabaseAdmin.from("company_ai_settings" as never).upsert(
      {
        company_id: data.companyId,
        gateway_key_encrypted: encryptSecret(generated.key),
        gateway_key_prefix: keyPrefix(generated.key),
        credit_budget: data.budgetUsd,
      } as never,
      { onConflict: "company_id" },
    );
    if (upsertErr) {
      // The key exists in the gateway but could not be stored: delete it
      // rather than leaving a live key nobody holds.
      await deleteVirtualKey(generated.key).catch(() => {});
      throw upsertErr;
    }
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "gateway.credit_grant",
      targetType: "company",
      targetId: data.companyId,
      metadata: {
        company_id: data.companyId,
        budget_usd: data.budgetUsd,
        rotated: previousKeyOrphaned,
      },
    });
    return {
      companyId: data.companyId,
      budgetUsd: data.budgetUsd,
      rotated: previousKeyOrphaned,
      previousKeyOrphaned,
      keyPrefix: keyPrefix(generated.key),
    };
  });

export const revokeCompanyKeyFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rowData, error } = await supabaseAdmin
      .from("company_ai_settings" as never)
      .select("gateway_key_encrypted")
      .eq("company_id", data.companyId)
      .maybeSingle();
    const row = rowData as unknown as CompanyAiSettingsRow | null;
    if (error) throw error;
    if (row?.gateway_key_encrypted) {
      const key = decryptSecret(row.gateway_key_encrypted);
      if (key) {
        // Fail closed: if the gateway delete fails, the row is kept, so
        // the live key is never orphaned beyond reach.
        await deleteVirtualKey(key);
      }
    }
    const { error: upErr } = await supabaseAdmin
      .from("company_ai_settings" as never)
      .update({
        gateway_key_encrypted: null,
        gateway_key_prefix: null,
        credit_budget: null,
      } as never)
      .eq("company_id", data.companyId);
    if (upErr) throw upErr;
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "gateway.key_revoke",
      targetType: "company",
      targetId: data.companyId,
      metadata: { company_id: data.companyId },
    });
    return { revoked: data.companyId };
  });

const companyModelsSchema = z.object({
  companyId: z.string().uuid(),
  chatModel: z.string().min(1).max(256).nullable(),
  embeddingModel: z.string().min(1).max(256).nullable(),
});

export const setCompanyAiModelsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((d: unknown) => companyModelsSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("company_ai_settings" as never).upsert(
      {
        company_id: data.companyId,
        chat_model: data.chatModel,
        embedding_model: data.embeddingModel,
      } as never,
      { onConflict: "company_id" },
    );
    if (error) throw error;
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "gateway.models_set",
      targetType: "company",
      targetId: data.companyId,
      metadata: {
        company_id: data.companyId,
        chat_model: data.chatModel,
        embedding_model: data.embeddingModel,
      },
    });
    return { companyId: data.companyId };
  });

// ---------------------------------------------------------------------------
// Tenant: own AI settings, BYO keys, model choice
// ---------------------------------------------------------------------------

export const getTenantAiSettingsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const companyId = await getViewerCompanyId(supabase, userId);
    if (!companyId) return { companyId: null, canManage: false };
    const canManage = (await getAdminCompanyId(supabase, userId)) === companyId;
    const { getPlatformSetting } = await import("@/lib/platform-settings.server");
    const { DEFAULT_CHAT_MODEL, DEFAULT_EMBEDDING_MODEL } =
      await import("@/lib/ai/openrouter-client.server");
    const { data: rowData, error } = await supabase
      .from("company_ai_settings" as never)
      .select(
        "gateway_key_prefix, gateway_key_encrypted, chat_model, embedding_model, byo_provider, byo_base_url, credit_budget",
      )
      .eq("company_id", companyId)
      .maybeSingle();
    const row = rowData as unknown as CompanyAiSettingsRow | null;
    if (error) throw error;
    const [platformChat, platformEmbedding] = await Promise.all([
      getPlatformSetting("AI_DEFAULT_CHAT_MODEL"),
      getPlatformSetting("AI_DEFAULT_EMBEDDING_MODEL"),
    ]);
    let spend: number | null = null;
    if (row?.gateway_key_encrypted) {
      try {
        const key = decryptSecret(row.gateway_key_encrypted);
        if (key) spend = (await getVirtualKeyInfo(key)).spend;
      } catch {
        spend = null;
      }
    }
    return {
      companyId,
      canManage,
      gatewayConfigured: Boolean((process.env.AI_GATEWAY_URL ?? "").trim()),
      chatModel: row?.chat_model?.trim() || platformChat?.trim() || DEFAULT_CHAT_MODEL,
      embeddingModel:
        row?.embedding_model?.trim() || platformEmbedding?.trim() || DEFAULT_EMBEDDING_MODEL,
      chatModelOverridden: Boolean(row?.chat_model?.trim()),
      byoProvider: (row?.byo_provider as string | null) ?? null,
      byoBaseUrl: (row?.byo_base_url as string | null) ?? null,
      keyPrefix: (row?.gateway_key_prefix as string | null) ?? null,
      creditBudget: (row?.credit_budget as number | null) ?? null,
      spend,
    };
  });

export const listTenantGatewayModelsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const companyId = await getViewerCompanyId(supabase, userId);
    if (!companyId) return { models: [] as string[] };
    if (!(process.env.AI_GATEWAY_URL ?? "").trim()) return { models: [] as string[] };
    try {
      const models = await listGatewayModels();
      // Names only: tenants choose among QUE-provided deployments; the
      // deployment details stay console-only.
      return { models: models.map((m) => m.name).filter(Boolean) };
    } catch {
      return { models: [] as string[] };
    }
  });

const byoSchema = z
  .object({
    provider: z.enum(BYO_PROVIDERS),
    apiKey: z.string().min(1).max(512),
    model: z.string().min(1).max(256),
    baseUrl: z.string().url().max(512).optional().nullable(),
  })
  .refine((v) => v.provider !== "custom" || Boolean(v.baseUrl), {
    message: "Custom providers require a base URL",
    path: ["baseUrl"],
  });

export const saveTenantByoKeyFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => byoSchema.parse(d))
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const companyId = await getAdminCompanyId(supabase, userId);
    if (!companyId) throw new Error("Forbidden");
    const deploymentName = byoDeploymentName(companyId, data.provider);
    // A company has one BYO deployment: remove any previous provider's
    // deployment first so a provider switch leaves no orphan behind.
    try {
      const existing = await listGatewayModels();
      for (const m of existing) {
        if (m.name.startsWith(`byo-${companyId}-`)) {
          await deleteGatewayModel(m.id);
        }
      }
    } catch (err) {
      throw new Error(
        `Could not reach the AI gateway to replace the bring-your-own deployment: ${(err as Error).message}`,
      );
    }
    // The tenant key goes ONLY to the gateway, as this deployment's
    // api_key. It is never written to QUE's database.
    await addGatewayModel({
      modelName: deploymentName,
      providerModel: data.model,
      apiKey: data.apiKey,
      apiBase: data.baseUrl ?? undefined,
      customProvider: CUSTOM_LLM_PROVIDER[data.provider],
    });
    const { error } = await supabase.from("company_ai_settings" as never).upsert(
      {
        company_id: companyId,
        chat_model: deploymentName,
        byo_provider: data.provider,
        byo_base_url: data.baseUrl ?? null,
      } as never,
      { onConflict: "company_id" },
    );
    if (error) throw error;
    return { deploymentName, provider: data.provider };
  });

export const removeTenantByoKeyFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const companyId = await getAdminCompanyId(supabase, userId);
    if (!companyId) throw new Error("Forbidden");
    const { data: rowData } = await supabase
      .from("company_ai_settings" as never)
      .select("byo_provider")
      .eq("company_id", companyId)
      .maybeSingle();
    const row = rowData as unknown as CompanyAiSettingsRow | null;
    if (row?.byo_provider) {
      const deploymentName = byoDeploymentName(companyId, row.byo_provider);
      try {
        const existing = await listGatewayModels();
        const match = existing.find((m) => m.name === deploymentName);
        if (match) await deleteGatewayModel(match.id);
      } catch {
        // Best-effort: the deployment may already be gone. The row is
        // still cleared so the company falls back to QUE-provided AI.
      }
    }
    const { error } = await supabase
      .from("company_ai_settings" as never)
      .update({ chat_model: null, byo_provider: null, byo_base_url: null } as never)
      .eq("company_id", companyId);
    if (error) throw error;
    return { removed: companyId };
  });

export const setTenantChatModelFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ chatModel: z.string().min(1).max(256).nullable() }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const { supabase, userId } = context;
    const companyId = await getAdminCompanyId(supabase, userId);
    if (!companyId) throw new Error("Forbidden");
    const { data: rowData } = await supabase
      .from("company_ai_settings" as never)
      .select("byo_provider")
      .eq("company_id", companyId)
      .maybeSingle();
    const row = rowData as unknown as CompanyAiSettingsRow | null;
    if (row?.byo_provider) {
      throw new Error(
        "Remove your bring-your-own key first: while BYO is active the chat model is your BYO deployment.",
      );
    }
    const { error } = await supabase
      .from("company_ai_settings" as never)
      .upsert({ company_id: companyId, chat_model: data.chatModel } as never, {
        onConflict: "company_id",
      });
    if (error) throw error;
    return { companyId };
  });
