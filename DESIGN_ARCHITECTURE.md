# QUE Product Architecture and Dashboard Redesign

## Design read

> **Reading this as:** a trust-first, self-hosted appointment platform for platform operators, service-business teams, and booking customers, with a compact operational language rather than a shared generic dashboard.

The product has three authority domains that must be obvious in both the route tree and visual composition. A person may hold more than one role, but the active interface must always represent **one authority context at a time**. This reduces accidental mistakes, makes permission boundaries legible, and prevents a platform operator’s tooling from leaking into tenant-facing work.

## 1. Route and shell boundary model

| Domain | Canonical route | Shell | Identity and authorization | Shared UI rule |
|---|---|---|---|---|
| Platform operations | `/root/*` | `RootShell` | Platform super-admin only, verified at the route and server-function layers. | Must not import `TeamShell`, `CustomerShell`, or subscriber dashboard components. |
| Subscriber team management | `/dashboard/*` | `TeamShell` | Company owner and staff. Navigation is filtered from explicit operational capabilities. | May share only low-level primitives such as buttons, dialogs, inputs, and icons. |
| Customer account | `/account/*` | `CustomerShell` | Authenticated consumer identity and customer-record ownership. | Must not render management navigation or organization actions. |
| Public booking | `/u/:slug/*` | Tenant public site | Tenant visibility and booking eligibility are validated server-side. | Has no authenticated management shell. |

Legacy `/admin/*` URLs should redirect to the equivalent `/root/*` address only after the new route tree is present. They must not retain a platform console embedded in the subscriber shell.

## 2. Platform-owner console: `/root`

The platform console is a **control room**, not a tenant dashboard. Its job is service health, multi-tenant governance, commercial policy, and incident action. It uses a narrow dark rail, a compact top status band, high-legibility data tables, and an explicit environment badge. The visual signature is an **operations pulse strip** showing deployment health, queue lag, and backup freshness in one immutable row at the top of the work area.

| Navigation group | Contents | Primary decisions |
|---|---|---|
| Command center | Overview, incident feed, deployment state | Is the platform safe and healthy? |
| Tenants | Tenants, suspensions, plan assignments, support context | Which tenant needs intervention? |
| Revenue | Plans, plan matrix, commission, payouts | Are platform economics and entitlement rules correct? |
| Governance | Audit, retention, SSO, permissions, security | Who can do what, and what happened? |
| Operations | Observability, backups, database health, system configuration | Can the service recover and meet its operating targets? |

`RootShell` must use a dedicated navigation model and its own layout components. It may reuse only primitive controls and icons. It should not use a common “switch tenant” control, because the platform context is always global.

## 3. Subscriber team management: `/dashboard`

The management dashboard is a **workbench for running one service business**. Its information architecture is grouped by the recurring owner/staff decisions instead of exposing every feature at once. It uses a light, compact work surface with a 64px header and adaptive side rail. The signature component is the **today rail**: a persistent, collapsible summary of the next appointment, unassigned work, and one blocked item. This gives a small business a stable operational anchor without turning every page into a card grid.

| Navigation group | Owner access | Staff access | Contents |
|---|---:|---:|---|
| Today | Yes | Yes | Today, calendar, assigned queue, meetings |
| Delivery | Yes | Yes, scoped | Bookings, inbox, reviews, customers when authorized |
| Business setup | Yes | No by default | Services, team, locations, availability, profile, pages, branding |
| Growth | Yes | Permission-gated | Forms, leads, coupons, newsletter, CMS, page builder, embed |
| Money and systems | Yes | No by default | Billing, payments, wallet, integrations, notifications, security |

Staff members enter the same `/dashboard` domain but receive an intentional **operator mode**: Today, My queue, Calendar, Availability, Meetings, and permitted Inbox/Bookings actions. This is not merely hidden links in an owner dashboard; it is a reduced task path and a different home-state summary.

## 4. Customer account: `/account`

