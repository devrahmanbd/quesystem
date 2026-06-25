export type MarketingPage = {
  slug: string;
  eyebrow: string;
  title: string;
  lede: string;
  description: string;
  sections: { heading: string; body: string }[];
  features: { t: string; d: string }[];
  metrics?: { label: string; value: string }[];
  cta?: { title: string; body: string; href: string; label: string };
};

export const platformPages: Record<string, MarketingPage> = {
  "booking-engine": {
    slug: "booking-engine",
    eyebrow: "Platform · Booking engine",
    title: "A booking engine built for real schedules",
    lede: "Real-time availability, smart buffers, multi-staff routing, group events, recurring sessions and waitlists — all from one calendar your team actually wants to open.",
    description: "Modern booking engine for service businesses: availability, buffers, group events, recurring rules, waitlists, deposits.",
    sections: [
      { heading: "Availability that respects your day", body: "Working windows per staff member, location and service. Layered blackouts for holidays, training and personal time. Buffers before and after every appointment so back-to-back never means burned-out." },
      { heading: "One calendar, many flows", body: "1:1 sessions, group classes, ticketed events and recurring programs share a single timeline. Capacity, party size and rebooking rules live with the service — not in a spreadsheet." },
      { heading: "Two-way sync, no double bookings", body: "Connect Google, Outlook and iCloud per staff member. External events become read-only busy blocks. Our database stays the source of truth so confirmations never lie." },
    ],
    features: [
      { t: "Smart availability", d: "Working hours, blackouts, buffers, lead time and notice windows." },
      { t: "Group & ticketed events", d: "Fixed start/end with capacity, party-size and waitlist support." },
      { t: "Recurring bookings", d: "Weekly programs, packages and series with one-click rescheduling." },
      { t: "Deposits & no-shows", d: "Hold cards, charge deposits, auto-cancel on no-show." },
      { t: "Multi-staff routing", d: "Round-robin, preferred staff or any-available with skill matching." },
      { t: "Embeddable widget", d: "One script tag drops the booking flow on any site, in any language." },
    ],
    metrics: [
      { label: "Faster checkout", value: "3.4×" },
      { label: "No-show reduction", value: "62%" },
      { label: "Avg. setup time", value: "11 min" },
    ],
  },
  "headless-cms": {
    slug: "headless-cms",
    eyebrow: "Platform · Headless CMS",
    title: "A CMS for teams that ship",
    lede: "Markdown and visual blocks side by side. Schedule, version, translate and publish from one calm editor — with SEO, schema and sitemaps generated automatically.",
    description: "Headless CMS with markdown editor, visual page builder, scheduling, version history, SEO and auto-generated sitemaps.",
    sections: [
      { heading: "Two editors, one source of truth", body: "Write long-form posts in markdown with live preview, or compose landing pages with the drag-and-drop builder. Both feed the same content model, search index and sitemap." },
      { heading: "Workflow that scales", body: "Drafts, scheduled publishing, full version history, audit log and role-based permissions. Roll back any change in two clicks." },
      { heading: "SEO without plugins", body: "Per-page meta, Open Graph, Twitter cards, JSON-LD schema, canonical tags, redirects and an auto-regenerating sitemap.xml. Robots and structured data update on every publish." },
    ],
    features: [
      { t: "Markdown & visual", d: "Long-form writer and Elementor-style page builder share one model." },
      { t: "Scheduled publishing", d: "Pick a date — we publish, ping the sitemap and warm caches." },
      { t: "Version history", d: "Diff, restore and audit every change with author and timestamp." },
      { t: "Media library", d: "Server-side image optimization, WebP and responsive sizes." },
      { t: "SEO panel", d: "Yoast-style scoring with E-E-A-T and readability signals." },
      { t: "Roles & permissions", d: "Granular access for writers, editors and approvers." },
    ],
  },
  payments: {
    slug: "payments",
    eyebrow: "Platform · Payments",
    title: "Payments that close the loop",
    lede: "Take deposits, full payments, packages and tips with Stripe. Coupons, wallets, refunds and reconciliation are first-class — not afterthoughts.",
    description: "Stripe-powered payments with deposits, coupons, wallets, refunds and full reconciliation.",
    sections: [
      { heading: "Charge the way you sell", body: "One-time, deposits, balances, packages, memberships and tips — configured per service. Customers see the right amount at the right moment." },
      { heading: "Coupons, wallets, gift cards", body: "Build promotions with usage caps, expiries and per-customer limits. Issue credit, refund to wallet and let regulars top up." },
      { heading: "Reconciliation without the spreadsheet", body: "Every booking links to its charge, refund and payout. Export to CSV or pipe into your accounting stack via webhook." },
    ],
    features: [
      { t: "Stripe Checkout", d: "Hosted, PCI-compliant, supports Apple Pay and Google Pay." },
      { t: "Coupons engine", d: "Percent, fixed, capped, scoped — with redemption analytics." },
      { t: "Wallet ledger", d: "Per-customer credit with full audit trail." },
      { t: "Auto refunds", d: "Webhook-driven refunds keep bookings and ledger in sync." },
      { t: "Multi-currency", d: "Sell in the customer's currency, settle in yours." },
      { t: "Webhooks", d: "Signed events for charges, refunds and disputes." },
    ],
  },
  analytics: {
    slug: "analytics",
    eyebrow: "Platform · Analytics",
    title: "The numbers owners actually open",
    lede: "Revenue, occupancy, funnel drop-off, no-show rate and staff utilization — on one screen, refreshed in real time, with GTM and BI exports baked in.",
    description: "Built-in analytics for revenue, occupancy, funnel, no-shows and staff utilization with GTM and BI exports.",
    sections: [
      { heading: "One screen, the whole business", body: "Revenue, bookings, conversion, no-show rate, average ticket and staff utilization in a single dashboard tuned for owners — not data engineers." },
      { heading: "Funnel & attribution", body: "See where customers drop off — search, service page, calendar, checkout. Tag campaigns and watch first-touch and last-touch revenue side by side." },
      { heading: "Pipe it anywhere", body: "Native Google Tag Manager, Meta Pixel and Plausible. Export to BigQuery, Snowflake or CSV. Prometheus and Grafana for the platform team." },
    ],
    features: [
      { t: "Live dashboard", d: "Owner-friendly KPIs refreshed in real time." },
      { t: "Funnel analytics", d: "Drop-off at every step from impression to confirmation." },
      { t: "Cohorts & LTV", d: "Retention, repeat-rate and lifetime value by segment." },
      { t: "GTM & Pixel", d: "Drop in container IDs — events fire automatically." },
      { t: "Exports", d: "CSV, BigQuery and Snowflake destinations." },
      { t: "Observability", d: "Prometheus metrics and Grafana embeds for SREs." },
    ],
  },
  integrations: {
    slug: "integrations",
    eyebrow: "Platform · Integrations",
    title: "Plays well with the tools you already pay for",
    lede: "Calendar, payments, comms, marketing, analytics and storage — connected with native integrations, webhooks and a typed API.",
    description: "Native integrations with Google, Stripe, Twilio, Meta, Mailchimp, Zapier and more — plus webhooks and a typed API.",
    sections: [
      { heading: "Calendars & comms", body: "Google, Outlook and iCloud two-way sync per staff. Twilio for SMS, Resend and Postmark for email, WhatsApp Cloud API for chat." },
      { heading: "Marketing & analytics", body: "Mailchimp, ConvertKit and Klaviyo for newsletters. Meta Pixel, Google Tag Manager and Plausible for tracking. UTM-aware booking links." },
      { heading: "Build your own", body: "Signed webhooks for every domain event. A typed REST API with examples. Zapier and Make for the no-code stack." },
    ],
    features: [
      { t: "Google Workspace", d: "Calendar, Meet, Drive and Maps." },
      { t: "Stripe", d: "Checkout, Connect, refunds and webhooks." },
      { t: "Twilio & WhatsApp", d: "SMS, MMS and templated WhatsApp." },
      { t: "Email", d: "Resend, Postmark and SendGrid." },
      { t: "Webhooks", d: "Signed, retried, observable." },
      { t: "Zapier & Make", d: "Hundreds of downstream apps without code." },
    ],
  },
};

