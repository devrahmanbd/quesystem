import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

async function assertSuperAdmin(ctx: { supabase: SupabaseClient<Database>; userId: string }) {
  const { data, error } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "super_admin",
  });
  if (error) throw error;
  if (!data) throw new Error("Forbidden");
}

const SSO_KEYS = [
  {
    key: "SAML_METADATA_URL",
    description: "Identity provider SAML metadata URL",
    is_secret: false,
  },
  {
    key: "SAML_DOMAINS",
    description: "Comma-separated email domains routed to SAML (e.g. acme.com,acme.io)",
    is_secret: false,
  },
  {
    key: "SAML_ENTITY_ID",
    description: "Service provider Entity ID (informational, set in Cloud)",
    is_secret: false,
  },
  {
    key: "SAML_ACS_URL",
    description: "Service provider ACS URL (informational, set in Cloud)",
    is_secret: false,
  },
  {
    key: "SCIM_BEARER_TOKEN",
    description: "Bearer token IdP uses to authenticate to /api/public/scim/v2",
    is_secret: true,
  },
  {
    key: "SCIM_DEFAULT_ROLE",
    description: "Role granted to SCIM-provisioned users (owner|staff|customer)",
    is_secret: false,
  },
];

export const getSsoConfig = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const keys = SSO_KEYS.map((k) => k.key);
    const { data, error } = await supabaseAdmin
      .from("platform_settings")
      .select("key,value,is_secret")
      .in("key", keys);
    if (error) throw error;
    const map = new Map((data ?? []).map((r) => [r.key, r]));
    return SSO_KEYS.map((meta) => {
      const row = map.get(meta.key);
      return {
        ...meta,
        value: row?.is_secret && row?.value ? "••••••••" : (row?.value ?? ""),
        has_value: Boolean(row?.value),
      };
    });
  });

export const setSsoConfig = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: { key: string; value: string }) => input)
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
    const meta = SSO_KEYS.find((k) => k.key === data.key);
    if (!meta) throw new Error("Unknown SSO key");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("platform_settings").upsert(
      {
        key: data.key,
        value: data.value,
        is_secret: meta.is_secret,
        category: "sso",
        description: meta.description,
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" },
    );
    if (error) throw error;
    return { ok: true };
  });

export const generateScimToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const token =
      "scim_" +
      Array.from(bytes)
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("platform_settings").upsert(
      {
        key: "SCIM_BEARER_TOKEN",
        value: token,
        is_secret: true,
        category: "sso",
        description: "Bearer token IdP uses to authenticate to /api/public/scim/v2",
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" },
    );
    if (error) throw error;
    return { token };
  });