The customer account is a **personal appointment wallet**. It uses a quiet, single-column reading layout at wide viewports with a compact top bar and a short tab row. It must treat booking history, reschedule/cancel actions, invoices, personal details, reviews, and saved preferences as customer tasks—not tenant administration.

| Section | Job |
|---|---|
| Appointments | Upcoming and past appointments, status, reschedule/cancel, tenant link |
| Payments | Receipts, payment method, refunds, payment history |
| Profile | Contact details and booking preferences |
| Reviews | Review eligible services and see submitted feedback |

## 5. Dual-persona experience

A user who owns or works for a subscriber business and also books appointments retains one identity but has two clear destinations. Do not merge these into one screen. Place a labeled **Context switcher** in the `TeamShell` header: `Manage [company]` and `My appointments`. In the `CustomerShell`, show `Back to workspace` only when the user has a team role. The selection is a navigation context, not an authorization bypass; every destination performs its own server-side access check.

## 6. Visual system

The public acquisition site can remain editorial and high-emotion. Operational interfaces need a different design language.

| Token family | Team management | Platform operations | Customer account |
|---|---|---|---|
| Base | Cool white and soft slate | Ink/navy canvas | Soft neutral white |
| Accent | One controlled cobalt action color | Infra blue with semantic health states | Tenant-aware primary with accessible fallback |
| Density | High but breathable | High, table-first | Medium, content-first |
| Type | UI sans with tabular data utility | UI sans plus mono utility for IDs/timestamps | Readable UI sans with larger appointment hierarchy |
| Motion | 150–200ms opacity/transform only | Status changes and panel disclosure only | Confirmations and page-level state changes only |
| Accessibility | Visible `focus-visible` rings, 44px touch targets where needed, semantic buttons/tabs, logical DOM order, reduced-motion support | Same constraints plus high-contrast status labels and non-colour-only health indicators | Same constraints plus plain-language errors and clear cancellation consequences |

No operational shell may use the marketing site’s large editorial hero, testimonials, or conversion-card patterns. Dense data belongs in grouped rows, sticky section headers, filterable tables, and deliberate whitespace—not decorative nested cards.

## 7. Closed-source self-host reference architecture

```mermaid
flowchart TB
  Internet[Internet] --> Edge[OpenResty edge :80/:443]
  Edge --> App[QUE application]
  Edge --> Tenant[Public tenant host routing]
  Edge --> Grafana[Grafana via protected route]
  Edge --> Sentry[Sentry via protected route]
  Edge --> Prometheus[Prometheus via protected route]
  App --> Redis[Redis private network]
  App --> Kong[Supabase Kong loopback/private network]
  Kong --> DB[(Postgres private network)]
  App --> Sentry
  Prometheus --> App
  Prometheus --> Redis
  Prometheus --> DB
  OpenResty[OpenResty ACME worker] --> Redis
  OpenResty --> LE[ACME provider]
```

OpenResty is the only public ingress. `lua-resty-acme` uses Redis for certificate state and must issue certificates only for verified tenant hostnames. Supabase Kong, Supavisor, Postgres, Redis, Grafana, Prometheus, Sentry, and application metrics endpoints stay on a private Docker network or loopback binding. Expose operational UIs only through an authenticated OpenResty route, preferably with identity-aware proxy authentication. Store secret material in host-owned files with restrictive permissions, never in images or front-end build variables.

## 8. Implementation sequence

1. Create `RootShell`, `TeamShell`, and `CustomerShell` without cross-shell imports.
2. Introduce `/root` and migrate the platform console from `/admin`; leave a compatibility redirect at `/admin`.
3. Replace the existing mixed `DashboardShell` with `TeamShell` for subscriber and staff surfaces; preserve route-level permission checks and add role-specific home navigation.
4. Add an account layout route and migrate bookings/reviews into `CustomerShell`.
5. Add the dual-persona context switcher as navigation only, with independent server authorization at each destination.
6. Canonicalize the OpenResty/ACME edge path in the self-host deployment compose/configuration and document private-only service bindings.
7. Validate route isolation, keyboard navigation, reduced motion, type/build, and deployment configuration syntax.
