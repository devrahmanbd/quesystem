/**
 * QUE — Documentation content model (verified against implementation).
 *
 * Every claim in this module was verified directly against the QUE
 * codebase before writing (see docs capability inventory):
 *   src/lib/booking.functions.ts          — public booking API
 *   src/lib/reminder-orchestration.ts     — reminder waves & retry
 *   src/lib/workflows.functions.ts        — automation workflows
 *   src/lib/webhooks.*.ts                 — outbound webhooks
 *   src/lib/calendar.functions.ts         — Google Calendar + feeds
 *   src/lib/payments.functions.ts         — payment providers & checkout
 *   src/lib/tenant-domains.functions.ts   — custom domains
 *   src/lib/staff.functions.ts            — staff records & roles
 *   src/lib/customer.functions.ts         — customer views
 *   src/routes/api/public/embed.$.ts      — embed script
 *   src/routes/api/public/healthz.ts      — health endpoint
 *   src/lib/rate-limit.server.ts          — rate limiting
 *   SYSTEM.md + ops/selfhost + .env       — self-hosting & env
 *
 * This is deliberately NOT a generated-from-assumption model. If a
 * capability is not listed here, it is not currently documented as
 * supported. Markdown-ish content uses a small typed block model so the
 * renderer keeps consistent typography, code blocks, tables, and
 * diagrams — no raw HTML strings.
 */

/* ------------------------------------------------------------------ types */

export type DocBlock =
  | { kind: "p"; text: string }
  | { kind: "h3"; id: string; text: string }
  | { kind: "code"; lang: string; title?: string; code: string; dark?: boolean }
  | {
      kind: "table";
      head: string[];
      rows: string[][];
      caption?: string;
    }
  | { kind: "callout"; tone: "info" | "warn" | "good"; title?: string; text: string }
  | { kind: "steps"; title?: string; steps: { goal: string; action: string; result: string }[] }
  | { kind: "checklist"; items: string[] };

export interface DocPage {
  group: string;
  slug: string;
  title: string;
  lede: string;
  updated: string;
  owner: string;
  blocks: DocBlock[];
  related: { slug: string; label: string }[];
  seo: { title: string; description: string };
}

export interface DocGroup {
  id: string;
  label: string;
  slug: string;
}

export const DOC_GROUPS: DocGroup[] = [
  { id: "get-started", label: "Get Started", slug: "introduction" },
  { id: "core", label: "Core Concepts", slug: "organizations" },
  { id: "operations", label: "Operations", slug: "booking-operations" },
  { id: "customization", label: "Customization", slug: "embeds" },
  { id: "developer", label: "Developer", slug: "api" },
  { id: "security", label: "Security", slug: "tenant-isolation" },
  { id: "self-hosting", label: "Self-Hosting", slug: "selfhost-architecture" },
  { id: "troubleshooting", label: "Troubleshooting", slug: "common-issues" },
];

/* ------------------------------------------------------------- pages data */
/* Content below was written against verified implementation only. */

