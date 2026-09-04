# Phase A Steps 1–3 — Verification Record and Grade

**Date:** 2026-09-04 · **Deliverables:** `docs/mvp-module-inventory.md` (step 1), `docs/mvp-route-inventory.md` (step 2), `docs/mvp-content-schema.md` (step 3).

## Automated verification (78/78 passed)

Script-checked against the live tree: all 26 cited module paths exist; all claimed line counts match within ±3; all 25 cited migration IDs exist in `supabase/migrations/`; all 22 cited route files resolve; key factual claims re-verified at source (`PUBLIC_SEO_CONTRACT_VERSION "3.4.0"`, the `HistoryDrawer` unimported-symbol defect, `seo_redirects` table existence, TODO.md step count 200).

## Modern-standard checklist and grades

| Criterion | Standard | Evidence | Grade |
|---|---|---|---|
| Coverage completeness | No content module/route/table unaccounted for | 26 modules incl. 6 found beyond the TODO candidate list; 17 dashboard + 7 public routes; 30+ tables incl. replay-layered finals | A |
| Evidence quality | Every claim traceable to file:line or migration ID | All tables carry sources; 78 automated cross-checks green | A |
| Defect discovery | Inventory finds what was not asked for | 3 real findings: HistoryDrawer latent crash (P1), `builder-brand-sync` unwired with false doc comment, `seo_redirects` data layer orphaned | A |
| Negative space | Definitive MISSING vs EXISTS per TODO concept | Part 2 table with 14 verdicts; prevented 4 redundant CREATE migrations | A |
| Actionability | Every finding maps to a numbered TODO step | Part 3 maps findings → steps 29/33/36/37/42/44/63/139/169 | A− |
| Honesty | Limitations stated, not hidden | See below | A |

**Known limitations (would raise grade if closed):**
1. The schema dictionary is derived by **migration scan**, not from a live `information_schema` dump of the applied database — a disposable-Postgres rehearsal (Phase C step 46) should diff the two.
2. Two routes (`dashboard.newsletter.tsx`, `dashboard.gallery.tsx`) were classified LIVE without deep inspection.
3. Line-count ±3 tolerance accepts trivial drift; regeneration before any Phase C commit is cheap.

## Findings that change downstream work (owner-visible)

1. **P1 defect:** `dashboard.pages.tsx:658` version-history drawer references unimported `listVersions`/`revertToVersion` — latent runtime crash; fix lands in Phase B/D rewiring.
2. **Architecture decision required (Phase C, step 29):** governed `pages` vs legacy `builder_documents` — this inventory recommends the governed system as canonical (tested, RPC-authoritative, RLS-hardened) and the §U4 builder rebuilt on it.
3. **Per-tenant posts blocker:** `cms_posts` is platform-level (editors = super_admin/owner via `can_edit_cms`) with no `company_id` — per-tenant blogging (step 32) needs a schema + policy migration first.
4. **Free wins:** redirects (step 36/179) and scheduling (step 62) sit on existing, healthy data layers.
