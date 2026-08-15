import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const EVENTS = [
  "booking_confirmed",
  "booking_reminder",
  "booking_cancelled",
  "staff_notify",
] as const;
const CHANNELS = ["email", "sms", "whatsapp"] as const;

/** Dispatch notifications for a booking event. Best-effort: never throws to caller. */
export async function dispatchBookingNotification(
  bookingId: string,
  eventKey: (typeof EVENTS)[number],
): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { renderTemplate, sendEmail, sendSmsTwilio, sendWhatsAppUltraMsg, DEFAULT_TEMPLATES } =
      await import(/* @vite-ignore */ "./notifications.server");

    const { data: b } = await supabaseAdmin
      .from("bookings")
      .select(
        "id, scheduled_at, customer_name, customer_email, customer_phone, notes, company_id, staff_id, management_token, service:services(name), staff:staff_members(display_name, user_id)",
      )
      .eq("id", bookingId)
      .maybeSingle();
    if (!b) return;

    // Fan out to outbound webhooks (Zapier/Make/n8n/HubSpot/Salesforce/Slack).
    try {
      const { fanoutBookingEvent } = await import(/* @vite-ignore */ "./webhooks.server");
      await fanoutBookingEvent(b.company_id, eventKey, {
        booking_id: b.id,
        scheduled_at: b.scheduled_at,
        customer_name: b.customer_name,
        customer_email: b.customer_email,
        customer_phone: b.customer_phone,
        notes: b.notes,
        service: (b.service as { name?: string } | null)?.name,
        staff: (b.staff as { display_name?: string } | null)?.display_name,
      });
    } catch {
      /* never block notifications */
    }

    const { data: cRow } = await (supabaseAdmin as any)
      .from("companies")
      .select(
        "id, name, slug, timezone, owner_id, notify_email_enabled, notify_sms_enabled, notify_whatsapp_enabled, notify_from_email, notify_from_name",
      )
      .eq("id", b.company_id)
      .maybeSingle();
    if (!cRow) return;
    const { data: secrets } = await (supabaseAdmin as any)
      .from("company_secrets")
      .select(
        "resend_api_key, twilio_account_sid, twilio_auth_token, twilio_from_number, ultramsg_instance_id, ultramsg_token",
      )
      .eq("company_id", cRow.id)
      .maybeSingle();
    const c: any = { ...cRow, ...(secrets ?? {}) };

    const { data: templates } = await supabaseAdmin
      .from("notification_templates")
      .select("channel, subject, body, enabled")
      .eq("company_id", c.id)
      .eq("event_key", eventKey);

    const tz = (c.timezone as string | undefined) || "UTC";
    const localTime = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      dateStyle: "full",
      timeStyle: "short",
    }).format(new Date(b.scheduled_at));

    // Build a public booking link (used by SMS + email)
    const origin =
      (process.env.PUBLIC_SITE_URL as string | undefined) ||
      (process.env.VITE_PUBLIC_SITE_URL as string | undefined) ||
      "https://app.lovable.dev";
    const bookingLink = `${origin.replace(/\/$/, "")}/u/${c.slug}/booking/${(b as any).management_token ?? b.id}`;

    const ctx = {
      customer_name: b.customer_name ?? "",
      company_name: c.name ?? "",
      service_name: (b.service as any)?.name ?? "",
      staff_name: (b.staff as any)?.display_name ?? "",
      scheduled_at_local: localTime,
      scheduled_at_iso: b.scheduled_at,
      notes: b.notes ?? "",
      booking_link: bookingLink,
    };

    const companyId = c.id;
    const bookingIdLocal = b.id;
    async function logAttempt(channel: string, recipient: string, status: string, error?: string) {
      await supabaseAdmin.from("notification_log").insert({
        company_id: companyId,
        booking_id: bookingIdLocal,
        event_key: eventKey,
        channel,
        recipient,
        status,
        error: error ?? null,
      });
    }

    function pickTemplate(channel: (typeof CHANNELS)[number]): {
      subject?: string;
      body: string;
      enabled: boolean;
    } {
      const custom = templates?.find((t) => t.channel === channel);
      if (custom)
        return {
          subject: custom.subject ?? undefined,
          body: custom.body ?? "",
          enabled: custom.enabled,
        };
      const def = (DEFAULT_TEMPLATES as any)[eventKey]?.[channel];
      return { subject: def?.subject, body: def?.body ?? "", enabled: true };
    }

    // Resolve owner + staff emails via auth admin
    async function emailForUser(uid?: string | null): Promise<string | null> {
      if (!uid) return null;
      try {
        const { data } = await supabaseAdmin.auth.admin.getUserById(uid);
        return data?.user?.email ?? null;
      } catch {
        return null;
      }
    }
    const ownerEmail = await emailForUser(c.owner_id as any);
    const staffEmail = await emailForUser((b.staff as any)?.user_id);

    const emailRecipients: Array<{ to: string; role: "client" | "owner" | "staff" }> = [];
    if (b.customer_email) emailRecipients.push({ to: b.customer_email, role: "client" });
    if (ownerEmail && ownerEmail !== b.customer_email)
      emailRecipients.push({ to: ownerEmail, role: "owner" });
    if (staffEmail && staffEmail !== ownerEmail && staffEmail !== b.customer_email) {
      emailRecipients.push({ to: staffEmail, role: "staff" });
    }

    // Email — send to client, owner, and assigned staff
    if (c.notify_email_enabled && c.notify_from_email && emailRecipients.length) {
      const t = pickTemplate("email");
      if (t.enabled && t.body) {
        const from = c.notify_from_name
          ? `${c.notify_from_name} <${c.notify_from_email}>`
          : c.notify_from_email;
        const subject = renderTemplate(t.subject ?? "", ctx);
        const body = renderTemplate(t.body, ctx);
        const bodyWithLink =
          body.includes("{{booking_link}}") || body.includes(bookingLink)
            ? body
            : `${body}\n\nView booking: ${bookingLink}`;
        for (const r of emailRecipients) {
          const prefixedSubject =
            r.role === "client" ? subject : `[${r.role.toUpperCase()}] ${subject}`;
          try {
            await sendEmail({
              apiKey: c.resend_api_key,
              from,
              to: r.to,
              subject: prefixedSubject,
              text: bodyWithLink,
            });
            await logAttempt("email", r.to, "sent");
          } catch (e: any) {
            await logAttempt("email", r.to, "failed", String(e?.message ?? e));
          }
        }
      }
    }
    // SMS — to client with link
    if (
      c.notify_sms_enabled &&
      c.twilio_account_sid &&
      c.twilio_auth_token &&
      c.twilio_from_number &&
      b.customer_phone
    ) {
      const t = pickTemplate("sms");
      if (t.enabled && t.body) {
        const rendered = renderTemplate(t.body, ctx);
        const withLink = rendered.includes(bookingLink) ? rendered : `${rendered} ${bookingLink}`;
        try {
          await sendSmsTwilio({
            sid: c.twilio_account_sid,
            token: c.twilio_auth_token,
            from: c.twilio_from_number,
            to: b.customer_phone,
            body: withLink,
          });
          await logAttempt("sms", b.customer_phone, "sent");
        } catch (e: any) {
          await logAttempt("sms", b.customer_phone, "failed", String(e?.message ?? e));
        }
      }
    }
    // WhatsApp — to client
    if (
      c.notify_whatsapp_enabled &&
      c.ultramsg_instance_id &&
      c.ultramsg_token &&
      b.customer_phone
    ) {
      const t = pickTemplate("whatsapp");
      if (t.enabled && t.body) {
        const rendered = renderTemplate(t.body, ctx);
        const withLink = rendered.includes(bookingLink) ? rendered : `${rendered}\n${bookingLink}`;
        try {
          await sendWhatsAppUltraMsg({
            instanceId: c.ultramsg_instance_id,
            token: c.ultramsg_token,
            to: b.customer_phone,
            body: withLink,
          });
          await logAttempt("whatsapp", b.customer_phone, "sent");
        } catch (e: any) {
          await logAttempt("whatsapp", b.customer_phone, "failed", String(e?.message ?? e));
        }
      }
    }
  } catch {
    // swallow — notifications must not break the booking flow
  }
}

