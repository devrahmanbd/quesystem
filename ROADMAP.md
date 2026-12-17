# QUE execution roadmap

[PRODUCT-PHASES.md](PRODUCT-PHASES.md) defines the phase names, boundaries and approval criteria. This roadmap orders implementation within each phase.

## PHASE 01 — CORE

**Beta v1 deployed and live in production (2026-12-17, main `3632684f`,
migration ledger 204):** core booking engine + sign in/up for the client,
their manager, staff and branches (serialized admission, authoritative
location-aware availability, versioned lifecycle, scoped Manager/operator
admission, cancellation, manual + automated waitlist recovery). Email is
live and proven; SMS/WhatsApp/Telegram/Discord are OFF for beta v1 and
belong to beta v2 (alert channels + basic agent); Google sign-in is
disabled. Open owner decisions (SMS placement, deposits, 3-day/Team
Timeline/Agenda, MCP surface, resources, one-company-per-owner) are
preserved in [MVP](MVP.md).

## PHASE 02 — STANDARD

Reconcile the governed and legacy authoring paths. Verify drafts, previews, publishing, version rollback, forms and media before opening their respective workflows. Prove public routes, domains and embeds separately. See [Standard execution](TODO-EXPANDED-MVP.md).

## PHASE 03 — EXPANSION

Prove channel and provider prerequisites before enabling SMS confirmation, calls or automated delivery (SMS placement itself is an open owner decision). Validate external integrations and workflows independently. Keep owner Agent and MCP in readiness until the MCP surface is decided and scoped actions and audit are proven. See [Future](Future.md).

Cross-phase engineering and the original execution IDs are mapped in the [product phase crosswalk](docs/product-phase-crosswalk.md). The release owner approves each phase based on evidence.

## Historical record

> The 2026-11-16 planning record that previously filled this file (Phase 0–5 sequencing, Slice 1 SMS-first as the MVP, channels, agent/MCP phases, attachments) is superseded and retained in this file's git history — do not cite it as current scope. The current order is the three phases above, under [PRODUCT-PHASES.md](PRODUCT-PHASES.md). Its phase labels are historical identifiers.
