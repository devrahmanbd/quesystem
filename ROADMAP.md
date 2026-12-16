# QUE execution roadmap

[PRODUCT-PHASES.md](PRODUCT-PHASES.md) defines the phase names, boundaries and approval criteria. This roadmap orders implementation within each phase.

## PHASE 01 — CORE

Closeout complete on main `3bd66820` (2026-12-16): independent acceptance
GO (serialized admission, authoritative location-aware availability,
versioned lifecycle, scoped Manager/operator admission, cancellation,
manual + automated waitlist recovery, invitation replay 13/13, qa:sweep
21/21, `/admin/permissions` reachable). Production still runs the
2026-12-07 beta; deployment is NO-GO pending owner inputs + explicit
release approval — sequence in `docs/phase01-production-deploy-checklist.md`
(ledger baseline, 19-migration apply, PR #63 `20261216100000` as
conditional 20th, ACL/hook verification, deploy, smoke, channel proof).
Open owner decisions (SMS placement, deposits, 3-day/Team Timeline/Agenda,
MCP surface, resources, one-company-per-owner, and PR #46's own merge) are
preserved in [MVP](MVP.md) — **do not merge PR #46 without owner review**.

## PHASE 02 — STANDARD

Reconcile the governed and legacy authoring paths. Verify drafts, previews, publishing, version rollback, forms and media before opening their respective workflows. Prove public routes, domains and embeds separately. See [Standard execution](TODO-EXPANDED-MVP.md).

## PHASE 03 — EXPANSION

Prove channel and provider prerequisites before enabling SMS confirmation, calls or automated delivery (SMS placement itself is an open owner decision). Validate external integrations and workflows independently. Keep owner Agent and MCP in readiness until the MCP surface is decided and scoped actions and audit are proven. See [Future](Future.md).

Cross-phase engineering and the original execution IDs are mapped in the [product phase crosswalk](docs/product-phase-crosswalk.md). The release owner approves each phase based on evidence.

## Historical record

> The 2026-11-16 planning record that previously filled this file (Phase 0–5 sequencing, Slice 1 SMS-first as the MVP, channels, agent/MCP phases, attachments) is superseded and retained in this file's git history — do not cite it as current scope. The current order is the three phases above, under [PRODUCT-PHASES.md](PRODUCT-PHASES.md). Its phase labels are historical identifiers.
