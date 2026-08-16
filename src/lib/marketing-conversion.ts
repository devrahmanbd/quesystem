/**
 * QUE marketing messaging and conversion contract — Phase 2.
 *
 * This is a policy boundary as much as a UI helper. It keeps public CTAs,
 * lead states, lifecycle language, and analytics events aligned with the
 * product-truth and privacy rules documented in docs/content/.
 */

export const MARKETING_CONVERSION_CONTRACT_VERSION = "1.0.0" as const;
export const PRIMARY_MARKETING_CTA = "Start with QUE" as const;

export const SECONDARY_MARKETING_ACTIONS = [
  "Explore Features",
  "Read Documentation",
  "Review Pricing",
  "Contact QUE",
  "Sign in",
] as const;

export type SecondaryMarketingAction = (typeof SECONDARY_MARKETING_ACTIONS)[number];
export type MarketingAction = typeof PRIMARY_MARKETING_CTA | SecondaryMarketingAction;

export const MARKETING_CTA_IDS = [
  "primary-start",
  "explore-features",
  "read-documentation",
  "review-pricing",
  "contact-que",
  "sign-in",
] as const;
export type MarketingCtaId = (typeof MARKETING_CTA_IDS)[number];

export const MARKETING_CONVERSION_EVENTS = [
  "marketing_primary_cta_viewed",
  "marketing_primary_cta_activated",
  "marketing_secondary_action_activated",
  "marketing_contact_route_selected",
  "marketing_form_validation_failed",
  "marketing_form_submitted",
  "marketing_form_delivery_failed",
] as const;
export type MarketingConversionEvent = (typeof MARKETING_CONVERSION_EVENTS)[number];

export type MarketingLifecycleState =
  | "received"
  | "queued"
  | "sent"
  | "accepted"
  | "confirmed"
  | "changed"
  | "cancelled"
  | "failed"
  | "expired"
  | "needs attention";

export const MARKETING_LIFECYCLE_STATES: readonly MarketingLifecycleState[] = [
  "received",
  "queued",
  "sent",
  "accepted",
  "confirmed",
  "changed",
  "cancelled",
  "failed",
  "expired",
  "needs attention",
] as const;

export type LeadRoute = "sales" | "support" | "security" | "partnership";
export type LeadFormState =
  | "empty"
  | "validation-error"
  | "rate-limited"
  | "delivery-pending"
  | "delivered"
  | "delivery-failed"
  | "consent-missing";

export interface MarketingCtaContract {
  id: MarketingCtaId;
  label: MarketingAction;
  kind: "primary" | "secondary";
  intent: string;
  destination: string;
  event: MarketingConversionEvent;
}

export interface LeadFormFieldContract {
  id: "route" | "name" | "replyAddress" | "organization" | "question" | "optionalUpdates";
  required: boolean;
  purpose: string;
  containsPersonalData: boolean;
}

export interface MarketingEventPayload {
  pageId: string;
  ctaId?: MarketingCtaId;
  route?: string;
  requestId?: string;
  // Deliberately excludes names, email, phone, message body, tenant IDs,
  // raw query strings, and provider payloads.
}

export const MARKETING_CTA_CONTRACTS: readonly MarketingCtaContract[] = [
  {
    id: "primary-start",
    label: PRIMARY_MARKETING_CTA,
    kind: "primary",
    intent: "Begin the approved QUE product-entry path.",
    destination: "/auth",
    event: "marketing_primary_cta_activated",
  },
  {
    id: "explore-features",
    label: "Explore Features",
    kind: "secondary",
    intent: "Evaluate supported capabilities and workflows.",
    destination: "/features",
    event: "marketing_secondary_action_activated",
  },
  {
    id: "read-documentation",
    label: "Read Documentation",
    kind: "secondary",
    intent: "Inspect deployment, configuration, and operating detail.",
    destination: "/docs",
    event: "marketing_secondary_action_activated",
  },
  {
    id: "review-pricing",
    label: "Review Pricing",
    kind: "secondary",
    intent: "Evaluate approved commercial scope and terms.",
    destination: "/pricing",
    event: "marketing_secondary_action_activated",
  },
  {
    id: "contact-que",
    label: "Contact QUE",
    kind: "secondary",
    intent: "Choose a qualified sales, support, security, or partnership route.",
    destination: "/contact",
    event: "marketing_contact_route_selected",
  },
  {
    id: "sign-in",
    label: "Sign in",
    kind: "secondary",
    intent: "Reach an existing account.",
    destination: "/auth",
    event: "marketing_secondary_action_activated",
  },
] as const;

