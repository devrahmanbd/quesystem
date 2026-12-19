/**
 * Truthful integration catalogue (audit 2026-12-19).
 *
 * The integrations page used to hardcode 25 integrations as "live" with
 * zero backend reads — Stripe/PayPal/Twilio/UltraMsg/Resend/Zoom/
 * HubSpot/SAML/SCIM and more — while payments are parked, notification
 * channels ship off, outbound webhook delivery is disabled, Resend was
 * removed as the email adapter, UltraMsg is deliberately absent, and
 * the SAML/SCIM cards linked to a dead admin page. Fabricated liveness
 * is exactly what the product definition forbids.
 *
 * Every status here is derived from a real signal gathered server-side
 * (calendar/feed rows for this workspace, stored payment accounts,
 * platform channel enable switches, platform Zoom/SMTP/GTM
 * configuration presence) or is an honest "not available yet" for
 * capabilities that do not ship in beta. Nothing is labelled live,
 * connected, or on without that signal.
 */

export type IntegrationStatus =
  "connected" | "not_connected" | "on" | "off" | "not_available" | "platform";

export interface IntegrationSignals {
  /** staff_calendar_connections providers present for the workspace. */
  calendarProviders: string[];
  /** external_calendar_feeds kinds present ("ical" | "caldav"). */
  feedKinds: string[];
  /** payment_accounts providers with stored account details. */
  paymentProviders: string[];
  /** Platform channel enable switches (NOTIFY_*_PROVIDER_ENABLED). */
  channels: { email: boolean; sms: boolean; whatsapp: boolean };
  /** Platform SMTP credentials present (presence only, never values). */
  smtpConfigured: boolean;
  /** Platform Zoom server-to-server credentials present. */
  zoomConfigured: boolean;
  /** A GTM container id is configured for the public site. */
  gtmConfigured: boolean;
}

export interface IntegrationEntry {
  name: string;
  category: string;
  status: IntegrationStatus;
  statusLabel: string;
  detail: string;
  to?: string;
}

const LABELS: Record<IntegrationStatus, string> = {
  connected: "Connected",
  not_connected: "Not connected",
  on: "On",
  off: "Off",
  not_available: "Not available yet",
  platform: "Platform-operated",
};

function entry(
  name: string,
  category: string,
  status: IntegrationStatus,
  detail: string,
  to?: string,
  statusLabel?: string,
): IntegrationEntry {
  return { name, category, status, statusLabel: statusLabel ?? LABELS[status], detail, to };
}

