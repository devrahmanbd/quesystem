# Design Review Notes — QUE

## Baseline visual review

The rendered public site is visually deliberate and owner-oriented: it uses an editorial display treatment, generous whitespace, a restrained dark call-to-action, and long-form conversion content. This is appropriate for acquisition but should not be reused for operational work surfaces. Management, platform operations, and booking customers require a faster scanning model, tighter hierarchy, persistent task context, and role-specific navigation.

## Existing application-architecture findings

| Domain | Current state | Review conclusion |
|---|---|---|
| Platform administration | `/admin` is gated to super-admin users, but it renders inside `DashboardShell`. | Logical authorization exists, but presentation and component boundaries are not isolated. Replace it with a separate `/root` route tree and root-only shell. |
| Subscriber management | `/dashboard` contains an owner/staff management tab strip and also inherits the shared `DashboardShell`. | The management surface has useful capability coverage but navigation is duplicated and overly broad. Rebuild it around one compact, permission-aware team shell. |
| Staff operations | `/staff` is a distinct workflow but shares owner/admin navigation. | Retain it as an operational mode within the subscriber team experience, with a reduced navigation set. |
| Customer account | `/account/bookings` already has its own minimal layout. | Preserve this isolation and expand it into the customer experience; do not put customers in management chrome. |
| Shared header | One `DashboardShell` combines owner, staff, and super-admin links in a single role-filtered array. | This creates accidental cross-domain coupling and violates the requested platform-safety separation. |

## Design-system review

The UI/UX system search recommends a balanced, low-motion, high-density operational visual language. Its key verified constraints are native semantic controls for compact navigation, logical keyboard order, visible `focus-visible` indicators, an intentional z-index scale, padding compensation for sticky navigation, and reduced-motion behavior.

## Additional design lenses applied

- **Frontend design:** make the three shells intentionally different because their audiences and jobs differ; avoid generic “same dashboard with role filters” treatment.
- **Design taste:** use its anti-default discipline only, since it explicitly excludes multi-step dashboards. Avoid over-centred marketing layouts, gratuitous glass effects, and decorative cards in dense work surfaces.
- **Motion/GSAP:** default to subtle state and layout transitions only. No animated data, parallax, or scroll choreography in admin workflows; respect `prefers-reduced-motion`.
- **React performance:** separate large route areas and defer heavy operational panels, preserve server authorization boundaries, and avoid duplicate data-loading waterfalls.
- **Component resources:** the local shadcn MCP configuration was attempted, but the connector is currently disabled by session configuration. Existing package-level shadcn primitives remain suitable as the shared low-level component base for `/dashboard` and customer account, while `/root` will use its own shell and component composition.

## Self-host review

The repository already includes an Ubuntu ops installer for self-hosted Supabase, Grafana, Prometheus, and Sentry, plus an OpenResty edge configuration using Redis-backed `lua-resty-acme`. It is a strong base for closed-source deployment, but the installer still presents nginx/openlitespeed and certbot as its primary edge path, whereas the requested production target should make OpenResty plus `lua-resty-acme` the canonical external edge. Internal services must remain loopback-only or private-Docker-network-only; only OpenResty should publish 80/443.
