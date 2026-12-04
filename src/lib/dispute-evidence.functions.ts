/**
 * Phase 2.2 (D5, proposed scope) — dispute-evidence export.
 *
 * A merchant (owner/member of the booking's company) or a platform
 * super-admin can export the evidence for one booking: the booking, the
 * cancellation policy as configured at export time, and the messages
 * sent about it (reminder rows + governed communication intents).
 *
 * LIMITATION, stated in the export itself: QUE does not version
 * policies yet, so the "policy version consented to" is the service's
 * current cancellation fields plus the service row's updated_at as the
 * last-change timestamp. A policy change after the booking is invisible
 * to this export until true policy versioning lands.
 *
 * The management token and idempotency key are NOT included: the export
 * is evidence, not credentials.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCompanyAccess } from "./company-access";

export const exportDisputeEvidence = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) => z.object({ bookingId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: booking, error } = await supabaseAdmin
      .from("bookings")
      .select("*, service:services(*), company:companies(id, name, slug)")
      .eq("id", data.bookingId)
      .maybeSingle();
    if (error) throw error;
    if (!booking) throw new Error("Booking not found.");
    const b = booking as any;
    // Gate: the caller must own, belong to, or super-administer the
    // booking's company. This is the authorization boundary — the admin
    // read above is not, by itself, permission.
    await requireCompanyAccess(context.supabase, context.userId, b.company_id);

    const service = (b.service ?? {}) as Record<string, unknown>;
    const [{ data: reminders }, { data: intents }] = await Promise.all([
      supabaseAdmin
        .from("reminders")
        .select(
          "id, wave_key, channel, recipient_role, recipient_phone_e164, recipient_email, scheduled_at, sent_at, status, provider, provider_message_id, error",
        )
        .eq("booking_id", b.id)
        .order("scheduled_at", { ascending: true }),
      supabaseAdmin
        .from("booking_communication_intents")
        .select(
          "id, lifecycle_kind, booking_operation_version, recipient_class, status, reason_code, provenance, created_at",
        )
        .eq("booking_id", b.id)
        .order("created_at", { ascending: true }),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      booking: {
        id: b.id,
        companyId: b.company_id,
        companyName: (b.company as any)?.name ?? null,
        serviceId: b.service_id,
        serviceName: (service as any).name ?? null,
        staffId: b.staff_id,
        customerName: b.customer_name,
        customerEmail: b.customer_email,
        customerPhone: b.customer_phone,
        scheduledAt: b.scheduled_at,
        status: b.status,
        partySize: b.party_size,
        notes: b.notes,
        createdAt: b.created_at,
        updatedAt: b.updated_at,
        cancelledAt: b.cancelled_at,
        cancelReason: b.cancel_reason,
        confirmDeadline: b.confirm_deadline,
        operationVersion: b.operation_version,
      },
      policy: {
        versioned: false,
        note:
          "QUE does not version policies yet. This is the service's cancellation policy as configured at export time; the last-change timestamp is the service row's updated_at.",
        serviceId: b.service_id,
        cancellationWindowHours: (service as any).cancellation_window_hours ?? null,
        cancellationCutoffHours: (service as any).cancellation_cutoff_hours ?? null,
        cancellationFeeCents: (service as any).cancellation_fee_cents ?? null,
        rescheduleCutoffHours: (service as any).reschedule_cutoff_hours ?? null,
        allowSelfCancel: (service as any).allow_self_cancel ?? null,
        allowSelfReschedule: (service as any).allow_self_reschedule ?? null,
        policyLastChangedAt: (service as any).updated_at ?? null,
      },
      messages: {
        reminders: reminders ?? [],
        communicationIntents: intents ?? [],
      },
    };
  });
