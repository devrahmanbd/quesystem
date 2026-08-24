# QUE Dashboard and Auth Product-Surface Architecture

> **Authority.** This record applies the project `DESIGN.md` hierarchy to authenticated QUE surfaces. It is a navigation and presentation plan, not permission policy. Existing server functions, route guards, and role checks remain authoritative.

## Product premise

QUE is a booking workspace, not a generic admin panel. The dashboard should make the next operational decision obvious, then reveal publishing, growth, and connection capabilities through calm capability groups. The desktop rail carries orientation; the top bar carries context, live state, and account access; mobile uses an accessible sheet plus a small daily-work dock.

## Shell hierarchy

| Shell region  | Desktop responsibility                                                              | Mobile responsibility                                                | Must not contain                                                  |
| ------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Identity rail | Workspace mark, capability groups, active route, compact workspace/account exit     | Sheet-only full navigator                                            | Dense status chips, duplicated account controls, unrelated promos |
| Context bar   | Current route, live operational signal, role/account control, one contextual action | Menu trigger, route identity, one contextual action, account control | Repeated navigation rows or multiple competing primary actions    |
| Work canvas   | Opaque decision and data surfaces with clear section sequencing                     | One-column readable work canvas                                      | Decorative glass behind schedules, forms, or dense booking data   |
| Mobile dock   | Not shown                                                                           | Today, calendar, bookings, capture, and more-sheet routes            | Settings sprawl or controls that lack visible labels              |

## Capability navigation

Only routes with an implemented or directly governed frontend workflow are listed. A hidden server capability must not become a navigation promise until a minimal safe user interface exists.

| Group                 | Route family                                                                                          | Verified capability                                                                    | Shell label                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Run today             | `/dashboard`, `/dashboard/calendar`, `/dashboard/bookings`, `/dashboard/inbox`, `/dashboard/meetings` | Daily decisions, schedule, booking operations, communications, meetings                | **Run today**                                                                          |
| Build operations      | `/dashboard/services`, `/dashboard/team`, `/dashboard/locations`, `/dashboard/profile`                | Booking catalog, team and location management, workspace identity                      | **Build**                                                                              |
| Publish and capture   | `/dashboard/cms`, `/dashboard/pages`, `/dashboard/forms`, `/dashboard/embed`, `/dashboard/newsletter` | Content studio, pages, real form builder, booking embed generator, newsletter workflow | **Publish**                                                                            |
| Connect and extend    | `/dashboard/integrations`, `/dashboard/domains`, `/account/developers`                                | Integration controls, domains, and manager-governed API-key capability                 | **Connect**; developer keys are intentionally reached from the authorized account menu |
| Workspace preferences | `/dashboard/settings`, `/dashboard/billing`                                                           | Workspace configuration and commercial controls                                        | **Workspace**                                                                          |

## Developer API boundary

`/account/developers` now provides a manager-governed client surface for the existing server functions. It lists keys and usage, creates narrowly scoped test/live keys, shows each returned secret exactly once, and supports revocation. The route uses only the established `requireCompanyAccess` server functions. It deliberately remains an account-menu destination rather than a top-level dashboard promise, and it does not claim an SDK, MCP, or other unimplemented developer capability.

## Auth surface

The auth route should present one focused task per panel: identity, credential fields, recovery/help links, and a clear submit action. It should retain existing validation, redirects, recovery, and OAuth behavior. Decorative context may use the Daylight Relay aurora as a non-interactive peripheral field, while the form remains an opaque porcelain surface with graphite text and a single Relay Blue action.

## Icon and material language

The sidebar uses original, semantically distinct icon metaphors rather than generic repeated glyphs. Active items receive a small tonal symbol well, a route-colored hairline, and a readable label; inactive items stay quiet. The rail and top bar may use restrained translucent mineral materials, while schedules, forms, booking tables, credential lists, and other task-bearing surfaces remain opaque.

## Interaction and responsive guardrails

Desktop controls collapse by responsibility, not by simply shrinking. At smaller widths, the menu trigger, route label, contextual action, and account control remain; secondary live status moves into the route canvas or account sheet. All actionable targets remain at least 44 px, except the governed mobile dock remains 48 px. Focus is always visible. Keyboard operation is immediate, and non-essential animation respects `prefers-reduced-motion`.

## Implemented batch and local validation

The implemented shell retains the internal `Work | Business | Growth | System` ordering contract while presenting it as **Run today**, **Build**, **Publish**, and **Connect**. The desktop navigator is intentionally a stable rail rather than a hover or half-collapsed surface; mobile uses the labelled Sheet and the existing 48px daily dock. The top bar now prioritizes route context and a compact labelled account trigger while retaining the authorized company, role, live-status, persona, account-menu, focus-return, and reduced-motion behavior.

Local evidence for this batch is bounded to the fixture and anonymous paths: the 56-case workspace-shell contract audit, four serialized responsive sidebar fixture scenarios, the signed-out `/dashboard` to `/auth` redirect assertion, focused lint and whitespace checks, and the inert-configuration SSR production build passed. No live workspace, customer data, or production deployment was changed or asserted.
