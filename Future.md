# QUE future product scope

[PRODUCT-PHASES.md](PRODUCT-PHASES.md) defines the product sequence beyond Core. Nothing in this file is scheduled; triggers are evidence or owner decisions, not dates. How each capability evolves from the Core architecture — what data-model change it needs and what compatibility constraint applies — is in [docs/core-mvp-architecture.md](docs/core-mvp-architecture.md#5-future-roadmap).

## PHASE 02 — STANDARD

Progress the governed website and content workflows already in source. Validate publishing authority, draft privacy, form submission and media access, site delivery, domains and booking embeds. Keep advanced marketing automation deferred. See [the preserved content program](TODO-EXPANDED-MVP.md).

## PHASE 03 — EXPANSION

Verify real provider delivery for SMS confirmation and communications before promoting features. SMS *placement* (Core vs Expansion) is an open owner decision preserved in [MVP.md](MVP.md); the notification router/adapters are live with email enabled and proven (2026-12-17) and SMS/WhatsApp/Telegram/Discord OFF for beta v1 (beta v2 scope); no non-email channel has a proven live send. Calling is QBX under the telephony decision (QBX remains a separate product — QUE consumes its services, it does not become QBX). Verify connected workflows and owner-authorized Agent and MCP execution before promoting features; the MCP surface itself is an open owner decision. Selection of a provider is independent of a working runtime: no channel claim ships without delivery proof.

See the [product phase crosswalk](docs/product-phase-crosswalk.md) for existing readiness. Platform and engineering obligations remain shared.

## Deferred from Core

These are future capabilities, not MVP scope. Each lists the phase it belongs to and the trigger that promotes it.

| Capability | Phase | Trigger |
|---|---|---|
| Advanced role builder and custom roles | Expansion | Owner asks for delegation beyond the minted manager set |
| Granular permission editor and configurable permission scopes | Expansion | Pilot demand for delegation |
| Advanced branch-manager administration | Expansion | Multi-branch businesses needing more than the scoped Manager now in Core |
| Complex multi-branch operations and branch-specific configuration | Expansion | Branch-scoped scheduling proven on one branch first |
| Independent branch service catalogs and scheduling rules | Expansion | A branch offers a service the others do not |
| Cross-branch staff scheduling and availability management | Expansion | A professional works two branches with different hours |
| Rooms, equipment, and other bookable resources | **Phase decision open (owner)** | A clinic/salon needs a room for a booking to be valid |
| Advanced professional-selection and resource-allocation workflows | Expansion | Clinics expecting "first available consultant" |
| SMS confirmation and communications | **Placement open: Core vs Phase 03 Expansion (owner decision)** — router/adapters live, SMS OFF for beta v1 (beta v2) | Owner settles placement; provider credentials + explicit enabling + proven live send |
| Calling, WhatsApp, Telegram, Discord | Phase 03 Expansion | Provider selection + real test delivery; QBX stays a separate product |
| Agent and MCP | **Surface/phase open (owner decision)** — in-tree, unverified, unhosted | Owner settles surface; scoped actions and audit proven; consequential actions need approval |
| Deposits and card-on-file | Deferred (not a phase) | Owner un-parks Stripe with test keys and a settlement source |
| CMS, website authoring, embeds, SEO | Phase 02 Standard | Phase 02 approval |

## Deferred indefinitely (with revisit triggers)

- **Native apps.** Trigger: the web loop proves itself in pilots. Responsive web only until then.
- **Quebec / French.** Trigger: ON/BC proven; Quebec needs French language support plus distinct rules. The codebase is effectively English-only today.
- **EMR/charting, insurance billing, AI scribe.** Trigger: charting or billing partnerships exist, or pilots demand them with evidence. Never fight Jane head-on as a clinic record system.
- **Marketplace / directory.** Trigger: a distribution reason that outweighs the commission model QUE positions against. A marketplace must not reintroduce commission on a business's own clients by the back door.
- **Memberships / packages depth.** Trigger: pilot demand.
- **Full CRM, ad platforms.** Trigger: pilots ask with evidence. Out of the booking-led thesis until then.
- **Discord customer channel.** Trigger: pilots ask. Staff alerts first.
- **Multi-location enterprise / franchise models.** Trigger: pilot demand — and a tenant-model decision first, because one account owns at most one company (`companies.owner_id` UNIQUE); branches are locations of one company, not separate companies under one owner.

## Historical record

> The 2026-11-16 future-scope record that previously filled this file (post-MVP Phases 3–5, the all-in-one vision, deferred features) is superseded and retained in this file's git history — do not cite it as current scope. The current deferred list is the table above; its phase labels are the 01/02/03 taxonomy of [PRODUCT-PHASES.md](PRODUCT-PHASES.md), not the old Phase 3/4/5 numbering.
