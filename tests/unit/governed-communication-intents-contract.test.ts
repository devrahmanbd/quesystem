import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import {
  CommunicationIntentLifecycleKindSchema,
  CommunicationIntentReasonCodeSchema,
  CommunicationIntentStatusSchema,
  GovernedCommunicationIntentSchema,
  classifyGovernedCommunicationIntentError,
  communicationIntentStateCopy,
} from "../../src/lib/governed-communication-intents";

const repositoryRoot = resolve(__dirname, "../..");
const source = (relativePath: string) =>
  readFileSync(resolve(repositoryRoot, relativePath), "utf8");

const migration = source(
  "supabase/migrations/20260827140000_governed_booking_communication_intents.sql",
);
const capabilityRegistry = source("src/lib/capability-registry.ts");
const bookingFunctions = source("src/lib/booking.functions.ts");
const notificationFunctions = source("src/lib/notifications.functions.ts");
const reminderCron = source("src/routes/api/public/cron.reminders.ts");
const integrationFunctions = source("src/lib/integrations.functions.ts");
const companiesFunctions = source("src/lib/companies.functions.ts");
const communicationsConsole = source("src/routes/_authenticated/dashboard.communications.tsx");
const legacyNotificationsConsole = source("src/routes/_authenticated/dashboard.notifications.tsx");

