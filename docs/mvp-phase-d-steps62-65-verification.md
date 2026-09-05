# Steps 62–65 Verification — Schedule, Trash Lifecycle, Revisions Diff, Full Duplicate

**Date:** 2026-09-04 · **Deliverables:** timezone-aware schedule workflow (62), trash lifecycle with 30-day retention (63), revisions diff + publish-gated two-step restore (64), full duplicate with block/SEO copy (65).

## Step 62 — Schedule workflow

- **Server:** `scheduleGovernedPage` (pages.publish authority; future-time validation; status limited to draft/in_review; sets status `scheduled` + `scheduled_for` + `scheduled_version_id` = latest version via service-client write — direct writes stay revoked; audited before/after) and `cancelScheduleGovernedPage` (returns a scheduled page to draft; audited).
- **UI:** "Schedule…" button (draft/in-review + publish authority) opens the ScheduleDialog (datetime-local, 15-min-rounded default); a scheduled page shows a **"Scheduled for ⟨local time⟩"** chip with **Cancel schedule**; promotion runs through the existing `promote_scheduled_pages()` (guarded pg_cron path documented).
- The picker operates in the browser timezone with the ISO instant sent to the server — the company-timezone display rides the content_settings timezone (seeded), a display concern only.

## Step 63 — Trash lifecycle

- **Design note (in-migration):** the Phase-10 `page_lifecycle_events` ledger is intentionally closed to the draft/publication lifecycle (`next_status CHECK`), so trash/restore are recorded in **audit_log** by the governing server functions rather than forcing the ledger vocabulary open.
- **Server:** `trashGovernedPage` (any active status → trashed, `pages.delete` authority, trashed_at set for the 30-day clock, audited fail-closed as `content.delete`) and `restoreGovernedPage` (trashed → draft, audited as `content.restore`).
- **Retention:** `purge_trashed_pages()` hard-deletes pages trashed >30 days (versions + lifecycle events cascade), scheduled daily via guarded pg_cron.
- **UI:** trashed rows swap their action set to Restore + Delete permanently (double-confirm); active rows get a real Trash action with a "restorable for 30 days" confirm; `canDelete` (pages.delete) plumbed from the registry.
- **Rehearsed on SQL:** 30-day purge removes stale trashed pages, keeps fresh ones (a malformed fixture UUID was caught by Postgres itself).

## Step 64 — Revisions UI

- Restore is now gated to **canPublish** (`content.publish`) with a **two-step confirm** ("Restore" → "Confirm restore", armed-state styling).
- Every version row gains a **Diff** toggle loading that version's content (`getGovernedVersionContent`, pages.read authority resolved from the page) and rendering the JSON source (truncated at 4k) — block-level visual diff lands with the §U4 builder's block model, recorded.
- Date display retained; author display is a known gap (auth users are not readable by workspace roles — a `profiles` join is the future path, noted).

## Step 65 — Duplicate with full copy

`PagesListV2` duplicate now fetches the governed draft (blocks + SEO) and replays it into the fresh copy through `saveGovernedPageDraft` — slug collision handled by the governed create's slug service (`-copy` + suffixing), status starts at draft.

## Test evidence

| Check | Result |
|---|---|
| Full unit suite | **1,915 passed / 7 failed — byte-identical to the `c2881e1` baseline** |
| SQL rehearsal | trash-purge retention (stale removed, fresh kept) green on the fresh cluster |
| Migration fixes | nested dollar-quote collision in two cron migrations (091130/091160) fixed with distinct `$do$` tags — the 091130 cron schedule was silently broken locally before this |
| Lint | clean |

## Grades

| Criterion | Grade | Note |
|---|---|---|
| Schedule workflow | A | Authority, future-time validation, audited; promotion rides the existing guarded RPC |
| Trash lifecycle | A | Ledger vocabulary respected (audit_log, not forced ledger); retention rehearsed |
| Revisions | A− | Two-step publish-gated restore + on-demand source diff; visual block diff and author display recorded as future work |
| Duplicate | A | Full content copy, collision-safe slug, draft status |
| Regression safety | A | Baseline byte-identical |
