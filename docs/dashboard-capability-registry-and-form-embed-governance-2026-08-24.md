# Dashboard Capability Registry and Custom-Form Embed Governance

**Status:** Draft for implementation review
**Prepared:** 2026-08-24
**Applies to:** Tenant workspace (`/dashboard/*`), customer account (`/account/*`), public publishing and developer documentation surfaces.

> **Policy decision.** QUE must expose a capability because it has a complete, governed customer workflow—not because a table, server function, controller, or partially related route exists. The registry below becomes the single product-level declaration of that decision. Route authorization remains enforceable in the current route-permission and server-function layers; the registry must not replace those checks.[1]

## 1. Safe priority for custom booking-form embedding

The existing **booking embed** and a future **standalone custom-form embed** are separate products. Booking embed can be presented now because it renders the existing tenant booking journey. The custom form builder can create forms and persist public submissions, but the inspected public submission function does not itself establish a publish lifecycle, approved-origin policy, public form rendering contract, standalone snippet, or explicit request-rate gate.[2]

Accordingly, custom form embedding should be prioritized as a **P1 governed capability**, but kept out of primary navigation and public marketing claims until Gates 0–3 pass. It should not be implemented by copying the booking embed’s UI or by simply exposing the existing submission function.

| Gate                                    | Required outcome                                                                                                           | Minimum evidence to advance                                                                                                                                                                                                                                                                     | Exposure state                                    |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| **0 — Truth boundary**                  | The existing form builder remains a dashboard tool; the verified booking embed remains separately labelled.                | Registry marks `formEmbed` as `blocked`; navigation and public copy make no general embed claim.                                                                                                                                                                                                | No standalone form embed.                         |
| **1 — Data and authorization contract** | A tenant manager can publish exactly one versioned, externally addressable form only through a protected server action.    | Migration/contract for public form identifier, company ownership, `published` state, immutable published schema/version, create/update/publish/unpublish audit events, and explicit `forms.manage` gate.                                                                                        | Internal design preview only.                     |
| **2 — Public threat controls**          | Every submission is attributable to a published form and tenant, rate constrained, origin governed, and safely observable. | Per-form + per-tenant + IP/privacy-safe anonymous rate limits; submission quota; origin allowlist with server verification; CSRF/origin strategy appropriate to the embed transport; honeypot/time-to-submit policy; payload/schema limits; failure-safe kill switch; redacted security events. | Manager-only closed beta.                         |
| **3 — Delivery UX**                     | A manager can publish, preview, copy, revoke, and understand a form embed without editing source code.                     | Form detail has publish status, preview, copyable script/iframe snippets, approved-domain setup, one clear completion state, accessible field errors, and Inbox/Leads linkage. Browser tests cover embed and direct-public routes.                                                              | Visible under **Publish** as “Form embed — beta”. |
| **4 — Operational release**             | The form embed behaves safely under failure, abuse, and tenant isolation tests.                                            | Seeded non-production cross-tenant proof; rate-limit and origin rejection tests; review of analytics/retention; incident runbook; rollback/unpublish test; accessible responsive visual evidence.                                                                                               | Full customer availability.                       |

### Recommended first implementation slice

The first code batch should implement only **Gates 0–2**. It should create an opaque public form identifier, a manager-only publication command, an origin policy, and server-side anonymous request controls. It should not add a top-level rail link, public homepage claim, or an unbounded “copy embed code” action yet. The outcome is a secure internal contract with a manager preview, not a market launch.

The second batch should add the delivery surface. It should use a dedicated public form URL and a generated, versioned script/iframe snippet. The public payload must resolve the form by its opaque publication identity and tenant—not a user-editable company slug alone—and it must never let an embed client choose the target tenant, form ownership, or data recipient.

## 2. Typed registry contract

The following is the proposed source contract for `src/lib/capability-registry.ts`. It is intentionally descriptive. It should be consumed by navigation and documentation after a unit test confirms its route and permission fields agree with `ROUTE_PERMISSIONS`; it must not become an alternate authorization implementation.

