/**
 * Communications channel status — presence-only, never credentials.
 *
 * Contract 1.1.0 (2026-12-12 notification router). Email configured-ness
 * reflects platform SMTP (the only email transport; Resend removed), and
 * WhatsApp/Telegram/Discord presence comes from the service-role-only
 * provider-secrets table, read server-side after the manager check and
 * reduced to booleans. Contract 1.0.0 (2026-11-22 workspace redesign).
 * shell must show connection state truthfully. This endpoint returns
 * booleans only: whether a sender credential is present for the channel —
 * never a value, a mask, a length, or a partial key. Presence reads
 * `company_secrets` (members may read it under RLS) and checks both the
 * plaintext and encrypted columns, because either may hold the credential.
 *
 * Also returns the recorded reminder-attempt counts for the company, by
 * status, straight from `reminders`. The vocabulary is exactly what the
 * backend distinguishes: pending / sent / failed / suppressed / cancelled.
 * There is NO `delivered` state anywhere — `sent` means the scheduler
 * recorded a handoff to the provider path, never proven carrier delivery,
 * and the UI must say so wherever it shows the number.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const COMMUNICATION_CHANNELS_CONTRACT_VERSION = "1.1.0";

const CompanyInputSchema = z.object({ companyId: z.string().uuid() });

export const CommunicationChannelStatusSchema = z.object({
  sms: z.object({
    configured: z.boolean(),
    provider: z.enum(["twilio", "none"]),
  }),
  whatsapp: z.object({
    configured: z.boolean(),
    /** Legacy UltraMsg credentials exist — the rejected path, never used. */
    legacyUltraMsgPresent: z.boolean(),
  }),
  email: z.object({ configured: z.boolean() }),
  telegram: z.object({ configured: z.boolean() }),
  discord: z.object({ configured: z.boolean() }),
  voice: z.object({ configured: z.literal(false) }),
  reminderAttempts: z.object({
    pending: z.number().int().nonnegative(),
    sent: z.number().int().nonnegative(),
    failed: z.number().int().nonnegative(),
    suppressed: z.number().int().nonnegative(),
    cancelled: z.number().int().nonnegative(),
  }),
  fetchedAt: z.string(),
});

export type CommunicationChannelStatus = z.infer<typeof CommunicationChannelStatusSchema>;

function channelStatusError(error: unknown): never {
  const code =
    error && typeof error === "object" && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
  if (code === "42501") {
    throw new Error("You do not have authority to view communication state for this workspace.");
  }
  throw new Error("Communication state could not be verified. No delivery was assumed.");
}

async function assertCommunicationsManager(
  context: { supabase: SupabaseClient<Database>; userId: string },
  companyId: string,
) {
  const { data: isSuperAdmin, error: superAdminError } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (superAdminError) channelStatusError(superAdminError);
  if (isSuperAdmin) return;

  const { data: company, error: companyError } = await context.supabase
    .from("companies")
    .select("owner_id")
    .eq("id", companyId)
    .single();
  if (companyError) channelStatusError(companyError);
  if (company.owner_id === context.userId) return;

  const { data: member, error: memberError } = await context.supabase.rpc("is_company_member", {
    _company: companyId,
    _user: context.userId,
  });
  if (memberError) channelStatusError(memberError);
  if (!member) channelStatusError({ code: "42501" });

  const { data: permitted, error: permissionError } = await context.supabase.rpc("has_permission", {
    _user_id: context.userId,
    _permission: "communications.manage",
    _company_id: companyId,
  });
  if (permissionError) channelStatusError(permissionError);
  if (!permitted) channelStatusError({ code: "42501" });
}

function present(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0;
}

export const getCommunicationChannelStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => CompanyInputSchema.parse(input))
  .handler(async ({ data, context }): Promise<CommunicationChannelStatus> => {
    await assertCommunicationsManager(context, data.companyId);

    const [{ data: secrets, error: secretsError }, { data: reminders, error: remindersError }] =
      await Promise.all([
        context.supabase
          .from("company_secrets")
          .select(
            "twilio_account_sid, twilio_auth_token, twilio_from_number, ultramsg_instance_id, ultramsg_token, encrypted_twilio_auth_token, encrypted_ultramsg_token",
          )
          .eq("company_id", data.companyId)
          .maybeSingle(),
        context.supabase
          .from("reminders")
          .select("status")
          .eq("company_id", data.companyId)
          .limit(1000),
      ]);
    if (secretsError) channelStatusError(secretsError);
    if (remindersError) channelStatusError(remindersError);

    const s = (secrets ?? {}) as Record<string, unknown>;
    const twilioConfigured =
      present(s.twilio_account_sid) &&
      (present(s.twilio_auth_token) || present(s.encrypted_twilio_auth_token)) &&
      present(s.twilio_from_number);
    const legacyUltraMsgPresent =
      present(s.ultramsg_instance_id) &&
      (present(s.ultramsg_token) || present(s.encrypted_ultramsg_token));

    const counts = { pending: 0, sent: 0, failed: 0, suppressed: 0, cancelled: 0 };
    for (const reminder of reminders ?? []) {
      const status = (reminder as { status?: unknown }).status;
      if (status === "pending") counts.pending += 1;
      else if (status === "sent") counts.sent += 1;
      else if (status === "failed") counts.failed += 1;
      else if (status === "suppressed") counts.suppressed += 1;
      else if (status === "cancelled") counts.cancelled += 1;
    }

    // Email = platform SMTP presence (SMTP-only since 2026-12-12; a stored
    // Resend key no longer makes email "configured" and sends nothing).
    const { isSmtpConfigured } = await import("./notifications.server");
    const emailConfigured = await isSmtpConfigured().catch(() => false);

    // WhatsApp/Telegram/Discord presence: service-role-only table, read
    // after the manager authorisation above, reduced to booleans here.
    // Missing table (migration 20261212090000 not yet applied) = not
    // configured, never an error and never a value.
    let whatsappConfigured = false;
    let telegramConfigured = false;
    let discordConfigured = false;
    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: providerSecrets } = await supabaseAdmin
        .from("company_notification_provider_secrets" as never)
        .select(
          "encrypted_meta_whatsapp_access_token, meta_whatsapp_phone_number_id, encrypted_telegram_bot_token, telegram_chat_id, encrypted_discord_bot_token, discord_channel_id" as never,
        )
        .eq("company_id" as never, data.companyId)
        .maybeSingle();
      const ps = (providerSecrets ?? {}) as Record<string, unknown>;
      whatsappConfigured =
        present(ps.encrypted_meta_whatsapp_access_token) &&
        present(ps.meta_whatsapp_phone_number_id);
      telegramConfigured = present(ps.encrypted_telegram_bot_token) && present(ps.telegram_chat_id);
      discordConfigured = present(ps.encrypted_discord_bot_token) && present(ps.discord_channel_id);
    } catch {
      /* presence unknown -> report not configured, assume no delivery */
    }

    return CommunicationChannelStatusSchema.parse({
      sms: { configured: twilioConfigured, provider: twilioConfigured ? "twilio" : "none" },
      whatsapp: { configured: whatsappConfigured, legacyUltraMsgPresent },
      email: { configured: emailConfigured },
      telegram: { configured: telegramConfigured },
      discord: { configured: discordConfigured },
      voice: { configured: false },
      reminderAttempts: counts,
      fetchedAt: new Date().toISOString(),
    });
  });