describe("Phase 7 governed booking communication intents", () => {
  it("keeps the client contract to a closed, redacted, non-delivery vocabulary", () => {
    expect(CommunicationIntentLifecycleKindSchema.options).toEqual([
      "booking_created",
      "booking_cancelled",
      "booking_rescheduled",
    ]);
    expect(CommunicationIntentStatusSchema.options).toEqual([
      "delivery_disabled",
      "suppressed",
      "cancelled",
    ]);
    expect(CommunicationIntentReasonCodeSchema.options).toEqual([
      "outbound_delivery_not_enabled",
      "booking_cancelled",
      "recipient_suppressed",
    ]);
    expect(
      GovernedCommunicationIntentSchema.safeParse({
        id: "a8f2d18f-0e0f-45a0-b5e4-8d91f7e0a70f",
        company_id: "7321fb63-5d4f-422b-a0d6-37dfb37a1a76",
        booking_id: "b8365d1b-6fb1-4d79-b312-6d32b530e7a6",
        lifecycle_kind: "booking_created",
        booking_operation_version: 1,
        recipient_class: "booking_participants",
        status: "delivery_disabled",
        reason_code: "outbound_delivery_not_enabled",
        provenance: "booking_lifecycle_trigger",
        created_at: "2026-08-27T08:00:00.000Z",
        recipient: "customer@example.test",
      }).success,
    ).toBe(true);
    expect(
      GovernedCommunicationIntentSchema.parse({
        id: "a8f2d18f-0e0f-45a0-b5e4-8d91f7e0a70f",
        company_id: "7321fb63-5d4f-422b-a0d6-37dfb37a1a76",
        booking_id: "b8365d1b-6fb1-4d79-b312-6d32b530e7a6",
        lifecycle_kind: "booking_created",
        booking_operation_version: 1,
        recipient_class: "booking_participants",
        status: "delivery_disabled",
        reason_code: "outbound_delivery_not_enabled",
        provenance: "booking_lifecycle_trigger",
        created_at: "2026-08-27T08:00:00.000Z",
        provider: "mail-provider",
        message_body: "not retained",
      }),
    ).toEqual({
      id: "a8f2d18f-0e0f-45a0-b5e4-8d91f7e0a70f",
      company_id: "7321fb63-5d4f-422b-a0d6-37dfb37a1a76",
      booking_id: "b8365d1b-6fb1-4d79-b312-6d32b530e7a6",
      lifecycle_kind: "booking_created",
      booking_operation_version: 1,
      recipient_class: "booking_participants",
      status: "delivery_disabled",
      reason_code: "outbound_delivery_not_enabled",
      provenance: "booking_lifecycle_trigger",
      created_at: "2026-08-27T08:00:00.000Z",
    });
    expect(communicationIntentStateCopy("delivery_disabled", "outbound_delivery_not_enabled")).toBe(
      "Delivery disabled — no provider was contacted.",
    );
    expect(classifyGovernedCommunicationIntentError({ code: "42501" })).toBe("forbidden");
  });

  it("makes the database the only intent producer and protects tenant/audit integrity in migration source", () => {
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.booking_communication_intents");
    expect(migration).toContain(
      "CREATE TABLE IF NOT EXISTS public.booking_communication_intent_events",
    );
    expect(migration).toContain(
      "UNIQUE (booking_id, booking_operation_version, lifecycle_kind, recipient_class)",
    );
    expect(migration).toContain(
      "CREATE OR REPLACE FUNCTION public.capture_governed_booking_communication_intent()",
    );
    expect(migration).toContain(
      "AFTER INSERT OR UPDATE OF status, scheduled_at ON public.bookings",
    );
    expect(migration).toContain("booking_lifecycle_trigger");
    expect(migration).toContain("delivery_disabled");
    expect(migration).toContain("outbound_delivery_not_enabled");
    expect(migration).toContain("booking_communication_intents_immutable");
    expect(migration).toContain("booking_communication_intent_integrity");
    expect(migration).toContain("booking_communication_intent_events_immutable");
    expect(migration).toContain("booking_communication_intent_event_integrity");
    expect(migration).toContain("booking_company_id <> NEW.company_id");
    expect(migration).toContain(
      'CREATE POLICY "governed booking communication intents manager read"',
    );
    expect(migration).toContain("has_permission(auth.uid(), 'communications.manage', company_id)");
    expect(migration).toContain("owner_id = auth.uid()");
    expect(migration).toContain("REVOKE ALL ON public.booking_communication_intents");
    expect(migration).toContain("REVOKE ALL ON public.booking_communication_intent_events");
  });

  it("replaces the legacy authority and prevents fall-through providers, webhooks, cron, and communication credentials", () => {
    expect(capabilityRegistry).toContain('"communications.manage"');
    expect(capabilityRegistry).not.toContain('"notifications.manage"');
    expect(capabilityRegistry).toContain('prefix: "/dashboard/communications"');
    expect(migration).toContain(
      "DELETE FROM public.role_permissions WHERE permission_key = 'notifications.manage'",
    );
    expect(migration).toContain("INSERT INTO public.permissions (key, category, description)");
    expect(migration).toContain("'communications.manage'");
    expect(migration).toContain("block_legacy_communication_secret_mutation");
    expect(migration).toContain("legacy_communication_credentials_disabled");
    expect(migration).toContain(
      "REVOKE ALL ON public.notification_templates FROM PUBLIC, anon, authenticated, service_role",
    );
    expect(migration).toContain(
      "REVOKE ALL ON public.notification_log FROM PUBLIC, anon, authenticated, service_role",
    );
    expect(bookingFunctions).not.toMatch(/dispatchBookingNotification|scheduleBookingReminders/);
    expect(notificationFunctions).toContain(
      'LEGACY_NOTIFICATION_DELIVERY_DISABLED = "outbound_delivery_not_enabled"',
    );
    expect(notificationFunctions).toContain('status: "delivery_disabled"');
    expect(reminderCron).toContain("status: 410");
    expect(reminderCron).toContain('"Cache-Control": "no-store"');
    expect(integrationFunctions).toContain(
      "Webhook testing is disabled pending governed delivery controls.",
    );
    expect(integrationFunctions).not.toContain('from("outbound_webhooks")');
    expect(integrationFunctions).not.toContain("resend_api_key");
    expect(integrationFunctions).not.toContain("twilio_account_sid");
    expect(companiesFunctions).toContain(
      "Notification configuration is disabled pending governed delivery controls.",
    );
    expect(companiesFunctions).toContain("Legacy communication credential retrieval is disabled.");
    expect(companiesFunctions).toContain(
      "Legacy communication credential configuration is disabled.",
    );
  });

  it("keeps the canonical console redacted and retires the former notification configuration surface", () => {
    expect(communicationsConsole).toContain(
      "communicationIntentStateCopy(intent.status, intent.reason_code)",
    );
    expect(communicationsConsole).toContain(
      "This phase\n          cannot send, schedule, retry, configure, or claim delivery",
    );
    expect(communicationsConsole).toContain("No delivery is assumed.");
    expect(communicationsConsole).not.toMatch(
      /intent\.(email|phone|recipient|message_body|credential|template|webhook|provider)/,
    );
    expect(legacyNotificationsConsole).toContain("Notification configuration is unavailable");
    expect(legacyNotificationsConsole).toContain("intentionally disabled");
    expect(legacyNotificationsConsole).not.toMatch(/useServerFn|useMutation|onClick/);
  });
});