export function deriveIntegrationCatalogue(signals: IntegrationSignals): IntegrationEntry[] {
  const googleCalendar = signals.calendarProviders.includes("google");
  const microsoftCalendar = signals.calendarProviders.includes("microsoft");
  const hasFeed = signals.feedKinds.length > 0;
  const paymentsDetail = (provider: string) =>
    signals.paymentProviders.includes(provider)
      ? "Account details are stored, but charging is off: payments are deferred in beta, so no charge, deposit, or refund can run."
      : "Payments are deferred in beta. No charge, deposit, or refund can run yet.";

  return [
    entry(
      "Google Calendar",
      "Calendar",
      googleCalendar ? "connected" : "not_connected",
      googleCalendar
        ? "A staff Google Calendar is connected for this workspace. Sync state is on the status page."
        : "No staff Google Calendar is connected yet. Connect one in Calendar settings.",
      "/dashboard/calendar",
    ),
    entry(
      "Microsoft Outlook",
      "Calendar",
      microsoftCalendar ? "connected" : "not_connected",
      microsoftCalendar
        ? "A staff Microsoft calendar is connected for this workspace. Sync state is on the status page."
        : "No staff Microsoft calendar is connected yet. Connect one in Calendar settings.",
      "/dashboard/calendar",
    ),
    entry(
      "Calendar feeds (iCal / CalDAV)",
      "Calendar",
      hasFeed ? "connected" : "not_connected",
      hasFeed
        ? "An external calendar feed is connected for this workspace."
        : "No external iCal or CalDAV feed is connected yet.",
      "/dashboard/calendar",
    ),
    entry(
      "Google Meet",
      "Conferencing",
      googleCalendar ? "connected" : "not_connected",
      googleCalendar
        ? "Meet links can be created for meetings hosted by staff with Google Calendar connected."
        : "Meet links need a host with Google Calendar connected. None is connected yet.",
      "/dashboard/meetings",
    ),
    entry(
      "Zoom",
      "Conferencing",
      signals.zoomConfigured ? "on" : "not_available",
      signals.zoomConfigured
        ? "Platform Zoom credentials are configured, so Zoom meeting links can be created from Meetings."
        : "Platform Zoom credentials are not configured, so Zoom meeting links cannot be created.",
      "/dashboard/meetings",
      signals.zoomConfigured ? "Configured" : "Not configured",
    ),
    entry(
      "Microsoft Teams",
      "Conferencing",
      "not_available",
      "Teams meeting links are not available. Meetings support Google Meet, Zoom (when configured), or a manual link.",
      "/dashboard/meetings",
    ),
    entry(
      "Stripe",
      "Payments",
      "not_available",
      paymentsDetail("stripe"),
      "/dashboard/payments",
      "Charging off",
    ),
    entry(
      "PayPal",
      "Payments",
      "not_available",
      paymentsDetail("paypal"),
      "/dashboard/payments",
      "Charging off",
    ),
    entry(
      "Stripe Connect",
      "Payments",
      "not_available",
      "Connect onboarding and fund routing are deferred with payments in beta. QUE charges no commission on a business's own customers.",
      "/dashboard/payments",
      "Charging off",
    ),
    entry(
      "HubSpot",
      "CRM",
      "not_available",
      "CRM sync would run over outbound webhooks, and outbound webhook delivery is not enabled in beta.",
    ),
    entry(
      "Salesforce",
      "CRM",
      "not_available",
      "CRM sync would run over outbound webhooks, and outbound webhook delivery is not enabled in beta.",
    ),
    entry(
      "Pipedrive",
      "CRM",
      "not_available",
      "CRM sync would run over outbound webhooks, and outbound webhook delivery is not enabled in beta.",
    ),
    entry(
      "Email (SMTP)",
      "Email & messaging",
      signals.channels.email && signals.smtpConfigured ? "on" : "off",
      signals.channels.email && signals.smtpConfigured
        ? "Email is the enabled notification channel, sent through the platform SMTP setup."
        : signals.channels.email
          ? "The email channel switch is on, but platform SMTP is not configured, so email cannot send."
          : "The email channel switch is off, so notification email is suppressed, not sent.",
      "/dashboard/communications",
    ),
    entry(
      "SMS (Twilio)",
      "Email & messaging",
      signals.channels.sms ? "on" : "off",
      signals.channels.sms
        ? "The SMS channel switch is on. Sends still need configured Twilio credentials and the business's own SMS switches."
        : "SMS is off in beta. Confirmation and reminder texts are recorded as suppressed, not sent.",
      "/dashboard/communications",
    ),
    entry(
      "WhatsApp (Meta)",
      "Email & messaging",
      signals.channels.whatsapp ? "on" : "off",
      signals.channels.whatsapp
        ? "The WhatsApp channel switch is on. Sends still need Meta template configuration."
        : "WhatsApp is off in beta. WhatsApp notifications are recorded as suppressed, not sent.",
      "/dashboard/communications",
    ),
    entry(
      "Zapier",
      "Automation",
      "not_available",
      "Automation tools connect over outbound webhooks, and outbound webhook delivery is not enabled in beta.",
    ),
    entry(
      "Make",
      "Automation",
      "not_available",
      "Automation tools connect over outbound webhooks, and outbound webhook delivery is not enabled in beta.",
    ),
    entry(
      "n8n",
      "Automation",
      "not_available",
      "Automation tools connect over outbound webhooks, and outbound webhook delivery is not enabled in beta.",
    ),
    entry(
      "Outbound webhooks",
      "Automation",
      "not_available",
      "Webhook endpoints can be registered, but delivery is disabled pending governed delivery controls. Nothing is sent to registered endpoints.",
    ),
    entry(
      "SAML SSO",
      "Identity",
      "not_available",
      "Enterprise single sign-on is not available in beta. Sign-in is email and password.",
    ),
    entry(
      "SCIM 2.0",
      "Identity",
      "not_available",
      "Automated user provisioning is not available in beta.",
    ),
    entry(
      "Google Tag Manager",
      "Analytics",
      signals.gtmConfigured ? "platform" : "not_connected",
      signals.gtmConfigured
        ? "A GTM container is configured for the public site by the platform. It is not a per-workspace connection."
        : "No GTM container is configured for the public site.",
      "/dashboard/analytics",
      signals.gtmConfigured ? "Configured by platform" : "Not configured",
    ),
    entry(
      "Error tracking",
      "Analytics",
      "platform",
      "Error tracking is operated by the platform. There is no per-workspace connection or status to manage here.",
    ),
    entry(
      "Metrics & dashboards",
      "Analytics",
      "platform",
      "Platform metrics and dashboards are operated by the platform. There is no per-workspace connection or status to manage here.",
    ),
  ];
}