export const LEAD_FORM_FIELDS: readonly LeadFormFieldContract[] = [
  {
    id: "route",
    required: true,
    purpose: "Route the request to the correct team.",
    containsPersonalData: false,
  },
  {
    id: "name",
    required: true,
    purpose: "Address the response to the person who asked.",
    containsPersonalData: true,
  },
  {
    id: "replyAddress",
    required: true,
    purpose: "Deliver a response to the request.",
    containsPersonalData: true,
  },
  {
    id: "organization",
    required: false,
    purpose: "Understand the operating context when relevant.",
    containsPersonalData: true,
  },
  {
    id: "question",
    required: true,
    purpose: "Understand the request and provide a useful response.",
    containsPersonalData: true,
  },
  {
    id: "optionalUpdates",
    required: false,
    purpose: "Separate consent for optional QUE updates.",
    containsPersonalData: false,
  },
] as const;

export const LEAD_ROUTE_ADDRESSES: Readonly<Record<LeadRoute, string>> = {
  sales: "sales@que.app",
  support: "support@que.app",
  security: "security@que.app",
  partnership: "sales@que.app",
};

export function isMarketingAction(value: string): value is MarketingAction {
  return (
    value === PRIMARY_MARKETING_CTA ||
    SECONDARY_MARKETING_ACTIONS.includes(value as SecondaryMarketingAction)
  );
}

export function marketingCtaById(id: MarketingCtaId): MarketingCtaContract {
  const cta = MARKETING_CTA_CONTRACTS.find((candidate) => candidate.id === id);
  if (!cta) throw new Error(`Unknown marketing CTA: ${id}`);
  return cta;
}

export function validateMarketingCtaLabels(labels: readonly string[]): string[] {
  const findings: string[] = [];
  const primaryLabels = labels.filter((label) => label === PRIMARY_MARKETING_CTA);
  if (primaryLabels.length > 1) findings.push("a page may expose only one primary CTA label");
  for (const label of labels) {
    if (!isMarketingAction(label)) findings.push(`unsupported marketing CTA label: ${label}`);
  }
  return findings;
}

export function validateMarketingEventPayload(payload: MarketingEventPayload): string[] {
  const serialized = JSON.stringify(payload);
  const findings: string[] = [];
  if (!payload.pageId.trim()) findings.push("pageId is required");
  if (/[\n\r]/.test(serialized)) findings.push("event payload cannot contain line breaks");
  if (/(email|phone|message|body|tenantId|query)/i.test(serialized)) {
    findings.push("event payload contains a prohibited personal or raw request field");
  }
  return findings;
}

export function isMarketingLifecycleState(value: string): value is MarketingLifecycleState {
  return MARKETING_LIFECYCLE_STATES.includes(value as MarketingLifecycleState);
}

export function validateLeadFormContract(): string[] {
  const findings: string[] = [];
  const requiredFields = LEAD_FORM_FIELDS.filter((field) => field.required);
  if (!requiredFields.some((field) => field.id === "route"))
    findings.push("lead form must require a route");
  if (!requiredFields.some((field) => field.id === "question"))
    findings.push("lead form must require a question");
  if (LEAD_FORM_FIELDS.find((field) => field.id === "optionalUpdates")?.required) {
    findings.push("optional updates consent must never be required");
  }
  for (const route of Object.keys(LEAD_ROUTE_ADDRESSES) as LeadRoute[]) {
    if (!LEAD_ROUTE_ADDRESSES[route].includes("@"))
      findings.push(`lead route ${route} has no valid delivery address`);
  }
  return findings;
}
