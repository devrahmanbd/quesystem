# QUE Deployable Product Delivery Plan

**Status:** Active delivery contract. This file replaces the historical phase list as the operational plan for what may be claimed, reviewed, pushed, and deployed.

## Non-negotiable delivery rule

A dashboard capability is **not complete** because a route, server function, migration, audit, or local patch exists. It is complete only when every item below has evidence in the same GitHub-published commit:

| Required proof | Meaning |
|---|---|
| Route | A user can reach the direct dashboard destination. |
| Visible UI | A useful rendered surface exists, not a placeholder or static catalog. |
| Server authority | The screen reads or writes through a tenant-scoped server function or documented safe public flow. |
| Permission | The direct route is protected through canonical `permissionForPath` authority. |
| Failure state | Loading, empty, denied, and operational errors are usable and honest. |
| Focused test | A route/authority contract and browser evidence cover the delivery. |
| Published SHA | The exact commit is on GitHub and named in the deployment handoff. |

## Repository and deployment truth

| Location | Role | Current truth |
|---|---|---|
| `/home/ubuntu/quesystem2-delivery` | Clean isolated clone of `github.com/devrahmanbd/quesystem2` remote `main` | Only repository permitted for this delivery candidate. |
| `/home/ubuntu/quesystem2-full` | Divergent, dirty historical working tree | Evidence/reference only; must not be pushed as a bulk branch. |
| `/home/ubuntu/quesystem2` | Separate managed-preview project | Not the GitHub delivery repository and not the Germany deployment. |
| `que.qubickle.com` | User-managed Germany deployment | Does not change until the user deploys a published GitHub SHA. |

## Current delivery ledger

| Product surface | Dashboard route | Server authority | Permission | Delivery status |
|---|---|---|---|---|
| Today | `/dashboard` | owner decision deck / workspace operations | route-specific existing authority | Existing, but needs product-quality verification. |
| Appointments | `/dashboard/bookings` | `bookings.functions.ts`, `booking-operations.functions.ts` | booking route authority | Existing, but advanced recovery remains withheld. |
| Content workspace | `/dashboard/content` | Links only; child routes provide authority | one of CMS, Pages, Newsletter, Forms, Embed | **In progress:** permission-aware entry hub added in this candidate. |
| CMS / Posts | `/dashboard/cms` | `cms.functions.ts` | `cms.manage` | Existing backend route; visible Content entry point in progress. |
| Pages | `/dashboard/pages` | `pages.functions.ts`, public renderer | `pages.manage` | Existing backend route; visible Content entry point in progress. |
| Newsletter | `/dashboard/newsletter` | `newsletter.functions.ts` | `newsletter.manage` | Existing backend route; expansion remains release-gated. |
| Forms | `/dashboard/forms` | `forms-builder.functions.ts` | `forms.manage` | Existing internal builder; standalone embedding withheld. |
| Booking embed | `/dashboard/embed` | booking/embed authority | `embed.manage` | Existing maintained embed configuration only. |
| QBX Recovery / Agent | Not yet releaseable | No released voice-agent dispatch authority | No new authority granted | Explicitly not deliverable in this increment. |

## Work sequence

1. **Content discoverability:** expose a permission-aware Content entry and visibly distinguish CMS/Posts, Pages, Newsletter, Forms, and booking embed from gated expansion.
2. **Content product surfaces:** make each child route operationally clear with one principal action, concise state handling, and direct return paths; do not claim unavailable workflows.
3. **QBX planning:** add no fake agent automation. Design the recovery queue only after the explicit server authority and controlled pilot scope exist.
4. **Verification:** browser-render an owner/content-authorized identity at desktop and phone widths, assert direct-route denial for an unauthorized identity, then build and run focused contracts.
5. **Publish:** commit only delivery files in the isolated candidate, merge or update remote without rewriting history, and name the exact SHA for manual deployment.

## Current rendered finding

The first Node-runtime Chromium check requested `/dashboard/content` using a populated fixture identity. The route rendered the expected **403** denial and correctly named all missing permissions: `cms.manage`, `pages.manage`, `newsletter.manage`, `forms.manage`, and `embed.manage`.

> This proves the new route guard is working. It does **not** prove the Content workspace has rendered. The fixture must be given an owner-equivalent or content-authorized permission set before visual acceptance can be claimed.

## Explicitly not complete

CMS, Pages, Posts, Newsletter, Forms, and booking embed must not be described as visible deployed dashboard product until the Content workspace and each linked route have all seven proofs above in a published commit. The original dashboard redesign, QBX recovery, API/SDK/MCP expansion, standalone custom form embeds, and broad customer webhooks remain incomplete or gated unless this ledger records otherwise.