/** List templates for the signed-in user's company. */
export const listMyTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: company } = await context.supabase
      .from("companies")
      .select("id")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!company) return [];
    const { data, error } = await context.supabase
      .from("notification_templates")
      .select("id, event_key, channel, subject, body, enabled")
      .eq("company_id", company.id);
    if (error) throw error;
    return data ?? [];
  });

export const upsertMyTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) =>
    z
      .object({
        event_key: z.enum(EVENTS),
        channel: z.enum(CHANNELS),
        subject: z.string().max(200).nullable().optional(),
        body: z.string().min(1).max(5000),
        enabled: z.boolean().default(true),
      })
      .parse(data),
  )
  .handler(async ({ data, context }) => {
    const { data: company } = await context.supabase
      .from("companies")
      .select("id")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!company) throw new Error("No company");
    const { error } = await context.supabase
      .from("notification_templates")
      .upsert(
        { ...data, company_id: company.id, subject: data.subject ?? null },
        { onConflict: "company_id,event_key,channel" },
      );
    if (error) throw error;
    return { ok: true };
  });

export const listMyNotificationLog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: company } = await context.supabase
      .from("companies")
      .select("id")
      .eq("owner_id", context.userId)
      .maybeSingle();
    if (!company) return [];
    const { data } = await context.supabase
      .from("notification_log")
      .select("id, event_key, channel, recipient, status, error, created_at")
      .eq("company_id", company.id)
      .order("created_at", { ascending: false })
      .limit(100);
    return data ?? [];
  });
