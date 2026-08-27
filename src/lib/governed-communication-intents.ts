import { z } from "zod";

/**
 * Phase 7.1 contract: these are durable internal lifecycle facts, not message
 * content or delivery results. No contract in this module contains a recipient,
 * message body, provider identifier, credential, template, or action token.
 */
export const CommunicationIntentLifecycleKindSchema = z.enum([
  "booking_created",
  "booking_cancelled",
  "booking_rescheduled",
]);

export const CommunicationIntentStatusSchema = z.enum([
  "delivery_disabled",
  "suppressed",
  "cancelled",
]);

export const CommunicationIntentReasonCodeSchema = z.enum([
  "outbound_delivery_not_enabled",
  "booking_cancelled",
  "recipient_suppressed",
]);

export const GovernedCommunicationIntentSchema = z.object({
  id: z.string().uuid(),
  company_id: z.string().uuid(),
  booking_id: z.string().uuid(),
  lifecycle_kind: CommunicationIntentLifecycleKindSchema,
  booking_operation_version: z.number().int().min(1),
  recipient_class: z.literal("booking_participants"),
  status: CommunicationIntentStatusSchema,
  reason_code: CommunicationIntentReasonCodeSchema,
  provenance: z.literal("booking_lifecycle_trigger"),
  created_at: z.string().datetime({ offset: true }),
});

export type GovernedCommunicationIntent = z.infer<typeof GovernedCommunicationIntentSchema>;

export const GovernedCommunicationIntentListSchema = z.array(GovernedCommunicationIntentSchema);

export function communicationIntentLabel(kind: GovernedCommunicationIntent["lifecycle_kind"]) {
  const labels: Record<GovernedCommunicationIntent["lifecycle_kind"], string> = {
    booking_created: "Booking created",
    booking_cancelled: "Booking cancelled",
    booking_rescheduled: "Booking rescheduled",
  };
  return labels[kind];
}

export function communicationIntentStateCopy(
  status: GovernedCommunicationIntent["status"],
  reasonCode: GovernedCommunicationIntent["reason_code"],
) {
  if (status === "delivery_disabled" && reasonCode === "outbound_delivery_not_enabled") {
    return "Delivery disabled — no provider was contacted.";
  }
  if (status === "suppressed") return "Suppressed — no provider was contacted.";
  return "Cancelled before delivery — no provider was contacted.";
}

export type GovernedCommunicationIntentError =
  | "unauthenticated"
  | "forbidden"
  | "unavailable";

export function classifyGovernedCommunicationIntentError(error: unknown): GovernedCommunicationIntentError {
  const candidate = error as { code?: string; message?: string } | null;
  const code = candidate?.code;
  const message = candidate?.message ?? "";
  if (code === "28000" || /not authenticated|session/i.test(message)) return "unauthenticated";
  if (code === "42501" || /forbidden|permission|not authorized/i.test(message)) return "forbidden";
  return "unavailable";
}
