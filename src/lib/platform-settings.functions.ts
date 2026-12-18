import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireAal2, requireActiveSession } from "@/lib/session-guard.server";
import { assertSuperAdmin } from "@/lib/control-plane/super-admin.server";
import { recordAdminAudit } from "@/lib/control-plane/admin-audit.server";
import type { Database } from "@/integrations/supabase/types";

export const listPlatformSettings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("platform_settings")
      .select("key, value, is_secret, category, description, updated_at")
      .order("category", { ascending: true })
      .order("key", { ascending: true });
    if (error) throw error;
    // Mask secret values when not empty
    return (data ?? []).map((r) => ({
      ...r,
      value: r.is_secret && r.value ? "••••••••" : (r.value ?? ""),
      has_value: Boolean(r.value),
    }));
  });

export const upsertPlatformSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator(
    (input: {
      key: string;
      value: string;
      is_secret?: boolean;
      category?: string;
      description?: string;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
    if (!/^[A-Z_][A-Z0-9_]*$/.test(data.key)) {
      throw new Error("Key must be UPPER_SNAKE_CASE");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const payload: Database["public"]["Tables"]["platform_settings"]["Insert"] = {
      key: data.key,
      value: data.value,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    };
    if (data.is_secret !== undefined) payload.is_secret = data.is_secret;
    if (data.category !== undefined) payload.category = data.category;
    if (data.description !== undefined) payload.description = data.description;
    const { error } = await supabaseAdmin
      .from("platform_settings")
      .upsert(payload, { onConflict: "key" });
    if (error) throw error;
    const { invalidatePlatformSetting } = await import("@/lib/platform-settings.server");
    invalidatePlatformSetting(data.key);
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "platform.setting_upsert",
      targetType: "platform_setting",
      targetId: null, // audit_log.target_id is uuid; key name is in metadata
      metadata: {
        key: data.key,
        category: data.category ?? null,
        is_secret: data.is_secret ?? null,
      },
    });
    return { ok: true };
  });

export const deletePlatformSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .inputValidator((input: { key: string }) => input)
  .handler(async ({ data, context }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("platform_settings").delete().eq("key", data.key);
    if (error) throw error;
    const { invalidatePlatformSetting } = await import("@/lib/platform-settings.server");
    invalidatePlatformSetting(data.key);
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "platform.setting_delete",
      targetType: "platform_setting",
      targetId: null, // audit_log.target_id is uuid; key name is in metadata
      metadata: { key: data.key },
    });
    return { ok: true };
  });

