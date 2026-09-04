# Phase A Steps 4 & 6 — Verification Record and Grade

**Date:** 2026-09-04 · **Deliverables:** public-claims freeze (step 4) + three versioned content contracts (step 6). Step 5 (ADR) shipped in the previous commit (`54418eb`).

## Step 4 — Public claims freeze

**Audit findings (all remediated):**
- 7 premature claims in rendered copy (`marketing-content.ts`): newsletter drip campaigns, "3/7/30-day automated win-back", automated re-enrollment campaigns, Mailchimp/ConvertKit/Klaviyo and Zapier connector claims → reworded to delivered capability (CSV export, subscriber lists, capture-on-cancel).
- The frozen-claims **scanner then caught 15 further hits the manual audit missed**: Zapier/Make/n8n/Node-RED automation copy, HubSpot/Salesforce/Pipedrive/Intercom/Zendesk CRM connector claims (incl. a fake case study "Sync bookings into HubSpot deals"), "multi-language" embed/portal claims, and leftover phrases in the doc-only `platform-headless-cms.md` (staging projection, multi-language, locale-aware) → all reworded; the doc gained a freeze banner; three `/platform/headless-cms` links that 404 were repointed to `/docs` in `features.md`.
- **Durable enforcement:** `FROZEN_CONTENT_CLAIMS` ledger (10 patterns, each naming its undelivered capability) added to `src/lib/public-narrative.ts`; `PUBLIC_NARRATIVE_CONTRACT_VERSION` 3.2.0 → **3.3.0**; new `tests/unit/frozen-content-claims.test.ts` scans all rendered marketing surfaces + governed docs and fails on any frozen phrase. Pattern removal requires the release-gate evidence (TODO step 200).
- Registry hygiene: `release-readiness.ts` publicNarrative entry 3.1.0 → 3.3.0.

**Constraint honored:** the scanner intentionally does NOT allow "planned" as an escape hatch — per ROADMAP, future capabilities are labelled planned *or omitted*; banned vocabulary is removed, not excused.

## Step 6 — Versioned content contracts

Three new contract modules, each deriving closed sets from existing source (no duplication):
- `src/lib/builder-contract.ts` — `PAGE_BUILDER_CONTRACT_VERSION 1.0.0`: widget vocabulary derived from `blockRegistry` (drift-proof), §U4 breakpoints (desktop / tablet ≤1024 / mobile ≤767), 10 inspector sections, panel tabs, container engines, empty-state actions, autosave 3s / 256KB payload cap / 50-step undo.
- `src/lib/content-editor-contract.ts` — `CONTENT_EDITOR_CONTRACT_VERSION 1.0.0`: statuses and transition commands `satisfies` the governed publishing schemas (compile-time + runtime pinned; review-before-publish enforced), 13 toolbar commands, editor runtime constants.
- `src/lib/seo-suite-contract.ts` — `SEO_SUITE_CONTRACT_VERSION 1.0.0`: 8 analyzer groups (source-pinned to `seo/analyzer.ts`), §U6 SERP pixel/char budgets, closed schema.org types, redirect codes 301/302/410, score scale.
- Registered in `SYSTEM.md` §1 (three new contract rows; narrative row corrected to 3.3.0).
- Pinned by `tests/unit/mvp-content-contracts.test.ts` (18 assertions incl. schema-rejection and state-machine sanity).

## Test evidence (full `tests/unit` suite, 1,728 tests)

| State | Result |
|---|---|
| Original main (`c2881e1`, baseline worktree) | 7 failed / 1,702 passed |
| This working tree | **7 failed / 1,721 passed** — identical failure set to baseline |

**Zero new failures.** The 26 planning-doc-pinning assertions (RG-5 gates, Phase 4 plan, aurora TODO text) were repointed to `TODO-PHASES-1-12.md`, where the archived program and its governance language live verbatim; the frozen-claims work also caught and fixed a syntax error those rewords initially introduced (missing commas — caught by the suite within one iteration).

**Pre-existing failures (NOT caused by this work, verified at baseline):** 3× `domain-isolation-server` (require a live Supabase), `dashboard-shell-containment`, `motion-colors` (--qp-shine), `perceived-speed` (blur selectors), `workspace-editorial` (Prism shell) — recorded as repo debt for the Phase L gate.

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Claim audit completeness | A | Manual audit + automated scanner = 22 premature claims found and fixed, including items both passes initially missed |
| Enforcement durability | A | Ledger + test + version bump + SYSTEM.md + registry; no "planned" loophole |
| Contract quality | A | Derived closed sets (no duplication), compile-time `satisfies` pins, registered in the constitution |
| Regression safety | A | Full-suite baseline diff proves zero new failures |
| Honesty | A− | Pre-existing 7-test debt surfaced and attributed, not hidden; scanner's doc-only coverage relies on file list staying current |
