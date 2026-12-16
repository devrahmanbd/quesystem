-- 20261212090000 — notification router: per-company provider secrets for
-- Meta WhatsApp / Telegram / Discord (2026-12-12).
--
-- Why a new table instead of company_secrets columns: company_secrets RLS
-- lets any company member (staff included) read the row, which is how the
-- presence-only status endpoint works. New provider TOKENS must never be
-- member-readable. This table is service-role only: RLS enabled, NO
-- anon/authenticated policies, privileges revoked outright — a staff (or
-- owner) JWT cannot read token values through PostgREST at all. Status
-- reporting stays presence-only booleans computed server-side.
--
-- Token columns additionally follow the existing encrypted_* pattern
-- (AES-256-GCM via secret-encryption.server.ts): even a service-role read
-- yields ciphertext. Non-secret config (phone_number_id, chat_id,
-- channel_id, template name/language) is plain — it identifies a
-- destination, it does not authenticate — but it lives in the same
-- service-role-only table, so it is not member-readable either.
--
-- Additive only. NOT applied to production by this change; application is
-- part of the separate deploy call. Until applied, the dispatch code
-- treats a missing table as "provider not configured" (suppressed,
-- fail-closed), and every channel is off by default regardless
-- (NOTIFY_*_PROVIDER_ENABLED platform keys).

CREATE TABLE public.company_notification_provider_secrets (
  company_id uuid PRIMARY KEY REFERENCES public.companies (id) ON DELETE CASCADE,
  -- Meta WhatsApp Cloud API
  encrypted_meta_whatsapp_access_token text,
  meta_whatsapp_phone_number_id text,
  meta_whatsapp_template_name text,
  meta_whatsapp_template_language text,
  -- Telegram business/owner alerts (official Bot API)
  encrypted_telegram_bot_token text,
  telegram_chat_id text,
  -- Discord business/owner alerts (official bot API)
  encrypted_discord_bot_token text,
  discord_channel_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.company_notification_provider_secrets ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.company_notification_provider_secrets FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.company_notification_provider_secrets TO service_role;

NOTIFY pgrst, 'reload schema';
