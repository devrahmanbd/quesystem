/**
 * Phase 25 — Integration Registry
 *
 * Documented, versioned connectors with capability matrices.
 * Each integration has:
 * - id, name, description, version
 * - category: calendar | payments | telephony | crm | notifications
 * - capabilities: what it can do (sync, push, pull, webhooks)
 * - auth_method: oauth2 | api_key | webhook | none
 * - readiness: production | beta | future
 * - per-integration rate limits
 */

export type IntegrationCategory = "calendar" | "payments" | "telephony" | "crm" | "notifications";
export type AuthMethod = "oauth2" | "api_key" | "webhook" | "none";
export type ReadinessLevel = "production" | "beta" | "future";
export type Capability = "sync" | "push" | "pull" | "webhooks" | "two_way" | "real_time";

export interface IntegrationDefinition {
  id: string;
  name: string;
  description: string;
  version: string;
  category: IntegrationCategory;
  capabilities: Capability[];
  authMethod: AuthMethod;
  readiness: ReadinessLevel;
  /** Per-minute rate limit for this integration's upstream */
  rateLimitPerMinute: number;
  /** Required scopes/permissions */
  requiredScopes: string[];
  /** Documentation URL */
  docsUrl: string;
}

export const INTEGRATION_REGISTRY: Record<string, IntegrationDefinition> = {
  // --- Calendar ---
  "google-calendar": {
    id: "google-calendar",
    name: "Google Calendar",
    description:
      "Two-way sync with Google Calendar. Auto-blocks booked times, syncs event changes.",
    version: "2.1.0",
    category: "calendar",
    capabilities: ["sync", "push", "pull", "two_way"],
    authMethod: "oauth2",
    readiness: "production",
    rateLimitPerMinute: 60,
    requiredScopes: ["https://www.googleapis.com/auth/calendar"],
    docsUrl: "/docs/integrations/google-calendar",
  },
  "microsoft-outlook": {
    id: "microsoft-outlook",
    name: "Microsoft Outlook / Office 365",
    description:
      "Sync with Outlook Calendar via Microsoft Graph API. Supports personal and work accounts.",
    version: "2.0.0",
    category: "calendar",
    capabilities: ["sync", "push", "pull", "two_way"],
    authMethod: "oauth2",
    readiness: "production",
    rateLimitPerMinute: 60,
    requiredScopes: ["Calendars.ReadWrite"],
    docsUrl: "/docs/integrations/microsoft-outlook",
  },
  caldav: {
    id: "caldav",
    name: "CalDAV (Apple, Fastmail, Nextcloud)",
    description: "Generic CalDAV support for any CalDAV-compatible calendar server.",
    version: "1.0.0",
    category: "calendar",
    capabilities: ["sync", "pull", "push"],
    authMethod: "api_key",
    readiness: "beta",
    rateLimitPerMinute: 30,
    requiredScopes: [],
    docsUrl: "/docs/integrations/caldav",
  },

  // --- Payments ---
  stripe: {
    id: "stripe",
    name: "Stripe",
    description:
      "Stripe payments are deferred in the initial Core release (parked by owner decision 2026-11-17). When un-parked: accept payments for bookings, including one-time payments and deposits.",
    version: "3.0.0",
    category: "payments",
    capabilities: ["push", "webhooks"],
    authMethod: "api_key",
    readiness: "future",
    rateLimitPerMinute: 100,
    requiredScopes: [],
    docsUrl: "/docs/integrations/stripe",
  },

  // --- Telephony ---
  twilio: {
    id: "twilio",
    name: "Twilio (SMS)",
    description: "Send SMS reminders and confirmations via Twilio.",
    version: "1.5.0",
    category: "telephony",
    capabilities: ["push"],
    authMethod: "api_key",
    readiness: "production",
    rateLimitPerMinute: 30,
    requiredScopes: [],
    docsUrl: "/docs/integrations/twilio",
  },
  ultramsg: {
    id: "ultramsg",
    name: "UltraMsg (WhatsApp)",
    description:
      "REJECTED (owner decision 2026-11-20): WhatsApp is Meta Cloud API only. UltraMsg was removed from adapter selection 2026-12-12 and is never selected, even with legacy credentials present.",
    version: "1.0.0",
    category: "telephony",
    capabilities: ["push"],
    authMethod: "api_key",
    readiness: "future",
    rateLimitPerMinute: 20,
    requiredScopes: [],
    docsUrl: "/docs/integrations/ultramsg",
  },
  "meta-whatsapp": {
    id: "meta-whatsapp",
    name: "Meta WhatsApp Cloud API",
    description:
      "Template-based WhatsApp reminders via Meta's official Cloud API. Off by default (NOTIFY_WHATSAPP_PROVIDER_ENABLED); per-company token in the service-role-only provider-secrets table.",
    version: "1.0.0",
    category: "telephony",
    capabilities: ["push"],
    authMethod: "api_key",
    readiness: "beta",
    rateLimitPerMinute: 20,
    requiredScopes: [],
    docsUrl: "/docs/integrations/meta-whatsapp",
  },
  telegram: {
    id: "telegram",
    name: "Telegram Bot API (business alerts)",
    description:
      "Owner/staff alerts to a configured Telegram chat via the official Bot API. Not a customer channel. Off by default (NOTIFY_TELEGRAM_PROVIDER_ENABLED).",
    version: "1.0.0",
    category: "notifications",
    capabilities: ["push"],
    authMethod: "api_key",
    readiness: "beta",
    rateLimitPerMinute: 20,
    requiredScopes: [],
    docsUrl: "/docs/integrations/telegram",
  },
  discord: {
    id: "discord",
    name: "Discord bot API (business alerts)",
    description:
      "Owner/staff alerts to a configured Discord channel via the official bot API. Not a customer channel. Off by default (NOTIFY_DISCORD_PROVIDER_ENABLED).",
    version: "1.0.0",
    category: "notifications",
    capabilities: ["push"],
    authMethod: "api_key",
    readiness: "beta",
    rateLimitPerMinute: 20,
    requiredScopes: [],
    docsUrl: "/docs/integrations/discord",
  },
  "qbx-voice": {
    id: "qbx-voice",
    name: "QBX Voice (AI Calling)",
    description: "AI-powered appointment confirmation calls via QBX. Future integration.",
    version: "0.1.0",
    category: "telephony",
    capabilities: ["push", "real_time"],
    authMethod: "api_key",
    readiness: "future",
    rateLimitPerMinute: 10,
    requiredScopes: [],
    docsUrl: "/docs/integrations/qbx-voice",
  },

  // --- CRM ---
  "hubspot-crm": {
    id: "hubspot-crm",
    name: "HubSpot CRM",
    description: "Sync bookings to HubSpot contacts and deals. Future integration.",
    version: "0.1.0",
    category: "crm",
    capabilities: ["push", "sync"],
    authMethod: "oauth2",
    readiness: "future",
    rateLimitPerMinute: 100,
    requiredScopes: ["crm.objects.contacts.write"],
    docsUrl: "/docs/integrations/hubspot",
  },
  "zoho-crm": {
    id: "zoho-crm",
    name: "Zoho CRM",
    description: "Push booking data to Zoho CRM modules. Future integration.",
    version: "0.1.0",
    category: "crm",
    capabilities: ["push"],
    authMethod: "oauth2",
    readiness: "future",
    rateLimitPerMinute: 100,
    requiredScopes: ["ZohoCRM.modules.ALL"],
    docsUrl: "/docs/integrations/zoho",
  },

  // --- Notifications ---
  resend: {
    id: "resend",
    name: "Resend (Email)",
    description:
      "REMOVED (email decision 2026-11-28, enforced 2026-12-12): all mail goes through SMTP. The Resend transport was deleted; a stored Resend key sends nothing.",
    version: "1.2.0",
    category: "notifications",
    capabilities: ["push"],
    authMethod: "api_key",
    readiness: "future",
    rateLimitPerMinute: 60,
    requiredScopes: [],
    docsUrl: "/docs/integrations/resend",
  },
  smtp: {
    id: "smtp",
    name: "SMTP email",
    description:
      "Transactional email via platform SMTP (nodemailer) — the only email transport. Off by default (NOTIFY_EMAIL_PROVIDER_ENABLED).",
    version: "1.0.0",
    category: "notifications",
    capabilities: ["push"],
    authMethod: "api_key",
    readiness: "production",
    rateLimitPerMinute: 60,
    requiredScopes: [],
    docsUrl: "/docs/integrations/smtp",
  },
};