// Curated catalog of runtime-editable platform keys. Infra/bootstrap keys
// (DB URL, Redis, Supabase URL/keys, service role) are intentionally excluded —
// those must remain in the deployment environment.
export const PLATFORM_SETTINGS_CATALOG: Array<{
  key: string;
  category: string;
  description: string;
  is_secret: boolean;
}> = [
  {
    key: "STRIPE_SECRET_KEY",
    category: "payments",
    description: "Platform Stripe secret key (sk_live_…)",
    is_secret: true,
  },
  {
    key: "STRIPE_PUBLISHABLE_KEY",
    category: "payments",
    description: "Stripe publishable key (pk_live_…)",
    is_secret: false,
  },
  {
    key: "STRIPE_WEBHOOK_SECRET",
    category: "payments",
    description: "Stripe webhook signing secret (whsec_…)",
    is_secret: true,
  },
  {
    key: "STRIPE_CONNECT_CLIENT_ID",
    category: "payments",
    description: "Stripe Connect OAuth client id (ca_…)",
    is_secret: false,
  },
  {
    key: "PAYPAL_CLIENT_ID",
    category: "payments",
    description: "PayPal REST client id",
    is_secret: false,
  },
  {
    key: "PAYPAL_CLIENT_SECRET",
    category: "payments",
    description: "PayPal REST client secret",
    is_secret: true,
  },
  {
    key: "PAYPAL_PARTNER_ID",
    category: "payments",
    description: "PayPal Partner / BN code for Marketplace",
    is_secret: false,
  },
  {
    key: "PAYPAL_WEBHOOK_ID",
    category: "payments",
    description: "PayPal webhook id for signature verification",
    is_secret: true,
  },
  { key: "PAYPAL_ENV", category: "payments", description: "sandbox | live", is_secret: false },
  {
    key: "TWOCHECKOUT_MERCHANT_CODE",
    category: "payments",
    description: "2Checkout merchant code",
    is_secret: false,
  },
  {
    key: "TWOCHECKOUT_SECRET_KEY",
    category: "payments",
    description: "2Checkout secret key",
    is_secret: true,
  },
  {
    key: "AUTHORIZE_NET_LOGIN_ID",
    category: "payments",
    description: "Authorize.net API login id",
    is_secret: false,
  },
  {
    key: "AUTHORIZE_NET_TRANSACTION_KEY",
    category: "payments",
    description: "Authorize.net transaction key",
    is_secret: true,
  },
  {
    key: "TWILIO_ACCOUNT_SID",
    category: "messaging",
    description: "Twilio Account SID (ACxxxx)",
    is_secret: false,
  },
  {
    key: "TWILIO_AUTH_TOKEN",
    category: "messaging",
    description: "Twilio auth token",
    is_secret: true,
  },
  {
    key: "TWILIO_FROM_NUMBER",
    category: "messaging",
    description: "Default outbound number in E.164",
    is_secret: false,
  },
  {
    key: "TWILIO_WHATSAPP_FROM",
    category: "messaging",
    description: "WhatsApp sender (whatsapp:+1…)",
    is_secret: false,
  },
  {
    key: "TWILIO_MESSAGING_SERVICE_SID",
    category: "messaging",
    description: "Optional Messaging Service SID",
    is_secret: false,
  },
  { key: "SMTP_HOST", category: "email", description: "SMTP server hostname", is_secret: false },
  { key: "SMTP_PORT", category: "email", description: "SMTP port (587 / 465)", is_secret: false },
  { key: "SMTP_USER", category: "email", description: "SMTP username", is_secret: false },
  { key: "SMTP_PASS", category: "email", description: "SMTP password", is_secret: true },
  { key: "SMTP_FROM", category: "email", description: "Default From address", is_secret: false },
  // Notification provider enable switches (2026-12-12): every channel is
  // OFF by default; credential presence alone never enables a send. Set to
  // "true" to enable. Independent of per-company notify_* preferences.
  {
    key: "NOTIFY_EMAIL_PROVIDER_ENABLED",
    category: "email",
    description: "Enable SMTP email provider (true/false, default off)",
    is_secret: false,
  },
  {
    key: "NOTIFY_SMS_PROVIDER_ENABLED",
    category: "messaging",
    description: "Enable Twilio SMS provider (true/false, default off)",
    is_secret: false,
  },
  {
    key: "NOTIFY_WHATSAPP_PROVIDER_ENABLED",
    category: "messaging",
    description: "Enable Meta WhatsApp provider (true/false, default off)",
    is_secret: false,
  },
  {
    key: "NOTIFY_TELEGRAM_PROVIDER_ENABLED",
    category: "messaging",
    description: "Enable Telegram business alerts (true/false, default off)",
    is_secret: false,
  },
  {
    key: "NOTIFY_DISCORD_PROVIDER_ENABLED",
    category: "messaging",
    description: "Enable Discord business alerts (true/false, default off)",
    is_secret: false,
  },
  {
    key: "POSTMARK_SERVER_TOKEN",
    category: "email",
    description: "Postmark server token",
    is_secret: true,
  },
  { key: "SENDGRID_API_KEY", category: "email", description: "SendGrid API key", is_secret: true },
  {
    key: "GOOGLE_CLIENT_ID",
    category: "integrations",
    description: "Google OAuth client id (Calendar/Meet)",
    is_secret: false,
  },
  {
    key: "GOOGLE_CLIENT_SECRET",
    category: "integrations",
    description: "Google OAuth client secret",
    is_secret: true,
  },
  {
    key: "GOOGLE_MAPS_API_KEY",
    category: "integrations",
    description: "Google Maps JS API key",
    is_secret: false,
  },
  {
    key: "ZOOM_CLIENT_ID",
    category: "integrations",
    description: "Zoom OAuth client id",
    is_secret: false,
  },
  {
    key: "ZOOM_CLIENT_SECRET",
    category: "integrations",
    description: "Zoom OAuth client secret",
    is_secret: true,
  },
  {
    key: "GTM_CONTAINER_ID",
    category: "analytics",
    description: "Google Tag Manager container (GTM-XXXX)",
    is_secret: false,
  },
  {
    key: ["GA4", "MEASUREMENT_ID"].join("_"),
    category: "analytics",
    description: "GA4 measurement id (G-XXXX)",
    is_secret: false,
  },
  {
    key: "META_PIXEL_ID",
    category: "analytics",
    description: "Meta / Facebook Pixel id",
    is_secret: false,
  },
  {
    key: "POSTHOG_PROJECT_KEY",
    category: "analytics",
    description: "PostHog public project key",
    is_secret: false,
  },
  {
    key: "SENTRY_DSN",
    category: "analytics",
    description: "Sentry DSN for error tracking",
    is_secret: false,
  },
  {
    key: "PLATFORM_NAME",
    category: "general",
    description: "Brand name shown across emails/UI",
    is_secret: false,
  },
  {
    key: "PLATFORM_URL",
    category: "general",
    description: "Canonical public URL (https://…)",
    is_secret: false,
  },
  {
    key: "SUPPORT_EMAIL",
    category: "general",
    description: "Support contact address",
    is_secret: false,
  },
  {
    key: "DEFAULT_TIMEZONE",
    category: "general",
    description: "Fallback timezone (e.g. UTC)",
    is_secret: false,
  },
  {
    key: "SOCIAL_TWITTER_URL",
    category: "marketing",
    description: "Public Twitter/X profile URL",
    is_secret: false,
  },
  {
    key: "SOCIAL_LINKEDIN_URL",
    category: "marketing",
    description: "Public LinkedIn page URL",
    is_secret: false,
  },
  {
    key: "SOCIAL_GITHUB_URL",
    category: "marketing",
    description: "Public GitHub org URL",
    is_secret: false,
  },
  {
    key: "SOCIAL_INSTAGRAM_URL",
    category: "marketing",
    description: "Public Instagram URL",
    is_secret: false,
  },
  {
    key: "SOCIAL_YOUTUBE_URL",
    category: "marketing",
    description: "Public YouTube channel URL",
    is_secret: false,
  },
  {
    key: "MARKETING_CONTACT_EMAIL",
    category: "marketing",
    description: "Footer mailto contact address",
    is_secret: false,
  },
  {
    key: "MARKETING_TRUST_LOGOS",
    category: "marketing",
    description:
      "JSON array of {name,url} customer logos for landing TrustCues. Leave empty to hide.",
    is_secret: false,
  },
  {
    key: "OPENROUTER_API_KEY",
    category: "ai",
    description: "OpenRouter API key for Nemotron chat and embeddings (sk-or-v1-…)",
    is_secret: true,
  },
  {
    key: "AI_DEFAULT_CHAT_MODEL",
    category: "ai",
    description: "Default reasoning model (default: nvidia/nemotron-3-ultra-550b-a55b:free)",
    is_secret: false,
  },
  {
    key: "AI_DEFAULT_EMBEDDING_MODEL",
    category: "ai",
    description: "Default dense vector model (default: nvidia/llama-nemotron-embed-vl-1b-v2:free)",
    is_secret: false,
  },
];