```ts
import type { NavGroupId } from "@/lib/prism-shell";

export const CAPABILITY_REGISTRY_VERSION = "1.0.0" as const;

export type AuthorityDomain = "workspace" | "account" | "platform" | "public";
export type CapabilityHome =
  "run-today" | "build" | "publish" | "connect" | "workspace" | "account" | "platform";
export type Lifecycle = "available" | "beta" | "internal" | "blocked" | "planned" | "retired";
export type Discovery =
  | "primary-rail"
  | "account-menu"
  | "contextual-link"
  | "settings-hub"
  | "developer-docs"
  | "not-exposed";
export type PublicClaim = "allowed" | "qualified" | "prohibited";
export type GuardOwner =
  | "route-permissions"
  | "account-shell-and-server-function"
  | "route-and-server-function"
  | "public-server-contract"
  | "platform-only";

export type CapabilityEvidence =
  | "route-guard"
  | "server-authorization"
  | "unit-contract"
  | "seeded-e2e"
  | "accessibility"
  | "abuse-controls"
  | "observability"
  | "documentation";

export type CapabilityDefinition = Readonly<{
  id: string;
  label: string;
  description: string;
  authority: AuthorityDomain;
  home: CapabilityHome;
  /** Preserves current shell ordering without coupling display names to contracts. */
  shellGroup?: NavGroupId;
  routes: readonly string[];
  permission: string | readonly string[] | null;
  guardOwner: GuardOwner;
  lifecycle: Lifecycle;
  discovery: Discovery;
  publicClaim: PublicClaim;
  requiredEvidence: readonly CapabilityEvidence[];
  blockedBy?: readonly string[];
}>;

function capability(definition: CapabilityDefinition): CapabilityDefinition {
  return definition;
}

export const CAPABILITIES = [
  capability({
    id: "booking-embed",
    label: "Booking embed",
    description: "Place QUE’s verified booking journey in another site.",
    authority: "workspace",
    home: "publish",
    shellGroup: "Growth",
    routes: ["/dashboard/embed"],
    permission: "embed.manage",
    guardOwner: "route-and-server-function",
    lifecycle: "available",
    discovery: "primary-rail",
    publicClaim: "allowed",
    requiredEvidence: ["route-guard", "server-authorization", "accessibility"],
  }),
  capability({
    id: "form-embed",
    label: "Form embed",
    description: "Publish a standalone custom form outside a QUE page.",
    authority: "workspace",
    home: "publish",
    shellGroup: "Growth",
    routes: ["/dashboard/forms"],
    permission: "forms.manage",
    guardOwner: "route-and-server-function",
    lifecycle: "blocked",
    discovery: "not-exposed",
    publicClaim: "prohibited",
    requiredEvidence: [
      "route-guard",
      "server-authorization",
      "seeded-e2e",
      "accessibility",
      "abuse-controls",
      "observability",
      "documentation",
    ],
    blockedBy: [
      "published-form identity and schema version",
      "origin and embed transport policy",
      "anonymous abuse controls",
      "manager delivery UX and public-route coverage",
    ],
  }),
] as const satisfies readonly CapabilityDefinition[];
```

### Registry invariants

The eventual module should reject duplicate IDs, duplicate primary routes, unknown home values, and `primary-rail` entries with `blocked`, `planned`, or `retired` lifecycle. A capability with `publicClaim: "allowed"` must have a non-empty evidence set that includes a route/server guard as appropriate and a customer-facing test. `publicClaim: "qualified"` must carry its qualification text in documentation. The registry should record planned work, but planned work must always have `discovery: "not-exposed"`.

The unit contract should also assert that every `workspace` capability with a dashboard route resolves to the same `permission` in `permissionForPath`, except explicitly documented shell landing and self-service exceptions. This would immediately identify the existing `/dashboard/domains` governance gap instead of letting a future navigation edit make it customer-visible accidentally.[1]

## 3. Dashboard governance map

The following map is the proposed first registry population. It represents customer-facing governance choices, not an assertion that every present source route is ready for promotion.