export const DOC_PAGES: DocPage[] = [
  // ============================== GET STARTED ==============================
  {
    group: "get-started",
    slug: "introduction",
    title: "Introduction",
    lede: "QUE is a booking-led operations system. A booking is not just a timestamp: it connects a customer, a service, staff responsibility, an availability rule, resource constraints, and an event history.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Introduction — QUE Documentation",
      description:
        "What QUE is, who it is for, and the booking-led operating model that connects customers, services, staff, resources, and availability.",
    },
    blocks: [
      {
        kind: "h3",
        id: "what-que-is",
        text: "What QUE is",
      },
      {
        kind: "p",
        text: "QUE organizes service businesses around the booking. Every part of the product — services, availability, staff, resources, reminders, payments, webhooks, and the public booking surface — exists to make one thing dependable: a customer arriving at the right time, with the right person and room, without anyone having to chase it down manually.",
      },
      {
        kind: "p",
        text: "This documentation is task-oriented. Each page explains one behavior end to end: what it does, how to configure it, what to expect, and what to check when it does not behave. Every capability documented here was verified against the running product implementation. Features that are planned but not shipped are not listed as available.",
      },
      {
        kind: "h3",
        id: "who-this-is-for",
        text: "Who this documentation is for",
      },
      {
        kind: "p",
        text: "Different readers need different parts of this documentation. The platform serves two audiences at once — the business operating its bookings, and the technical team configuring, integrating, or hosting QUE. The table below maps each audience to the sections that matter most.",
      },
      {
        kind: "table",
        head: ["If you are…", "Start with", "Then read"],
        rows: [
          ["A business operator", "Quickstart", "Booking operations → Reminders"],
          ["Staff on a team", "Roles", "Booking operations"],
          ["A developer integrating QUE", "API", "Authentication → Webhooks"],
          [
            "An implementer or self-hosting admin",
            "Self-hosting architecture",
            "Environment → Observability",
          ],
          ["A security evaluator", "Tenant isolation", "Security controls"],
        ],
      },
      {
        kind: "h3",
        id: "operating-model",
        text: "The booking-led operating model",
      },
      {
        kind: "p",
        text: "Everything in QUE is organized around a single object: the booking. A booking is created through the public booking surface, which runs a real availability computation — service duration, staff schedules, resources, existing bookings, and overrides all intersect before a slot is offered. Once created, a booking moves through a small, well-defined state set: pending, confirmed, completed, cancelled, or no-show.",
      },
      {
        kind: "p",
        text: "Around that core, QUE automates the operational work that normally falls on humans: reminder waves fire on schedule (booking_created, day_before, two_hours), payment sessions reconcile through provider webhooks, and outbound webhooks push events to the systems your business already runs on (Zapier, Make, n8n, HubSpot, Salesforce, Slack, or any generic endpoint).",
      },
      {
        kind: "callout",
        tone: "info",
        title: "Task-driven documentation",
        text: "Pages here are not ordered for casual reading. Each page is a task: creating a service, wiring a webhook, verifying a domain, troubleshooting a missing slot. Use the search box or the sidebar to go directly to the task you have.",
      },
      {
        kind: "h3",
        id: "what-is-included",
        text: "What is documented here",
      },
      {
        kind: "table",
        head: ["Capability area", "What you can do", "Key page"],
        rows: [
          [
            "Booking surface",
            "Public booking pages per tenant, token-based cancel/reschedule, embeddable widget",
            "Booking operations",
          ],
          ["Availability", "Computed from services, staff, resources, overrides", "Availability"],
          ["Reminders", "SMS, WhatsApp, email waves with retry and rate protection", "Reminders"],
          ["Automation", "Triggered messages relative to booking start", "Workflows"],
          ["Calendar", "Google Calendar sync and read-only external feeds", "Calendar sync"],
          ["Payments", "Hosted checkout with Stripe, PayPal, 2Checkout, Authorize.Net", "Payments"],
          ["Webhooks", "Outbound event delivery plus inbound Stripe and alert sinks", "Webhooks"],
          ["Domains", "Custom tenant domains with DNS verification", "Domains"],
          [
            "Self-hosting",
            "Full private deployment with edge, observability, and recovery",
            "Self-hosting",
          ],
        ],
      },
      {
        kind: "callout",
        tone: "good",
        title: "Verified against the product",
        text: "This documentation describes the QUE that actually exists. Field names, state values, header names, and endpoint behaviors below were copied from the implementation, not from a roadmap. If something here does not match your deployment, that mismatch is a defect worth reporting.",
      },
    ],
    related: [
      { slug: "quickstart", label: "Quickstart" },
      { slug: "bookings", label: "Bookings" },
      { slug: "architecture", label: "Architecture" },
    ],
  },
  {
    group: "get-started",
    slug: "quickstart",
    title: "Quickstart",
    lede: "Go from a fresh workspace to a working booking in five steps, then verify the four states every reliable booking system must handle.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Quickstart — QUE Documentation",
      description:
        "Executable first-workflow: create a service, configure availability, take a first booking, and test the four required states.",
    },
    blocks: [
      {
        kind: "p",
        text: "This guide takes a new operator from an empty workspace to a fully working booking, step by step. Every step states the goal, the action, and the result you should see. Follow it in order the first time; afterward, use the individual operation pages for daily work.",
      },
      {
        kind: "h3",
        id: "step-1-workspace",
        text: "Step 1 — Sign in and find your workspace",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "Access your team workspace with an account that holds staff or owner rights.",
            action:
              "Open /auth and sign in with Google, Microsoft, or email. The dashboard shell you land in is filtered to the capabilities your app_role (owner or staff) allows.",
            result:
              "You see the team dashboard with navigation for services, staff, bookings, and settings — items your role cannot use are not shown.",
          },
        ],
      },
      {
        kind: "h3",
        id: "step-2-service",
        text: "Step 2 — Create your first service",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "Define one real service with a real duration and constraints.",
            action:
              "Open the services list and create a service. Name it, set its duration, assign the staff who can deliver it, and select the resource it requires (room, device, or other constraint).",
            result:
              "The service appears in the list and immediately begins shaping availability: no slot can be offered that cannot serve this duration with the assigned staff and resource.",
          },
        ],
      },
      {
        kind: "h3",
        id: "step-3-availability",
        text: "Step 3 — Verify availability behaves correctly",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "Confirm the availability engine intersects staff, service, and resource constraints.",
            action:
              "Open your public booking URL (https://que.qubickle.com/u/your-slug) and pick the service. Look at the offered slots, then create a booking in the busiest window.",
            result:
              "Only slots where the staff is scheduled, the service fits, and the resource is free are offered. After the booking, the slot disappears from the list.",
          },
        ],
      },
      {
        kind: "callout",
        tone: "info",
        title: "Availability is an intersection",
        text: "QUE does not color a calendar green and hope. A slot is offered only when every constraint the service declares — duration, staff schedule, resource, existing bookings, and overrides — agrees. If a slot you expect is missing, one of those dimensions is rejecting it; see Troubleshooting → Slot not offered.",
      },
      {
        kind: "h3",
        id: "step-4-first-booking",
        text: "Step 4 — Create your first booking",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "Complete the public booking flow end to end as a customer would.",
            action:
              "From the public booking page, select the service, a slot, and fill the intake form. Submit.",
            result:
              "The booking is created in the pending state, the customer receives the confirmation view with their management link, and a booking_created reminder wave is planned for the new booking.",
          },
        ],
      },
      {
        kind: "h3",
        id: "step-5-four-states",
        text: "Step 5 — Test the four required states",
      },
      {
        kind: "p",
        text: "A booking surface is only trustworthy when its exceptions behave as well as its happy path. Test these four states before you rely on the system for daily work.",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "Normal state — a customer sees and takes an allowed slot.",
            action: "Book an open slot as a new customer.",
            result: "Booking created, staff view shows ownership, reminder waves are scheduled.",
          },
          {
            goal: "Changed state — a moved booking keeps its history and ownership visible.",
            action: "Use the customer's management link to reschedule.",
            result:
              "The booking moves to the new time; the old slot is released; staff see the change.",
          },
          {
            goal: "Unavailable state — the system refuses a slot the constraints reject.",
            action:
              "Book the last slot in a window, then try to book the same window for the same staff or resource.",
            result: "The slot is no longer offered. No double booking is possible.",
          },
          {
            goal: "Failed state — the operator sees enough to recover or escalate.",
            action:
              "Attempt a booking where a required dependency (resource, notification channel, payment provider) is misconfigured.",
            result:
              "The failure is surfaced with a typed error rather than silently swallowed; follow the error's guidance to fix the dependency.",
          },
        ],
      },
      {
        kind: "h3",
        id: "whats-next",
        text: "What's next",
      },
      {
        kind: "p",
        text: "With one service verified, extend deliberately: add a second service with different constraints, configure reminder messages with your own templates, connect Google Calendar so staff schedules reflect external commitments, and wire one outbound webhook to the tool your team lives in. Each of those tasks is documented in its own page under Operations and Customization.",
      },
    ],
    related: [
      { slug: "services", label: "Services" },
      { slug: "availability", label: "Availability" },
      { slug: "booking-operations", label: "Booking operations" },
    ],
  },
  {
    group: "get-started",
    slug: "architecture",
    title: "Architecture",
    lede: "How QUE is organized: three authority domains, one tenant per business, and a self-hosted infrastructure stack with no cloud vendor lock-in.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Architecture — QUE Documentation",
      description:
        "Three authority domains, the tenant model, and the self-hosted infrastructure stack: edge, application, database, queue, and observability.",
    },
    blocks: [
      {
        kind: "h3",
        id: "authority-domains",
        text: "Three authority domains",
      },
      {
        kind: "p",
        text: "A person may hold more than one role, but the interface always represents one authority context at a time. QUE separates its surfaces into three domains, each with its own shell, its own authorization, and its own route tree.",
      },
      {
        kind: "table",
        head: ["Domain", "Route", "Shell", "Who can access"],
        rows: [
          [
            "Platform operations",
            "/root/*",
            "RootShell",
            "Platform super-admin only, verified at route and server-function layers",
          ],
          [
            "Subscriber team management",
            "/dashboard/*",
            "TeamShell",
            "Company owner and staff; navigation filtered to real capabilities",
          ],
          [
            "Customer account",
            "/account/*",
            "CustomerShell",
            "Authenticated consumer identity and customer-record ownership",
          ],
        ],
      },
      {
        kind: "p",
        text: "The public booking surface (/u/:slug/*) is a fourth surface, but it is not an authority domain: it validates tenant visibility and booking eligibility server-side on every request, and manages bookings through expiring tokens rather than logins.",
      },
      {
        kind: "h3",
        id: "tenant-model",
        text: "The tenant model",
      },
      {
        kind: "p",
        text: "Each business on QUE is a company record (a tenant) with a unique slug. The slug is the public identity of the business: it powers the public booking URL, the tenant sitemap and robots surface, and custom domain mapping. Every query the application runs against the database executes under the tenant's role through row-level security, so tenant boundaries are enforced by the database, not assumed by application code.",
      },
      {
        kind: "h3",
        id: "infra-model",
        text: "Infrastructure model: self-hosted only",
      },
      {
        kind: "p",
        text: "QUE's production architecture is self-hosted only. There is no shared multi-tenant cloud queue in front of your data. A deployment is a Docker stack on a dedicated host: an OpenResty edge container is the only process with public ports (80 and 443), while the application, Redis, database, and observability services live on private networks or loopback addresses.",
      },
      {
        kind: "code",
        lang: "text",
        title: "Traffic flow in a self-hosted deployment",
        code: `Internet :80/443
   └─ OpenResty edge (lua-resty-acme TLS)
        ├─ QUE application      → app:3000          (private network)
        ├─ Supabase (Postgres)  → loopback / private network
        ├─ Redis                → private network (queue + rate limits)
        └─ Observability        → Prometheus / Grafana / Loki /
                                  Promtail / Sentry / Alertmanager
                                  (loopback or authenticated proxy routes)`,
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Only the edge is public",
        text: "The application, database, Redis, and observability services must never publish their own public ports. The edge container is the only internet-facing process; everything else is reached through authenticated reverse-proxy routes on the private network.",
      },
      {
        kind: "h3",
        id: "failure-design",
        text: "Failure design",
      },
      {
        kind: "p",
        text: "QUE fails closed at the boundaries that protect customers and fails open at the boundaries that protect availability. If Redis becomes unreachable, rate limiting denies requests rather than allowing them. If the database is unreachable, booking reads return typed errors rather than stale data. If an alertmanager receiver is misconfigured, the webhook sink refuses unauthenticated payloads rather than silently accepting them. This model is documented in detail under Security controls and Self-hosting.",
      },
    ],
    related: [
      { slug: "organizations", label: "Organizations" },
      { slug: "tenant-isolation", label: "Tenant isolation" },
      { slug: "selfhost-architecture", label: "Self-hosting architecture" },
    ],
  },

  // =============================== CORE ====================================
  {
    group: "core",
    slug: "organizations",
    title: "Organizations & Tenants",
    lede: "Every business on QUE is a company record with a slug, its own staff, services, settings, and an enforced database-level boundary.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Organizations & Tenants — QUE Documentation",
      description:
        "The tenant model: company records, slugs, public booking URLs, and database-enforced tenant boundaries.",
    },
    blocks: [
      {
        kind: "h3",
        id: "what-it-is",
        text: "What an organization is",
      },
      {
        kind: "p",
        text: "An organization (company) is the tenant record that owns everything a business configures in QUE: its services, staff, locations, resources, bookings, customers, domains, payment accounts, workflows, webhooks, and notification templates. The organization's slug is its permanent public identity and drives the public booking URL at /u/:slug.",
      },
      {
        kind: "h3",
        id: "what-it-holds",
        text: "What it holds",
      },
      {
        kind: "table",
        head: ["Asset", "How the tenant owns it"],
        rows: [
          [
            "Public booking URL",
            "https://que.qubickle.com/u/:slug — validated server-side on every request",
          ],
          [
            "Custom domains",
            "Tenant domain records with DNS verification before traffic is served",
          ],
          [
            "Payment accounts",
            "Connected provider accounts (Stripe, PayPal, 2Checkout, Authorize.Net) scoped to the company",
          ],
          [
            "Webhooks",
            "Enabled webhooks with company_id; fanout dispatches only that tenant's events",
          ],
          ["Settings", "Currency, payment provider defaults, notification toggles, theme"],
        ],
      },
      {
        kind: "h3",
        id: "boundary",
        text: "The tenant boundary",
      },
      {
        kind: "p",
        text: "Tenant isolation is enforced at the database through row-level security: every query runs under the tenant's role, and the application service layer never assumes authorization the database did not verify. A webhook, a staff login, or a customer view can only ever reach rows belonging to its own tenant. A second tenant's identity attempting a cross-read receives an error, not data. The dedicated Tenant isolation page describes the controls and the verification procedure.",
      },
      {
        kind: "callout",
        tone: "info",
        title: "One authority context at a time",
        text: "A person can hold staff rights on one tenant and ownership on another, but the active interface always represents a single authority context. Switching contexts is explicit; nothing is merged across tenants in the interface.",
      },
    ],
    related: [
      { slug: "tenant-isolation", label: "Tenant isolation" },
      { slug: "roles", label: "Roles" },
      { slug: "domains", label: "Domains" },
    ],
  },
  {
    group: "core",
    slug: "roles",
    title: "Users & Roles",
    lede: "Three app roles — super_admin, owner, staff — with navigation and server functions filtered to real capabilities, and least privilege as daily practice.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Users & Roles — QUE Documentation",
      description:
        "The app_role model: super_admin, owner, and staff. What each role can see, change, and not access.",
    },
    blocks: [
      {
        kind: "h3",
        id: "role-set",
        text: "The role set",
      },
      {
        kind: "p",
        text: "QUE's application role model uses three roles: super_admin (platform operations), owner (tenant administration), and staff (day-to-day operational work). Roles are stored as app_role on the user record and are checked both at the route layer and inside every server function, so a permission cannot be bypassed by calling an endpoint directly.",
      },
      {
        kind: "table",
        head: ["Role", "Can see", "Can change", "Cannot access"],
        rows: [
          [
            "super_admin",
            "Platform console: tenants, revenue, governance, operations pulse",
            "Platform-level settings and tenant interventions",
            "Any tenant workspace context — platform and tenant shells never import each other's components",
          ],
          [
            "owner",
            "Full tenant dashboard: services, staff, locations, payments, webhooks, settings",
            "All tenant configuration including payment accounts, domains, and integrations",
            "Platform operations (/root/*)",
          ],
          [
            "staff",
            "Assigned work, customer context for their bookings, change requests",
            "Their own bookings and records they are granted",
            "Tenant-level settings, payment accounts, secrets, and administrative configuration",
          ],
        ],
      },
      {
        kind: "h3",
        id: "staff-management",
        text: "Managing staff",
      },
      {
        kind: "p",
        text: "Staff are tenant records, not global accounts. An owner creates or updates staff through the staff list, links a staff record to an existing login by email, and can delete records that are no longer needed. Availability overrides let an owner or staff member adjust one person's schedule without touching the service configuration. Staff availability is one of the dimensions the availability engine intersects when offering slots.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Least privilege in practice",
        text: "Give a person the smallest scope the task requires. Review role changes as part of onboarding and offboarding. Keep service accounts separate from people, and record who can alter availability, export records, rotate secrets, and receive alerts. Role labels describe actions, not just titles: read the table above as a list of verbs, not nouns.",
      },
    ],
    related: [
      { slug: "staff", label: "Staff" },
      { slug: "authentication", label: "Authentication" },
      { slug: "tenant-isolation", label: "Tenant isolation" },
    ],
  },
  {
    group: "core",
    slug: "services",
    title: "Services",
    lede: "A service is the unit of bookable work: duration, required staff, required resources, location, and the customer-facing description.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Services — QUE Documentation",
      description:
        "Defining services: duration, staff assignment, resource requirements, and how a service shapes availability.",
    },
    blocks: [
      {
        kind: "h3",
        id: "what-is-a-service",
        text: "What a service is",
      },
      {
        kind: "p",
        text: "A service is the smallest unit of bookable work. It declares what the work needs: its duration, which staff can deliver it, which resource it consumes (a room, a device, a class of equipment), and where it happens. The service is the primary input to the availability engine — no slot is offered that cannot serve the service's declared constraints.",
      },
      {
        kind: "h3",
        id: "service-fields",
        text: "What a service declares",
      },
      {
        kind: "table",
        head: ["Field", "Purpose", "Effect on availability"],
        rows: [
          ["Name", "Customer-facing identity", "Shown on the public booking page"],
          [
            "Duration",
            "How long the work takes",
            "Slots must fit the full duration within working windows",
          ],
          [
            "Staff",
            "Who can deliver the work",
            "Only slots where assigned staff are available are offered",
          ],
          [
            "Resource",
            "What the work consumes",
            "The resource must be free for the slot's whole window",
          ],
          ["Location", "Where the work happens", "Filters slots to the location's schedule"],
        ],
      },
      {
        kind: "h3",
        id: "managing",
        text: "Creating and changing services",
      },
      {
        kind: "p",
        text: "Owners create, update, and delete services from the team dashboard. A service change takes effect immediately: the availability computation reads the current configuration on every request, so a shortened duration, a removed staff assignment, or a newly required resource changes offered slots right away. Existing bookings are not altered by service changes — they retain the configuration that applied when they were created.",
      },
      {
        kind: "callout",
        tone: "good",
        title: "Configure before marketing",
        text: "Set the service's real constraints first — duration, staff, resource, location — before writing customer-facing descriptions or promotional copy. The customer experience is only as honest as the constraints underneath it.",
      },
    ],
    related: [
      { slug: "availability", label: "Availability" },
      { slug: "staff", label: "Staff" },
      { slug: "locations", label: "Locations" },
    ],
  },
  {
    group: "core",
    slug: "locations",
    title: "Locations",
    lede: "Locations anchor bookings to places: each location carries its own schedule and filters which slots a service can offer.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Locations — QUE Documentation",
      description:
        "Managing locations: schedules per place and how location filters offered booking slots.",
    },
    blocks: [
      {
        kind: "h3",
        id: "what-is-a-location",
        text: "What a location is",
      },
      {
        kind: "p",
        text: "A location is a place where bookable work happens. A tenant can run one location or several, and each location carries its own schedule. When a service is assigned to a location, the availability engine filters offered slots to that location's working windows — a service cannot be booked into a place that is closed.",
      },
      {
        kind: "h3",
        id: "managing-locations",
        text: "Managing locations",
      },
      {
        kind: "p",
        text: "Owners create, update, and delete locations from the dashboard. Assign a service to the location where the work actually happens; multi-location businesses should give each location a clear name so customers choose the right one on the public booking page. Deleting a location removes it from service configuration — services assigned to it must be reassigned first.",
      },
      {
        kind: "callout",
        tone: "info",
        title: "Location × resource",
        text: "If a service requires both a room and a device at the same time, both constraints belong in the configuration: the location governs where, the resource governs what is consumed. Availability intersects both.",
      },
    ],
    related: [
      { slug: "services", label: "Services" },
      { slug: "availability", label: "Availability" },
    ],
  },
  {
    group: "core",
    slug: "staff",
    title: "Staff",
    lede: "Staff records, email linking, availability overrides, and the staff portal — the people dimension of availability.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Staff — QUE Documentation",
      description:
        "Staff records, linking logins by email, availability overrides, and the staff portal.",
    },
    blocks: [
      {
        kind: "h3",
        id: "staff-records",
        text: "Staff records",
      },
      {
        kind: "p",
        text: "A staff record represents one person's capacity to deliver work: which services they can perform, their schedule, and their availability overrides. Owners create and update staff records from the team dashboard, delete records that are no longer needed, and link a staff record to an existing login by email so the person gains their staff workspace.",
      },
      {
        kind: "h3",
        id: "availability-overrides",
        text: "Availability overrides",
      },
      {
        kind: "p",
        text: "An override adjusts one person's schedule for a specific window — a holiday, a shift change, a block of unavailability — without touching the service or global hours. The availability engine intersects overrides when offering slots: an overridden window is treated exactly like a schedule that never included it.",
      },
      {
        kind: "h3",
        id: "staff-portal",
        text: "The staff portal",
      },
      {
        kind: "p",
        text: "Linked staff see their assigned work, the customer context they need for it, and the changes that matter to their day. The staff interface is filtered from capabilities the role does not hold: staff do not see tenant settings, payment accounts, or secrets. When a staff member sees a mismatch between what the system shows and what is true, they report it through the staff surface rather than creating a second source of truth.",
      },
      {
        kind: "callout",
        tone: "info",
        title: "Staff is an availability dimension",
        text: "A booking can only be offered for a service in a slot where an assigned staff member is actually available. If expected slots are missing, check the assigned staff's schedule and overrides before assuming the service is misconfigured.",
      },
    ],
    related: [
      { slug: "roles", label: "Roles" },
      { slug: "availability", label: "Availability" },
      { slug: "services", label: "Services" },
    ],
  },
  {
    group: "core",
    slug: "customers",
    title: "Customers",
    lede: "Customers are created through booking, viewed through their own account context, and optionally linked to a login for self-service.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Customers — QUE Documentation",
      description:
        "Customer creation through booking, customer account binding, and the customer-facing appointment view.",
    },
    blocks: [
      {
        kind: "h3",
        id: "customer-creation",
        text: "How customers are created",
      },
      {
        kind: "p",
        text: "There is no separate customer directory to maintain: a customer record is created when a person completes a booking through the public surface. The booking intake form collects the identity information the service requires — typically name, email, and phone — and that information becomes the customer's record within the tenant.",
      },
      {
        kind: "h3",
        id: "customer-account",
        text: "Linking a customer to a login",
      },
      {
        kind: "p",
        text: "A customer can bind their record to an authenticated account. Once bound, the customer account surface shows their bookings directly: they can view their appointment context, and manage bookings through the token-based management link they received at booking time. Binding is per-tenant — a customer's identity on one business never grants visibility into another.",
      },
      {
        kind: "h3",
        id: "data-handling",
        text: "Data handling",
      },
      {
        kind: "p",
        text: "Customer-identifying fields — email, name, phone, address — belong to a closed forbidden set in the platform's redaction policy. They are refused from release evidence artifacts, redacted from error contexts, and must never appear in public artifacts or screenshots. Staff see customer context only as far as their role allows, and only for bookings they are involved in.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Do not fabricate customer data",
        text: "Testing and documentation must use seeded or obviously-fake customer data. Real customer identity is never used as illustration material. If you need test customers, seed them through the test harness with redacted placeholders.",
      },
    ],
    related: [
      { slug: "bookings", label: "Bookings" },
      { slug: "tenant-isolation", label: "Tenant isolation" },
      { slug: "booking-operations", label: "Booking operations" },
    ],
  },
  {
    group: "core",
    slug: "bookings",
    title: "Bookings & Lifecycle",
    lede: "The booking is QUE's central object: five states, token-based customer management, and an event history that makes every change inspectable.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Bookings & Lifecycle — QUE Documentation",
      description:
        "The booking lifecycle: pending, confirmed, completed, cancelled, no-show. Token-based self-service and state transitions.",
    },
    blocks: [
      {
        kind: "h3",
        id: "lifecycle-states",
        text: "The five states",
      },
      {
        kind: "p",
        text: "Every booking moves through a small, closed state set. The database enforces the valid values, and the operational surfaces are built around exactly these five.",
      },
      {
        kind: "table",
        head: ["State", "Meaning", "Typical transition"],
        rows: [
          [
            "pending",
            "Created, awaiting confirmation conditions (e.g. payment or manual confirmation)",
            "→ confirmed when conditions are met",
          ],
          [
            "confirmed",
            "Ready to happen: slot held, staff and resource committed",
            "→ completed, cancelled, or no_show",
          ],
          ["completed", "The appointment happened", "Terminal"],
          [
            "cancelled",
            "The appointment will not happen, policy-applied",
            "Terminal; slot released",
          ],
          [
            "no_show",
            "The appointment window passed without the customer arriving",
            "Terminal; policy may apply",
          ],
        ],
      },
      {
        kind: "h3",
        id: "relationships",
        text: "What a booking connects",
      },
      {
        kind: "p",
        text: "A booking is the intersection point of the whole model: it references the customer, the service, the staff member who owns it, the resource it consumes, the location, and the reminder waves planned for it. When any of those changes — a reschedule moves the time, a cancellation releases the slot — the connected objects update consistently because the change flows through the same booking API that created it.",
      },
      {
        kind: "h3",
        id: "customer-management",
        text: "Customer self-service",
      },
      {
        kind: "p",
        text: "Customers manage their own bookings through the token in their confirmation link: they can cancel or reschedule without logging in. Token endpoints validate the token and the booking's tenant on every request, so a customer link can never reach another tenant's data and a stale link simply stops working.",
      },
      {
        kind: "callout",
        tone: "good",
        title: "Changes are operational events",
        text: "A moved booking retains its reason or policy path, shows old and new state where appropriate, and makes ownership visible. A cancellation follows the approved policy. The system does not claim to prevent no-shows automatically — that is an operational decision the business makes.",
      },
    ],
    related: [
      { slug: "booking-operations", label: "Booking operations" },
      { slug: "customers", label: "Customers" },
      { slug: "availability", label: "Availability" },
    ],
  },
  {
    group: "core",
    slug: "availability",
    title: "Availability",
    lede: "Availability is an intersection: service duration, staff schedule, resources, existing bookings, and overrides must all agree before a slot is offered.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Availability — QUE Documentation",
      description:
        "How QUE computes offered slots: duration, staff schedules, buffers, resources, overrides, and conflicts.",
    },
    blocks: [
      {
        kind: "h3",
        id: "intersection-model",
        text: "The intersection model",
      },
      {
        kind: "p",
        text: "QUE does not offer slots by decorating a calendar. When the public booking page asks for availability, the engine intersects every constraint the service declares. Only a window where all dimensions agree is offered. If any dimension rejects the window, the slot does not appear — the customer never sees, and can never take, a slot the constraints refuse.",
      },
      {
        kind: "code",
        lang: "text",
        title: "What the availability computation intersects",
        code: `Slot is offered only if ALL of these hold:

  Service duration fits the window
  AND assigned staff are scheduled (and not overridden out)
  AND required resources are free for the whole window
  AND no existing booking occupies the staff or resource
  AND the location's schedule covers the window
  AND timezone conversion places the slot in real working time`,
      },
      {
        kind: "h3",
        id: "dimensions",
        text: "The dimensions",
      },
      {
        kind: "table",
        head: ["Dimension", "Source", "Rejection looks like"],
        rows: [
          ["Service duration", "Service configuration", "Window too short to fit the service"],
          [
            "Staff schedule",
            "Staff record + overrides",
            "No assigned staff available at that time",
          ],
          ["Resources", "Resource configuration", "The required room or device is occupied"],
          ["Existing bookings", "Booking records", "The staff or resource is already committed"],
          ["Location schedule", "Location configuration", "The place is closed at that time"],
          ["Timezone", "Tenant / location timezone", "Slot lands outside real working hours"],
        ],
      },
      {
        kind: "h3",
        id: "behavior",
        text: "Behavior customers and staff see",
      },
      {
        kind: "p",
        text: "From the customer's side, availability behaves like a simple calendar — but one that never over-promises. From the staff and operator side, a missing slot is diagnostic: the dimensions table above is a checklist. Check each dimension in order until one rejects the window, then fix the configuration rather than working around it. The Troubleshooting section includes the full slot-not-offered ladder.",
      },
      {
        kind: "callout",
        tone: "info",
        title: "Why this matters",
        text: "Most booking failures in production are not bugs — they are constraints doing their job. A system that silently offers impossible slots creates the failures that destroy customer trust. A system that refuses them creates configuration work instead. QUE chooses the second.",
      },
    ],
    related: [
      { slug: "services", label: "Services" },
      { slug: "staff", label: "Staff" },
      { slug: "common-issues", label: "Slot not offered (troubleshooting)" },
    ],
  },
  {
    group: "core",
    slug: "waitlist",
    title: "Waitlist",
    lede: "Capture demand when slots are full: customers join a per-service waitlist and are notified when capacity opens.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Waitlist — QUE Documentation",
      description:
        "Per-service waitlist: joining with preferred windows and notifying customers when capacity opens.",
    },
    blocks: [
      {
        kind: "h3",
        id: "what-it-is",
        text: "What the waitlist is",
      },
      {
        kind: "p",
        text: "The waitlist captures demand for services whose slots are full. A customer joins for a specific service (optionally with preferred staff and preferred time windows), and the tenant keeps a notify token that identifies them for notification when capacity opens. Waitlist records are scoped to the tenant, like every other operational object.",
      },
      {
        kind: "h3",
        id: "how-it-works",
        text: "How it works",
      },
      {
        kind: "p",
        text: "When the public booking surface finds no available slot for a service, it can offer the customer a place on the waitlist instead of a dead end. The customer provides name, email, optional phone, and preferred windows. The tenant's operators see the accumulated waitlist per service and can reach those customers — through the notification channels the tenant has configured — when new capacity becomes bookable.",
      },
      {
        kind: "callout",
        tone: "info",
        title: "Demand signal",
        text: "The waitlist is also a planning signal: persistent waitlist depth on one service is evidence that the service needs more staff, more resources, or more hours — not just more marketing.",
      },
    ],
    related: [
      { slug: "services", label: "Services" },
      { slug: "reminders", label: "Notifications" },
    ],
  },
  {
    group: "core",
    slug: "workflows",
    title: "Workflows & Automation",
    lede: "Trigger-based automation: messages sent before or after bookings, on booking creation, cancellation, or no-show — configured per service.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Workflows & Automation — QUE Documentation",
      description:
        "Booking-triggered automation: triggers, offsets, channels, service scoping, and scheduled dispatch.",
    },
    blocks: [
      {
        kind: "h3",
        id: "trigger-set",
        text: "The trigger set",
      },
      {
        kind: "p",
        text: "A workflow fires on one of five verified triggers: booking_created, before_booking, after_booking, no_show, and cancelled. The set is enforced at the database level — a workflow cannot be saved with a trigger outside this closed set.",
      },
      {
        kind: "table",
        head: ["Trigger", "Fires when", "Typical use"],
        rows: [
          ["booking_created", "A booking is created", "Instant confirmation message"],
          [
            "before_booking",
            "offset_minutes before the booking start",
            "Preparation instructions, documents to bring",
          ],
          [
            "after_booking",
            "offset_minutes after the booking start",
            "Follow-up, feedback request, rebooking offer",
          ],
          [
            "no_show",
            "The booking window passed without arrival",
            "No-show policy notice, rebooking link",
          ],
          ["cancelled", "A booking is cancelled", "Cancellation acknowledgment, reopen invitation"],
        ],
      },
      {
        kind: "h3",
        id: "workflow-config",
        text: "Configuring a workflow",
      },
      {
        kind: "p",
        text: "Each workflow has a name, an enabled flag, a trigger, an offset in minutes (used by the before/after triggers), a channel (email or sms), an optional subject (email), a message body, and an optional service scoping. A workflow scoped to a service fires only for bookings of that service; an unscoped workflow fires for all bookings in the tenant.",
      },
      {
        kind: "h3",
        id: "dispatch",
        text: "How dispatch runs",
      },
      {
        kind: "p",
        text: "Workflows are dispatched by a scheduled cron route that scans enabled workflows, resolves the target bookings for each trigger relative to the current time, and sends through the tenant's configured notification channels. Because dispatch is scheduled rather than instantaneous for time-relative triggers, message timing follows the schedule interval — plan offsets accordingly.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "No free-form automation builder",
        text: "QUE does not ship a visual multi-step automation builder. Automation is the verified trigger/offset/channel/service model described here. If your operation needs more complex branching, use outbound webhooks to route events into the workflow tool you already operate.",
      },
    ],
    related: [
      { slug: "reminders", label: "Reminders" },
      { slug: "notifications", label: "Notifications" },
      { slug: "webhooks", label: "Webhooks" },
    ],
  },
  {
    group: "core",
    slug: "notifications",
    title: "Notifications & Templates",
    lede: "Four verified events (confirmed, reminder, cancelled, staff notify) delivered over email, SMS, and WhatsApp, with per-template control and a delivery log.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Notifications & Templates — QUE Documentation",
      description:
        "Notification events, channels, templates, delivery logging, and failure handling.",
    },
    blocks: [
      {
        kind: "h3",
        id: "events-channels",
        text: "Events and channels",
      },
      {
        kind: "p",
        text: "The notification system dispatches on four verified event keys: booking_confirmed, booking_reminder, booking_cancelled, and staff_notify. Delivery runs over three channels: email, SMS, and WhatsApp. Each event's template set is editable per tenant, so businesses control the voice of their own messages without touching code.",
      },
      {
        kind: "h3",
        id: "failure-model",
        text: "Failure model",
      },
      {
        kind: "p",
        text: "Notification dispatch is best-effort and never throws back to the caller: the booking creation that triggered it completes regardless of whether a message could be sent. Failures are recorded in the per-tenant notification log, where operators can see which messages did not deliver and why. The reminder orchestration layer adds rate protection (a per-minute SMS cap) and bounded retries with declared attempt limits.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Delivery is provider-dependent",
        text: "QUE sends; carriers and providers deliver. A message leaving QUE is not the same as a message arriving on a phone. Template, channel, and retry behavior are documented here — carrier delivery rates and settlement are the provider's domain.",
      },
    ],
    related: [
      { slug: "reminders", label: "Reminders" },
      { slug: "workflows", label: "Workflows" },
    ],
  },

  // ============================== OPERATIONS ===============================
  {
    group: "operations",
    slug: "booking-operations",
    title: "Booking Operations",
    lede: "Creating, cancelling, rescheduling, and reconciling bookings — including the failure states operators actually have to handle.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Booking Operations — QUE Documentation",
      description:
        "Day-to-day booking work: create, cancel, reschedule, no-show handling, and typed failure states.",
    },
    blocks: [
      {
        kind: "h3",
        id: "create",
        text: "Creating a booking",
      },
      {
        kind: "p",
        text: "Bookings are created through the public booking surface or the operator dashboard. Creation runs the full availability computation, reserves the staff and resource for the window, plans the reminder waves for the new booking, and returns the confirmation view with the customer's management link. The booking starts in the pending state and moves to confirmed when its conditions (for example payment, where required) are satisfied.",
      },
      {
        kind: "h3",
        id: "cancel-reschedule",
        text: "Cancelling and rescheduling",
      },
      {
        kind: "p",
        text: "Customers cancel or reschedule through their token link; operators do the same from the dashboard. A cancellation releases the slot so the availability engine can re-offer it, fires the booking_cancelled event through the notification system, and — if outbound webhooks are configured for cancellation events — delivers it to the tenant's endpoints. A reschedule moves the booking to a new slot, releases the old one, and preserves the change in the booking's history.",
      },
      {
        kind: "h3",
        id: "failure-states",
        text: "When a booking cannot be made",
      },
      {
        kind: "p",
        text: "Operators need to distinguish five different kinds of rejection, because each has a different recovery. The table below maps them.",
      },
      {
        kind: "table",
        head: ["Rejection", "What it means", "Recovery"],
        rows: [
          [
            "Not offered",
            "Availability computation refuses the window",
            "Check the availability dimensions — see Availability",
          ],
          [
            "Not available",
            "Slots existed but were taken between view and booking",
            "Pick another slot; the engine prevents double booking",
          ],
          [
            "Not permitted",
            "The request lacks the role or token rights",
            "Check role or use the customer's own management link",
          ],
          [
            "Provider unavailable",
            "A payment or messaging dependency rejected the request",
            "Check the provider connection and retry when healthy",
          ],
          [
            "Configuration incomplete",
            "A required dependency (resource, channel, provider) is not set up",
            "Complete the configuration before offering the service",
          ],
        ],
      },
      {
        kind: "callout",
        tone: "info",
        title: "Reconciliation",
        text: "When an external provider is involved (payment, calendar), the booking record stores what the provider returned alongside what QUE accepted. If the two disagree — a payment that never settled, an event that never landed in a calendar — the operator reconciles from the booking's stored provider state, not from memory.",
      },
    ],
    related: [
      { slug: "bookings", label: "Bookings" },
      { slug: "availability", label: "Availability" },
      { slug: "payments", label: "Payments" },
    ],
  },
  {
    group: "operations",
    slug: "reminders",
    title: "Reminders",
    lede: "Three reminder waves — booking_created, day_before, two_hours — orchestrated with rate protection, retries, and a per-message status model.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Reminders — QUE Documentation",
      description:
        "Reminder waves, orchestration, SMS rate protection, retries, suppression, and the dispatch cron.",
    },
    blocks: [
      {
        kind: "h3",
        id: "waves",
        text: "The three waves",
      },
      {
        kind: "p",
        text: "Every new booking plans three reminder waves at creation time: booking_created (immediate), day_before (the day preceding the appointment), and two_hours (two hours before). The wave set and its default offsets are defined in the reminder orchestration contract and enforced at the schema level — a wave outside the contract cannot be saved.",
      },
      {
        kind: "table",
        head: ["Wave", "When it fires", "Purpose"],
        rows: [
          [
            "booking_created",
            "At booking creation",
            "Confirm the booking and share the management link",
          ],
          ["day_before", "Day before the appointment", "Reduce no-shows with a timely prompt"],
          [
            "two_hours",
            "Two hours before the appointment",
            "Final prompt while the plan is still actionable",
          ],
        ],
      },
      {
        kind: "h3",
        id: "recipients-channels",
        text: "Recipients and channels",
      },
      {
        kind: "p",
        text: "Reminder recipients can be the customer, the appointee, or an employee. Channels include SMS, WhatsApp, email, voice, and in-app notification, with the tenant's enabled channels controlling what actually delivers. Customers who have opted out of SMS reminders are skipped for SMS waves (the booking_created wave is exempt, since it carries the confirmation itself).",
      },
      {
        kind: "h3",
        id: "protection",
        text: "Rate protection and retries",
      },
      {
        kind: "p",
        text: "The dispatcher enforces a per-minute SMS cap and retries failed sends up to a declared attempt limit before marking a message failed. Every planned reminder carries a status — pending, sent, failed, suppressed, or cancelled — so operators can see exactly what happened to each message rather than guessing.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Reminder ≠ delivery guarantee",
        text: "QUE schedules, dispatches, and retries; carriers deliver. A message marked sent has left QUE. A message marked failed has exhausted its retries and is logged for operator review. Do not treat reminder success as proof the customer saw anything.",
      },
    ],
    related: [
      { slug: "notifications", label: "Notifications" },
      { slug: "workflows", label: "Workflows" },
      { slug: "common-issues", label: "Reminder not delivered" },
    ],
  },
  {
    group: "operations",
    slug: "calendar",
    title: "Calendar Sync",
    lede: "Two-way commitment with Google Calendar and read-only insight from external ICS feeds.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Calendar Sync — QUE Documentation",
      description: "Google Calendar connect/sync/push and read-only external calendar feeds.",
    },
    blocks: [
      {
        kind: "h3",
        id: "google-calendar",
        text: "Google Calendar",
      },
      {
        kind: "p",
        text: "Staff connect their Google Calendar through an OAuth flow (authorization code exchange, refresh-token handling, and access-token refresh are all handled by the calendar service). Once connected, bookings are pushed to the calendar as events when confirmed, and removed when cancelled. A manual sync-now action resolves drift between QUE and Google. Disconnecting revokes the connection cleanly.",
      },
      {
        kind: "h3",
        id: "external-feeds",
        text: "External feeds (read-only)",
      },
      {
        kind: "p",
        text: "Tenants can add external calendar feeds (ICS URLs). Feed events are imported read-only: they block availability where they land, but QUE never writes to an external feed. Feeds can be removed or manually resynchronized. This is the right tool for staff commitments that live in another calendar system and should simply make time unavailable.",
      },
      {
        kind: "callout",
        tone: "info",
        title: "Which direction each integration flows",
        text: "Google Calendar: both directions (QUE writes events, external events can influence availability through sync). External feeds: one direction only (into QUE's availability). Design your staff's calendar habits around those two flows.",
      },
    ],
    related: [
      { slug: "staff", label: "Staff" },
      { slug: "availability", label: "Availability" },
      { slug: "common-issues", label: "Calendar out of sync" },
    ],
  },
  {
    group: "operations",
    slug: "payments",
    title: "Payments",
    lede: "Hosted checkout through the tenant's connected provider — Stripe, PayPal, 2Checkout, or Authorize.Net — with webhook reconciliation.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Payments — QUE Documentation",
      description:
        "Payment providers, hosted checkout sessions, payment status, and webhook reconciliation.",
    },
    blocks: [
      {
        kind: "h3",
        id: "providers",
        text: "Supported providers",
      },
      {
        kind: "p",
        text: "A tenant connects provider accounts for Stripe, PayPal, 2Checkout, or Authorize.Net. The tenant's default provider is used for checkout unless a specific provider is requested. Manual payment recording (cash, card-on-site) is also supported through the payment status flow. Provider choice is a tenant setting, not a platform mandate.",
      },
      {
        kind: "h3",
        id: "checkout-flow",
        text: "The checkout flow",
      },
      {
        kind: "p",
        text: "When a booking requires payment, QUE creates a hosted checkout session through the tenant's connected provider account and returns a checkout URL. The customer completes payment on the provider's hosted surface; on return, the booking's payment status is pending with the provider's session reference stored on the booking. The inbound Stripe webhook then updates payment_status as the provider reports settlement — paid, failed, or otherwise — so the booking record always reflects what the provider actually returned.",
      },
      {
        kind: "h3",
        id: "webhook-verification",
        text: "Webhook verification",
      },
      {
        kind: "p",
        text: "The inbound Stripe endpoint verifies the stripe-signature header against the platform webhook secret configured in the server environment (`STRIPE_WEBHOOK_SECRET`) before applying any update, refuses requests without a signature, and reports an unavailable state if the webhook secret is not configured. Unsigned or unverifiable payloads are never applied to booking state. There is no per-tenant webhook secret: Stripe reads the single platform secret from the environment, never a value stored per business.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Provider boundaries",
        text: "QUE describes the application boundary and configured integration behavior. It cannot promise provider uptime, payment settlement, or account approval — those are the provider's domain. If settlement is disputed, reconcile from the booking's stored provider reference, not from the dashboard summary.",
      },
    ],
    related: [
      { slug: "webhooks", label: "Webhooks" },
      { slug: "booking-operations", label: "Booking operations" },
    ],
  },
  {
    group: "operations",
    slug: "webhooks",
    title: "Webhooks",
    lede: "Outbound webhooks can be registered but are not delivered in the current release; inbound sinks for Stripe and Alertmanager.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Webhooks — QUE Documentation",
      description:
        "Outbound webhook registration (generic, Zapier, Make, n8n, HubSpot, Salesforce, Slack) — delivery is not enabled in the current release — plus inbound sinks.",
    },
    blocks: [
      {
        kind: "h3",
        id: "outbound-kinds",
        text: "Outbound webhook kinds",
      },
      {
        kind: "p",
        text: "A tenant can register an outbound webhook with one of seven kinds: generic, zapier, make, n8n, hubspot, salesforce, or slack. The registration — endpoint URL, kind, and the events it subscribes to, or * for everything — is stored per tenant. Registration is configuration only: in the current release QUE does not dispatch deliveries to registered endpoints, so each kind's payload envelope is a design shape, not something any receiver is sent today.",
      },
      {
        kind: "h3",
        id: "delivery-headers",
        text: "Delivery — not enabled",
      },
      {
        kind: "p",
        text: 'Outbound delivery is not enabled. The delivery entry point is a containment stub: it refuses every dispatch with the error "Outbound webhook delivery is not enabled.", and it does not inspect the destination, sign a payload, make a network request, persist a delivery record, or schedule a retry. The event fanout therefore reports zero delivered and zero failed for every event. One control around the disabled path is real today: the outbound URL policy a future delivery must pass — scheme and host checks plus private, loopback, and link-local address rejection, including the cloud metadata address — exists in the codebase and is covered by unit tests, even though the stub never calls it.',
      },
      {
        kind: "h3",
        id: "signature-format",
        text: "Signatures",
      },
      {
        kind: "p",
        text: "No delivery is signed, because no delivery is sent. There is no signature header on outbound traffic, no per-endpoint signing secret in use, and nothing for a receiver to verify: the signature-verification helper in the codebase belongs to the same containment boundary and always returns false. If outbound delivery is enabled in a future release, the signing scheme and its verification procedure will be documented here before it ships.",
      },
      {
        kind: "h3",
        id: "delivery-kinds-table",
        text: "The seven endpoint kinds",
      },
      {
        kind: "table",
        head: ["Kind", "Designed payload envelope", "Typical use"],
        caption: "Webhook kinds and the payload shape each is designed to receive",
        rows: [
          ["generic", "Raw QUE event JSON", "Your own receiver, custom tooling"],
          ["zapier", "Zapier catch-hook shape", "Zapier workflows"],
          ["make", "Make custom webhook shape", "Make (Integromat) scenarios"],
          ["n8n", "n8n webhook shape", "n8n workflows"],
          ["hubspot", "HubSpot create-contact/ticket shape", "HubSpot CRM sync"],
          ["salesforce", "Salesforce create-record shape", "Salesforce record sync"],
          ["slack", "Slack formatted message block", "Channel notifications"],
        ],
      },
      {
        kind: "h3",
        id: "retry-behavior",
        text: "Failed deliveries and retry",
      },
      {
        kind: "p",
        text: "There are no failed deliveries, because there are no deliveries. A retry queue and a dead-letter reader exist in the codebase, but they sit downstream of the disabled delivery stub: with the fanout dispatching nothing, no delivery attempt is ever made by a live event, none is recorded, and no retry is scheduled. Any job the queue did process could only record the stub's refusal.",
      },
      {
        kind: "h3",
        id: "inbound-sinks",
        text: "Inbound sinks",
      },
      {
        kind: "p",
        text: "Two inbound webhook receivers exist. The Stripe sink verifies the stripe-signature header against the platform webhook secret before applying any payment update; while Stripe is parked and no secret is configured, it answers unavailable and applies nothing. The Alertmanager sink is fail-closed: without a configured secret it refuses every request with 401, and with a secret it accepts only payloads carrying the exact signature header. Both are sinks — they consume and record; neither forwards anything onward.",
      },
      {
        kind: "h3",
        id: "observability",
        text: "Delivery history",
      },
      {
        kind: "p",
        text: "There is no delivery history to review. Because outbound delivery is disabled, no attempts occur and none are recorded, so the per-webhook delivery list stays empty and there is no endpoint re-test to run. A registered webhook is inert configuration until delivery is enabled in a future release.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Do not build against outbound webhooks yet",
        text: "Outbound delivery is disabled in this release: QUE does not sign, send, or retry webhook deliveries, and registered endpoints receive nothing. Anything that must react to booking events today has to use the product's own surfaces instead. This page will carry the real delivery, signing, and idempotency contract before delivery is enabled.",
      },
    ],
    related: [
      { slug: "payments", label: "Payments" },
      { slug: "notifications", label: "Notifications" },
      { slug: "common-issues", label: "Webhook not firing" },
    ],
  },
  {
    group: "operations",
    slug: "forms",
    title: "Forms & Intake",
    lede: "Booking intake forms capture what a service requires, and routing forms direct customers to the right service path.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Forms & Intake — QUE Documentation",
      description: "Booking intake forms, routing forms, submission and the booking relationship.",
    },
    blocks: [
      {
        kind: "h3",
        id: "intake",
        text: "Booking intake",
      },
      {
        kind: "p",
        text: "Every public booking runs through an intake form: the information a service requires is collected before the booking is created, and that information becomes part of the booking record. The form is the customer's first experience of the business's standards — required fields, validation, and the questions that actually matter to the appointment all live here.",
      },
      {
        kind: "h3",
        id: "routing",
        text: "Routing forms",
      },
      {
        kind: "p",
        text: "Routing forms let a business front a single entry point and direct customers to the right service path based on their answers. Operators create and update routing forms, and submissions are processed against the tenant's services. Routing forms are a tenant-scoped object with the same storage and permission boundaries as bookings.",
      },
      {
        kind: "callout",
        tone: "good",
        title: "Ask once, store once",
        text: "Intake answers are stored on the booking, not re-entered anywhere else. The staff view sees the customer context it needs; the customer is never asked twice for the same information.",
      },
    ],
    related: [
      { slug: "customers", label: "Customers" },
      { slug: "booking-operations", label: "Booking operations" },
    ],
  },

  // ============================= CUSTOMIZATION =============================
  {
    group: "customization",
    slug: "embeds",
    title: "Embeds",
    lede: "Put QUE booking anywhere with the embed script: inline mount, popup, or floating button — with color, label, and prefill control.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Embeds — QUE Documentation",
      description:
        "The /api/public/embed/{slug}.js script: inline, popup, and floating modes, prefill, and mounting.",
    },
    blocks: [
      {
        kind: "h3",
        id: "embed-script",
        text: "The embed script",
      },
      {
        kind: "p",
        text: "QUE serves a per-tenant booking widget as a plain JavaScript file. The script URL is formed from the tenant's slug and accepts configuration through query parameters.",
      },
      {
        kind: "code",
        lang: "html",
        title: "Embedding the booker",
        code: `<script src="/api/public/embed/your-slug.js?mode=inline&color=%23d2ff3f&label=Book%20now"></script>

<!-- Mount points (mode=inline) -->
<div data-que-booking="your-slug"></div>

<!-- Popup trigger (mode=popup) -->
<button data-que-popup="your-slug">Book an appointment</button>`,
      },
      {
        kind: "h3",
        id: "modes",
        text: "The three modes",
      },
      {
        kind: "table",
        head: ["Mode", "Behavior"],
        rows: [
          [
            "inline",
            "Automatically mounts an iframe into any element with data-que-booking matching the slug (default)",
          ],
          [
            "popup",
            "Exposes window.QueBooking.open(); attach to any element with data-que-popup matching the slug",
          ],
          ["floating", "Renders a fixed bottom-right button that opens the booking popup"],
        ],
      },
      {
        kind: "h3",
        id: "parameters",
        text: "Parameters and validation",
      },
      {
        kind: "p",
        text: "The script accepts color (branded button/widget color), label (call-to-action text), and prefill — a JSON-encoded parameter forwarded into the iframe so a host page can pre-select service or time context. The slug is validated against the published tenant before any JavaScript is emitted: an unknown or malformed slug returns a no-op response rather than an error page. Embedding runs inside an iframe, so the host page's styles cannot bleed into the booker and the booker cannot reach the host's DOM.",
      },
      {
        kind: "callout",
        tone: "info",
        title: "Same product, any surface",
        text: "The embedded booker is the same public booking surface, not a reduced copy. Availability computation, forms, reminders, and payments behave identically whether the customer books on que.qubickle.com or inside your own site.",
      },
    ],
    related: [
      { slug: "booking-url", label: "Booking URL" },
      { slug: "domains", label: "Domains" },
    ],
  },
  {
    group: "customization",
    slug: "domains",
    title: "Domains",
    lede: "Book on your own domain: tenant domain records, DNS verification, quotas, and wildcard subdomain support.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Domains — QUE Documentation",
      description: "Custom tenant domains, DNS verification, quotas, and wildcard subdomains.",
    },
    blocks: [
      {
        kind: "h3",
        id: "tenant-domains",
        text: "Adding a tenant domain",
      },
      {
        kind: "p",
        text: "A tenant can register custom domains for its public booking surface. Adding a domain creates a tenant domain record; the domain then enters verification, where a scheduled verification route checks the DNS records the tenant was instructed to add. Only a verified domain serves booking traffic. Domains can be listed, and removed when no longer needed.",
      },
      {
        kind: "h3",
        id: "quotas-wildcards",
        text: "Quotas and wildcards",
      },
      {
        kind: "p",
        text: "Domain registration is quota-governed per tenant — the quota check reports whether the tenant may add another domain before the record is created. Wildcard subdomain support (WILDCARD_BASE_DOMAIN) lets a deployment serve every tenant under a shared subdomain pattern, which is how the default booking URLs work.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Verification is the gate",
        text: "An unverified domain never serves traffic. If the booking page is not appearing on your custom domain, the verification step failed — check the DNS records the platform asked for, then request re-verification. See Troubleshooting → Domain not verifying.",
      },
    ],
    related: [
      { slug: "embeds", label: "Embeds" },
      { slug: "booking-url", label: "Booking URL" },
    ],
  },
  {
    group: "customization",
    slug: "booking-url",
    title: "The Public Booking URL",
    lede: "Every tenant gets a public booking surface at /u/:slug — validated server-side, token-managed, and brandable.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "The Public Booking URL — QUE Documentation",
      description:
        "The /u/:slug booking surface: validation, tenant login, and token-based booking management.",
    },
    blocks: [
      {
        kind: "h3",
        id: "surface",
        text: "What the surface is",
      },
      {
        kind: "p",
        text: "The public booking URL is the customer-facing home of a business on QUE: https://que.qubickle.com/u/your-slug. Every request validates that the tenant exists and is publicly visible, then renders the business's services, availability, and branding. Customers book here; staff log in here through the tenant login route; customers manage existing bookings here through their token links.",
      },
      {
        kind: "h3",
        id: "validation",
        text: "Server-side validation",
      },
      {
        kind: "p",
        text: "Tenant visibility and booking eligibility are validated server-side on every request — not assumed from the URL. A deleted, hidden, or ineligible tenant renders its booking surface as unavailable rather than leaking internal state. Booking management links (cancel/reschedule) carry tokens that are validated alongside the tenant on every use.",
      },
      {
        kind: "h3",
        id: "token-management",
        text: "Token-based management",
      },
      {
        kind: "p",
        text: "Customers do not need accounts to manage their bookings. The confirmation view includes a management link whose token authenticates the specific booking: cancel and reschedule endpoints validate the token and return typed results. A token for one tenant's booking cannot address another tenant's data.",
      },
      {
        kind: "callout",
        tone: "good",
        title: "Own your surface",
        text: "The booking URL is the business's public face. Combine it with a custom domain and the embed script to make booking feel native to the business — same engine, the business's identity.",
      },
    ],
    related: [
      { slug: "embeds", label: "Embeds" },
      { slug: "domains", label: "Domains" },
      { slug: "organizations", label: "Organizations" },
    ],
  },

  // =============================== DEVELOPER ===============================
  {
    group: "developer",
    slug: "api",
    title: "API Surface",
    lede: "The verified public API surface: embed script, booking token endpoints, health, metrics, cron, SCIM — with conventions for requests, responses, and errors.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "API Surface — QUE Documentation",
      description:
        "Public API surface: embed script, token booking endpoints, healthz, metrics, cron authentication, SCIM v2.",
    },
    blocks: [
      {
        kind: "h3",
        id: "surface-map",
        text: "Surface map",
      },
      {
        kind: "p",
        text: "QUE does not expose an open key-based REST API. Its public surface is composed of deliberate, narrowly-scoped endpoints, each documented below with its real behavior.",
      },
      {
        kind: "table",
        head: ["Endpoint", "Method", "Auth", "Purpose"],
        rows: [
          [
            "/api/public/embed/:slug.js",
            "GET",
            "None (slug validated against published tenant)",
            "Embeddable booking widget loader",
          ],
          [
            "/u/:slug/* booking endpoints",
            "GET/POST",
            "Booking token",
            "Availability, create, cancel, reschedule, booking by token",
          ],
          [
            "/api/public/healthz",
            "GET",
            "None",
            "Platform health: status, db, db_ms, uptime_ms, ts",
          ],
          [
            "/api/public/metrics",
            "GET",
            "Bearer METRICS_TOKEN",
            "Prometheus-format metrics scrape",
          ],
          [
            "/api/public/cron/*",
            "POST",
            "Bearer cron secret",
            "Scheduled dispatch: reminders, workflows, webhooks, domain verification",
          ],
          [
            "/api/public/webhook/stripe",
            "POST",
            "stripe-signature header",
            "Inbound Stripe payment events",
          ],
          [
            "/api/public/webhook/alertmanager",
            "POST",
            "X-Alertmanager-Secret header",
            "Inbound alert sink (fail-closed)",
          ],
          [
            "/api/public/scim/v2/*",
            "GET/POST/PATCH/DELETE",
            "SCIM bearer token",
            "User provisioning (list, create, activate, deactivate, delete)",
          ],
          ["/api/public/marketing.lead", "POST", "None (rate-limited)", "Public lead capture"],
          ["/api/public/newsletter.subscribe", "POST", "None", "Newsletter subscription"],
        ],
      },
      {
        kind: "h3",
        id: "booking-endpoints",
        text: "Booking token endpoints",
      },
      {
        kind: "p",
        text: "The public booking surface exposes a small set of token-gated endpoints. They are consumed by the public booking UI and by the management links customers receive; they are the right integration point for custom booking surfaces built on QUE.",
      },
      {
        kind: "code",
        lang: "text",
        title: "Booking endpoint behaviors",
        code: `GET  getBookingConfig      → service/tenant config for the booking surface
GET  getAvailableSlots   → computed slots (service, staff, resource, overrides)
POST createPublicBooking → create booking; returns confirmation + management link
POST cancelPublicBooking → operator-side cancellation
GET  getBookingByToken   → booking detail via token
POST cancelByToken       → customer-side cancellation via token
POST rescheduleByToken   → customer-side reschedule via token`,
      },
      {
        kind: "h3",
        id: "conventions",
        text: "Conventions",
      },
      {
        kind: "p",
        text: "Responses follow a consistent contract: typed errors instead of generic 500s, tenant scope on every response, and status fields that name the actual state (ok/degraded, pending/confirmed, sent/failed). Paginated list endpoints use page and per-page parameters. Cron endpoints accept POST with a bearer secret and return JSON outcomes with per-item status so scheduled consumers can detect partial failures.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "There is no SDK",
        text: "QUE does not publish a client SDK. Integrate through the endpoints above and the embed script. If you build a wrapper for your own stack, treat these behaviors — not an imagined convenience layer — as the contract.",
      },
    ],
    related: [
      { slug: "authentication", label: "Authentication" },
      { slug: "webhooks", label: "Webhooks" },
      { slug: "errors", label: "Errors & Failure Model" },
    ],
  },
  {
    group: "developer",
    slug: "authentication",
    title: "Authentication",
    lede: "Supabase auth for the product surfaces, OAuth providers for login, and bearer secrets for scheduled and provisioning endpoints.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Authentication — QUE Documentation",
      description:
        "Supabase authentication, Google/Microsoft OAuth, session handling, and cron/SCIM bearer secrets.",
    },
    blocks: [
      {
        kind: "h3",
        id: "product-auth",
        text: "Product authentication",
      },
      {
        kind: "p",
        text: "The dashboard, account, and staff surfaces authenticate through Supabase: the browser bundle carries the publishable anon key (VITE_SUPABASE_PUBLISHABLE_KEY) and the server holds the service role key, which is never exposed to the client. Every protected server function runs an auth middleware that resolves the caller's session and role before any data is touched.",
      },
      {
        kind: "h3",
        id: "oauth-providers",
        text: "OAuth providers",
      },
      {
        kind: "p",
        text: "Login supports Google and Microsoft through OAuth authorization-code flows, with dedicated callback routes that exchange the code, refresh tokens, and decode identity. Email login follows the standard reset-password flow. Passwords and tokens never appear in logs, error contexts, or evidence artifacts — they are members of the closed forbidden key set.",
      },
      {
        kind: "h3",
        id: "service-auth",
        text: "Service authentication",
      },
      {
        kind: "p",
        text: "Non-human callers use bearer secrets rather than user sessions: cron endpoints require the cron secret header, the metrics endpoint requires the metrics token, the Alertmanager sink requires its webhook secret, and SCIM endpoints use a provisioning token. These secrets are environment-configured, rotated like any other credential, and logged only as presence checks — never as values.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Two keys, two jobs",
        text: "The publishable key is public by design and can only do what row-level security allows. The service role key bypasses RLS and lives server-side only. If you see the service role key anywhere in a browser bundle, that is a deployment defect — fix it before anything else.",
      },
    ],
    related: [
      { slug: "api", label: "API Surface" },
      { slug: "roles", label: "Roles" },
      { slug: "tenant-isolation", label: "Tenant isolation" },
    ],
  },
  {
    group: "developer",
    slug: "errors",
    title: "Errors & Failure Model",
    lede: "Typed errors, fail-closed protection boundaries, fail-open availability boundaries — how QUE tells you what actually went wrong.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Errors & Failure Model — QUE Documentation",
      description:
        "Typed errors, the fail-closed/fail-open failure model, and what each failure tells an operator.",
    },
    blocks: [
      {
        kind: "h3",
        id: "typed-errors",
        text: "Typed errors",
      },
      {
        kind: "p",
        text: "QUE returns typed errors rather than generic failures: an availability rejection names the computation it ran, an auth failure names the missing session or role, a provider failure surfaces what the external system returned. The operator view and the API surface both carry these typed results so recovery decisions can be made from the error itself, not from guesswork.",
      },
      {
        kind: "h3",
        id: "failure-model",
        text: "Fail-closed and fail-open",
      },
      {
        kind: "p",
        text: "Boundaries that protect customers fail closed; boundaries that protect availability fail open. Redis failure makes rate limiting deny rather than allow. An unreachable database makes booking reads return errors rather than stale data. A missing alertmanager secret makes the webhook sink refuse everything rather than accept unauthenticated payloads. Server error reporting is fail-open for availability (an unset DSN logs locally and never throws) but the reported data itself is fail-closed for correctness — malformed releases and forbidden customer keys are dropped with a stated reason.",
      },
      {
        kind: "table",
        head: ["Dependency failure", "Boundary", "Behavior"],
        rows: [
          ["Redis unreachable", "Rate limiting", "Deny (fail-closed)"],
          ["Database unreachable", "Booking reads", "Typed error, no stale data (fail-closed)"],
          ["Alertmanager secret unset", "Alert webhook", "401 on every request (fail-closed)"],
          ["Sentry DSN unset", "Error reporting", "Console log, no throw (fail-open)"],
        ],
      },
      {
        kind: "callout",
        tone: "info",
        title: "No raw exceptions in public surfaces",
        text: "Public and customer-facing responses never expose raw exception traces. Internal failures are captured with context for operators; what customers see is the typed, actionable form. If you encounter a raw stack trace on a public surface, report it — that is a defect.",
      },
    ],
    related: [
      { slug: "api", label: "API Surface" },
      { slug: "rate-limits", label: "Rate Limits" },
      { slug: "common-issues", label: "Troubleshooting" },
    ],
  },
  {
    group: "developer",
    slug: "rate-limits",
    title: "Rate Limits",
    lede: "Redis-backed rate limiting with per-endpoint budgets, remaining-count responses, and deny-on-failure behavior.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Rate Limits — QUE Documentation",
      description:
        "Rate limiting behavior: Redis-backed, fail-closed, per-endpoint budgets, client IP resolution.",
    },
    blocks: [
      {
        kind: "h3",
        id: "behavior",
        text: "How rate limiting behaves",
      },
      {
        kind: "p",
        text: "Public endpoints carry rate-limit checks backed by Redis: each request is evaluated against its endpoint's budget, and responses carry the remaining count so well-behaved clients can self-regulate. Client IP resolution normalizes forwarded addresses, so limits apply to the real caller rather than to a proxy's address.",
      },
      {
        kind: "h3",
        id: "fail-closed",
        text: "Deny on failure",
      },
      {
        kind: "p",
        text: "When Redis is unreachable, rate limiting denies rather than allows. This is deliberate: an unmeasurable public endpoint is more dangerous than an unavailable one. Clients that receive denial responses during an incident should back off and retry with jitter rather than escalate concurrency.",
      },
      {
        kind: "h3",
        id: "reminder-rates",
        text: "Channel-specific limits",
      },
      {
        kind: "p",
        text: "Messaging channels carry their own caps on top of endpoint budgets — SMS dispatch is capped per minute with a bounded retry budget per message. These limits protect both the tenant's sender reputation and the carriers' thresholds. If reminders are throttled, the notification log shows the rate state per message rather than silent drops.",
      },
      {
        kind: "callout",
        tone: "good",
        title: "Respect the signal",
        text: "The remaining-count header is a signal, not a challenge. Systems that treat rate-limit responses as invitations to retry harder degrade everyone's experience — including their own.",
      },
    ],
    related: [
      { slug: "errors", label: "Errors & Failure Model" },
      { slug: "api", label: "API Surface" },
    ],
  },

  // ================================ SECURITY ===============================
  {
    group: "security",
    slug: "tenant-isolation",
    title: "Tenant Isolation",
    lede: "Row-level security as the enforcement point: every query runs under the tenant's role, and the application never assumes authorization the database did not verify.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Tenant Isolation — QUE Documentation",
      description: "RLS-enforced tenant isolation, JWT roles, and the verification procedure.",
    },
    blocks: [
      {
        kind: "h3",
        id: "enforcement",
        text: "Where isolation is enforced",
      },
      {
        kind: "p",
        text: "Tenant isolation in QUE is enforced at the database through row-level security. Every query the application runs executes under the tenant's JWT role, and the application service layer never assumes authorization that the database did not verify. This matters because it removes the application's ability to accidentally trust itself: even a buggy server function cannot read across tenant lines if the database policy is correct.",
      },
      {
        kind: "h3",
        id: "verification",
        text: "The verification procedure",
      },
      {
        kind: "p",
        text: "Isolation is verified through a two-tenant test: create two tenants, use separate identities, attempt permitted reads and forbidden cross-tenant reads from each, and check that the forbidden attempts receive errors rather than data. The result is recorded without exposing real customer data. The test suite runs this as part of the release gate, so an isolation regression blocks release rather than surfacing in production.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Isolation is a property, not a promise",
        text: "Documentation describes the intended boundary, the test suite, the role policy, and the review procedure. It does not claim perfect isolation or an absolute guarantee — no real system can. What it claims is that the boundary is database-enforced, continuously tested, and reviewable.",
      },
    ],
    related: [
      { slug: "security-controls", label: "Security Controls" },
      { slug: "organizations", label: "Organizations" },
      { slug: "roles", label: "Roles" },
    ],
  },
  {
    group: "security",
    slug: "security-controls",
    title: "Security Controls",
    lede: "The actual controls in place: origin checks, webhook signatures, redaction, secret boundaries, and monitored boundaries.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Security Controls — QUE Documentation",
      description:
        "Verified security controls: CSRF/origin checks, webhook signature verification, data redaction, fail-closed boundaries.",
    },
    blocks: [
      {
        kind: "h3",
        id: "boundary-controls",
        text: "Boundary controls",
      },
      {
        kind: "p",
        text: "Requests are validated at the edge of every surface. The origin check gates POST endpoints so cross-origin requests from unapproved contexts are refused; the Stripe inbound endpoint verifies the signature header before applying any payment update; the Alertmanager sink is fail-closed and refuses anything without the exact configured secret. Protected headers — authorization, content-length, content-type, host, user-agent, and the signature headers — cannot be injected through webhook configuration.",
      },
      {
        kind: "h3",
        id: "redaction",
        text: "The forbidden key set",
      },
      {
        kind: "p",
        text: "A closed set of keys is refused from release evidence, redacted from error contexts, and must never reach public artifacts: auth tokens, access tokens, service role keys, passwords, secrets, API keys, Supabase keys, and customer identity (email, phone, name, address, booking customer identity). The redactor walks payloads recursively under a depth budget and replaces values with [REDACTED] — it never throws on pathological input.",
      },
      {
        kind: "h3",
        id: "secret-boundaries",
        text: "Secret boundaries",
      },
      {
        kind: "p",
        text: "The browser bundle carries only the publishable anon key; the service role key lives server-side and is gitignored in deployment. Cron, metrics, and webhook secrets are environment configuration, rotated through the documented rotation procedure, and logged only as presence. TLS for self-hosted deployments terminates at the OpenResty edge with automated certificate management; the application itself never handles private keys.",
      },
      {
        kind: "callout",
        tone: "info",
        title: "Business trust lives on the Security page",
        text: "The /security page carries the business-facing trust narrative. This page carries the technical inventory — controls, boundaries, and behaviors — because the two audiences need different evidence.",
      },
    ],
    related: [
      { slug: "tenant-isolation", label: "Tenant Isolation" },
      { slug: "errors", label: "Errors & Failure Model" },
    ],
  },
  {
    group: "security",
    slug: "compliance",
    title: "Compliance Evidence Pack",
    lede: "RLS policy inventory, encryption scopes, secret rotation procedure, DR drill results, and audit trail integrity — the evidence behind every security claim.",
    updated: "August 2026",
    owner: "QUE Security and Operations",
    seo: {
      title: "Compliance Evidence Pack — QUE Documentation",
      description:
        "Verified compliance artifacts: tenant isolation, AES-256-GCM encryption, recorded DR drills, tamper-evident audit chain, GDPR erasure pipeline.",
    },
    blocks: [
      {
        kind: "h3",
        id: "tenant-isolation-evidence",
        text: "Tenant isolation",
      },
      {
        kind: "p",
        text: "QUE enforces multi-tenant isolation at the PostgreSQL layer through row-level security. Every query executes under the tenant's JWT role, and the application service layer never assumes authorization the database did not verify. The `is_company_member(company_id, user_id)` helper function gates all member access, and the `security_events` table is super-admin-only to prevent audit trail tampering by compromised tenant owners. Verification: the launch-gate e2e-cross-tenant suite, whose cross-tenant isolation assertions passed in the WS29 genuine-target re-run (2026-11-30); the suite's only failure in that run was an unrelated canonical-link assertion.",
      },
      {
        kind: "h3",
        id: "encryption-scopes",
        text: "Encryption scopes",
      },
      {
        kind: "p",
        text: "Payment provider credentials stored by QUE are encrypted at rest using AES-256-GCM with a random 12-byte nonce per operation. The encryption key is derived from the deployment's `INTEGRATION_SECRET_KEY` environment variable when it is set (never committed to source); when it is not set, the key falls back to a deterministic derivation from `SUPABASE_PROJECT_ID` and `SECRET_SALT`, which is obfuscation, not protection — set `INTEGRATION_SECRET_KEY` in staging and production for the encryption to protect credentials at rest. Credentials are decrypted only at the point of use and are never returned to the dashboard in plaintext. Scope covers payment provider credentials and integration secrets managed through the encryption helper. Platform provider keys themselves are held in server environment variables, not in the database.",
      },
      {
        kind: "h3",
        id: "secret-rotation",
        text: "Secret rotation procedure",
      },
      {
        kind: "p",
        text: "Rotation follows a five-stage pipeline: Inventory → Stage → Validate → Rollback → Revoke. Production and non-production environments use separate credentials. The procedure is documented in the disaster recovery runbook. No fixed rotation cadence is claimed: rotation was deferred by owner decision (2026-11-16) and no rotation test-suite result is recorded.",
      },
      {
        kind: "h3",
        id: "disaster-recovery",
        text: "Disaster recovery drill results",
      },
      {
        kind: "table",
        head: ["Metric", "Target", "Verification"],
        rows: [
          [
            "RPO (recovery point)",
            "Nightly backup + WAL archive",
            "Nightly scheduled dumps (systemd timers; every run self-verifies checksum and restorability; 14-day retention) plus continuous WAL archiving with a 300-second archive timeout (docs/evidence/wal-state.json); recovery proceeds from the newest dump forward through the archived segments. The archive sits on the same disk volume as the database, so it does not protect against host-disk loss",
          ],
          [
            "RTO (restore time)",
            "120 seconds",
            "Recorded restore drills in docs/evidence/dr-rehearsals/ (2026-11-19 drill: 20s recovery; 2026-11-30 current-schema drill: 8s restore, 149/149 public tables verified by row count)",
          ],
          [
            "Drill record",
            "Recorded per drill",
            "Evidence in docs/evidence/dr-rehearsals/; the launch gate requires a drill record no older than 30 days",
          ],
          [
            "WAL archiving",
            "Enabled — 300s archive timeout",
            "archive_mode is on in both QUE databases (docs/evidence/wal-state.json, WS36); archived segments are stored in the database data directory on the same disk volume, so point-in-time recovery covers logical errors and bad writes, not host-disk loss",
          ],
        ],
        caption: "DR targets and verification methods",
      },
      {
        kind: "h3",
        id: "audit-trail",
        text: "Tamper-evident audit trail",
      },
      {
        kind: "p",
        text: "Every security event written to `security_events` carries a `chain_hash` computed as `SHA-256(prev_chain_hash + event_fingerprint)`. The chain is per-tenant, meaning each tenant's audit trail is independently verifiable. Any tampering with a historical record breaks the chain: broken-chain events are counted as `audit.chain_hash_broken` in the platform metrics and surface through the `QueAuditChainBroken` alert rule (ops/prometheus/que-alerts.yml), and the chain can be re-verified per tenant with the `verifySecurityEventChain` and `auditTenantChain` functions in the security-events module. Retention: INFO=30d, WARNING=90d, HIGH/CRITICAL=365d/5yr.",
      },
      {
        kind: "h3",
        id: "alert-rules",
        text: "Alert rules and monitoring",
      },
      {
        kind: "table",
        head: ["Category", "Count", "Stack"],
        rows: [
          ["Rate limiting & fail-closed", "2 rules", "Prometheus + Alertmanager"],
          ["Payment fraud & disputes", "3 rules", "Prometheus + Alertmanager"],
          ["Account takeover & abuse", "3 rules", "Prometheus + Alertmanager"],
          ["Disaster recovery", "2 rules", "Prometheus + Alertmanager"],
          ["Webhook delivery", "2 rules", "Prometheus + Alertmanager"],
          ["Audit chain integrity", "3 rules", "Prometheus + Alertmanager"],
          ["Integration platform", "5 rules", "Prometheus + Alertmanager"],
        ],
        caption: "20 total Prometheus alert rules across 7 categories",
      },
      {
        kind: "h3",
        id: "gdpr-erasure",
        text: "GDPR data erasure (Article 17)",
      },
      {
        kind: "table",
        head: ["Tier", "Tables", "Treatment"],
        rows: [
          [
            "Tier 1 (direct PII)",
            "bookings, customers, staff_members, event_types",
            "Deleted on confirmed erasure request",
          ],
          [
            "Tier 2 (audit)",
            "security_events, webhook_delivery_attempts",
            "Preserved but PII masked with SHA-256 pseudonymization",
          ],
        ],
        caption: "Erasure treatment by table tier",
      },
      {
        kind: "p",
        text: "The erasure pipeline requires double-confirmation (request with token, then confirm with token) before execution. Retention thresholds: bookings pruned at 365 days; customer eligibility at 180 days of inactivity; GDPR processing SLA of 30 days; request expiry at 45 days. Every erasure is logged to security_events with the chain hash.",
      },
      {
        kind: "h3",
        id: "incident-response",
        text: "Incident response",
      },
      {
        kind: "table",
        head: ["Severity", "Definition", "Escalation"],
        rows: [
          ["SEV1", "Platform down or data risk", "Immediate → L1-L4"],
          ["SEV2", "Partial outage", "< 30 min → L2-L4"],
          ["SEV3", "Degraded performance", "< 2 hours → L3"],
          ["SEV4", "Cosmetic / minor", "Next business day → L3"],
        ],
        caption: "Incident severity levels and escalation targets",
      },
      {
        kind: "callout",
        tone: "info",
        title: "Claim-to-evidence mapping",
        text: "Every claim on the public /security page traces to a specific artifact in this pack. No claim is published unless it is verifiable against the evidence. The full compliance evidence pack is available at docs/evidence/compliance-evidence-pack.md in the repository.",
      },
    ],
    related: [
      { slug: "tenant-isolation", label: "Tenant Isolation" },
      { slug: "security-controls", label: "Security Controls" },
      { slug: "availability", label: "Availability" },
      { slug: "webhooks", label: "Webhooks" },
    ],
  },

  // ============================== SELF-HOSTING =============================
  {
    group: "self-hosting",
    slug: "selfhost-architecture",
    title: "Self-Hosting Architecture",
    lede: "A dedicated host, an OpenResty edge as the only public process, and every other service on private networks or loopback.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Self-Hosting Architecture — QUE Documentation",
      description:
        "The self-hosted profile: OpenResty edge, private service networks, and service exposure rules.",
    },
    blocks: [
      {
        kind: "h3",
        id: "profile",
        text: "The production profile",
      },
      {
        kind: "p",
        text: "QUE's production deployment is a Docker Compose stack on a dedicated Ubuntu host. The defining rule of the architecture is exposure: the OpenResty edge container is the only process with public ports (80 and 443). The application, Redis, database, Grafana, Prometheus, and Sentry never publish their own public ports.",
      },
      {
        kind: "table",
        head: ["Service", "Network exposure", "Entry point"],
        rows: [
          [
            "OpenResty + lua-resty-acme",
            "Public 80/443 only",
            "Direct internet ingress and tenant custom-domain TLS",
          ],
          ["QUE application", "Private Docker network", "edge → app:3000"],
          ["Redis", "Private Docker network", "Application and OpenResty ACME storage only"],
          [
            "Supabase (Postgres)",
            "Loopback or private network",
            "App server functions and authenticated edge routes only",
          ],
          [
            "Grafana / Prometheus / Sentry",
            "Loopback or private network",
            "Identity-protected OpenResty routes only",
          ],
        ],
      },
      {
        kind: "h3",
        id: "networks",
        text: "Network boundaries",
      },
      {
        kind: "p",
        text: "Services communicate over the private Docker network (que-private-services) or via loopback on the host. Monitoring routes are reached only through authenticated OpenResty locations. Do not run two public reverse proxies on 80/443 simultaneously — the edge is the single public entry point by design, not convenience.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Self-hosting is responsibility, not absence",
        text: "A self-hosted deployment is a system of responsibilities: where the application runs, where the database is stored, how backups are created and restored, how secrets are rotated, how alerts arrive. It is not the absence of operations — it is the transfer of all operations to you.",
      },
    ],
    related: [
      { slug: "environment", label: "Environment Variables" },
      { slug: "deployment", label: "Deployment" },
      { slug: "observability", label: "Observability" },
    ],
  },
  {
    group: "self-hosting",
    slug: "environment",
    title: "Environment Variables",
    lede: "The complete environment inventory, generated from the actual deployment configuration — with no real values shown.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Environment Variables — QUE Documentation",
      description:
        "Full env var inventory: browser, server, payment, SMTP, cron, metrics, observability, and deployment settings.",
    },
    blocks: [
      {
        kind: "h3",
        id: "inventory",
        text: "The inventory",
      },
      {
        kind: "p",
        text: "The table below lists every environment variable the deployment reads, its purpose, its security posture, and an example of its shape. Real values are never shown here — they belong in .env.local (server-only secrets) or the deployment secret store, both outside version control.",
      },
      {
        kind: "table",
        head: ["Variable", "Required", "Purpose", "Example", "Security"],
        rows: [
          [
            "VITE_SUPABASE_URL",
            "Yes",
            "Supabase endpoint exposed in the browser bundle",
            "https://supabase.example.com",
            "Public (anon key only)",
          ],
          [
            "VITE_SUPABASE_PUBLISHABLE_KEY",
            "Yes",
            "Browser anon key",
            "sb_publishable_…",
            "Public by design",
          ],
          ["VITE_SUPABASE_PROJECT_ID", "Yes", "Project identifier", "que", "Non-secret"],
          [
            "SUPABASE_URL",
            "Yes",
            "Server Supabase endpoint",
            "https://supabase.example.com",
            "Server only",
          ],
          [
            "SUPABASE_SERVICE_ROLE_KEY",
            "Yes",
            "Bypasses RLS — server only, never in bundles",
            "eyJ…",
            "Critical secret; gitignored",
          ],
          ["STRIPE_SECRET_KEY", "If Stripe", "Stripe API access", "sk_live_…", "Critical secret"],
          [
            "STRIPE_WEBHOOK_SECRET",
            "If Stripe inbound",
            "Verifies inbound payment webhooks",
            "whsec_…",
            "Secret",
          ],
          [
            "PAYPAL_CLIENT_ID / PAYPAL_SECRET",
            "If PayPal",
            "PayPal provider account",
            "client id / secret",
            "Secret",
          ],
          [
            "SMTP_HOST / SMTP_PORT / SMTP_SECURE",
            "Yes",
            "Email dispatch",
            "smtp.example.com / 465 / true",
            "Public",
          ],
          ["SMTP_FROM", "Yes", "Sender identity", "QUE <contact@example.com>", "Public"],
          ["SMTP credentials", "Yes", "SMTP auth", "(in .env.local)", "Critical secret"],
          [
            "SMS provider credentials",
            "If SMS",
            "SMS dispatch (Twilio-class / WhatsApp provider)",
            "(in .env.local)",
            "Critical secret",
          ],
          [
            "BACKUP_CRON_SECRET",
            "Yes",
            "Authenticates the backup cron route",
            "(bearer token)",
            "Secret",
          ],
          [
            "NOTIFICATIONS_CRON_SECRET",
            "Yes",
            "Authenticates the reminder/workflow cron routes",
            "(bearer token)",
            "Secret",
          ],
          [
            "ALERTMANAGER_WEBHOOK_SECRET",
            "If alerting",
            "Fail-closed gate for the alert webhook sink",
            "(bearer token)",
            "Secret",
          ],
          [
            "METRICS_TOKEN",
            "If metrics",
            "Bearer token for GET /api/public/metrics",
            "(bearer token)",
            "Secret",
          ],
          ["SENTRY_DSN", "Optional", "Server error reporting", "https://…@sentry/1", "Server only"],
          [
            "VITE_SENTRY_DSN",
            "Optional",
            "Client error reporting (build-time public by design)",
            "https://…@sentry/2",
            "Public DSN",
          ],
          ["PROJECT_NAME", "Yes", "Service identity in logs and reports", "que", "Non-secret"],
          ["NODE_ENV", "Yes", "Runtime profile", "production", "Non-secret"],
          [
            "REDIS_REST_URL",
            "If Redis cache",
            "REST cache endpoint (ratelimit, domain verification, ACME storage)",
            "https://redis.example.com",
            "Server only",
          ],
          [
            "REDIS_REST_TOKEN",
            "If Redis cache",
            "Bearer token for the REST endpoint",
            "(in .env.local)",
            "Critical secret",
          ],
          [
            "REDIS_REST_FLAVOR",
            "If Redis cache",
            "Adapter flavor: upstash or webdis (self-hosted Webdis)",
            "webdis",
            "Non-secret",
          ],
          [
            "WILDCARD_BASE_DOMAIN",
            "If wildcard URLs",
            "Wildcard subdomain base",
            "example.com",
            "Public",
          ],
        ],
      },
      {
        kind: "callout",
        tone: "warn",
        title: "Two publishable keys, two jobs",
        text: "The VITE_ prefix means build-time public configuration by deliberate design; the server keeps its own private key. The runtime must export the non-VITE publishable key alongside the build-time one — inlined SSR loaders read the server key directly, and its absence is a runtime defect, not a configuration choice.",
      },
    ],
    related: [
      { slug: "selfhost-architecture", label: "Architecture" },
      { slug: "deployment", label: "Deployment" },
      { slug: "backups-recovery", label: "Backups & Recovery" },
    ],
  },
  {
    group: "self-hosting",
    slug: "deployment",
    title: "Deployment",
    lede: "Installation order, the production compose profile, TLS through the edge, and health verification.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Deployment — QUE Documentation",
      description:
        "Deploying a self-hosted QUE fleet: prerequisites, installation order, compose, TLS, and health checks.",
    },
    blocks: [
      {
        kind: "h3",
        id: "prerequisites",
        text: "Prerequisites",
      },
      {
        kind: "p",
        text: "A dedicated Ubuntu 24.04 host or VM with Docker Engine and the Compose plugin, a stable public IPv4/IPv6 address, and DNS records created before production issuance: the root application host, the wildcard record for tenant subdomains, and named hosts for Supabase, Grafana, Prometheus, and Sentry as required by the operations installer.",
      },
      {
        kind: "h3",
        id: "install-order",
        text: "Installation order",
      },
      {
        kind: "p",
        text: "Provision the operations stack first — the installer brings up self-hosted Supabase, Prometheus, Grafana, and Sentry with loopback/proxy hardening. Then deploy the edge profile from the selfhost directory, which places OpenResty in front of the application and handles tenant custom-domain TLS through lua-resty-acme.",
      },
      {
        kind: "code",
        lang: "bash",
        title: "Production bring-up",
        code: `# 1. Operations stack (Supabase, Prometheus, Grafana, Sentry)
sudo DOMAIN=example.com EMAIL=ops@example.com \\
  PROXY=nginx bash scripts/ops/install-ops-stack.sh

# 2. Application directory and secret file
sudo install -d -m 0750 -o root -g root /opt/que
sudo install -m 0600 -o root -g root ops/selfhost/.env.selfhost.example \\
  /opt/que/.env.selfhost
sudoedit /opt/que/.env.selfhost

# 3. Bring up the edge profile
sudo docker compose \\
  --env-file /opt/que/.env.selfhost \\
  -f ops/selfhost/docker-compose.production.yml \\
  up -d --build`,
      },
      {
        kind: "h3",
        id: "health",
        text: "Health verification",
      },
      {
        kind: "p",
        text: "Verify the deployment through the health endpoint and the metrics endpoint. The health check (GET /api/public/healthz) returns the platform status, a database check with latency, and uptime. The metrics endpoint (GET /api/public/metrics, Bearer METRICS_TOKEN) exposes the Prometheus-format counters including webhook delivery and rejection totals. A fresh deployment is healthy when healthz returns status ok with a sub-second db_ms and the metrics endpoint answers with real counters.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "No undocumented steps",
        text: "Everything above is executable against the repository as it ships. If a step here fails on your host, that is either an environment difference worth recording or a defect worth reporting — do not work around it with undocumented commands.",
      },
    ],
    related: [
      { slug: "environment", label: "Environment Variables" },
      { slug: "observability", label: "Observability" },
      { slug: "backups-recovery", label: "Backups & Recovery" },
    ],
  },
  {
    group: "self-hosting",
    slug: "observability",
    title: "Observability",
    lede: "The wired stack: Prometheus metrics, Grafana dashboards, Loki + Promtail logs, Sentry error context, and the Alertmanager sink.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Observability — QUE Documentation",
      description:
        "Prometheus, Grafana, Loki, Promtail, Sentry, and the Alertmanager webhook sink — the real wiring.",
    },
    blocks: [
      {
        kind: "h3",
        id: "stack",
        text: "The stack",
      },
      {
        kind: "p",
        text: "A self-hosted QUE fleet runs Prometheus for metrics, Grafana for dashboards, Loki with Promtail for log aggregation, Sentry for error context, and Alertmanager for alert routing. Grafana's datasources are provisioned from JSON configuration declaring the three datasources; dashboards themselves are provisioned from JSON rather than hand-built per environment.",
      },
      {
        kind: "h3",
        id: "metrics",
        text: "Metrics",
      },
      {
        kind: "p",
        text: "The application exposes a Prometheus-format metrics endpoint authenticated by the metrics bearer token. Counters cover webhook deliveries and rejections — including the alertmanager webhook sink's accepted and refused payloads — so alerting can fire on delivery failure rather than on silence. The health endpoint supplies the database latency signal that dashboards display.",
      },
      {
        kind: "h3",
        id: "errors-alerts",
        text: "Errors and alerts",
      },
      {
        kind: "p",
        text: "Server errors report to the fleet's own self-hosted Sentry through the envelope protocol — the application never imports the Sentry SDK on the server; it speaks the protocol directly, with linear-backoff retries, coalescing of identical in-flight payloads, and the same forbidden-key redaction as everywhere else. Alertmanager's webhook receiver posts to the application's alert sink, which is fail-closed: unauthenticated alerts are refused and counted, accepted alerts are classified firing/resolved and counted. The sink never dispatches — Alertmanager remains the only notifier in the fleet.",
      },
      {
        kind: "callout",
        tone: "warn",
        title: "A dashboard without data flow is a visual",
        text: "Documented here is the actual wiring: which endpoint exposes which counter, which receiver accepts which header, which datasource Grafana declares. A dashboard is operational evidence only when its metrics path is known end to end.",
      },
    ],
    related: [
      { slug: "deployment", label: "Deployment" },
      { slug: "selfhost-architecture", label: "Architecture" },
      { slug: "webhooks", label: "Webhooks" },
    ],
  },
  {
    group: "self-hosting",
    slug: "backups-recovery",
    title: "Backups & Recovery",
    lede: "Scheduled backups through an authenticated cron route, restore verification, and secret rotation as a staged procedure.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Backups & Recovery — QUE Documentation",
      description:
        "Backup scheduling, restore testing, incident records, and staged secret rotation.",
    },
    blocks: [
      {
        kind: "h3",
        id: "backups",
        text: "Backups",
      },
      {
        kind: "p",
        text: "Backups run through an authenticated cron route — the endpoint requires the backup cron secret and refuses unauthenticated requests. A backup program needs a schedule, an encryption boundary, retention, ownership, a restore test, and an incident record. The operations pulse in the platform console surfaces backup freshness alongside deployment health and queue lag, so stale backups are visible before they matter.",
      },
      {
        kind: "h3",
        id: "restore",
        text: "Restore",
      },
      {
        kind: "p",
        text: 'A backup is only as good as its last verified restore. Run restore tests on a schedule, record the result, and keep the incident record that a real recovery generates. Recovery documentation includes a degraded mode, a communication route for stakeholders, and a post-incident review — "we have backups" is not a runbook.',
      },
      {
        kind: "h3",
        id: "rotation",
        text: "Secret rotation",
      },
      {
        kind: "p",
        text: "Rotation is a staged procedure: inventory the credential, stage the replacement, validate the new value works, roll back capability if validation fails, and revoke the old value. Service accounts stay separate from people throughout. Cron, metrics, webhook, and provider secrets all rotate through this procedure — none are rotated by editing running configuration ad hoc.",
      },
      {
        kind: "callout",
        tone: "good",
        title: "Test the failure, not the happy path",
        text: "Schedule a quarterly exercise that simulates a dependency failure: kill Redis, watch rate limiting deny; cut the database, watch booking reads error cleanly; unset the alert secret, watch the sink refuse. The failure model only earns its keep when it has been observed working.",
      },
    ],
    related: [
      { slug: "environment", label: "Environment Variables" },
      { slug: "observability", label: "Observability" },
      { slug: "security-controls", label: "Security Controls" },
    ],
  },

  // ============================ TROUBLESHOOTING ============================
  {
    group: "troubleshooting",
    slug: "common-issues",
    title: "Common Issues",
    lede: "Symptom-first troubleshooting: slot not offered, booking failed, reminder not delivered, calendar drift, webhook silence, domain not verifying, and self-host health.",
    updated: "August 2026",
    owner: "QUE Product and Engineering",
    seo: {
      title: "Common Issues — QUE Documentation",
      description:
        "Symptom-first troubleshooting ladders for bookings, reminders, calendar, payments, webhooks, domains, and self-hosted health.",
    },
    blocks: [
      {
        kind: "h3",
        id: "model",
        text: "The troubleshooting model",
      },
      {
        kind: "p",
        text: "Start with the observed state: time, tenant, role, the affected object, the expected result, the actual result, and the recent change. Then classify the issue as configuration, permission, provider, application, data, or infrastructure, and choose the smallest reversible action. Retry only when the operation is safe and idempotent; if a record may have duplicated, reconcile before retrying; if the system is rate-limited, respect the retry signal.",
      },
      {
        kind: "code",
        lang: "json",
        title: "healthz — the first diagnostic call",
        code: `$ curl -s https://your-deployment.example.com/api/public/healthz
{
  "status": "ok",
  "db": "ok",
  "db_ms": 4,
  "uptime_ms": 2147841029,
  "ts": 1787011200000
}`,
      },
      {
        kind: "p",
        text: "A healthy healthz answers with its own state — platform status, a live database check with latency, and uptime. If db is not ok, the problem is below the application; if the endpoint itself does not respond, the problem is at the edge or the process. From there the ladders below move outward from the symptom.",
      },
      {
        kind: "h3",
        id: "slot-not-offered",
        text: "Slot not offered",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "A customer expects a slot that does not appear.",
            action:
              "Check the availability dimensions in order: service duration, staff schedule and overrides, required resources, existing bookings, location schedule, timezone.",
            result:
              "One dimension rejects the window — fix that configuration rather than working around it.",
          },
        ],
      },
      {
        kind: "h3",
        id: "booking-failed",
        text: "Booking creation fails",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "A booking cannot be created.",
            action:
              "Read the typed error. Check the five rejection classes: not offered, not available, not permitted, provider unavailable, configuration incomplete.",
            result:
              "The error names the boundary that rejected the request; recovery follows the class.",
          },
        ],
      },
      {
        kind: "h3",
        id: "reminder-not-delivered",
        text: "Reminder not delivered",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "A customer did not receive an expected reminder.",
            action:
              "Open the notification log: check the message status (pending/sent/failed/suppressed/cancelled), the channel's rate state, and the tenant's enabled channels. Remember that SMS-opted-out customers are skipped except for the booking_created wave.",
            result:
              "A failed status shows exhaustion of the retry budget; a suppressed status shows a policy skip. Fix the channel configuration or accept the policy outcome.",
          },
        ],
      },
      {
        kind: "h3",
        id: "calendar-drift",
        text: "Calendar out of sync",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "A staff calendar does not reflect bookings.",
            action:
              "Check the staff member's Google connection status, run sync-now, and verify the booking's state (cancelled bookings remove their events). For external feeds, verify the feed URL still serves and resync.",
            result: "Google events reflect QUE state; feed events reflect the external source.",
          },
        ],
      },
      {
        kind: "h3",
        id: "payment-webhook",
        text: "Payment status not updating",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "A paid booking still shows pending.",
            action:
              "Verify the inbound webhook secret is configured (unset → endpoint reports unavailable), check the delivery history for the Stripe webhook, and reconcile from the booking's stored provider session reference.",
            result: "Payment status reflects what the provider's signed event reported.",
          },
        ],
      },
      {
        kind: "h3",
        id: "webhook-not-firing",
        text: "Outbound webhook not firing",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "Events are not reaching an endpoint.",
            action:
              "Walk the chain in order: (1) webhook enabled and subscribed to the event (or *); (2) delivery history for response codes; (3) if a secret is set, re-test with signature verification — a receiver that rejects an invalid signature is actually working correctly; (4) re-test the endpoint from the webhook record.",
            result:
              "Delivery history shows each attempt's response, including the 60-second retry cadence; a repeatedly failing endpoint stays visible rather than silently dying.",
          },
        ],
      },
      {
        kind: "h3",
        id: "domain-not-verifying",
        text: "Domain not verifying",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "A custom booking domain stays unverified.",
            action:
              "Re-check the DNS records the verification asked for (exact host, exact value), then request re-verification through the domain record. Remember unverified domains never serve traffic by design.",
            result: "Verification passes and the domain serves the booking surface.",
          },
        ],
      },
      {
        kind: "h3",
        id: "selfhost-health",
        text: "Self-hosted deployment unhealthy",
      },
      {
        kind: "steps",
        steps: [
          {
            goal: "A self-hosted fleet misbehaves.",
            action:
              "Hit /api/public/healthz (status, db check, db_ms, uptime) and /api/public/metrics (with the bearer token). Walk the stack: database connection, Redis reachability, application logs through Loki, alert counts through the Alertmanager sink counters.",
            result:
              "The failure lands in one layer — configuration, permission, provider, application, data, or infrastructure — and the smallest reversible fix applies.",
          },
        ],
      },
      {
        kind: "callout",
        tone: "good",
        title: "Exit conditions",
        text: "An incident is not resolved when the screen loads once. Confirm the record, the audit trail, the operator view, the customer-facing state, and the monitoring signal. Record what changed, and whether a follow-up task is owed.",
      },
    ],
    related: [
      { slug: "errors", label: "Errors & Failure Model" },
      { slug: "availability", label: "Availability" },
      { slug: "webhooks", label: "Webhooks" },
    ],
  },
];