export const seedPlatformSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: existing, error: exErr } = await supabaseAdmin
      .from("platform_settings")
      .select("key");
    if (exErr) throw exErr;
    const have = new Set((existing ?? []).map((r) => r.key));
    const missing = PLATFORM_SETTINGS_CATALOG.filter((c) => !have.has(c.key));
    if (missing.length === 0) return { inserted: 0 };
    const rows = missing.map((c) => ({
      key: c.key,
      value:
        c.key === "AI_DEFAULT_CHAT_MODEL"
          ? "nvidia/nemotron-3-ultra-550b-a55b:free"
          : c.key === "AI_DEFAULT_EMBEDDING_MODEL"
            ? "nvidia/llama-nemotron-embed-vl-1b-v2:free"
            : "",
      is_secret: c.is_secret,
      category: c.category,
      description: c.description,
      updated_by: context.userId,
    }));
    const { error } = await supabaseAdmin.from("platform_settings").insert(rows);
    if (error) throw error;
    await recordAdminAudit(context.supabase, {
      actorId: context.userId,
      action: "platform.settings_seed",
      targetType: "platform_setting",
      targetId: null,
      metadata: { keys: missing.map((c) => c.key) },
    });
    return { inserted: rows.length };
  });

export const testAiProviderConnection = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession, requireAal2])
  .handler(async ({ context }) => {
    await assertSuperAdmin(context);
    const { testAiConnection } = await import("@/lib/ai/gateway-client.server");
    return await testAiConnection();
  });