| Capability                   | Route(s)                                                                                                            | Home / current shell group | Permission or guard                                                  | Lifecycle | Discovery decision                         | Public claim                                            |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------- | --------- | ------------------------------------------ | ------------------------------------------------------- |
| Daily workspace              | `/dashboard`                                                                                                        | Run today / Work           | Deliberate shell landing exception                                   | Available | Primary rail                               | Allowed                                                 |
| Calendar                     | `/dashboard/calendar`                                                                                               | Run today / Work           | `calendar.view`                                                      | Available | Primary rail                               | Allowed                                                 |
| Bookings                     | `/dashboard/bookings`                                                                                               | Run today / Work           | `bookings.view`                                                      | Available | Primary rail                               | Allowed                                                 |
| Inbox                        | `/dashboard/inbox`                                                                                                  | Run today / Work           | `inbox.view`                                                         | Available | Primary rail                               | Allowed                                                 |
| Meetings                     | `/dashboard/meetings`                                                                                               | Run today / Work           | `meetings.manage`                                                    | Available | Primary rail                               | Allowed                                                 |
| Services                     | `/dashboard/services`                                                                                               | Build / Business           | `services.manage`                                                    | Available | Primary rail, manager                      | Allowed                                                 |
| Team                         | `/dashboard/staff`, `/dashboard/staff-overrides`                                                                    | Build / Business           | `staff.manage`                                                       | Available | Primary rail plus contextual overrides     | Allowed                                                 |
| Locations                    | `/dashboard/locations`                                                                                              | Build / Business           | `locations.manage`                                                   | Available | Primary rail, manager                      | Allowed                                                 |
| Workspace profile            | `/dashboard/profile`                                                                                                | Build / Business           | Self-service/route decision to be recorded                           | Available | Primary rail, manager                      | Qualified until route test exists                       |
| Leads                        | `/dashboard/leads`                                                                                                  | Publish / Growth           | `leads.view`                                                         | Available | Primary rail, manager                      | Allowed                                                 |
| CMS / posts                  | `/dashboard/cms`                                                                                                    | Publish / Growth           | `cms.manage`                                                         | Available | Primary rail, manager                      | Allowed                                                 |
| Pages                        | `/dashboard/pages`, `/dashboard/builder/*`                                                                          | Publish / Growth           | `pages.manage`, `builder.manage`                                     | Available | Primary rail; consolidate vocabulary later | Qualified: two authoring surfaces need product decision |
| Forms builder                | `/dashboard/forms`                                                                                                  | Publish / Growth           | `forms.manage`                                                       | Available | Primary rail, manager                      | Allowed as a page/website form builder                  |
| Standalone form embed        | Future public form route plus `/dashboard/forms` delivery controls                                                  | Publish / Growth           | `forms.manage` plus public server contract                           | Blocked   | Not exposed                                | Prohibited                                              |
| Booking embed                | `/dashboard/embed`                                                                                                  | Publish / Growth           | `embed.manage`                                                       | Available | Primary rail, manager                      | Allowed                                                 |
| Newsletter                   | `/dashboard/newsletter`                                                                                             | Publish / Growth           | `newsletter.manage`                                                  | Available | Primary rail, manager                      | Allowed                                                 |
| Brand and gallery assets     | `/dashboard/branding`, `/dashboard/gallery`                                                                         | Publish / secondary        | `branding.manage`, `gallery.manage`                                  | Available | Contextual link from Pages/CMS             | Qualified                                               |
| Integrations                 | `/dashboard/integrations`, `/dashboard/integrations/status`                                                         | Connect / System           | `integrations.manage`                                                | Available | Primary rail, manager                      | Allowed                                                 |
| Domains                      | `/dashboard/domains`                                                                                                | Connect / System           | **No current explicit longest-prefix entry**                         | Blocked   | Not exposed                                | Prohibited until authorization decision and tests       |
| Tenant webhooks              | `/api/v1/webhooks` and future tenant UI                                                                             | Connect / System           | API scope and tenant server contract                                 | Internal  | Developer docs only                        | Qualified pending lifecycle UI review                   |
| API keys                     | `/account/developers`                                                                                               | Account                    | Manager-only account/server-function guard                           | Available | Account menu, manager                      | Allowed for key lifecycle                               |
| API v1                       | `/api/v1/*`                                                                                                         | Account + developer docs   | Scoped API-key auth and endpoint controls                            | Available | Developer docs                             | Qualified until endpoint docs and examples are audited  |
| Billing and finance          | `/dashboard/billing`, `/dashboard/payments`, `/dashboard/wallet`, `/dashboard/coupons`                              | Workspace                  | `billing.manage`, `payments.manage`, `wallet.view`, `coupons.manage` | Available | Billing hub/contextual links               | Qualified                                               |
| Trust, support, and settings | `/dashboard/security`, `/dashboard/notifications`, `/dashboard/reviews`, `/dashboard/support`, `/dashboard/tickets` | Workspace                  | Route permissions listed in `ROUTE_PERMISSIONS`                      | Available | Settings hub/contextual links              | Qualified                                               |
| Customer account             | `/account/bookings`, `/account/reviews`, `/account/security`                                                        | Account                    | Customer shell plus server ownership checks                          | Available | Account navigation                         | Allowed                                                 |

## 4. Implementation order and acceptance checks

The registry should ship before broad navigation expansion. The smallest safe first merge has three artifacts: the typed registry, a unit test comparing registry permissions to `permissionForPath`, and an explicit record for each current exception. The dashboard then reads only `available` primary-rail definitions after its existing server-backed access check; it does not infer permission from label, icon, or route string.

| Order | Deliverable                                         | Acceptance check                                                                                                                                       |
| ----: | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
|     1 | `capability-registry.ts` and registry contract test | Duplicate/invalid lifecycle combinations fail; workspace registry permission agrees with the longest-prefix route map.                                 |
|     2 | Explicit `/dashboard/domains` permission decision   | Direct navigation tests for permitted and non-permitted roles; no navigation link before passing.                                                      |
|     3 | Publish and Connect overview launchpads             | Only registry-approved routes appear; blocked capabilities render an honest unavailable state only in manager planning views, never as a false CTA.    |
|     4 | Form-embed Gates 1–2                                | Seeded tests prove tenant isolation, schema/version behavior, rate limits, origin rejection, unpublish kill switch, and redacted security telemetry.   |
|     5 | Form-embed Gate 3                                   | Keyboard and mobile checks of preview/copy/publish/revoke; public embed submits only to the intended tenant and lands in the intended inbox/lead view. |

## References

[1]: https://github.com/devrahmanbd/quesystem2/blob/main/src/lib/route-permissions.ts "Current longest-prefix route authorization map"
[2]: https://github.com/devrahmanbd/quesystem2/blob/main/src/lib/forms.public.functions.ts "Current public form-submission server function"