// --- Registry Helpers ---

export function getAllIntegrations(): IntegrationDefinition[] {
  return Object.values(INTEGRATION_REGISTRY);
}

export function getIntegrationsByCategory(category: IntegrationCategory): IntegrationDefinition[] {
  return Object.values(INTEGRATION_REGISTRY).filter((i) => i.category === category);
}

export function getProductionIntegrations(): IntegrationDefinition[] {
  return Object.values(INTEGRATION_REGISTRY).filter((i) => i.readiness === "production");
}

export function getIntegration(id: string): IntegrationDefinition | null {
  return INTEGRATION_REGISTRY[id] ?? null;
}

export function getCapabilityMatrix(): {
  category: IntegrationCategory;
  integrations: {
    id: string;
    sync: boolean;
    push: boolean;
    pull: boolean;
    webhooks: boolean;
    twoWay: boolean;
  }[];
}[] {
  const categories: IntegrationCategory[] = [
    "calendar",
    "payments",
    "telephony",
    "crm",
    "notifications",
  ];
  return categories.map((cat) => ({
    category: cat,
    integrations: getIntegrationsByCategory(cat).map((i) => ({
      id: i.id,
      sync: i.capabilities.includes("sync"),
      push: i.capabilities.includes("push"),
      pull: i.capabilities.includes("pull"),
      webhooks: i.capabilities.includes("webhooks"),
      twoWay: i.capabilities.includes("two_way"),
    })),
  }));
}