export const solutionPages: Record<string, MarketingPage> = {
  "clinics-medspas": {
    slug: "clinics-medspas",
    eyebrow: "Solutions · Clinics & medspas",
    title: "Built for the calm, considered clinic",
    lede: "Intake forms, consent, deposits and reminders — wrapped around a calendar that respects your providers and your patients.",
    description: "Booking, intake forms, consent and payments for clinics, medspas and aesthetic practices.",
    sections: [
      { heading: "Intake that protects everyone", body: "Dynamic intake forms gate the calendar. Consent, allergies and medical history travel with every appointment, encrypted at rest." },
      { heading: "Provider-first scheduling", body: "Per-provider rooms, equipment and treatment durations. Buffers for cleaning and turnover. Re-book series for treatment plans." },
      { heading: "Deposits, no-shows, recoveries", body: "Hold cards on file, charge deposits, auto-cancel no-shows and offer the slot to the waitlist in one click." },
    ],
    features: [
      { t: "Intake & consent", d: "Conditional forms with required signatures." },
      { t: "Treatment plans", d: "Multi-session series with bundled pricing." },
      { t: "Reminders", d: "SMS + email + WhatsApp at owner-set intervals." },
      { t: "Deposits", d: "Stripe holds reduce no-shows by up to 62%." },
      { t: "Per-room scheduling", d: "Capacity for rooms, devices and equipment." },
      { t: "Compliance ready", d: "Audit log, role-based access and data export." },
    ],
  },
  "studios-salons": {
    slug: "studios-salons",
    eyebrow: "Solutions · Studios & salons",
    title: "For studios that sell time and craft",
    lede: "Classes, courses, memberships and 1:1 sessions on one calendar. Memberships, packages and tips that match how studios actually sell.",
    description: "Class scheduling, memberships, packages and tips for salons, fitness studios and creative spaces.",
    sections: [
      { heading: "Classes and chairs in one place", body: "Group classes, recurring courses, ticketed events and chair-based services share one timeline. Capacity, waitlists and substitutes are first-class." },
      { heading: "Memberships and packages", body: "Sell unlimited, capped or class-pack memberships. Auto-billing, paused periods and family plans built in." },
      { heading: "Front-of-house and tips", body: "Walk-ins, tips, retail upsell and end-of-shift cash-out — without a separate POS." },
    ],
    features: [
      { t: "Class scheduling", d: "Capacity, waitlists, substitute instructors." },
      { t: "Memberships", d: "Unlimited, capped, family and corporate plans." },
      { t: "Packages", d: "10-class packs, expirations and gifting." },
      { t: "Tips & retail", d: "Add-on retail and post-service tipping." },
      { t: "Instructor pay", d: "Per-class, per-head or revenue share." },
      { t: "Embeddable schedule", d: "Drop the timetable on any site." },
    ],
  },
  "multi-location-teams": {
    slug: "multi-location-teams",
    eyebrow: "Solutions · Multi-location teams",
    title: "One platform, every location",
    lede: "Shared services, location-specific pricing, regional managers and consolidated reporting. Roll out a new location in an afternoon.",
    description: "Multi-location booking, shared services, regional managers and consolidated reporting.",
    sections: [
      { heading: "Shared, not duplicated", body: "Define services, staff roles, branding and templates once. Override per location only where it matters — pricing, hours, languages." },
      { heading: "Regional managers", body: "Role-based permissions for owners, regional managers, location managers and staff. Audit log on every change." },
      { heading: "Consolidated reporting", body: "Compare locations side-by-side. Roll up revenue, occupancy and NPS across regions. Export to your BI of choice." },
    ],
    features: [
      { t: "Location switcher", d: "Customers and staff pick the right branch." },
      { t: "Service inheritance", d: "Override per-location only what changes." },
      { t: "Regional roles", d: "Granular RBAC across the org chart." },
      { t: "Roll-up reporting", d: "Consolidated KPIs across all branches." },
      { t: "Maps & directions", d: "Multi-branch Google Maps widget." },
      { t: "Bulk operations", d: "Update prices, hours or staff in bulk." },
    ],
  },
  enterprise: {
    slug: "enterprise",
    eyebrow: "Solutions · Enterprise",
    title: "Enterprise without the enterprise drag",
    lede: "SSO, SCIM, audit, custom contracts and a dedicated success engineer. Same calm product, hardened for procurement.",
    description: "Enterprise plan with SSO, SCIM, audit log, DPA, custom SLAs and dedicated success engineering.",
    sections: [
      { heading: "Procurement-ready", body: "DPA, SOC-2 evidence pack, security questionnaire, custom MSA and per-region data residency. We respond in days, not weeks." },
      { heading: "Identity & access", body: "SAML SSO, SCIM provisioning, IP allow-lists and per-tenant audit log streamed to your SIEM." },
      { heading: "Dedicated support", body: "Named success engineer, quarterly business reviews, custom SLA and a private Slack or Teams channel." },
    ],
    features: [
      { t: "SSO & SCIM", d: "Okta, Azure AD, Google Workspace, JumpCloud." },
      { t: "Audit log", d: "Streamed to Splunk, Datadog or your SIEM." },
      { t: "Data residency", d: "EU, US and APAC regions on request." },
      { t: "Custom SLAs", d: "Uptime, response and resolution targets." },
      { t: "Sandbox tenants", d: "UAT and staging tenants included." },
      { t: "Migration help", d: "Hands-on data import from legacy tools." },
    ],
  },
};
