import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";

/**
 * Phase 7 compatibility retirement boundary.
 *
 * The former implementation loaded tenant provider credentials, rendered
 * templates, contacted email/SMS/WhatsApp providers, emitted webhooks, wrote
 * delivery claims, and swallowed errors after booking transitions. The durable
 * database intent trigger is now the only communication fact produced by a
 * booking lifecycle transition. No caller of this compatibility export may
 * infer an attempted, sent, or delivered external communication from its result.
 */
export const LEGACY_NOTIFICATION_DELIVERY_DISABLED = "outbound_delivery_not_enabled" as const;

export type LegacyNotificationEvent =
  | "booking_confirmed"
  | "booking_reminder"
  | "booking_cancelled"
  | "staff_notify";

export type DisabledNotificationOutcome = {
  bookingId: string;
  eventKey: LegacyNotificationEvent;
  status: "delivery_disabled";
  reasonCode: typeof LEGACY_NOTIFICATION_DELIVERY_DISABLED;
};

export async function dispatchBookingNotification(
  bookingId: string,
  eventKey: LegacyNotificationEvent,
): Promise<DisabledNotificationOutcome> {
  return {
    bookingId,
    eventKey,
    status: "delivery_disabled",
    reasonCode: LEGACY_NOTIFICATION_DELIVERY_DISABLED,
  };
}

/**
 * These historical template/log endpoints remain deliberately inert so a
 * bookmarked legacy UI cannot configure credentials, create a message body, or
 * reinterpret a record as provider delivery. The canonical Phase 7 UI is a
 * redacted, read-only governed intent console.
 */
export const listMyTemplates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async () => [] as const);

export const upsertMyTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({}).passthrough().parse(input))
  .handler(async () => {
    throw new Error("Notification templates are unavailable while outbound delivery is disabled.");
  });

export const listMyNotificationLog = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async () => [] as const);
