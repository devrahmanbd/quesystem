# QUE — Backend Features Built Without (or Ahead of) Their Frontend: Complete Catalogue

**Date:** 2026-12-19 · **Catalogued as of:** `origin/main` `49b28dd0` (Codex Owner shell merged/deployed; verified head on QueSystem2) · **Mode:** listing only, read-only. Nothing was changed, deleted, fixed, branched, merged, or deployed in producing this catalogue.

## Owner framing — read this first

These features are **not dead mass**. QUE built the CMS, page builder, agent, MCP, commerce, and platform layers ahead of their foundation UI/UX, then deliberately stopped to launch the MVP core booking engine first. The owner's sequence governs every roadmap placement in this catalogue:

**MVP core booking (now) → CMS → agent/MCP → later ecosystem.**

Classifications used: **staged** / **built-backend-awaiting-frontend** / **partially exposed** / **exposed-but-unfinished** / **superseded-duplicate** / **genuinely abandoned** (only with history evidence — almost nothing earned it) / **unknown intent**. Docs staleness is a separate matter and excluded, except where a doc evidences intended use.

A parallel fix round is running on branches for 8 audit items (DB/app security, fabricated surfaces, waitlist join UI, eligible-matches contract, CI/deploy, vendored skills removal). Where a catalogued item overlaps, it is flagged **"fix in flight (parallel round)"** — this catalogue describes `main` as verified, not the fix branches, whose contents were not inspected.

## Executive summary

**66 unique features catalogued** across five clusters (CMS & content 13 · presence & acquisition 11 · agent/AI & developer platform 13 · commerce & money 11 · workspace & platform extras 19, with the integrations catalogue appearing in two clusters and counted once), plus a full census recount (Part 6).

The dominant pattern is not abandonment; it is **a designed staging gate that was never wired at runtime**. The capability lifecycle registry (`content-feature-flags.ts`, all 7 content surfaces still "in-build") exists, and five presence routes correctly render "not released" — but server functions are not lifecycle-gated, other routes open by direct URL, and public write endpoints stayed live. That gap between intended staging and actual exposure is where both of the owner's fears live: an owner clicking into something unfinished, and a security exposure on a surface nobody is watching.

**Census reconciliation (Part 6, recount at 49b28dd0):**
- Server functions: **515 definitions** in `src/lib/**/*.functions.ts` (119 files, 514 distinct names), not 518 — the audit's 518 included 3 exported server functions outside `*.functions.ts`; 521 exist across all `src/lib`. No frontend caller: **104/515 by word-match** (the audit's prior figure exactly; its final 103/518 differs by `submitForm`, imported by `src/cms/renderer.tsx`). By import graph: **112/515** have no route/component/hook/API-route importer, 114 no reachable importer. Largest awaiting-frontend clusters: page builder 12, legacy pages API 11 (superseded-duplicate), legacy admin 7, workflows/routing-forms 6 + `joinWaitlist`, webhooks 5, custom roles 5, embeds 4, legacy API keys 4, backup 4.
- Components: **70/203 unreachable, 936,440 bytes — identical set and bytes to the audit.** Marketing components dominate (26 files, 749,589 B), then 34 shadcn-stock `ui/` primitives, shell/dashboard leftovers, animated icons.
- Assets: 81 files, 143.6 MB; **39 files / 110.6 MB (77.0%) not reachable from any live route** — staged marketing art (16 Signal Atlas feature/hero PNGs 56.1 MB, 15 flagship editorial PNGs 53.5 MB, 8 studios WebP 0.97 MB). Fonts, OG images, homepage captures, identity files all reachable; no video assets.
- Head movement 55e13faa → 49b28dd0 changed none of the three censuses.

## Risk-ranked exposure table — clickable or exposed today

| # | Exposure | Feature | Who can reach it | Risk | Status |
|---|---|---|---|---|---|
| 1 | `role_assignments_view` over `auth.users`, SELECT to authenticated, never revoked — likely all emails+roles readable by any signed-in user | Workspace/platform | Any authenticated user | **HIGH if live as chained** | Fix in flight |
| 2 | Stored XSS on live public tenant pages — v1 renderer unsanitized href/src + `[html]` shortcode; sanitizers + complete v2 orphaned; 12/23 block kinds vanish on publish | CMS renderers | Public visitors; tenant content authors | **HIGH** | Fix in flight |
| 3 | AI support chat widget mounted unconditionally on every tenant page, no opt-in; broken at first message on chain schema — or, if prod drifted, an unproven autonomous agent during MVP core | AI support agent | Public visitors | **HIGH (product + security)** | Fix in flight (security items) |
| 4 | Unauthenticated, unthrottled, service-role public writes: `submitForm` (cross-tenant attribution, anon-readable settings incl. notifyEmail), `submitRoutingForm`, newsletter subscribe + anon INSERT policies | Forms/routing/newsletter | Anon | **MEDIUM-HIGH** | — |
| 5 | Legacy pages API: any company member publish/delete bypassing governed workflow | Legacy pages API | Company members | MEDIUM-HIGH | — |
| 6 | `purge_trashed_pages()` SECURITY DEFINER, no REVOKE — PUBLIC execute, cross-tenant purge | Governed pages | Anon/authenticated | MEDIUM-HIGH | Fix in flight |
| 7 | Tenant coupons: anon SELECT `is_active=true` lists all active codes cross-tenant + unauthenticated `validateCoupon` oracle | Coupons | Anon | MEDIUM (capped while checkout parked) | Fix in flight |
| 8 | `cron/domain-verify` authenticated by publishable anon key | Custom domains | Anon | MEDIUM | Fix in flight |
| 9 | SCIM static-bearer full Users CRUD if token set (unknown; fail-closed if unset) | SCIM | Bearer holder | MEDIUM if set | — |
| 10 | SSO functions super-admin without AAL2/allowlist — weaker than `/root` boundary | SSO | Super-admin session | MEDIUM | — |
| 11 | BrandStyle CSS injection via unsanitised font/colour vars; branding `custom_domain` overwrite leaves stale `verified_at` on unverified domain | Branding/domains | Owner; public rendering | MEDIUM | Fix in flight (CSS) |
| 12 | Reviews direct-PostgREST policies: customer can forge `owner_reply`, any member moderate | Reviews | Customers/members | MEDIUM | — |
| 13 | Platform CMS conflated with tenant screen — whether plain owner reaches QUE-platform writes via `can_edit_cms` **not line-verified, needs checking** | Platform CMS | Owner (possibly) | Potentially HIGH, unverified | — |
| 14 | Fabricated live surfaces: `/developers` SDK/API claims (410 retired), integrations catalogue 25 entries / 22 "live", banned "visual page builder" claim, registry defaults that can publish | Dev platform/CMS | Public/owner | MEDIUM (trust/legal) | Fix in flight |
| 15 | Anon-readable `feature_flags`; anon INSERT on `checkout_sessions`; non-Stripe BYO credential collection behind disabled UI | Flags/commerce | Anon/owner | LOW-MEDIUM | — |
| 16 | Direct-URL-only unfinished surfaces: branding, inbox, leads, reviews open for owner with no nav entry; builder/governed pages/blog/media reachable unfinished | CMS/presence | Owner | LOW-MEDIUM (owner-click fear) | — |

Corrections to audit premises established during cataloguing: MCP is **19 tools, not 20**; integrations are **25 entries with 22 "live"**, not 25 live; workflows have a real cron executor (no UI, no evidenced scheduler); backup/time-machine "triggers" are retired fail-closed 410 stubs, not live; five presence routes are correctly lifecycle-gated "not released" (server functions are not); coupon anon-read was **not** later narrowed — the 2026-07-28 re-dump re-created it and it is live at 49b28dd0; platform commission/payouts **directly contradict** the 2026-11-21 no-take-rate definition — owner decision flagged in Part 4.

## How to read the parts

Each feature entry answers, in order: what was built (server functions path:line, tables/migrations, RPCs, routes; frontend wired vs orphaned) · intended use and user with commit/PR/doc evidence · build history and when it stopped · exposure (can a user click into it today, what do they see; security reachability and plain risk rating) · completeness backend%/frontend% with basis and what remains including foundation UI/UX · roadmap placement in the owner's sequence, with product-definition contradictions flagged · duplicates and which system is canonical · recommendation (keep staged / finish next / gate harder now / owner decision). Part 6 is the census appendix: every no-caller server function and unreachable component mapped to its feature, plus the asset summary.

Evidence limits: chain+code state at 49b28dd0; live DB ACLs and runtime behaviour not probed — hosted drift is a known caveat, so "HIGH if live as chained" items need live verification before anyone acts on them. Git history was rewritten 2026-12-06; pre-rewrite SHAs are historical, and early commit messages are largely generic, so intent evidence there is code, migration names, and docs — cited as such.

---


# Part 1 — CMS & content systems

# Cluster 1 — CMS & content systems catalogue (2026-12-19)

Listing only, read-only. Verified against origin/main `49b28dd0` on QueSystem2
(`/opt/quesystem2`, HEAD = origin/main at check time) and cross-checked against
`~/workspace/your_files/QUE-full-repository-file-by-file-audit-2026-12-19.md` §7/§11
and `audit-20261219/file-register/09-cms-styles.md`. Audit claims below were
re-verified by grep/git-log on current main; where they differ, current main wins
and the difference is noted.

**Owner framing applied throughout:** none of this is dead mass. The CMS/page
builder was built, then deliberately stopped because the foundation UI/UX was not
ready; MVP core booking launched first. Sequence: MVP core → CMS → agent/MCP.
Classifications used: staged / built-backend-awaiting-frontend / partially exposed /
exposed-but-unfinished / superseded-duplicate / genuinely abandoned (history
evidence only) / unknown intent. **No feature in this cluster qualifies as
genuinely abandoned** — every stop point coincides with the foundation-UI pause,
and later commits are auth/lint sweeps, not removals.

**History note:** repo history was rewritten 2026-12-06; pre-rewrite SHAs are
historical. Commit dates in-repo run June–September 2026 for the substantive CMS
build (a stepped TODO.md programme, Phases B–J), with December 2026 commits being
cross-cutting sweeps (2026-12-04 `9d1f04ac` revoked-session guard on all protected
server fns; 2026-12-05 lint batches). "When stopped" = last substantive feature
commit; almost everything substantive stops in September 2026, consistent with the
owner's pause. Early commits are unlabelled "Changes" (Lovable-era imports), so
intent for June work is inferred from code/docs, not messages.

**Exposure baseline (whole cluster):** primary nav rail has none of
cms/pages/builder/branding/domains/seo/gallery/media/content (audit §11,
re-verified: no such links in `team-shell.tsx`); command palette is nav-only and
contains none of them. The one hub is `/dashboard/content`
(`dashboard.content.tsx`), itself direct-URL only, linking Posts (`/dashboard/cms`),
Pages & SEO (`/dashboard/pages`), Media (`/dashboard/media`) behind
`cms.manage`/`pages.manage`, with honest "Available in source" vs "Governed —
release evidence required" labels — but a permission mismatch: hub gates on
`pages.manage` while the capability registry uses `pages.edit/publish`, so an
editor without `pages.manage` sees no Pages card. Everything else is direct-URL.
Capability gates exist per route prefix (`capability-registry.ts:431-662`:
branding, builder, cms, content, gallery, pages, seo…). A designed-but-unwired
phase/plan flag registry exists (`content-feature-flags.ts`, TODO step 11,
2026-09-04): all seven content surfaces still `phase: "in-build"`, and its own
header admits "nothing calls this at runtime" — the intended "absent, not broken"
gate was designed, never wired. That single fact explains most exposure below:
hidden-but-routable is accidental posture, not a decision.

**Parallel fix round overlaps:** a fix round is running on branches for 8 audit
items (security / fabricated surfaces / waitlist / eligible-matches / CI / skills
removal). In this cluster the likely overlaps are: renderer stored-XSS (§12),
`purge_trashed_pages` grant (§1), fabricated block defaults + banned "visual page
builder" claim (§3/§12), legacy pages governance bypass (§2). Each is flagged
"fix in flight (parallel round)" where relevant; branch contents were not
inspected, so treat the flag as overlap-warning, not verified fix.

**Roadmap contradiction (whole cluster):** the 2026-11-21 product definition says
QUE is a booking OS, explicitly *not* a WordPress-class CMS; beyond the branded
booking page, website-as-booking-page is Wave 7, gated on pilot demand. This
cluster is therefore CMS-phase (post-MVP-core) by the owner's sequence, and its
current routability in a beta-v1 product is the contradiction — not its existence.
The branded booking page itself (companies slug/tagline/logo/colors/fonts/
`custom_css`/`is_published`, publish toggle in `dashboard.profile.tsx`, public
`u.$slug.index/book.tsx`) is MVP and supported; it is the foundation the CMS phase
extends, and is catalogued only as §13 context.

---

## 1. Governed tenant pages — partially exposed (backend-complete, UI buried)

1. **Built.** Backend: `src/lib/governed-page-publishing.functions.ts` (1,020 lines,
   17 server fns: `listGovernedPages:106`, `getGovernedPage:126`,
   `createGovernedPageDraft:150`, `saveGovernedPageDraft:167`,
   `transitionGovernedPage:250`, `listGovernedPageVersions:340`,
   `revertGovernedPageVersion:361`, `bulkTransitionGovernedPages:425`,
   `quickEditGovernedPage:519`, `updatePageLayoutSettings:613`,
   `scheduleGovernedPage:702`, `cancelScheduleGovernedPage:777`,
   `trashGovernedPage:854`, `restoreGovernedPage:895`,
   `getGovernedVersionContent:939`, `getGovernedPagePreview:969`,
   `createGovernedPageShareToken:1007`). Lifecycle draft→in_review→published,
   versions/revert, scheduling, trash/restore, preview, share token. Tables:
   `pages`, `page_versions`, `page_lifecycle_events` (migrations
   `20260827120000_governed_page_publishing.sql`,
   `20260904091000_phase_c_pages_canonical.sql`, `20260904091160_phase_d_trash.sql`
   adds `purge_trashed_pages()` + daily pg_cron). Public read via
   `published_pages` view in `pages.public.functions.ts:210-267`. Frontend:
   `dashboard.pages.tsx` (2,573 lines — list, bulk, quick-edit, editor with
   blocks/seo/media tabs, plus menus/themes/SEO tabs, see §10/§11),
   `dashboard.pages.$id.build.tsx` (builder takeover), `dashboard.pages.$id.preview.tsx`.
   All wired except `createGovernedPageShareToken` (0 callers).
2. **Intent/user.** Tenant owner/editor publishing structured pages on their QUE
   site with review governance. Evidence: commit `782e6eda` "feat(pages): add
   governed review publication slice" (2026-08-27); `d222030a` "content roles,
   authority matrix, capability guard" (2026-09-05); content-flags registry
   `pageEditor` = Phase D steps 53–76, capability `pages.edit`.
3. **History.** First substantive 2026-08-27 (`782e6eda`); September Phase C/D
   steps; last touches Dec auth/lint sweeps. Stopped with the CMS pause.
4. **Exposure.** (a) Direct URL `/dashboard/pages` + content hub card (permission
   mismatch above); not in nav/palette. What they see: a working, dense admin —
   but public output renders through v1 renderer, so 12/23 block kinds silently
   vanish (§12). Preview route feeds BlockRenderer empty services/staff/gallery
   (audit register) — silently incomplete preview. (b) Security: every fn behind
   `requireSupabaseAuth` + `requireActiveSession` + `is_company_member`/permission
   checks (18 auth-mw refs); public read is published-only via view. **Risk:
   medium** — `purge_trashed_pages()` is `SECURITY DEFINER`, deletes trashed pages
   >30d across all tenants, and its migration has **no REVOKE** — default PUBLIC
   execute means any anon/authenticated PostgREST caller can trigger the purge
   early (only already-trashed >30d rows, so impact is bounded but cross-tenant).
   Fix in flight (parallel round, security item). Share-token fn orphaned but
   authenticated.
5. **Completeness.** Backend ~90% (missing: share-token UI, purge grant fix).
   Frontend ~60% — functional but pre-foundation-UX: 2,573-line monolith route,
   no workspace-design-contract pass, preview data incomplete, `?company=` param
   failure has no recovery UI (build route).
6. **Roadmap.** CMS phase. Contradicts MVP scope only by being routable now.
7. **Duplicates.** Supersedes legacy pages API (§2) on the same tables — this is
   canonical. Overlaps builder documents (§3): two page systems, governed pages
   vs builder sites/documents; public resolver tries both
   (`pages.public.functions.ts:340-355` fallback to builder document).
8. **Recommendation.** Keep staged; gate harder now (wire the phase flag or
   capability-gate the route off for beta tenants); finish in CMS phase after
   renderer unification (§12). Owner decision: governed-pages vs builder-documents
   as the one canonical page model before CMS phase resumes.

## 2. Legacy pages API — superseded-duplicate (backend-only, governance bypass)

1. **Built.** `src/lib/pages.functions.ts` (396 lines, 11 fns: `listMyPages:20`,
   `getPageDraft:39`, `createPage:68`, `saveDraft:121`, `publishPage:181`,
   `unpublishPage:221`, `deletePage:244`, `schedulePage:287`,
   `cancelSchedule:324`, `listVersions:343`, `revertToVersion:358`) on the same
   `pages`/`page_versions` tables. **No route/component imports it** — verified
   0 callers for 9/11 fns (`cancelSchedule`/`listVersions` word-match elsewhere,
   not imports of this module).
2. **Intent/user.** Original June tenant-pages CRUD, pre-governance. Evidence:
   first commits 2026-06-21 "Changes" (`62c45735`/`24c0cd98`); header comment
   names `is_company_member()` as sole check.
3. **History.** June 2026 build; last substantive 2026-07-28; superseded
   2026-08-27 by governed slice; only auth sweep touched it since. This is
   supersession, not abandonment.
4. **Exposure.** (a) No UI path at all — unreachable by clicking. (b) Security:
   authenticated + active-session, but authorisation is `is_company_member` only —
   any company member (incl. staff) can publish/unpublish/delete/schedule pages,
   bypassing the governed review lifecycle, capability checks, and lifecycle
   ledger. Server fns are still live endpoints; obscurity is the only barrier.
   **Risk: medium-high** (privilege/governance bypass, cross-role within tenant;
   not cross-tenant). Fix in flight (parallel round, security item — audit §11
   says "Retire").
5. **Completeness.** Backend 100% of its (obsolete) spec; frontend 0% by design
   now. Nothing remains to build; removal is the remaining work.
6. **Roadmap.** None — superseded before MVP. Keeping it contradicts the
   governance model, not the product definition directly.
7. **Duplicates.** Duplicate of §1; §1 canonical.
8. **Recommendation.** Gate harder now / retire in the fix round; do not carry
   into CMS phase. (Listing only — no action taken here.)

## 3. Page builder core (sites/documents/versions) — exposed-but-unfinished

1. **Built.** Backend: `src/lib/builder.functions.ts` (286 lines, 9 fns:
   `getBuilderQuota:78`, `listBuilderDocuments:82`, `createBuilderDocument:94`,
   `getBuilderDocument:145`, `saveBuilderDocument:168`,
   `publishBuilderDocument:213`, `deleteBuilderDocument:236`,
   `listBuilderSites:249`, `createBuilderSite:261`); tables `builder_sites`,
   `builder_documents`, `builder_versions`, `builder_templates`; publish pipeline
   `builder-publish.server.ts`, normalize/validation/contract libs; plan quota from
   `plans.builder_*` columns (super_admin unlocked, fallback quota 0 = locked).
   Engines in `src/cms/*` (§12). Frontend: `dashboard/builder/index.tsx` (286
   lines, quota/plan gate), `dashboard/builder/$id.tsx` (1,016 lines),
   `dashboard.pages.$id.build.tsx` takeover, components `src/components/builder/*`
   (shell, canvas, inspector, navigator, widgets panel, modals). Wired except
   `publishBuilderDocument` (0 callers — publish happens via governed transition
   path instead). Disabled placeholder controls in shell: AI assist
   (`builder-shell.tsx:653`, "ROADMAP D4"), Finder ⌘K (`:788`, step 104),
   autosave (`:879-880`, step 92 — despite a debounced-autosave comment at `:420`).
2. **Intent/user.** Tenant owner building a full website (sections/columns/23
   block kinds) beyond the booking page; plan-gated upsell. Evidence: content
   flags `pageBuilder` Phase E–F steps 77–128, plan column `builder_pages_max`;
   builder index copy "The visual page builder is part of Pro / Team / Enterprise
   plans" (`index.tsx:120`) — **banned frozen claim** ("visual page builder" must
   read "page builder"); fix in flight (parallel round, fabricated-surfaces item).
3. **History.** June 2026 origin (`913b3e0d`, 2026-06-25); September steps 77–143
   built engines/satellites; builder index last substantive 2026-07-28. Stopped
   at foundation-UX pause with shell placeholders still labelled by TODO step.
4. **Exposure.** (a) Direct URL `/dashboard/builder`; not in nav/palette/hub.
   Free/no-plan tenant sees quota lock + upgrade prompt (honest); entitled tenant
   sees a working editor whose canvas renders via v1 renderer — styling/responsive
   settings invisible live, 12 block kinds vanish on publish (§12). Fabricated
   registry defaults can publish: "Jane Doe / Studio Q / 5 stars" testimonial,
   Rick Astley video, hotlinked Unsplash image, twitter/linkedin root links
   (`registry.ts:574,603-658`) — fix in flight (parallel round). (b) Security:
   auth + active session on all fns; documents scoped by `owner_id = userId`
   (user-scoped, not company-scoped — a multi-company future would leak across a
   user's own companies; not cross-user). No explicit permission RPC — RLS +
   owner scoping carry it. Public render published-only. **Risk: medium**
   (stored-XSS via v1 renderer is the sharp edge, §12).
5. **Completeness.** Backend ~80% (publish fn orphaned, quota/plan wiring present
   but billing parked so entitlement is manual). Frontend ~55% — editor exists
   end-to-end but canvas≠published output, disabled controls, no foundation-UX
   pass, three tree formats/version constants (§12).
6. **Roadmap.** CMS phase, explicitly Wave-7-gated in product definition;
   routable-now + plan upsell copy contradicts MVP posture and frozen claim.
7. **Duplicates.** Overlaps governed pages (§1) as second page model; templates/
   themes (§5) are its satellites. Canonical question is open (see §1.8).
8. **Recommendation.** Keep staged; gate harder now (route off for beta, fix
   banned claim); finish next in CMS phase only after renderer unification and
   canonical-model decision. Owner decision: builder-documents vs governed-pages.

## 4. Builder satellites: header-footer / maintenance / site-routing / brand-sync — built-backend-awaiting-frontend

1. **Built.** Four server-fn modules, all authenticated, **zero UI callers**
   (verified 0 for every fn):
   - Header/footer: `builder-header-footer.functions.ts` (122 lines;
     `getGlobalHeaderFooter:14`, `saveGlobalHeaderFooter:48`) + `builder-header-footer.ts`.
   - Maintenance mode: `builder-maintenance.functions.ts` (259 lines;
     `getMaintenanceConfig:124`, `saveMaintenanceConfig:158`, default config `:26`).
   - Site routing: `builder-site-routing.functions.ts` (255 lines;
     `getSiteRouteSettings:50`, `updateSiteRouteSettings:120`) — permalinks/404
     settings; `builder-404.ts`, `builder-site-identity.ts` alongside.
   - Brand sync: `builder-brand-sync.functions.ts` (174 lines;
     `detectBrandDrift:23`, `syncBuilderThemeFromCompany:90`).
   No dedicated tables surfaced in migration grep — config persists in
   site/company JSON settings (not separately verified per-module).
2. **Intent/user.** Tenant owner finishing a builder site: global chrome,
   maintenance page, permalink/404 behaviour, keeping builder theme in sync with
   company branding. Evidence: `e7a21bd9` "steps 132-137 — header/footer builder,
   nav-menu manager, themes manager, brand sync, site identity & 404 page" and
   `180844b7` "steps 138-143 (maintenance mode, site routes, theme css…)", both
   2026-09-08; content flags Phase G steps 129–142.
3. **History.** Built in two September step-batches; never wired to UI; Dec sweeps
   only since. Classic backend-ahead-of-frontend stop at the UX pause.
4. **Exposure.** (a) Unreachable by clicking — no route, tab, or component imports
   them. (b) Security: auth + active session; header-footer has permission refs,
   the other three rely on auth + RLS/company scoping in-handler (no
   `is_company_member` grep hits — scoping not line-verified). Endpoints live but
   undiscoverable. **Risk: low-medium** (authenticated write surface, no UI;
   maintenance/routing writes could affect public site if called directly).
5. **Completeness.** Backend ~85% (complete CRUD pairs; public-side enforcement —
   e.g. does maintenance mode actually intercept tenant-host render? — not
   verified, likely partial). Frontend 0%.
6. **Roadmap.** CMS phase (builder completion). No MVP contradiction beyond
   latent endpoints.
7. **Duplicates.** Brand-sync overlaps tenant-theme (§13) and theme manager (§5)
   as third branding path.
8. **Recommendation.** Keep staged as builder-completion backlog; no gating
   urgency beyond the cluster-wide beta gate. Finish with §3, not before.

## 5. Builder templates & themes — partially exposed

1. **Built.** Templates: `builder-templates.functions.ts` (149 lines;
   `listStarterTemplates:18`, `listCompanyTemplates:29`,
   `saveAsCompanyTemplate:53`, `getCompanyTemplateTree:121`) + `builder-templates.ts`
   starter library; table `builder_templates`. Themes: two modules —
   `builder-themes.functions.ts` (109 lines; `listBuilderThemes:9`,
   `createBuilderFromTheme:19`) and `builder-theme-manager.functions.ts` (154
   lines; `listThemeCatalog:17`, `activateTheme:60`) + `builder-themes.ts`,
   `builder-theme-css.ts`. Frontend: `template-picker-modal.tsx`,
   `theme-gallery-modal.tsx`, `save-as-template-modal.tsx` (builder), and
   `themes/theme-manager.tsx` as a tab in `dashboard.pages.tsx:382`. Wiring:
   `saveAsCompanyTemplate`, both theme modules' fns have callers;
   `listStarterTemplates`, `listCompanyTemplates`, `getCompanyTemplateTree` have
   **0 callers** — starter/company template *listing* is backend-only while
   save-as works, so saved templates cannot be browsed/applied via those fns.
2. **Intent/user.** Tenant owner starting from a designed template/theme instead
   of blank canvas. Evidence: `d9e5fac6` "steps 127-131 — starter template
   library, save as template & apply flow" (2026-09-08); `e7a21bd9` themes
   manager; content flags `themeGallery` Phase G, entry `/dashboard/themes`
   (route never created — lives as pages tab instead).
3. **History.** Themes June 2026 (`c52a1bcb`); templates/theme-manager September;
   stopped with pause, apply-flow half-wired.
4. **Exposure.** (a) Reachable only inside builder modals / pages themes tab —
   two clicks deep behind direct-URL surfaces. Modals preview via
   `BlockRendererV2` (the only production use of v2, §12) so previews look
   *better* than published output. (b) Auth + session; template/theme reads are
   catalogue data. **Risk: low.**
5. **Completeness.** Backend ~75%, frontend ~50% (save without browse/apply;
   `/dashboard/themes` entry route absent; theme activation vs brand-sync vs
   tenant-theme precedence undefined).
6. **Roadmap.** CMS phase.
7. **Duplicates.** Two theme modules (themes vs theme-manager) + brand-sync (§4)
   + tenant-theme (§13): four theme-ish paths; theme-manager (catalog+activate)
   looks canonical for builder, tenant-theme for booking page.
8. **Recommendation.** Keep staged; consolidate theme paths as part of CMS-phase
   foundation work. Owner decision not needed yet.

## 6. Tenant blog (posts/categories/tags) — partially exposed, end-to-end

1. **Built.** Backend: `posts.functions.ts` (1,227 lines, 14 fns:
   `createPost:155`, `savePostDraft:231`, `getPostForEditor:346`,
   `createPostCategory:454`, `getPostRevision:484`, `revertPostRevision:506`,
   `createPostTag:602`, `transitionPost:648`, `savePostAutosave:744`,
   `listPostRevisions:806`, `listPostsV2:833`, `listPostCategories:982`,
   `quickEditPost:1010`, `bulkTransitionPosts:1114`); tables `posts`,
   `post_categories`, `post_tags`, `post_revisions`, `post_operation_events`
   (migrations `20260904091100_phase_c_posts_taxonomies.sql`,
   `20260904091130_phase_c_post_ops_cron.sql`); `post-transitions.ts`,
   `posts.repository.ts`. Public: `posts.public.functions.ts` (562 lines;
   `getPublicTenantBlogIndex:61`, `getPublicTenantBlogPost:355`,
   `getPublicTenantBlogRss:503` — RSS fn 0 callers, tenant RSS served by API route
   instead, §11). Frontend: `dashboard.cms.tsx` (shared with platform CMS, §7),
   `dashboard.cms.$id.tsx` editor (134 lines); public `u.$slug.blog.index.tsx`,
   `u.$slug.blog.$postSlug.tsx`. All admin fns wired.
2. **Intent/user.** Tenant owner publishing blog content on their QUE site for
   discovery/retention. Evidence: `6a9706f3` "steps 39-42 — RLS audit, post
   transitions, slug service, autosave", `3d3c6595` "steps 47-56 — Phase C exit +
   Phase D §U2 list screen" (2026-09-05); content flags `classicPostEditor`
   Phase H steps 143–162, capability `posts.edit`.
3. **History.** September 2026 build (posts.functions has no June origin —
   tenant blog is a Phase C/H creation, distinct from June platform CMS);
   media-library step batch `7efcdd58` references post journey E2E. Stopped at pause.
4. **Exposure.** (a) `/dashboard/cms` via content hub "Posts" card or direct URL;
   public blog live at `/u/<slug>/blog` for published companies. Working
   end-to-end per audit §11. (b) Auth + session on admin fns; no explicit
   permission-RPC grep hits — company scoping/RLS in handler (not line-verified);
   public reads require `is_published` company + `status='published'` post
   (`posts.public.functions.ts:77,150`). **Risk: low-medium.**
5. **Completeness.** Backend ~90%, frontend ~65% (editor is 134-line route over a
   1,227-line backend; categories/tags management depth, foundation UX, and
   separation from platform CMS all remain).
6. **Roadmap.** CMS phase; a tenant blog is the clearest WordPress-class surface —
   legitimate in sequence, contradictory only as beta-routable.
7. **Duplicates.** Shares screen with platform CMS (§7) — different tables,
   conflated UI. `getPublicTenantBlogRss` duplicates tenant-rss API route.
8. **Recommendation.** Keep staged; gate with cluster; split tenant/platform
   screens in CMS phase. Finish-next candidate within CMS phase (most complete).

## 7. Platform CMS (QUE blog/docs/legal) — partially exposed, conflated (internal)

1. **Built.** Backend: `cms.functions.ts` (468 lines, 11 fns: `checkCmsAccess:21`,
   `adminListPosts:33`, `adminGetPost:48`, `adminUpsertPost:87`,
   `adminDeletePost:220`, `adminListRegenJobs:344`, `adminTriggerRegen:357`,
   `adminListVersions:366`, `adminRestoreVersion:381`, `adminListCmsAudit:426`,
   `adminUploadCmsMedia:454`); tables `cms_posts`, `cms_post_versions`,
   `cms_regen_jobs`, `cms_operation_events`
   (`20260904090004_phase_b_cms_operation_ledger.sql`); SQL helper
   `can_edit_cms(uuid)` (created 2026-06-25, redefined 2026-07-28, EXECUTE granted
   to anon+authenticated 2026-08-19 `20260819000012` so RLS policies can call it —
   it returns a boolean about the passed user, low sensitivity). Public read via
   `content.public.functions.ts` into blog/docs routes (`blog.tsx`,
   `blog.$slug.tsx`, `docs.$slug.tsx` reference `cms_posts`). Frontend: same
   `dashboard.cms.tsx` as tenant blog — screen mixes `adminListPosts` (platform)
   and `listPostsV2` (tenant) (`dashboard.cms.tsx:80,105-114`), gated by
   `checkCmsAccess` with copy "CMS access is limited to platform admins and
   company owners" (`:64`).
2. **Intent/user.** QUE platform team (super_admin) publishing QUE's own
   blog/docs/legal; company owners were also granted `can_edit_cms` (header
   comment `cms.functions.ts:11`: "super_admin OR owner can use the CMS") — that
   OR is the conflation. Evidence: June 2026 origin (`7bb100bb`, 2026-06-25),
   same batch as builder/platform-CMS import.
3. **History.** June build; July can_edit_cms redefinition; September operation
   ledger; Dec sweeps. Never separated from tenant screen.
4. **Exposure.** (a) Any company owner opening `/dashboard/cms` meets a screen
   that includes the QUE-platform surface (audit §11: "owner sees QUE-platform
   surface"). (b) Security: auth + session + `can_edit_cms` assertion server-side
   (`cms.functions.ts:111` comment: explicit assertion, not UI flag). The open
   question is what `can_edit_cms` returns for a plain owner and whether
   `adminUpsertPost`/`adminDeletePost` then allow editing QUE's own posts —
   **not line-verified in this catalogue; flag for verification**. If owner=true
   reaches platform writes, **risk: high** (tenant owner editing que.qubickle.com
   content); if reads only, medium (information exposure + confusion). Fix in
   flight (parallel round, security item) may cover this.
5. **Completeness.** Backend ~85% (versions, audit, regen jobs, media upload);
   frontend ~50% (conflated screen, no internal-only home; `/root` control plane
   is the natural destination and doesn't host it).
6. **Roadmap.** Internal tooling — outside MVP→CMS→agent sequence; should never
   have been tenant-visible. No product-definition contradiction except exposure.
7. **Duplicates.** Tenant blog (§6) is the tenant counterpart; keep both, split UI
   and authorisation.
8. **Recommendation.** Gate harder now (owner decision: platform CMS to
   super-admin-only, ideally under `/root`); verify `can_edit_cms` owner path
   first. Keep staged as internal tool thereafter.

## 8. Media library — partially exposed

1. **Built.** Backend: `media.functions.ts` (743 lines, 18 fns: `listMedia:55`,
   `registerMediaAsset:133`, `deleteMediaAsset:200`, `updateMediaMetadata:243`,
   `attachMediaAsset:272`, `detachMediaAsset:313`, `listAttachablePosts:341`,
   `checkMediaReferences:356`, `bulkDeleteMediaAssets:407`, `listMediaFolders:462`,
   `createMediaFolder:501`, `renameMediaFolder:530`, `deleteMediaFolder:556`,
   `moveMediaToFolder:586`, `updateMediaFocalPoint:614`,
   `updateMediaFileAttributes:648`, `createSignedMediaUrl:687`,
   `signMediaPaths:714`); tables `media_assets`, `media_folders`
   (`20260904091110_phase_c_media_folders.sql`); `media/image-processor.ts`,
   `media/svg-sanitizer.ts`. Frontend: `dashboard.media.tsx` +
   `components/media/*` (library view, upload modal, details modal, folders bar);
   also a media tab inside `dashboard.pages.tsx:1334`. Wired except
   `createSignedMediaUrl` (0 callers; `signMediaPaths` is the used path).
2. **Intent/user.** Tenant owner managing site/booking-page imagery with folders,
   focal points, reference checks before delete. Evidence: `7efcdd58` "steps
   161-165 — media library UI, upload modal, and SVG sanitizer" (2026-09-08);
   content flags `mediaLibrary` Phase I steps 163–170, plan column
   `max_storage_mb`.
3. **History.** June 2026 origin (`94972bfa`); September Phase I UI; stopped at pause.
4. **Exposure.** (a) Content-hub card + direct URL `/dashboard/media`; working.
   (b) Auth + session + `is_company_member` check (`media.functions.ts:23`);
   signed-URL issuance authenticated. Audit flagged an unauthenticated media
   proxy elsewhere (P0 list) — that is outside this module; fix in flight
   (parallel round). **Risk: low-medium** within this module.
5. **Completeness.** Backend ~90%, frontend ~70% (foundation UX, storage-quota
   plan gate unwired, signed-url fn orphan).
6. **Roadmap.** CMS phase, but note media also serves the MVP branded booking
   page — the one cluster feature with an MVP-adjacent use.
7. **Duplicates.** Gallery (§9) is a narrower duplicate; platform CMS has its own
   upload (`adminUploadCmsMedia`). Media library is canonical for tenants.
8. **Recommendation.** Keep staged; candidate to finish early in CMS phase (or
   pull minimal version forward if booking-page imagery needs it — owner decision).

## 9. Gallery — exposed-but-unfinished (duplicate of media)

1. **Built.** Backend: `gallery.functions.ts` (117 lines; `listMyGallery:19`,
   `upsertMyGalleryItem:40`, `deleteMyGalleryItem:78`, `signMediaPaths:98` —
   note: same fn name as media's, different module); table `gallery_items`.
   Frontend: `dashboard.gallery.tsx` (127 lines, direct storage upload);
   gallery feeds public tenant page via renderer tenant data.
2. **Intent/user.** Tenant owner showing photos on public page. Evidence: June
   2026 origin (`79390def`, 2026-06-21) — predates media library UI by a phase;
   builder step batch `56aec90f` "steps 107-111 — gallery…" (2026-09-08).
3. **History.** June build, September renderer integration, then pause; media
   library (Phase I) superseded its purpose without retiring it.
4. **Exposure.** (a) Direct URL only, no nav/hub link; capability
   `gallery.manage`. Working upload/delete. (b) Auth + session; upload validates
   extension from filename in-route, no type/size check in file (bucket policy
   is backstop, per audit register). **Risk: medium-low** (upload surface).
5. **Completeness.** Backend ~80% of its small spec, frontend ~50%. Remaining
   work is really a merge decision, not features.
6. **Roadmap.** CMS phase; public-page gallery is booking-page-adjacent.
7. **Duplicates.** Subset of media library (§8); media canonical. Two
   `signMediaPaths` exports invite wrong-import bugs.
8. **Recommendation.** Keep staged; fold into media library in CMS phase
   (owner decision), gate route with cluster meanwhile.

## 10. Nav menus — partially exposed (tab-buried)

1. **Built.** Backend: `nav-menus.functions.ts` (257 lines; `listNavMenus:24`,
   `getNavMenuWithItems:47`, `saveNavMenu:85`, `deleteNavMenu:135`,
   `saveNavMenuItems:172`); tables `nav_menus`, `nav_menu_items`
   (`20260904091120_phase_c_redirects_menus_settings.sql`). Frontend:
   `components/nav/nav-menu-manager.tsx`, mounted as a tab in
   `dashboard.pages.tsx:379`. All fns wired.
2. **Intent/user.** Tenant owner defining site navigation for builder/governed
   pages. Evidence: `e7a21bd9` steps 132–137 (2026-09-08); content flags
   `menuManager` Phase G, entry `/dashboard/menus` (route never created).
3. **History.** September 2026; stopped at pause.
4. **Exposure.** (a) Two clicks deep: direct-URL pages → menus tab. Whether
   public tenant render actually consumes nav menus was not verified — likely
   partial (header/footer satellite §4 is unwired, so menu display path is
   doubtful). (b) Auth + session; no permission-RPC grep hits, RLS/scoping
   carries it. **Risk: low.**
5. **Completeness.** Backend ~85%, frontend ~50% (manager exists; public
   consumption + foundation UX remain).
6. **Roadmap.** CMS phase.
7. **Duplicates.** None direct; pairs with header/footer (§4).
8. **Recommendation.** Keep staged; finish with builder satellites.

## 11. SEO (meta/redirects/settings + sitemap/robots/RSS/OG) — partially exposed

1. **Built.** Backend: `seo.functions.ts` (319 lines; `getSeoMeta:92`,
   `saveSeoMeta:108`, `listSeoRedirects:180`, `saveSeoRedirect:197`,
   `deleteSeoRedirect:233`, `listNotFoundLogs:242`, `getSeoSettings:258`,
   `saveSeoSettings:272`); `seo/internal-linking.functions.ts`
   (`getInternalLinkSuggestions:209`, wired); libs `seo/analyzer.ts`,
   `crawl-audit.ts`, `readability.ts`, `schema-builder.ts`,
   `sitemap-generator.ts`, `templates.ts`, `seo-keywords.ts`,
   `content-seo-schema.ts`, `public-seo.ts`, `marketing-seo.ts`,
   `seo-suite-contract.ts`. Tables: `seo_meta`, `seo_redirects`, `seo_settings`,
   `seo_keywords`, `not_found_log`. Public routes: platform `sitemap[.]xml.ts`,
   `news-sitemap[.]xml.ts`, `rss[.]xml.ts`; tenant
   `api/public/tenant-sitemap.$slug[.]xml.ts`, `tenant-robots.$slug[.]txt.ts`
   (+ non-.txt twin `tenant-robots.$slug.ts`), `tenant-rss.$slug[.]xml.ts`,
   `api/public/og.$slug[.]svg.ts`. Frontend: `dashboard.seo.tsx` (93 lines,
   `SeoSettingsCenter`, gated `seo.manage|pages.publish|company.owner`),
   SEO tab + per-page `SeoPanel`/`SeoEditor` in `dashboard.pages.tsx:343-389,1245`.
2. **Intent/user.** Tenant owner (site SEO) + QUE platform (marketing SEO).
   Evidence: June origin (`48a2c5e5`, 2026-06-25); `34f626aa` "steps 185-190 —
   crawl audit, contract v4.0.0, publishing E2E, tenant routing permalinks & 404,
   tenant public shell" (2026-09-08); content flags `seoSuite` Phase J steps
   171–188; `public-seo.ts` header rules R1–R7 (canonical base, per-object
   overrides step 186).
3. **History.** June–September stepped build; stopped at pause; audit notes
   canonical/robots logic partially commented out (not re-verified line-level).
4. **Exposure.** (a) `/dashboard/seo` direct URL + pages SEO tab; public
   sitemap/robots/RSS/OG endpoints live for published tenants (anon by design).
   (b) Admin fns auth+session, RLS/scoped; public endpoints must only expose
   published content — scoped-SEO-public-read migration exists
   (`20260904090003_phase_b_scoped_seo_public_read.sql`). Duplicate tenant-robots
   routes (`.txt` and bare) risk divergent behaviour. **Risk: low-medium**
   (information disclosure if unpublished slugs leak into sitemap — not verified).
5. **Completeness.** Backend ~80%, frontend ~55% (settings center + panels exist;
   analyzer/crawl/readability depth vs UI exposure unclear; foundation UX).
6. **Roadmap.** Split: platform SEO for que.qubickle.com is MVP-surface; tenant
   SEO suite is CMS phase.
7. **Duplicates.** Tenant RSS route vs `getPublicTenantBlogRss` (§6); two robots
   routes; marketing-seo vs public-seo libs.
8. **Recommendation.** Keep tenant suite staged/gated; platform sitemap/robots/
   RSS stay live. Dedupe robots/RSS in CMS phase.

## 12. CMS renderers v1/v2 (+ block contract/engines) — exposed-but-unfinished; wrong renderer live

1. **Built.** `src/cms/renderer.tsx` v1 (579 lines, 11/23 block kinds, shortcode
   parser incl. `[html]`, form submission, SEO derivation) — **the live
   renderer**: importers `u.$slug.index/$pageSlug/$.tsx`,
   `tenant-host-render.tsx`, `dashboard.pages.$id.preview.tsx`, builder
   `canvas.tsx:547`. `src/cms/renderer-v2.tsx` (1,610 lines, all 23 kinds,
   style-compiler classes, responsive/visibility, tenant data, form + booking
   widget) — `PublicRendererV2` has **zero production importers** (tests only);
   `BlockRendererV2` used only in template-picker/theme-gallery modals.
   Supporting: `blocks/registry.ts` (747 lines, 23 kinds + token enums),
   `blocks/builder-contract.ts` (232), `builder/tree-ops.ts` (814),
   `style-compiler.ts` (258), `responsive-engine.ts` (311),
   `contrast-guard.ts` (172, wired into inspector + publish gate),
   `renderer-helpers.ts` (90, sanitizers — used only by v2),
   `builder/schema-migrator.ts` (156, **orphaned**, tests only),
   `tree-version.ts` (155, near-orphaned, third tree format).
2. **Intent/user.** v2 was the intended public renderer: `525d1d5b` "steps 96-100
   — publish pipeline, public renderer v2, scoped css, xss evidence, golden
   tests", `b9d38f10` steps 101–106 (2026-09-08). The cutover to v2 simply never
   happened before the pause — staged, not abandoned.
3. **History.** v1 June 2026 (`c1b69ad3`); v2 September; Dec lint only. Three
   version constants disagree (contract v1, migrator v2, tree-version v1);
   contract schema accepts `schema_version` ≤1000 so no fail-safe runs.
4. **Exposure.** (a) Every public tenant page + builder canvas renders v1:
   12/23 block kinds render nothing, all inspector styling/responsive/global
   styles stripped before render — tenants build pages that silently lose
   content on publish. (b) **Security: highest in cluster.** v1 emits unsanitized
   `href={props.ctaHref}` (`renderer.tsx:89,256`), unsanitized img `src`
   (`:195,224`), and `[html]` shortcode → `dangerouslySetInnerHTML` (`:505`)
   relying on `sanitizeHtml`. Stored `javascript:` href from CMS JSON =
   click-XSS on tenant public pages; sanitizers exist in
   `renderer-helpers.ts` but only orphaned v2 calls them. Fix in flight
   (parallel round, security item). **Risk: high** while any tenant can publish
   pages (mitigated only by beta tenant count + hidden routes).
   v2 itself has stubs that block naive cutover: shortcode widget renders literal
   `[Shortcode: …]`, missing tenant falls back to slug `"demo"`, wrong social
   glyphs, hard-coded `$` prices (register 09 §9).
5. **Completeness.** v1 backend/frontend ~45% of registry spec; v2 ~85% built,
   0% shipped. Remaining: cutover + shortcode expansion + demo-fallback removal +
   52 missing q-classes in styles.css + contrast-guard fail-open fix + migrator
   wiring. This is the foundation-UX blocker for the whole cluster in miniature.
6. **Roadmap.** CMS phase prerequisite — nothing else in the cluster can be
   called finished until one renderer is canonical and live.
7. **Duplicates.** v1 vs v2 (v2 canonical-intended); duplicate link/video
   validators (responsive-engine vs renderer-helpers); three tree formats.
8. **Recommendation.** Finish next within CMS phase (first item); gate harder
   now = fix v1 XSS or stop tenant page publishing for beta (parallel round).
   Owner decision: confirm v2 cutover as CMS-phase entry criterion.

## 13. Branding / tenant theme (adjacent, MVP-touching) — partially exposed

1. **Built.** `dashboard.branding.tsx` (386 lines; accent/secondary colors,
   fonts, logo, `custom_css` via `updateMyCompany`), `tenant-theme.functions.ts`
   (27 lines; `getTenantTheme:14`, wired), `site-settings.public.functions.ts`
   (12 lines; `getSiteSettings:4`, wired). Public page reads branding fields in
   `pages.public.functions.ts:75-78` (published companies only).
2. **Intent/user.** Tenant owner branding the booking page — MVP presence.
   Evidence: June origin (`2eb7a668`/`92f0c523`); audit §11 "branded booking
   page — MVP, supported".
3. **History.** June build; Dec lint only; stable since.
4. **Exposure.** (a) Direct URL `/dashboard/branding`, capability-gated; not in
   nav (settings IA fragmented per audit). (b) `custom_css` is owner-supplied CSS
   rendered on public page — self-XSS/CSS-injection surface by design; audit
   flags BrandStyle CSS injection (`brand-style.tsx:28-38,71`). Also
   `updateMyCompany` accepts `custom_domain` bypassing domain verification
   (domain cluster, noted here as overlap). **Risk: medium** (owner-only write,
   public render). Fix in flight (parallel round, security item) may cover
   BrandStyle.
5. **Completeness.** Backend ~85%, frontend ~65% (foundation UX + settings IA).
6. **Roadmap.** MVP (booking page) with CMS-phase extension via brand-sync (§4).
7. **Duplicates.** Theme paths §5/§4; this is canonical for booking page.
8. **Recommendation.** Keep exposed (MVP), harden custom_css/BrandStyle in fix
   round; fold into settings IA when foundation UX lands.

---

## Appendix — orphaned server functions & components (cluster reconciliation)

Verified by caller grep over `src/**` at `49b28dd0` (0 = no route/component/hook
caller outside `src/lib/*functions*`). Word-match caveats noted.

**Orphaned server functions (no UI caller):**
- §2 legacy pages (all 11): `listMyPages`, `getPageDraft`, `createPage`,
  `saveDraft`, `publishPage`, `unpublishPage`, `deletePage`, `schedulePage`,
  `cancelSchedule`*, `listVersions`*, `revertToVersion` (*word-match elsewhere,
  not an import of this module)
- §1 governed pages: `createGovernedPageShareToken`
- §3 builder: `publishBuilderDocument`
- §4 satellites (all 8): `getGlobalHeaderFooter`, `saveGlobalHeaderFooter`,
  `getMaintenanceConfig`, `saveMaintenanceConfig`, `getSiteRouteSettings`,
  `updateSiteRouteSettings`, `detectBrandDrift`, `syncBuilderThemeFromCompany`
- §5 templates: `listStarterTemplates`, `listCompanyTemplates`,
  `getCompanyTemplateTree`
- §6 tenant blog public: `getPublicTenantBlogRss` (RSS served by API route)
- §8 media: `createSignedMediaUrl`

**Orphaned / dead-end components & modules:**
- `src/cms/renderer-v2.tsx` `PublicRendererV2` — zero production importers
  (`BlockRendererV2` only in template/theme modals)
- `src/cms/renderer-helpers.ts` — wired only via v2 (production-dead transitively)
- `src/cms/builder/schema-migrator.ts` — tests only
- `src/cms/tree-version.ts` — version constant re-export only; parse/migrate fns
  tests only
- `src/lib/content-feature-flags.ts` — designed phase/plan gate, nothing calls
  it at runtime (all 7 surfaces `in-build`)
- Entry routes designed but never created: `/dashboard/themes`,
  `/dashboard/menus` (both live as pages tabs instead)

**Not orphans despite audit shorthand:** nav-menus (5/5 wired via pages tab),
themes (both modules wired), platform CMS (11/11 wired via dashboard.cms),
tenant blog admin (14/14 wired), SEO admin (8/8 + internal-linking wired),
gallery (wired), media (17/18 wired).

## Summary table

| # | Feature | Classification | Backend % | Frontend % | Worst exposure |
|---|---|---|---|---|---|
| 1 | Governed tenant pages | partially exposed | 90 | 60 | purge_trashed_pages PUBLIC execute |
| 2 | Legacy pages API | superseded-duplicate | 100 (obsolete) | 0 | member-level publish bypass |
| 3 | Page builder core | exposed-but-unfinished | 80 | 55 | banned claim + vanishing blocks |
| 4 | Builder satellites ×4 | built-backend-awaiting-frontend | 85 | 0 | latent authenticated writes |
| 5 | Templates & themes | partially exposed | 75 | 50 | save-without-browse |
| 6 | Tenant blog | partially exposed | 90 | 65 | conflated screen |
| 7 | Platform CMS | partially exposed, conflated | 85 | 50 | owner→platform surface (verify) |
| 8 | Media library | partially exposed | 90 | 70 | low-medium |
| 9 | Gallery | exposed-but-unfinished | 80 | 50 | upload validation thin |
| 10 | Nav menus | partially exposed | 85 | 50 | public consumption doubtful |
| 11 | SEO suite | partially exposed | 80 | 55 | duplicate robots/RSS |
| 12 | Renderers v1/v2 | exposed-but-unfinished | v2 85 | v1 live 45 | **stored XSS on public pages** |
| 13 | Branding/tenant theme | partially exposed (MVP) | 85 | 65 | custom_css/BrandStyle injection |


---


# Part 2 — Business presence & acquisition

# Cluster 2 — Business presence & acquisition: backend-built / frontend-unfinished catalogue

**Ref:** `origin/main` `49b28dd0` (verified HEAD on QueSystem2, 2026-12-19). **Mode:** listing only, read-only; nothing changed.
**Owner framing applied:** none of these is called "dead mass". The sequence is MVP core booking → CMS/presence → agent/MCP; work stopped because foundation UI/UX was not ready. Classifications used: staged / built-backend-awaiting-frontend / partially exposed / exposed-but-unfinished / superseded-duplicate / genuinely abandoned (history evidence only) / unknown intent.
**Sources:** full-repository audit 2026-12-19 (§§7, 11, 17, 18) + file registers, verified against code/migrations/routes at `49b28dd0`; git log per file (history rewritten 2026-12-06, pre-rewrite SHAs historical; most June–July 2026 commits carry the message "Changes", so intent evidence there is code/docs, not commit text).
**Parallel fix round:** branches `muse/fix-app-security`, `muse/fix-db-security`, `muse/fix-truthful-waitlist`, `muse/fix-ci-deploy` exist at base `49b28dd0` (no commits yet at catalogue time). Items below touching security / fabricated surfaces are flagged **fix in flight (parallel round)**; do not double-fix.

## Cross-cutting exposure fact (corrects the audit's "routable today")

The audit (§11) said these surfaces are "direct-URL/palette only" and "routable today". Verified at `49b28dd0`, that is only half true:

- **Capability lifecycle gate:** `domains.manage`, `embeds.manage`, `forms.manage`, `newsletter.manage` (and CMS family) are in `sourceVisibleUnreleased` (`src/lib/capability-registry.ts:104-139`). The authenticated route guard renders "This workspace surface is not released" (`CapabilityUnavailable`, `src/routes/_authenticated/route.tsx:151-152,229-247`) **before** the super-admin bypass — so `/dashboard/domain`, `/dashboard/domains`, `/dashboard/embed`, `/dashboard/forms`, `/dashboard/newsletter` show the honest staged shell to everyone, owner included. The built UIs behind them are unreachable in production UI.
- **Not gated:** `branding.manage`, `inbox.view`, `leads.view`, `reviews.manage` are route-registered; owners hold these permissions (seeded `20261122120000`, re-seeded `20261217190000`), so `/dashboard/branding`, `/dashboard/inbox`, `/dashboard/leads`, `/dashboard/reviews` **open and work by direct URL** — but none is in the rail (`src/components/team-shell.tsx:89-114`: Home/Calendar/Bookings/Recovery/Services/Customers/Team/Availability + staged Locations/Reports/Communications/Agent/MCP) or the command palette (palette = rail + staged links only, `workspace-command-palette.tsx:46-47`), and Settings/Profile do not link them.
- **Content hub inconsistency:** `/dashboard/content` is discoverable (its any-of requirement includes ungated `pages.edit/publish`) and shows Newsletter/Forms/Embed cards to permission-holders (`dashboard.content.tsx:73-104`, card visibility checks permission only) — clicking one lands on "not released". Honest copy on the cards ("governed", "remain gated"), dead-end destination.
- **Server functions are not lifecycle-gated.** The registry gate is route-discovery only (its own comment, `route.tsx:133-136`). Every server fn below remains callable by any authenticated session that passes its own auth/RLS checks, and the public ones by anyone. That is the real exposure surface, rated per feature.
- **RLS caveat:** final policy state is read from the migration chain; live ACL drift is unverified (audit §18 limitation stands). Ratings assume chain = live.

## Summary table

| # | Feature | Classification | Backend % | Frontend % | User can click today? | Worst risk |
|---|---|---|---:|---:|---|---|
| 1 | Custom domains A (`companies.custom_domain`) | exposed-but-unfinished (via branding) + staged UI | 55 | 60 (gated) | Branding field yes; domain page no | MEDIUM — unverified claim/squat, Lovable DNS instructions, anon-key cron |
| 2 | Custom domains B (`tenant_domains`) | staged (built-backend-awaiting-frontend activation) | 80 | 70 (gated) | No ("not released") | MEDIUM — billing charge while payments parked; host serving not wired |
| 3 | Domain purchase / registrar | staged, inert by default | 45 | 60 (gated, hidden) | No | MEDIUM if enabled — real purchase, no payment/AAL2 in fn |
| 4 | Governed booking embeds | staged, backend-complete | 90 | 85 (gated) | No (console); public frame policy live | LOW |
| 5 | Legacy embed allowlist/analytics | superseded-duplicate, retired in code | n/a (410) | n/a | Admin stub redirects | LOW |
| 6 | Branding / theme / custom CSS | partially exposed (MVP-adjacent) | 85 | 70 | Yes, direct URL only | MEDIUM — BrandStyle CSS injection |
| 7 | Forms builder + public submission | staged UI, public write live | 70 | 75 (gated) | No (builder); public submit yes via CMS pages | MEDIUM-HIGH — unauthenticated unthrottled service-role write; anon-readable form settings |
| 8 | Routing forms | built-backend-awaiting-frontend | 60 | 0 | No UI at all; public docs claim it | MEDIUM — unauthenticated unthrottled write, anon-readable routes |
| 9 | Newsletter | staged UI, public subscribe live | 55 | 70 (gated) | No (console); subscribe endpoint yes | MEDIUM — no double opt-in, anon insert any tenant, no sending |
| 10 | Leads / inbox (form submissions; marketing leads) | partially exposed | 75 | 80 | Yes, direct URL only | LOW-MEDIUM — reply is a note, not sent |
| 11 | Reviews | partially exposed | 80 | 80 | Yes, direct URL + customer account nav | MEDIUM — direct-PostgREST policy lets customer forge owner reply / member moderate |

---

## 1. Custom domains system A — `companies.custom_domain*`

**Classification:** exposed-but-unfinished (one write path is live in Branding) with a staged dedicated UI; superseded-duplicate candidate vs system B (see §7 below).

1. **Built.** Backend: `src/lib/domain.functions.ts` — `requestCustomDomain:41` (auth+active-session, `requireCompanyAccess`, mints `que-verify=` token, service-role write because token column revoked from Data-API roles `20261218160000`), `verifyCustomDomain:100` (DNS TXT probe `_lovable.<domain>`), `getCustomDomainStatus:132`, `listDomainAuditLog:149` (orphan, appendix), `recheckPendingDomainsWithAdmin:169` (cron helper), `parseCustomDomainPath:225` + `resolveCustomDomainRouteConfig:247` (both orphaned — no caller in `src/`). Tables: columns on `companies` (`custom_domain` `20260621192700`, verify token/status `20260627035423`, attempts `20260627040358`, unique lower(domain) index), `domain_audit_log` (`20260627040358`; owner-read policy `20261218160000:272`). Host resolution reads A only: `resolveCompanyByDomain` (`src/lib/public-tenant.server.ts:324-367`) requires `custom_domain_verified_at IS NOT NULL` + published — but its only caller chain is the orphaned `resolveCustomDomainRouteConfig`; `getRequestSlug:369` also has no caller. Cron: `POST /api/public/cron/domain-verify` → recheck pending. Frontend: `dashboard.domain.tsx` (173 lines, request/verify/status, wired to the three fns) — gated unreachable; plus the live Branding field (§6).
2. **Intended use/user.** Owner connects own domain to the branded booking page ("White-label your profile… custom domain… apply to your public page", `dashboard.branding.tsx:94-97`); code comment gates full lifecycle at "C2" (`domain.functions.ts:204-210`, Step 192 route parity). Marketing still promises it: "Build booking pages… on your own domain" (`src/routes/index.tsx:367`) — **fix in flight (parallel round, fabricated surfaces)**.
3. **History.** First 2026-06-27 (`43ad35ef`/`19b84ccf` "Changes"); last substantive 2026-12-18 security hardening (`650bd7d9`, token column revocation). Feature work effectively stopped July 2026 when system B appeared; only auth/session/lint/security sweeps since.
4. **Exposure.** (a) Click: domain page = "not released" shell; Branding custom-domain field = live, saves via `updateMyCompany` with copy "Point a CNAME from this domain to your QUE host" (`dashboard.branding.tsx:172-185`) — no verification flow attached, so a user can type a domain, save, and nothing serves it: unfinished presented as working. (b) Security: **MEDIUM**. `updateMyCompany` accepts `custom_domain` (`companies.functions.ts:323-330`, owner-scoped update `:377-382`) bypassing verification state — audit §11 defect confirmed; impact capped because host resolution requires `verified_at`, but the unique index lets an owner squat/claim another business's domain in A, blocking its legitimate A-registration, and overwriting a previously verified domain leaves stale `verified_at` paired with a new unverified domain (update does not clear status/token) — that pairing *would* satisfy `resolveCompanyByDomain` if it were wired. Instructions hardcode Lovable infra (TXT `_lovable.`, A `185.158.133.1`, `domain.functions.ts:67-69`) — not QUE's edge; following them cannot produce a working QUE domain. Cron auth compares `apikey` to the publishable/anon key shipped in the client bundle = effectively unauthenticated service-role DNS recheck (attempt-capped; abuse/DoS/state churn) — audit §18.2, **fix in flight (parallel round, security)**. Verify token is returned to the company-access caller by design (`:129,:141-146`); column itself revoked from anon/authenticated.
5. **Completeness.** Backend ~55%: request/verify/status/audit/cron exist; no TLS provisioning, no edge allow-listing, host→tenant serving not wired into any route (orphan resolver), no removal flow. Frontend ~60%: page built but gated; Branding field is the wrong, unverified entry point. Remaining: canonical-system decision (§7), real DNS/TLS contract, serving wiring, foundation-UX presence home.
6. **Roadmap.** CMS/presence phase (STANDARD in `docs/product-phase-crosswalk.md:36` "SEO, feeds, domains and booking embeds — partially implemented or gated"). Contradiction with 2026-11-21 definition only in presentation: own-domain marketing claim + live Branding field imply a working MVP capability; definition says unavailable capabilities must not masquerade as working.
7. **Duplicates.** A vs B (§2) vs Branding write path = three write paths, two data models. B is the more complete lifecycle (multi-domain, verifier, edge allow-list, billing); A is what host resolution (orphaned) reads. Canonical should be B, with A columns migrated/retired — owner decision, not yet recorded anywhere found.
8. **Recommendation:** gate harder now (remove/neutralise Branding domain field until canonical system chosen; fix cron auth — in flight), keep staged, owner decision on A-vs-B before any finish work.

## 2. Custom domains system B — `tenant_domains` (+ verifier, edge TLS allow-list, billing, health/metrics, ACME retry)

**Classification:** staged — the most complete presence backend in the cluster, awaiting frontend activation and serving wiring.

1. **Built.** Backend: `src/lib/tenant-domains.functions.ts` — `addTenantDomain:31` (auth, IP rate-limit 5/hr, plan quota, insert pending, record add-on charge), `listTenantDomains:81`, `removeTenantDomain:96` (edge disallow + pro-rated credit), `getTenantDomainQuota:125`, `requestTenantDomainVerification:141`. Verifier `tenant-domain-verifier.server.ts` (305 lines): DoH TXT (`_que-verify.`)/CNAME/HTTP-01 with SSRF guard (`:90-109`), Redis `tls:allowed_domains` sync + diff reconcile (`:262-305`); edge gate `ops/edge/lua/allow_domain.lua` (fail-closed cert issuance). Billing `tenant-domain-billing.server.ts` (plan `allow_custom_domain`/`max_custom_domains`/add-on price, `wallet_ledger` charge/credit). Health/metrics/ACME: `domain-health.server.ts`, `tenant-domain-metrics.server.ts`, `acme-retry.server.ts`, admin fns `admin.domain-health.functions.ts:35,42`. Isolation resolver `domain-isolation.server.ts:63,133` — **orphaned, no importer**. Tables: `tenant_domains` (`20260728120003`, incl. anon-executable `tenant_domain_edge_check` RPC `:94-110`, anon table SELECT later revoked `20260728201858`), final RLS owner(+super-admin)-manage (`20261204130000:124-141`). Crons: `cron/tenant-domain-verify` + `cron/domain-recheck`, both `CRON_SECRET`-gated (fail-closed while secret absent — audit §18.2). Frontend: `dashboard.domains.tsx` (315 lines; list/add/verify/remove/quota + registrar section §3), fully wired to the five fns — gated unreachable.
2. **Intended use/user.** Owner on a qualifying plan connects one or more own domains, verified, TLS issued at edge, extras billed as add-on (billing header "Plan gating + add-on accounting for tenant custom domains (§3.3)"). Phase-20 custom domains (migration name; `domain-isolation.server.ts:2`).
3. **History.** First 2026-07-28 (`a9ec1a90`/`91899ce6` "Changes", replay-era migrations same date); verifier/billing/edge built after; last touches are Dec auth/lint sweeps. Stopped as a product surface when capability gating (2026-11-22 registry) classified `domains.manage` source-visible-unreleased.
4. **Exposure.** (a) Click: "not released" shell; no nav/palette/hub entry. What user would see if ungated: a working-looking console whose verified domain still does not serve the tenant — public host rendering at `/` (`src/routes/index.tsx:112-120`) renders `<TenantHomeInline />` **without the required `slug` prop** (`tenant-host-render.tsx:20-26` requires it; `$slug.tsx:82` passes it correctly), so custom-domain home is broken even if DNS/TLS land; and neither resolver (A's or B's isolation module) is called by any route. (b) Security: **MEDIUM**. Server fns callable by authenticated owner despite UI gate (RLS owner-manage is the backstop; `listTenantDomains` select `*` returns `verification_token` to owner — acceptable, it is their token). `addTenantDomain` records a wallet-ledger add-on charge on add while Stripe/payments are parked (audit §11) — money-adjacent state created for a staged feature. Verifier HTTP probe is SSRF-guarded; Redis unconfigured = allow-list sync silently no-ops (logged), so "verified" ≠ cert will issue. `tenant_domain_edge_check` anon EXECUTE is deliberate (returns mapping only, audit §18.5).
5. **Completeness.** Backend ~80%: CRUD/quota/verify/edge-sync/billing/health/cron all present; missing host→tenant serving wiring, canonical reconciliation with A, live edge/Redis/ACME proof, charge-vs-parked-payments policy. Frontend ~70%: console built, gated, pre-foundation-UX styling; no presence-home integration.
6. **Roadmap.** CMS/presence (STANDARD). No definition contradiction while gated; contradiction appears if marketing own-domain claim is read as this system being live.
7. **Duplicates.** See §1.7 — B should be canonical; A + Branding path retired into it. Two verifiers (A node-dns vs B DoH), two crons pairs, two audit trails.
8. **Recommendation:** keep staged; finish-next candidate *within* CMS phase after A/B owner decision + serving wiring + payments policy for add-on charges. Do not ungate UI before host serving works end-to-end.

## 3. Domain purchase / registrar

**Classification:** staged, inert by default (honest when off).

1. **Built.** `src/lib/registrar.functions.ts`: `registrarStatus:6`, `searchDomains:14` (returns `[]` silently when disabled), `buyDomain:24` (quota assert → register → set A/CNAME records; fallback A target `185.158.133.1` `:43`). Adapters `src/lib/registrar/{index,null-registrar,namecheap,types}.ts`; Namecheap adapter (101 lines) enabled only with `REGISTRAR_PROVIDER=namecheap` + API env; default null registrar (`enabled:false`, comment: "the Buy domain UI stays hidden"). No tables of its own; purchase does not create a `tenant_domains` row (returns `{ok,domain}` only). Frontend: Buy section in `dashboard.domains.tsx:172-215`, rendered only when `registrarQ.data.enabled`.
2. **Intended use/user.** Owner buys a domain in-workspace, DNS auto-pointed at QUE edge (UI copy `:176`).
3. **History.** First 2026-07-28 (`28d238b0`), touched 2026-08-15 Phase 1.2 (`ecf3c3f0`), then only session-guard sweep. Never activated (no evidence of registrar env in prod; not verified live).
4. **Exposure.** (a) Click: unreachable (gated page + hidden section). (b) Security: **MEDIUM if enabled, LOW today**. `buyDomain` is authenticated-only trigger for a real registrar purchase + DNS writes with no AAL2, no payment confirmation, no charge recorded in-fn (register register; quota assert only) — register finding confirmed. Any owner passing plan quota could spend QUE's registrar balance. Search silent-empty is a truthfulness wart only if UI shown.
5. **Completeness.** Backend ~45%: search/register/records exist; no payment, no `tenant_domains` enrolment, no renewal/transfer/expiry, no WHOIS/contact handling visible. Frontend ~60% of a search-and-buy box.
6. **Roadmap.** Later than CMS presence basics (commerce + registrar liability); arguably ecosystem. Definition: acquiring customers supports it eventually, but selling domains is not booking operations — owner decision territory.
7. **Duplicates.** None; depends on B for the bought domain to mean anything (currently disconnected).
8. **Recommendation:** keep staged and disabled; gate harder in code before any env enables it (payment + AAL2 + enrolment into B). Owner decision whether QUE sells domains at all.

## 4. Booking embeds — governed publications

**Classification:** staged, backend-complete; public frame-policy enforcement is live code.

1. **Built.** Backend: `src/lib/governed-booking-embeds.functions.ts` — `listGovernedBookingEmbeds:87`, `createGovernedBookingEmbedPublication:117`, `changeGovernedBookingEmbedOrigin:132`, `revokeGovernedBookingEmbedPublication:154` (all auth + owner/`embeds.manage`/super-admin check `:44-79`, delegating to RPCs), `resolveGovernedBookingEmbedFramePolicy:179` (public, fail-closed `frame-ancestors 'none'`). RPCs + tables `booking_embed_publications`/`_origins`/`booking_embed_lifecycle_events` in `20260827130000` (SELECT-only grants to authenticated, writes via SECURITY DEFINER RPCs granted authenticated/service-role `:595-602`, anon only frame-policy resolve). Loader `src/routes/embed/que-embed.v2.ts` (107 lines, exact-origin postMessage, sandboxed iframe); framed booking route consumes policy (`u.$slug.book.tsx:77`). Frontend: `dashboard.embed.tsx` (588 lines, publication console, snippet copy, revoke) wired — gated unreachable; Content hub card leads to the gate.
2. **Intended use/user.** Owner embeds booking on own website under exact-HTTPS-origin governance. Scope doc `docs/phase-6-governed-booking-embed-scope-2026-08-27.md`: replaces legacy wildcard allowlist; analytics/DNS/form-embeds explicitly out of scope; "database authority rehearsal and controlled deployment proof remain required".
3. **History.** Built 2026-08-27 (`79079ce3`/`239c4e20` "feat(embed): govern booking embed publications"), compat fix 2026-09-10, then sweeps. Stopped at source-increment stage per its own scope doc; capability gated 2026-11-22.
4. **Exposure.** (a) Click: console = "not released"; public side live — a governed snippet would frame only from registered origins, everything else `frame-ancestors 'none'` (fail-closed, honest). (b) Security: **LOW** — strongest boundary in the cluster (exact origins, versioned idempotent RPCs, immutable lifecycle events, no analytics collection). Residual: server fns callable by owner/`embeds.manage` holders despite UI gate (by design authority, not a leak); deployment proof outstanding per scope doc.
5. **Completeness.** Backend ~90%, frontend ~85% (console built, gated, pre-foundation UX). Remaining: deployment/authority rehearsal evidence, ungating decision, presence-home placement, mobile/accessibility pass in foundation UX.
6. **Roadmap.** CMS/presence (STANDARD; crosswalk row "domains and booking embeds"). Directly supports acquiring/bookings — definition-consistent. Closest-to-finish item in cluster.
7. **Duplicates.** Canonical embed system; legacy (§5) retired into it. SDK `packages/que-sdk/src/embed.ts` is ecosystem-phase, separate.
8. **Recommendation:** finish next within CMS phase (prove deployment, then ungate); keep staged until then. No gate-hardening needed.

## 5. Legacy embed allowlist / analytics orphans

**Classification:** superseded-duplicate, deliberately retired — the one place "retired" is evidence-based, not abandonment.

1. **Built (now stubs).** `src/lib/admin.embed.functions.ts:20-38`: `listEmbedAllowlist`/`addEmbedOrigin`/`removeEmbedOrigin`/`getEmbedAnalytics` all throw "Legacy booking embed administration is retired" (auth middleware retained, no DB access). Public routes 410: `embed/que-embed.v1.ts`, `api/public/embed.$.ts`, `api/public/embed.analytics.ts`, `api/public/embed.check-origin.ts`. Tables `embed_allowlist`/`embed_analytics` (`20260818000005` phase-19) still exist; grants revoked from PUBLIC/anon/authenticated and legacy RPCs `check_embed_allowed`/`record_embed_event` EXECUTE revoked in `20260827130000:245-248`. Frontend: `admin.embed.tsx` (35 lines) honest stub linking to `/dashboard/embed`. Stale doc: `docs/embedding.md` still presents v1 SDK as "production-grade" with `que-embed.v1.js` snippets — fabricated-surface residue, **fix in flight (parallel round)** if in its scope; flag if not.
2. **Intended use/user.** Phase-19 (2026-08-18, `09097e64`) embedding product: versioned SDK, origin allowlist, analytics, admin dashboard. Superseded 2026-08-27 because allowlist default-allowed/wildcard and analytics was anon-writable (scope doc §1).
3. **History.** Built 2026-08-18, auth-hardened 2026-08-20 (`e33f6165`), retired in the governed-embed commit 2026-08-27. Clean supersession.
4. **Exposure.** (a) Click: admin stub only. (b) Security: **LOW** — 410/throw stubs, revoked grants; residual is data retention in the two tables and the stale public doc.
5. **Completeness.** Retirement ~95% (code+grants+routes); remaining table drop/data disposition + doc correction.
6. **Roadmap.** None — closed. Analytics, if ever wanted, is a new governed design (scope doc excludes it).
7. **Duplicates.** Superseded by §4, canonical. Do not revive allowlist semantics.
8. **Recommendation:** keep retired; owner decision only on table/data disposal + `docs/embedding.md` rewrite.

## 6. Branding / theme / custom CSS (incl. builder themes)

**Classification:** partially exposed — the MVP-adjacent presence surface; the only cluster feature a beta owner can actually use today (by direct URL).

1. **Built.** Backend: `updateMyCompany`/`getMyCompany`/`getCompanyBySlug` (`companies.functions.ts:92,159,309`; accent/secondary hex-validated, fonts ≤80 chars, `custom_css` ≤20k, template enum editorial/minimal/bold), public `getTenantTheme:14` (`tenant-theme.functions.ts`, published-only narrow projection for `/u/$slug/*`), `BrandStyle` component (`brand-style.tsx:11-72`) injecting CSS vars + sanitised custom CSS on public tenant pages (callers: `u.$slug.tsx`, `u.$slug.index/book/$pageSlug/$.tsx`, `$slug.tsx`, tenant-host-render, branding preview). Builder-theme subsystem: `builder-themes.functions.ts:9,19` (wired in builder index), `builder-theme-manager.functions.ts:17,60` (`listThemeCatalog`/`activateTheme`, capability-checked, wired via `components/themes/theme-manager.tsx` in `dashboard.pages.tsx`), `builder-brand-sync.functions.ts:23,90` (`detectBrandDrift`/`syncBuilderThemeFromCompany` — **orphaned, no caller**). Frontend: `dashboard.branding.tsx` (386 lines: template, colours, fonts, custom domain field §1, custom CSS, live preview, SEO defaults card).
2. **Intended use/user.** Owner white-labels the public booking page (MVP presence per audit §11 "branded booking page — MVP, supported"); builder themes belong to CMS phase (crosswalk "themes, menus and branding — STANDARD").
3. **History.** Branding page first 2026-06-21 (`2eb7a668`), themes Step-134 era (Aug–Sep 2026); branding last substantive Sep 2026, then lint. Stopped short of foundation-UX integration (no nav/settings link).
4. **Exposure.** (a) Click: direct URL works for owner; not in rail/palette/settings — discoverability gap, not a gate. Public effect real: colours/fonts/CSS render on tenant pages. (b) Security: **MEDIUM** — BrandStyle interpolates accent/secondary/font values unsanitised into `<style dangerouslySetInnerHTML>` (`brand-style.tsx:27-40,71`); only `customCss` is stripped (`:49-58`). Server hex-validates colours on the `updateMyCompany` path, but fonts are free text ≤80 and any other write path (direct PostgREST owner update) bypasses validation — stored CSS injection into own tenant page (self-XSS + visitor-facing defacement/phishing surface on a QUE-served page). Audit §2.6/registers flag this; **fix in flight (parallel round, security/XSS)**. Custom CSS itself is owner-authored by design with reasonable stripping.
5. **Completeness.** Backend ~85% (validation/sanitisation gaps above; brand-sync orphan). Frontend ~70%: functional page + preview, but orphaned from IA, template choice has unclear public effect beyond stored key, SEO card conflates concerns. Remaining: foundation-UX presence home (profile/branding/domains/embed in one place), settings link, var sanitisation.
6. **Roadmap.** Basic branding = MVP (supports booked-via-branded-page); themes/custom-CSS depth = CMS. No definition contradiction except the embedded custom-domain field (§1).
7. **Duplicates.** Three theme notions: company template_key + colours (live), builder site themes (CMS), brand-sync bridge (orphan). Canonical for booking page = company fields; builder themes canonical inside builder only.
8. **Recommendation:** finish-next (small): link from Settings/Profile, sanitise BrandStyle vars (in flight), remove domain field from this page. Keep custom CSS staged behind same page.

## 7. Forms builder + public form submission

**Classification:** staged builder UI; public submission write path live wherever CMS form blocks render.

1. **Built.** Backend: `src/lib/forms-builder.functions.ts` — `listForms:63` (also used by builder `$id.tsx:246`), `getForm:77` (orphan), `saveForm:92` (field schema ≤50 fields, settings success/redirect/notifyEmail, plan quota + `enforceQuota`), `deleteForm:159`, `listLeads:173` (§10). Public `submitForm` (`forms.public.functions.ts:14`): unauthenticated, service-role insert into `form_submissions`, published-company check, monthly plan quota, form/page resolution, submission_count bump (non-atomic read-modify-write `:88-100`). Tables `forms` (`20260625070716`, replay `20260728122648`: anon SELECT active forms, members manage), `form_submissions` (`20260621175936`; owner-manage final `20261218160000:177-189`, anon INSERT policy in chain). Renderer: `src/cms/renderer.tsx:336` submits; `renderer-v2.tsx:690` also (preview-only renderer per audit §17). Frontend: `dashboard.forms.tsx` (472 lines, builder + settings + preview) — gated unreachable.
2. **Intended use/user.** Owner builds contact/intake forms for tenant pages; submissions land in Inbox/Leads. Governance doc (2026-08-24) explicitly: form builder is a dashboard tool, standalone form embed is P1 gated until publish/origin/abuse controls exist — those gates were never built.
3. **History.** First 2026-06-25 (`428a3be3`), quota/settings by 2026-07-28; then sweeps. Stopped before governance Gates 0–3.
4. **Exposure.** (a) Click: builder = "not released"; Content hub card dead-ends there; public visitors can submit forms embedded in published CMS pages today. Settings `notifyEmail`/`redirectUrl` are stored but nothing sends/redirects on submit (no reader in submit path) — unfinished presented in builder UI. (b) Security: **MEDIUM-HIGH**. `submitForm` has **no rate limit, no captcha, no origin check** (register §03 finding 6 confirmed) and writes via service role: spam + monthly-quota exhaustion DoS against any published tenant (quota check makes spam *more* damaging — it locks out real submissions). Caller chooses company by slug and arbitrary fields (≤5000 chars each, unbounded field count in record); `formId` not verified to belong to that company (`:29-38` — cross-tenant form attribution/count bump possible). Anon SELECT on active `forms` exposes full schema **and settings incl. `notifyEmail`** via PostgREST. Direct anon INSERT policy on `form_submissions` bypasses even the fn's quota/published checks if grant+policy live as chained. **Fix in flight (parallel round, security)** for the unauthenticated-write class — verify forms are in its scope.
5. **Completeness.** Backend ~70% (CRUD/quota/submit; missing publish lifecycle, origin policy, abuse controls, notify/redirect execution, schema validation of submitted fields against form definition). Frontend ~75% builder, gated.
6. **Roadmap.** CMS phase (STANDARD "Forms, submissions, leads"). Intake forms adjacent to booking could justify earlier, but definition-wise not MVP loop.
7. **Duplicates.** Forms vs routing forms (§8) vs booking intake questions (core) — three intake notions; forms canonical for page contact forms.
8. **Recommendation:** gate harder now on the public write (rate-limit/captcha/company-form binding) even while UI staged; keep builder staged until governance gates built.

## 8. Routing forms

**Classification:** built-backend-awaiting-frontend (zero frontend ever built).

1. **Built.** Backend only, inside `src/lib/workflows.functions.ts`: `listRoutingForms:269`, `upsertRoutingForm:282` (auth; **no input validation** — identity validator `:285-294`, update by id without company scope `:305-310`, RLS is only guard), `submitRoutingForm:323` (public, service-role; exact-match route rules → matched service/staff; inserts `routing_submissions`). Tables `routing_forms`/`routing_submissions` (`20260625155608`, replay `20260728123210`: anon SELECT enabled forms, members manage; anon INSERT submissions `WITH CHECK (true)`; owner-read submissions final `20261218160000:191`). Plan feature flag `routing_forms` in admin plan matrix; docs claim it publicly (`que-docs-content.ts:1472-1496` "Operators create and update routing forms…") — no operator UI exists to do so. Frontend: none — no route, component, or caller for any of the three fns.
2. **Intended use/user.** Customer answers questions, routed to right service/staff path (docs text above); crosswalk places it EXPANSION with workflows/automation ("implemented, unverified or gated… no production execution claim").
3. **History.** First 2026-06-25 (`570fd1a5`/`10870b00`); untouched since except sweeps (workflows file last substantive Nov 2026 for waitlist, not routing). Stopped at backend sketch.
4. **Exposure.** (a) Click: nothing to click; public docs describe it as working — fabricated-surface residue, **fix in flight (parallel round)** if docs in scope. (b) Security: **MEDIUM**. `submitRoutingForm` unauthenticated, unthrottled, service-role, unbounded answers record; direct anon INSERT on `routing_submissions` with `WITH CHECK (true)` allows forged company/form attribution via PostgREST; anon SELECT enabled routing forms exposes questions+routes (service/staff UUIDs). Authenticated upsert relies solely on RLS members-manage (any member, incl. staff, can rewrite routes for direct-PostgREST or fn call with another company's id — RLS with-check should block cross-tenant, chain-assumed).
5. **Completeness.** Backend ~60% (CRUD+match+submit; no validation, no booking handoff — match result returned to nobody, no dedupe/abuse controls). Frontend 0%.
6. **Roadmap.** Expansion/automation-adjacent (after CMS); could serve acquisition (right-service routing) but needs the forms governance (§7) first. Definition-consistent as later capability; docs claim is the contradiction.
7. **Duplicates.** Overlaps forms (§7) and booking service questions; not a duplicate of either — routing logic is unique. Canonical if built: on top of governed forms publication.
8. **Recommendation:** keep staged; gate harder now (throttle/validate public submit or disable fn until frontend exists); owner decision whether routing survives as distinct feature vs forms+booking questions.

## 9. Newsletter (subscriber list; no sending)

**Classification:** staged console; public subscribe live; collection without delivery.

1. **Built.** Backend: `src/lib/newsletter.functions.ts` — `listSubscribers:25`, `updateSubscriber:39` (status/tags; **no company scope in fn**, RLS owner-manage final `20261218160000:163-175` is the guard), `deleteSubscriber:65` (same), `subscribeToNewsletter:78` (public, anon client, **no rate limit, no caller** — orphan). Live public path is the API route `POST /api/public/newsletter/subscribe` (origin check, IP 8/min + per-email 3/hr rate limits, anon insert, duplicate = success). Table `newsletter_subscribers` (`20260625104055`, replay `20260728122932`: anon INSERT `WITH CHECK (true)`). No campaign/send/unsubscribe-token/double-opt-in code anywhere in cluster. Frontend: `dashboard.newsletter.tsx` (218 lines: stats, search, CSV export, status toggle, embed snippet pointing at the API route) — gated unreachable; snippet itself would work if copied.
2. **Intended use/user.** Owner collects signups from own site/pages and manages list (UI copy `:84-86`); Content hub card honestly says "consent, suppression, and delivery remain governed".
3. **History.** First 2026-06-25 (`d9184c18`), API route hardened 2026-11-27 (per-email limit comment); console gated 2026-11-22. Sending never built — consistent with channels-off beta posture.
4. **Exposure.** (a) Click: console "not released"; anyone can subscribe an email to any tenant via API (or direct anon insert). (b) Security: **MEDIUM**. No double opt-in: `status:'subscribed', confirmed_at:now` asserted without confirmation — list poisoning + consent-evidence problem (CASL-relevant for Canada-first), mitigated partly by per-email rate limit on API route but **not** on direct PostgREST anon insert or orphan `subscribeToNewsletter` fn. Cross-tenant: insert accepts any `companyId`. No unsubscribe endpoint for subscribers.
5. **Completeness.** Backend ~55% (collect/list/tag/export; missing confirmation, unsubscribe, suppression, sending, consent records). Frontend ~70% list console.
6. **Roadmap.** Later/CMS-adjacent; sending belongs with governed communications (beta v2 channels), not MVP. Definition: retaining customers supports it eventually; collecting without consent machinery is the risk, not the staging.
7. **Duplicates.** Two subscribe paths (API route canonical, orphan fn duplicate); marketing-leads `optionalUpdates` consent is QUE-platform list, separate.
8. **Recommendation:** keep staged; gate harder now (retire orphan fn, double opt-in before any ungating, close direct anon insert to API-only). Owner decision: list-only export tool vs full sending later.

## 10. Leads / inbox — form submissions console (+ QUE marketing leads)

**Classification:** partially exposed (owner direct-URL), working read/triage over §7 submissions.

1. **Built.** Backend: `src/lib/forms.functions.ts` — `listSubmissions:9` (company-resolved, limit 500), `updateSubmission:23` (status new/read/replied/archived + reply note; company-scoped), `deleteSubmission:60`; `listLeads:173` in forms-builder (same table joined form name, limit 1000). Table `form_submissions` (owner-manage RLS final). Frontend: `dashboard.inbox.tsx` (395 lines: search/filter/detail/reply-note/archive/delete; honest toast "Reply note saved" `:118`) and `dashboard.leads.tsx` (156 lines: table + CSV export) — both wired, both direct-URL only. Separate system: QUE's own `marketing_leads` via `POST /api/public/marketing/lead` (honeypot, rate-limit, UTM; super-admin-read RLS; grants restored `20261128170000`) — no tenant UI, correctly; contact form live on marketing site.
2. **Intended use/user.** Owner triages enquiries from tenant forms; "Published forms will send new customer enquiries here" (`dashboard.inbox.tsx:212`). Audit §13: inbox = form submissions, **not** a notifications inbox (none exists).
3. **History.** Inbox fns first 2026-06-21 (`f80090be`); leads view later; inbox UI refreshed in workspace rounds (redacted error capture). Stopped at IA integration (no nav/badge).
4. **Exposure.** (a) Click: direct URL works for owner; undiscoverable; empty until forms (§7, gated builder) or CMS form blocks produce submissions — a console whose input pipeline is mostly staged. Reply does not email the customer (note only, honestly labelled in toast; page affordance may still read as replying). (b) Security: **LOW-MEDIUM**. Company scoping in fns + owner RLS; CSV export of PII is owner-initiated; limits 500/1000 silent truncation. Marketing leads: anon insert intended, honeypot+throttle, super-admin read — LOW.
5. **Completeness.** Backend ~75%, frontend ~80% for triage; missing: real reply delivery (communications phase), notifications/badge, pagination, assignment. 
6. **Roadmap.** CMS phase with forms; reply-sending with governed communications. Definition-consistent.
7. **Duplicates.** Inbox vs Leads = two views of one table (triage vs export) — merge candidate in foundation UX, not a backend duplicate. Marketing leads distinct (platform, not tenant).
8. **Recommendation:** keep exposed-but-unfinished; link from presence home when forms ungate; merge Inbox/Leads into one surface then. No gate-hardening needed beyond §7 input controls.

## 11. Reviews

**Classification:** partially exposed — public display + customer creation + owner moderation all wired; discoverability is the gap.

1. **Built.** Backend: `src/lib/reviews.functions.ts` — `listPublicReviews:20` (anon, published company + published reviews, avg over returned page only), `listMyReviewableBookings:69` (verified-email/customer-account identity, G4), `createReview:127` (auth insert; RLS enforces booking ownership/email/status), `listCompanyReviews:160` (company-access checked, G5), `updateReview:183` (owner-only reply/publish toggle, G5). Table `reviews` (`20260621210439`; `is_published DEFAULT true`, booking UNIQUE; policies replay `20260728092633:74-121`). Frontend: public list on `u.$slug.index.tsx:394`; customer `account.reviews.tsx` (132 lines) with nav entry in customer shell (`customer-shell.tsx:13`); owner `dashboard.reviews.tsx` (147 lines, reply + publish toggle) direct-URL only.
2. **Intended use/user.** Customer reviews attended/confirmed booking; owner replies/moderates; visitors see social proof on booking page. Crosswalk: STANDARD ("Pages, versions, reviews… implemented, unverified end to end").
3. **History.** First 2026-06-21 (`12f2e3e3`); identity/authz hardened 2026-11-25 (`7c56a350` G4/G5, `c4e68963`). Among the most recently substantively touched in cluster.
4. **Exposure.** (a) Click: customer side discoverable; owner side direct-URL; public display live. Reviews publish immediately by default (no moderation queue) — owner can unpublish after the fact. (b) Security: **MEDIUM** at policy layer, LOW via fns. Direct PostgREST: "Customers can update their own review" (`20260728092633:104-106`) has no column restriction — a customer can set `owner_reply`/`owner_replied_at`/`is_published` on own review, forging an owner response; "Company members can update reviews" (`:114-121`) lets any member (incl. staff) moderate/reply, bypassing fn-level owner-only rule. Anon SELECT published reviews intended. Avg computed over ≤50 returned, labelled as average — minor truthfulness wart at scale.
5. **Completeness.** Backend ~80% (missing: moderation-before-publish option, review request/reminder hook into lifecycle, aggregate correctness, staff/service attribution). Frontend ~80%.
6. **Roadmap.** CMS/presence-adjacent, arguably late-MVP acquisition trust; definition-consistent (retaining/acquiring). Request-after-attend belongs to lifecycle comms (beta v2 channels).
7. **Duplicates.** None. Support tickets/AI are separate systems (other cluster).
8. **Recommendation:** finish-next candidate (small): column-level policy tightening (security, check parallel-round scope), owner nav/presence-home link, decide default-publish vs moderation.

---

## Appendix — orphaned server functions & components in this cluster (for reconciliation)

Orphan = no caller in `src/` routes/components/hooks at `49b28dd0` (word-match verified per fn; tests/docs excluded). Retired stubs listed separately — they are intentional.

**Server functions with no frontend/lib caller:**
| Function | Location | Feature |
|---|---|---|
| `listDomainAuditLog` | `domain.functions.ts:149` | §1 Domain A (audit trail built, never displayed) |
| `getForm` | `forms-builder.functions.ts:77` | §7 Forms |
| `subscribeToNewsletter` | `newsletter.functions.ts:78` | §9 Newsletter (duplicate of live API route; unthrottled) |
| `listRoutingForms` | `workflows.functions.ts:269` | §8 Routing forms |
| `upsertRoutingForm` | `workflows.functions.ts:282` | §8 Routing forms |
| `submitRoutingForm` | `workflows.functions.ts:323` | §8 Routing forms (public; reachable only by direct fn call) |
| `detectBrandDrift` | `builder-brand-sync.functions.ts:23` | §6 Branding/builder bridge |
| `syncBuilderThemeFromCompany` | `builder-brand-sync.functions.ts:90` | §6 Branding/builder bridge |
| `resolveTenantByRequestHost` | `tenant.functions.ts:19` | §1/§2 host resolution (third resolver) |

**Retired-stub server functions (intentional, throw):** `listEmbedAllowlist`, `addEmbedOrigin`, `removeEmbedOrigin`, `getEmbedAnalytics` — `admin.embed.functions.ts:20-38` (§5).

**Orphaned lib helpers / modules (no importer in `src/`):**
- `resolveCustomDomainRouteConfig` + `parseCustomDomainPath` (`domain.functions.ts:225,247`) — §1
- `resolveCompanyByDomain` chain via above; `getRequestSlug` (`public-tenant.server.ts:324,369`) — §1 (only caller is the orphan above)
- `domain-isolation.server.ts` whole module (`resolveTenantForHost:63`, `enforceDomainOwnership:133`) — §2
- `WildcardUnknown` component (`tenant-host-render.tsx:195`) — §2 (exported, never rendered; and `TenantHomeInline` rendered without required `slug` at `index.tsx:117`)

**Wired but UI-gated (not orphans — built frontend behind lifecycle gate):** all fns of §2, §3, §4, §7 builder, §9 console; routes `dashboard.domain/domains/embed/forms/newsletter.tsx`.

**Public endpoints with no in-app caller (by design, external/machine):** `POST /api/public/newsletter/subscribe`, `POST /api/public/marketing/lead`, cron `domain-verify` / `domain-recheck` / `tenant-domain-verify`, embed loader `que-embed.v2`, 410 legacy embed routes (§5).

## Audit-claim verification notes

- Confirmed: A/B domain duplication + Lovable hardcode + branding bypass (§11); registrar inert (§11); governed embed not activated (§11); allowlist/analytics orphans (§7 — now precisely: retired stubs + revoked grants); routing forms orphan (§7); cron domain-verify anon-key auth (§18.2); BrandStyle injection (§2.6).
- Corrected: "routable today / URL-hub-only" (§§7,11) — five cluster routes render the honest "not released" shell to everyone incl. super-admin; only branding/inbox/leads/reviews actually open (direct URL, owner). Content hub cards dead-end into the gate.
- New in this catalogue: custom-domain home renders `TenantHomeInline` without required `slug` (broken serving); stale `verified_at` pairing via branding overwrite; anon-readable active-form settings incl. `notifyEmail`; `submitForm` cross-tenant `formId` attribution; reviews direct-PostgREST owner-reply forgery/member moderation; public docs claim routing forms as operator-usable; `docs/embedding.md` still sells retired v1 SDK.


---


# Part 3 — Agent, AI & developer platform

# Cluster 3 — Agent, AI & developer platform catalogue

Catalogue as of `origin/main 49b28dd0` (verified head, 2026-12-19). Read-only listing; nothing changed. Sources: full-repository audit 2026-12-19 + file registers, verified against repo code/migrations/routes at that head and `git log` history (history rewritten 2026-12-06; pre-rewrite SHAs historical). Live DB ACLs / runtime behaviour were not probed — security statements are chain+code state, and hosted drift is a known caveat (audit §18).

Owner framing applied throughout: these are staged capabilities built ahead of foundation UI/UX, sequenced MVP core → CMS → agent/MCP. Nothing here is labelled dead mass. Classifications used: staged / built-backend-awaiting-frontend / partially exposed / exposed-but-unfinished / superseded-duplicate / unknown intent. No feature in this cluster earns "genuinely abandoned" on history evidence — several were deliberately contained/retired by Phase 8 (2026-08-27), which is a governed staging decision, not abandonment.

## Corrections to audit/task premises found while verifying

1. **MCP has 19 tools, not 20** — `apps/mcp-server/src/registry.ts` defines 19 (`mcp.test.ts:16` asserts 19; `docs/mcp.md:3`, dashboard shell all say 19). Audit §7/§17 "20 tools" is wrong.
2. **Integrations catalogue: 25 entries, 22 labelled "live", 3 "byo-keys"** (`dashboard.integrations.tsx:25-187`), not 25 live. Still fabricated as a set (see §13). **Fix in flight (parallel round).**
3. **AI support chat is not merely backend-partial — it is mounted on every tenant page** (`src/routes/u.$slug.tsx:75`, unconditional when theme resolves) and, on chain schema, broken at first message (see §3). The audit matrix understated this exposure.
4. **Workflows have a real executor** (`src/routes/api/public/cron.workflows.ts`), not only CRUD — but no UI and no evidenced scheduler caller.

## Summary table

| # | Feature | Classification | Backend % | Frontend % | Exposure today | Risk |
|---|---|---|---|---|---|---|
| 1 | QUE Agent (owner ops agent) | staged (honest shell) | 10 | 20 (shell) | palette-only, owner | Low |
| 2 | AI gateway, credits, BYO keys | partially exposed | 70 | 60 | /root console + integrations/status | Medium |
| 3 | AI support agent (visitor chat, merchant queue, moderation) | exposed-but-unfinished | 65 | 70 | **every tenant page** + direct URL | **High** |
| 4 | Knowledge base / visitor personas / callback requests | built-backend-awaiting-frontend | 55 | 5 | only via §3 tools | Medium |
| 5 | Training vault, RLHF/DPO exporter, pseudonymizer | built-backend-awaiting-frontend | 50 | 15 | /root moderation export button | Medium-High |
| 6 | Support tickets (platform + tenant + control plane) | partially exposed | 80 | 75 | /help public, /dashboard/tickets direct, /root | Medium |
| 7 | MCP server (19 tools) | staged | 60 | 20 (shell) | palette-only shell; server undeployed | Low now / High if hosted as-is |
| 8 | SDKs (`packages/que-sdk`, `src/sdk`) | superseded-duplicate pair, staged | 60 / 40 | 0 | none in product; claimed publicly | Medium (claims) |
| 9 | API v1 (410) + governed developer keys + legacy keys/abuse | staged (governed containment) | 75 (keys) / 0 (API live) | 70 | direct URL + account menu; API 410 | Low |
| 10 | Public `/developers` portal | exposed-but-unfinished (fabricated claims) | n/a | 90 built, wrong content | public, linked | **High (truthfulness)** — fix in flight |
| 11 | Webhooks (CRUD + delivery, 3 systems) | built-backend-awaiting-frontend, delivery contained | 45 | 0 | unreachable UI; server fns callable | Medium |
| 12 | Workflows/automations + routing forms | built-backend-awaiting-frontend | 65 | 0 | unreachable UI; cron executor exists | Medium |
| 13 | Integrations catalogue + registry/health/status | exposed-but-unfinished (fabricated catalogue) | 50 | 60 | direct URL; status page real | **High (truthfulness)** — fix in flight |

Percentages are judgement against the feature's own intended end-state (evidence in each section), not lines of code.

---

## 1. QUE Agent — owner operations agent

**Classification: staged.**

1. **Built.** Frontend only: `src/routes/_authenticated/dashboard.agent.tsx` (124 lines), an explicitly honest staged shell (header contract 1.0.0, 2026-11-22): lifecycle diagram (Analyzing→…→Failed), three named blockers (no provider key, no agent booking tool, no approval/audit surface), no chat input, no fake run. No QUE-Agent-specific backend: no server functions, tables, or RPCs. The AI code that exists (§2–§5) serves the *support* agent, a different feature; the shell itself says "no agent booking tool" exists. Capability registry: `src/lib/capability-registry.ts:404-408` "staged — no agent capability exists yet".
2. **Intended use/user.** Owner-facing autonomous operations agent (scheduling, prioritisation, routine ops, follow-ups; pre-authorized actions autonomous, consequential actions approval-gated, auditable) per 2026-11-21 product definition, automation/agent experience. Shell text cites that definition directly.
3. **History.** First/last substantive: `63287b2a` 2026-11-22 "Step 4: staged shells — Communications, QUE Agent, MCP"; only a lint pass since (2026-12-05). Stopped by design at shell stage.
4. **Exposure.** (a) Command-palette only (`team-shell.tsx` stagedLinks, not rail; `prism-shell.ts:28-29`); staff hitting the URL get a role notice. Owner sees truthful staged page. (b) No backend surface; risk **Low**.
5. **Completeness.** Backend ~10% (gateway plumbing in §2 is reusable; no tools, approvals, audit, task model). Frontend ~20% (shell only; needs task list, approval queue, activity history on foundation UI). Remaining is essentially the whole feature.
6. **Roadmap.** Agent/MCP ecosystem stage, exactly as definition stages it. No contradiction — this is the definition-compliant surface. Contradiction risk is elsewhere (§3 exposes an agent-like capability to visitors before this stage).
7. **Duplicates.** Must not be conflated with AI support agent (§3) or MCP external agents (§7); three distinct agent concepts share vocabulary only.
8. **Recommendation: keep staged.** Shell is the model for honest staging; build only when agent/MCP stage opens.

## 2. AI gateway, per-company credits, tenant BYO keys

**Classification: partially exposed.**

1. **Built.** Backend: `src/lib/ai/gateway-client.server.ts` (406 lines; `resolveAiConfig:114`, `callGatewayChat:291`, embeddings:306, `testAiConnection:336` — LiteLLM gateway when configured, direct-OpenRouter fallback, no silent provider fallback); `gateway-admin.server.ts` (236; LiteLLM model deployments + virtual keys via master key from env, never stored); `openrouter-client.server.ts` (500; circuit breaker, streaming, embeddings); `gateway.functions.ts` (623; 11 server fns: console `getGatewayConsoleState:135`, `addGatewayModelFn:234`, `deleteGatewayModelFn:256`, `grantCompanyCreditFn:277`, `revokeCompanyKeyFn:365`, `setCompanyAiModelsFn:411`; tenant `getTenantAiSettingsFn:444`, `listTenantGatewayModelsFn:492`, `saveTenantByoKeyFn:521`, `removeTenantByoKeyFn:565`, `setTenantChatModelFn:596`). Table `company_ai_settings` (migration `20261118090000`; owner-only policies after `20261204130000`); per-company LiteLLM virtual key AES-256-GCM encrypted at rest, budget = credit. Frontend wired: `/root` SettingsPanel gateway panel (`src/components/admin/settings-panel.tsx:315+`, incl. honest "no gateway configured / unreachable" states) and tenant BYO form on `dashboard.integrations.status.tsx:219-450`. `testAiProviderConnection` lives in `platform-settings.functions.ts:434`, wired in same panel.
2. **Intended use/user.** Platform operator administers models/credits; tenant owner brings own provider key (OpenRouter/OpenAI/Anthropic/custom) or spends QUE credit — inference substrate for §3 today, §1 later. Evidence: file headers; commit `b0be664b` 2026-11-18 "4.2: LiteLLM gateway routing, console credits + tenant BYO (code)".
3. **History.** OpenRouter client 2026-09-10 (`d0e64f1e`); hardcoded fallback key removed, fail-closed 2026-11-16 (`7d027f54`); gateway routing 2026-11-18 (`b0be664b`, fix `02888286`); control-plane boundary hardening 2026-12-18. Audit §18: a `litellm-staging` gateway+db was still running on localhost despite staging teardown — leftover infra, owner decision; production inference key presence unverified from repo (agent shell says no real provider key exists anywhere).
4. **Exposure.** (a) `/root` (super-admin AAL2+allowlist) and direct-URL integrations/status for tenant admins; not in rail/palette. What they see is real state, including unconfigured states. (b) Console fns correctly super-admin gated; tenant fns auth+company-admin checked but lack `requireActiveSession` (register 03) — revoked sessions retain BYO-key write until token expiry. BYO provider keys pass to gateway, not stored in QUE. Risk **Medium**.
5. **Completeness.** Backend ~70% (routing, credits, BYO, models done; live inference unproven without provider key; no usage/billing reconciliation surface). Frontend ~60% (functional panels, pre-foundation-UX styling, buried in integrations/status).
6. **Roadmap.** Substrate for agent/MCP stage; exposing tenant BYO/credit settings during MVP core is ahead of sequence but low-harm since honest. No definition contradiction in capability, only in timing/discoverability.
7. **Duplicates.** Two inference paths (gateway vs direct OpenRouter) are deliberate resolution order, not duplication. `testAiConnection` vs `testAiProviderConnection` overlap — one canonical probe should remain.
8. **Recommendation: keep staged / gate harder now** — add `requireActiveSession` to tenant fns (fix-in-flight security overlap), decide litellm-staging leftover, keep panels operator/owner-only until agent stage.

## 3. AI support agent — visitor chat, merchant queue, platform moderation

**Classification: exposed-but-unfinished. Worst exposure in this cluster.**

1. **Built.** Backend: `conversation.functions.ts` (236; 10 server fns — public `sendCustomerMessage:126`, `submitMessageFeedback:179`; operator `sendHumanAgentMessage:140`, `toggleHumanTakeover:154`, `updateSessionTriage:168`; super-admin AAL2 `listAdminSupportSessions:188`, `listAdminSessionMessages:198`, `getSupportModerationStats:209`, `addSupportNote:219`, `listSupportNotes:230`) over `conversation-handlers.server.ts` (564; rate limit 30 turns/10min/IP fail-closed, Zod schemas, service-role admin client), `agent-loop.server.ts` (243; ReAct loop, max 5 iterations, human-takeover circuit breaker), `action-tools.server.ts` (453; 6 tools: create_support_ticket, submit_callback_request, ask_discovery_question, check_availability_slots via authoritative evaluator, search_knowledge_base, transfer_to_human_agent), `atropos-harness.server.ts` (344; injection/distress detection, grounding, sanitization), `discovery-engine.server.ts` (121). Tables (migration `20260910000000`): `visitor_personas`, `conversation_sessions`, `conversation_messages`, `callback_requests`, `company_knowledge_base` (+ collided `support_tickets`, §6); realtime publication on sessions/messages; RPC `admit_public_chat_session` (defined, **zero callers**). Frontend wired: `src/components/ai/support-chat-widget.tsx` mounted in tenant layout `u.$slug.tsx:75`; merchant queue `dashboard.support.tsx` (506; own inline server fns `listMerchantSupportSessions`, `listSessionMessages`, realtime hook `use-support-realtime.ts`, chime); platform moderation `support-moderation-panel.tsx` in `/root`.
   **Broken seam (chain evidence):** widget generates session ids as `sess_<uuid>_<ts>` (`support-chat-widget.tsx:66`) and handler inserts the user message with that id before any session row exists (`conversation-handlers.server.ts:194`), but `conversation_messages.session_id` is UUID FK to `conversation_sessions(id)` and nothing calls `admit_public_chat_session` or creates the session/persona. On chain schema the first insert fails (invalid UUID / FK) and the visitor gets "Failed to process message." Handler comment acknowledges non-UUID ids, so code and schema were never reconciled. Runtime could differ only if prod schema drifted from chain.
2. **Intended use/user.** Tenant's website visitors get an autonomous support/booking assistant; merchant staff supervise/take over; platform moderates. Evidence: Track 2 Phase 8–11 commit series 2026-09-10 (`f04831ec` action tools+ReAct, `1e370400` widget+queue+console, `53d6cbf6` Phase 11), headers throughout.
3. **History.** Built in one burst 2026-09-10 (Phases 5–11,16); hardened 2026-11-16/17 (validation+rate-limit `d260c366`, availability authority `2e031348`, moderation console `8a18f9ba`); Wave 4 operator authorization fix (previously unauthenticated service-role writes keyed by sessionId — fixed, comment in `conversation.functions.ts`); control-plane touches 2026-12-18. Never gated off for beta v1 — unlike SMS/WhatsApp channels, no owner off-switch exists in code (no per-tenant enable flag; widget mounts for every tenant).
4. **Exposure.** (a) **Every visitor to every tenant page** sees the chat launcher today; merchant queue is direct-URL (`/dashboard/support`, capability `support.view`, not rail/palette); moderation in `/root`. Visitor experience on chain schema: welcome message renders, first send fails. If prod drift makes it work, visitors instead get an unproven autonomous agent with ticket/callback/transfer tools and no tenant opt-in. Either branch is unfinished exposure. (b) Public turn is unauthenticated service-role by design, rate-limited; feedback endpoint unauthenticated — anyone knowing/guessing session+message ids writes reward signals. RLS: tenant-member + super-admin policies, public INSERT policies on sessions/messages(role=user)/tickets/callbacks, public SELECT on published knowledge base; training-vault SELECT policies have no `TO` clause (=PUBLIC) on `company_id IS NULL` rows — exposure hinges on live grants (audit §18, open owner decision). Cross-tenant: operator fns now company-checked; public turn trusts client-supplied `companyId` (correct for a public widget, but any company can be targeted for LLM-cost/spam within rate limit). Risk **High**.
5. **Completeness.** Backend ~65% (loop/tools/guardrails/queue/moderation substantial; session admission missing, knowledge index never populated §4, provider key unproven §2, no tenant enable/disable, no cost caps per tenant). Frontend ~70% (widget, queue, moderation all built; pre-foundation UX, no settings surface to configure/opt out, callback/ticket outcomes invisible to merchant §4).
6. **Roadmap.** This is agent-stage capability exposed during MVP core — direct tension with 2026-11-21 definition (agent = ecosystem expansion, staged; MVP loop is SMS confirm/remind, itself deferred). It also bypasses the expandable-workspace rule: tenants get it without activating it.
7. **Duplicates.** Distinct from QUE Agent (§1) and platform tickets (§6) but shares `support_tickets` table name with platform shape (§6) — collision documented in migration `20260910000000` chain-repair note; `create_support_ticket` tool writes tenant shape into platform-shaped table, likely failing or corrupting semantics.
8. **Recommendation: gate harder now (owner decision).** Either mount widget only behind a per-tenant opt-in (default off for beta) or fix session admission + support-ticket shape + provider proof before any tenant sees it. **Fix in flight (parallel round)** for security/fabricated items may touch this; flag overlap.

## 4. Knowledge base (RAG), visitor personas/telemetry, callback requests

**Classification: built-backend-awaiting-frontend (subsystems of §3 with no surface of their own).**

1. **Built.** `knowledge-indexer.server.ts` (158; chunks services/staff/FAQs, embeds, inserts into `company_knowledge_base`) — **test-only importer, never called by product code**, so the index the `search_knowledge_base` tool searches (`semantic-search.server.ts:25`, cosine over JSONB embeddings) is never populated. `visitor-telemetry.ts` (120; fingerprint hash, device/UTM collection) — widget sends `fingerprintHash`, handler schema accepts it and **discards it**; `visitor_personas` rows are only created by the uncalled `admit_public_chat_session` RPC. Callback: tool inserts into `callback_requests` (`action-tools.server.ts:257`, E.164 validated); no list/complete UI or server fn anywhere — requests land in a table nobody can see. Tables/policies as §3.
2. **Intended use/user.** Tenant knowledge grounding for the support agent; visitor lead/telemetry personas for merchants; callback queue for merchant staff. Evidence: `9df1d7f8` 2026-09-10 "RAG knowledge indexer, semantic vector matcher, discovery engine"; `210cc28b` visitor telemetry harvester; migration headers.
3. **History.** All 2026-09-10 burst; untouched substantively since. Stopped before wiring indexer triggers, persona persistence, callback inbox.
4. **Exposure.** (a) No direct UI; reachable only through §3 tools (knowledge search over empty index; callback promise with no fulfilment surface — fabricated outcome if chat worked). (b) Public-read published KB policy; persona table holds IP/geo/UA/fingerprint fields by design (privacy surface if ever populated); callback public-insert policy. Risk **Medium**.
5. **Completeness.** Backend ~55% (indexer/search/persona schema/callback insert done; no indexing trigger/schedule, no persona write path, no callback lifecycle). Frontend ~5% (none; needs KB management, persona/lead view, callback inbox on foundation UX).
6. **Roadmap.** Agent-stage; KB management arguably CMS-adjacent (tenant content) but only useful once agent stage opens.
7. **Duplicates.** KB vs CMS pages/posts content — future canonical source question (index CMS vs separate KB table); unresolved.
8. **Recommendation: keep staged**, wired only as part of a deliberate §3 relaunch; do not promise callbacks until an inbox exists.

## 5. Training vault, RLHF/DPO dataset exporter, PII pseudonymizer

**Classification: built-backend-awaiting-frontend.**

1. **Built.** `data-immortality.server.ts` (417; PII masking, pseudonymization, DPO record formatting) — **test-only importer** (`tests/unit/ml-data-immortality.test.ts`), never invoked in prod path. `dataset-exporter.server.ts` (120; `exportRlhfDataset:29` server fn) + `rlhf-pairing.ts` (64) wired to a download button in `support-moderation-panel.tsx:173` (`/root`). Migration `20260910000001` decouples conversation/persona FKs (ON DELETE SET NULL, `is_immortalized` default true) to preserve training data past tenant/user deletion, plus the no-`TO`-clause vault SELECT policies (§3).
2. **Intended use/user.** Platform ML alignment: permanent pseudonymized training corpus from support conversations, GDPR erasure via pseudonymization. Evidence: `876b6061` 2026-09-10 "Phase 16 ML training data immortality permanent vault"; migration header Track 4.
3. **History.** 2026-09-10; RL pairing core touched 2026-11-17 (`fe4e9d9c`); otherwise dormant.
4. **Exposure.** (a) Export button only in `/root` moderation. (b) Exporter middleware is auth-only (no active-session/AAL2) with in-handler super_admin check — highest-sensitivity export (transcripts/PII), weakest middleware (register 03). Vault retention-by-default conflicts with erasure expectations until pseudonymizer actually runs; salt falls back to hardcoded default (`data-immortality.server.ts:21`). Risk **Medium-High**.
5. **Completeness.** Backend ~50% (export+pairing work in principle; pseudonymization/erasure pipeline unwired, no retention policy enforcement). Frontend ~15% (one button).
6. **Roadmap.** Later/ecosystem; no MVP or CMS need. Retention posture needs owner/legal decision before §3 generates real transcripts at scale.
7. **Duplicates.** Vault vs audit/backup retention — separate purpose, but three answers to "how long are conversations kept" (live tables, vault flags, backups).
8. **Recommendation: owner decision** on training-vault retention (already an open owner decision per audit §18); gate exporter to AAL2 boundary meanwhile. **Fix in flight (parallel round)** security overlap possible.

## 6. Support tickets — platform, tenant, control plane

**Classification: partially exposed** (not AI; included because task pairs tickets/AI and tables collide with §3).

1. **Built.** `tickets.functions.ts` (200; 8 fns): public `submitSupportTicket:18` (wired `/help`), super-admin `listSupportTickets:33`/`updateSupportTicket:50`/`sendSupportRecoveryEmail:76` (**no frontend caller** — superseded), tenant `getMyPrimaryCompany:105`, `listTenantTickets:125`, `createTenantTicket:158`, `updateTenantTicket:183` (wired `dashboard.tickets.tsx`, also billing page create). Canonical platform queue is now `control-support.functions.ts` (232; `listSupportQueue:31`, `getSupportTicketDetail:88`, `updateSupportTicketAdmin:155`, `addSupportTicketNote:202`) + `support-queue-panel.tsx` in `/root`, notes table migration `20261219060000`. Tables: `support_tickets` (platform shape: contact_email/subject/message/category/priority-int) and `tenant_tickets` (tenant shape), plus §3's colliding tenant-shape intent on `support_tickets`.
2. **Intended use/user.** Public/owner → QUE platform support; tenant staff → internal customer tickets; super-admin unified queue incl. tenant tickets + AI sessions. Evidence: June 2026 origins (`42b3a6d3`), control-plane Wave 4 2026-12-18.
3. **History.** 2026-06-27 first; tenant staff scoping fix 2026-12-06; role hardening 2026-12-18; control plane superseded admin inbox 2026-12-18. Actively maintained — the most "finished" feature in this cluster.
4. **Exposure.** (a) `/help` public form (linked), `/dashboard/tickets` direct-URL (capability `tickets.manage`, not rail), `/root` queue. All real, working-shaped. (b) `submitSupportTicket` unauthenticated service-role insert with **no rate limit/captcha** — spam vector (also anon INSERT policy on table). Tenant fns rely on RLS (member access policy) rather than explicit company checks. Recovery-email fn sends password reset to ticket contact — super-admin AAL2 gated, audited. Risk **Medium** (spam), else Low.
5. **Completeness.** Backend ~80%, frontend ~75% (no customer-facing ticket view/replies, no email threading; tenant tickets lack assignment notifications). Foundation-UX restyle pending like rest of dashboard.
6. **Roadmap.** Platform support is MVP-operational (needed for beta), tenant tickets are Core/later. No definition contradiction.
7. **Duplicates.** Three queues (platform, tenant, AI sessions) now unified read-side in control plane — canonical. Legacy admin ticket fns superseded-duplicate of control-support. `support_tickets` shape collision with §3 must be resolved (separate table vs merged) before §3 relaunch.
8. **Recommendation: finish next (small)** — rate-limit public submit (**fix in flight** security overlap), retire superseded admin fns, resolve table collision with §3 decision.

## 7. MCP server — 19 tools, stdio + Streamable HTTP

**Classification: staged.**

1. **Built.** `apps/mcp-server/` (registry 496, auth 98, rate-limit 79, transports stdio 238/http 245, tests 204). 19 tools (`registry.ts:86-466`): get/update_me, event-types CRUD (4), bookings list/get/create/update/cancel/confirm/reschedule (7), schedules list/create/update (3), get_availability, list/create_customer — all proxying `${apiUrl}/api/v1…` (`registry.ts:43`) with scope checks + per-tool rate tiers. Auth validates key via `GET /api/v1/me` (`auth.ts`). Frontend: staged shell `dashboard.mcp.tsx` (palette-only, owner; lists/revokes governed keys §9, honestly states no endpoint live). No dist/, no deployment unit/listener (audit §18).
2. **Intended use/user.** External agents (Claude Desktop, Cursor, VS Code) managing bookings for a workspace via scoped API key; hosted `mcp.que.*` later. Evidence: `c2ef0a1f` 2026-08-18 phase-24; `docs/mcp-ecosystem.md` architecture; definition: QUE MCP for authorized external agents, separate from QBX MCP.
3. **History.** Built 2026-08-18 in one commit; claims downgraded 2026-11-17 (`13aca0ec` "remove false MCP marketing claims"; docs status banner "unverified and unhosted… never built, test-run, or deployed in any verified pass"); shell 2026-11-22 (`63287b2a`); lint only since. Stopped when API v1 was contained (§9) — every handler and the auth check now hit 410, so server cannot even start against production API (startup key validation fails).
4. **Exposure.** (a) Palette-only honest shell; no user can connect anything. (b) Not deployed = Low now. If hosted as-is: **High** — HTTP transport has no per-request auth (single embedded key from startup, CORS `*`, `transport/http.ts`), so anyone reaching the port acts as that key's company. Stdio local mode is the safe shape.
5. **Completeness.** Backend ~60% of a *proxy* design (registry/auth/rate-limit/tests exist; unverified build, no audit logging implementation despite commit claim, dead upstream). Frontend ~20% (shell + key revoke; needs clients/scopes/usage/audit views). Real remaining work is re-pointing tools at a governed API (§9) or internal service layer.
6. **Roadmap.** Agent/MCP ecosystem stage, definition-compliant staging. QBX MCP remains separate product — no merging.
7. **Duplicates.** Tool surface duplicates API v1 (§9) and SDK (§8) by design (three clients of one API); canonical authority must be the future governed API, MCP a thin adapter.
8. **Recommendation: keep staged.** Do not host HTTP transport without per-request auth redesign.

## 8. SDKs — `packages/que-sdk` and `src/sdk`

**Classification: superseded-duplicate pair, staged.**

1. **Built.** `packages/que-sdk` (`@que/sdk` v1.0.0; client 361 — bookings/event-types/availability/customers/webhooks methods, typed errors, 429 retry; embed 225 — iframe/script embed helper pointing at `que.qubickle.com/u/<slug>/book?embed=1`; webhook 100 — HMAC verify/parse). Default base `https://que.qubickle.com/api/v1` (`client.ts:168`) → 410 today. `src/sdk` (client 166, types 113) — second QueClient, default base `https://api.que.app` (`client.ts:37`, a host QUE does not operate), narrower surface, **zero importers**. Neither is published (no registry evidence; package `files:["dist"]`, no dist in repo).
2. **Intended use/user.** External developers integrating booking API/embed/webhooks. Evidence: `967916c1` 2026-08-18 phase-22/23 (@que/sdk); `60632c72` 2026-09-09 (src/sdk typed client) — second SDK built three weeks later without retiring the first.
3. **History.** Aug–Sep 2026; deep-audit fix `eb5e7ed5`; lint only since. Embed helper additionally depends on legacy embed script route, itself a Phase 6 retirement endpoint (`src/routes/embed/que-embed.v1.ts`).
4. **Exposure.** (a) No in-product surface; exposure is via public claims (§10: "npm install @que/sdk"). Anyone following them gets an unpublished package or 410s. (b) No server risk; embed helper origin handling unverified. Risk **Medium** (truthfulness/trust).
5. **Completeness.** `packages/que-sdk` backend(client) ~60% (needs live API, publish pipeline, versioning, docs sync); `src/sdk` ~40% and redundant. Frontend n/a.
6. **Roadmap.** Ecosystem/developer stage after governed API exists.
7. **Duplicates.** Two SDKs, two hosts, overlapping methods — `packages/que-sdk` is canonical (richer, referenced by portal/docs); `src/sdk` is superseded-duplicate.
8. **Recommendation: keep staged** (canonical package), **owner decision** to remove `src/sdk` in a cleanup round; fix public install claims now (§10, fix in flight).

## 9. API v1 (410 retired) + governed developer keys + legacy keys/abuse

**Classification: staged (governed containment — deliberate, documented).**

1. **Built.** API v1: 10 route files under `src/routes/api/v1/` (availability, bookings, bookings/$id, customers, event-types, event-types.$id, me, schedules, schedules.$id, webhooks), every handler returns `retiredDeveloperPlatformResponse()` — 410, no-store, `x-que-capability-state: retired` (`developer-platform-retirement.ts:2-16`), no auth evaluated. Governed keys: `governed-developer-keys.functions.ts` (125; list:86/issue:98/revoke:113) over RPCs `list/issue/revoke_governed_developer_key` (migration `20260827150000`: tables `governed_developer_keys`+`_events`, environment forced `test`, status forced `issuance_disabled`→`revoked` by trigger, digest-only storage, direct table access revoked, RPC execute to authenticated with in-DB manager assertion). Frontend wired: `dashboard.developers.tsx` (issue once-shown secret, revoke, honest "lifecycle evidence, not API access") + key list/revoke in MCP shell; legacy `account.developers.tsx` is a retired-settings pointer page (linked from account menu "Developer keys", `team-shell.tsx:772`). Legacy: `admin.api-keys.functions.ts` (54; createKey/revokeKey/listKeys/getUsage — **zero importers**, default-GET mutations) over inert `api-keys.server.ts` (create throws, list returns [], resolve returns null); `api_keys`/`api_key_usage` tables revoked from all roles incl. service_role (migration :376-377); `developer-abuse.server.ts` (267; 429/403 abuse detection/suspension) **zero importers**; `api-v1-auth.server.ts` test-only.
2. **Intended use/user.** Workspace owner/operator issues tenant-scoped credentials now; public API for developers later, endpoint-by-endpoint under separate authority. Evidence: `docs/phase-8-governed-developer-keys-scope-2026-08-27.md` (explicit decision record), commit `ced51b97` 2026-08-27; original API `7913086f` 2026-08-18 phase-21.
3. **History.** API v1 + legacy keys built 2026-08-18; contained/retired 2026-08-27 Phase 8 (security rationale documented: broad scopes, membership-only checks, service-role helpers); governed lifecycle same day; session-guard sweep 2026-12-04. Stopped at credential lifecycle by design.
4. **Exposure.** (a) Developers page direct-URL (capability `developer_keys.manage`), account-menu link lands on retired pointer → canonical console; API consumers get truthful 410. What users see is honest. (b) Governed path is the strongest boundary in this cluster (DB-asserted authority, digest-only, disabled by construction). Legacy fns callable by authenticated company members but inert/throwing. Risk **Low**.
5. **Completeness.** Keys ~75% (lifecycle done; no rotation/expiry/quota/usage — explicitly deferred decisions in scope doc). Live API 0% by design; remaining is the entire governed endpoint programme (contracts, authority, rate-limit proof, audit, SLOs per scope doc §1).
6. **Roadmap.** Ecosystem/developer stage. Containment is definition-consistent; issuing disabled keys during MVP is ahead of sequence but honest and low-harm.
7. **Duplicates.** Two credential issuers (governed canonical; legacy inert), two developer pages (dashboard canonical; account pointer), abuse pipeline orphaned against revoked tables. Canonical: governed keys + dashboard console.
8. **Recommendation: keep staged.** Cleanup legacy issuer/abuse module in a later round; do not un-retire API piecemeal.

## 10. Public `/developers` portal claims

**Classification: exposed-but-unfinished (fabricated live claims). Fix in flight (parallel round).**

1. **Built.** `src/routes/developers.tsx` (341): public portal presenting API booking quickstart (`createClient` + `que.createBooking`, steps "Create an API key at /account/developers", "Install @que/sdk: npm install @que/sdk" :58,259), embed widget quickstart + snippet generator emitting `que-embed.v1.js` script tag (:156), webhook subscription quickstart, "API Keys — Manage production & test scoped keys", "@que/sdk v1.0". Every leg contradicts §8/§9/§11 reality: API 410, keys test-only/disabled, SDK unpublished, embed script retired, webhooks undelivered. Restyled in marketing round 2026-12-18 (`aee9ac9d`) without content correction.
2. **Intended use/user.** Prospective developers evaluating/building integrations. Evidence: `967916c1` phase-22/23 developer portal.
3. **History.** 2026-08-18; console-log cleanups Sep; marketing restyle Dec. Phase 8 scope doc required "prior developer/SDK/webhook promotional claims are replaced by a truthful hold page" — that replacement never happened for this route (dashboard side complied, public side did not).
4. **Exposure.** (a) Public, unauthenticated, linked from marketing/docs surfaces. A developer following it fails at install, key creation, and first API call. (b) No data risk; trust/legal-claims risk **High**. Parallel fabricated-surfaces fix round is running — flag overlap, do not double-fix.
5. **Completeness.** Page ~90% built, content ~10% true. Remaining: truthful staged/hold content (or removal from nav/sitemap) until developer stage; snippet generator must not emit retired embed script.
6. **Roadmap.** Developer stage; until then definition requires unavailable capabilities not masquerade as working.
7. **Duplicates.** Contradicts canonical dashboard/MCP/agent shells — same product, opposite claims depending on door.
8. **Recommendation: gate harder now** via the in-flight fix; keep route as honest staged page rather than deleting the URL.

## 11. Webhooks — tenant CRUD, customer subscriptions, delivery/retry/catalog

**Classification: built-backend-awaiting-frontend; delivery deliberately contained.**

1. **Built.** Three systems: (A) Tenant outbound webhooks — `webhooks.functions.ts` (148; list:39/upsert:53/delete:98/test:108/listDeliveries:135, auth+active-session+company-access checked, kinds generic/zapier/make/n8n/hubspot/salesforce/slack) over `outbound_webhooks`+`webhook_deliveries` (migrations `20260625160316`, replay `20260728123210`; owner-only policy after `20261204130000`). **Zero frontend importers** (`upsertWebhook` name-match in `state-integrity.ts` only). (B) Customer webhook subscriptions — `customer_webhook_subscriptions`+`customer_webhook_deliveries` (migration `20260818000009` phase-23), health dashboard route `admin.webhooks.tsx` whose component is `() => null` placeholder while its 5 inline server fns (listSubscriptions/getDeliveryLogs/sendTest/redeliverLast/reactivate) remain defined/exported over inert `customer-webhooks.server.ts` (54; every export returns retired result/throws). (C) Delivery machinery — `webhooks.server.ts` (28; inert deliver/fanout/verify), `webhook-retry.server.ts` (353; backoff/dead-letter, **zero importers**), `webhook-catalog.server.ts` (364; event catalog, test-only), cron `api/public/cron.webhooks.ts` → 410, API v1 webhooks → 410. Inbound side exists separately (`inbound_webhook_events` idempotency migration `20260814091000`; Stripe/alertmanager receivers — outside this cluster's outbound scope).
2. **Intended use/user.** Tenant owners/developers subscribing Zapier/Make/n8n/CRM endpoints to booking events, signed payloads, retry/dead-letter, health simulator. Evidence: June 2026 CRUD; `967916c1` phase-23 delivery engine + health dashboard; `docs/webhook-event-catalog.md`.
3. **History.** CRUD 2026-06-25; delivery/health/abuse 2026-08-18; contained Phase 8 2026-08-27 (scope doc §4 lists required SSRF/signature/quota/observability evidence before any webhook slice); owner-only RLS 2026-12-04. Stopped at containment.
4. **Exposure.** (a) No UI caller anywhere; integrations catalogue nonetheless claims "Outbound Webhooks — live" (§13) and portal teaches subscription (§10). Server fns are callable by authenticated members who know the endpoint shape — CRUD writes real rows (incl. plaintext `secret` column via upsert payload) that will never deliver. (b) Cross-tenant guarded (company access + owner RLS); secret stored unencrypted in `outbound_webhooks.secret`, readable via list `select("*")` by owner — acceptable only while inert. No SSRF surface while delivery is inert; that changes the day delivery un-parks. Risk **Medium**.
5. **Completeness.** Backend ~45% (CRUD+catalog+retry code exist; governed delivery, signing custody, SSRF/DNS-rebinding defence, quotas, observability all missing per Phase 8 list). Frontend 0% (null placeholder route; needs subscription CRUD, delivery log, test/simulator on foundation UX).
6. **Roadmap.** Ecosystem/developer stage with API/MCP; automation-adjacent (Zapier etc.) but not MVP loop.
7. **Duplicates.** Three webhook systems (tenant outbound, customer subscriptions, catalog/retry) + SDK verifier (§8) with two signature stories. Canonical decision needed before build: one subscription model, one delivery pipeline.
8. **Recommendation: keep staged**; decide canonical system in developer-stage design; until then catalogue/portal claims are the fix (in flight).

## 12. Workflows/automations + routing forms

**Classification: built-backend-awaiting-frontend.**

1. **Built.** `workflows.functions.ts` (355): workflow CRUD `listWorkflows:6`/`upsertWorkflow:19`/`deleteWorkflow:61` (auth+active-session, RLS member-manage; trigger/offset/channel email|sms/subject/body/service), routing forms `listRoutingForms:269`/`upsertRoutingForm:282` + public `submitRoutingForm:323` (unauthenticated, service-role, matches answers→service/staff, inserts `routing_submissions`; **no rate limit**), plus waitlist fns in same file (`listWaitlist:70` wired to booking-waitlist component; `joinWaitlist:167` hardened public write, no frontend caller — MVP-loop gap owned by recovery cluster, **fix in flight** waitlist overlap). Tables `workflows`/`workflow_runs`/`routing_forms`/`routing_submissions` (migration `20260625155608` + replay; routing submissions owner-read after `20261218160000`, anon INSERT policy remains). Executor: `api/public/cron.workflows.ts` — bearer-secret gated (`NOTIFICATIONS_CRON_SECRET`, 503 if unset), schedules before/after-booking runs 7 days out, dispatches due runs through notification router (suppressed = skipped, never fake-sent), waitlist auto-promote step retired with documented rationale. No scheduler/timer caller evidenced in repo (route comment: none found on staging).
2. **Intended use/user.** Tenant owners automating pre/post-booking email/SMS; routing forms qualifying visitors to service/staff (Calendly-style). Evidence: June 2026 "Changes" commits (`10870b00` etc.), schema design; handoff note "workflows/workflow_runs member-manage (Phase 03 automation)".
3. **History.** 2026-06-25 built; 2026-07-28 replay; WS11 waitlist hardening 2026-11-27; session-guard 2026-12-04; executor honesty fixes (router/suppressed semantics) Dec. UI never built; cron caller never evidenced.
4. **Exposure.** (a) No nav/palette/hub entry, no component caller for workflow/routing CRUD — unreachable for users; rows can only be created by direct server-fn call. If rows existed and cron were scheduled, messages would send through real router (email live, SMS suppressed beta v1). (b) Authenticated CRUD relies on RLS (no explicit company check, identity-cast validators, no Zod); public routing submit is spam-able service-role insert; anon can read enabled routing forms (by design) and insert submissions directly via PostgREST policy, bypassing server fn. Risk **Medium**.
5. **Completeness.** Backend ~65% (CRUD+executor+router honesty; missing scheduler proof, trigger breadth beyond before/after-booking, templating variables, run observability, routing-form public page). Frontend 0% (needs workflow builder/list, run history, routing-form editor + public form on foundation UX).
6. **Roadmap.** Automations = Core/ecosystem (definition: automation/agent staged; reminder-adjacent workflows touch MVP loop but MVP reminders are the governed confirm/remind pipeline, not user workflows — two systems must not both send). Routing forms = CMS/growth stage.
7. **Duplicates.** Workflow reminders vs governed notification intents/reminders (canonical MVP path) — duplicate-send risk if both enabled. Routing forms vs governed forms/CMS forms (other cluster) — duplicate form systems.
8. **Recommendation: keep staged**; before any UI, decide relationship to governed reminders (single sender) and prove scheduler; rate-limit routing submit if kept callable.

## 13. Integrations catalogue + registry/health/status/secrets

**Classification: exposed-but-unfinished (fabricated catalogue over partially real substrate). Fix in flight (parallel round).**

1. **Built.** Catalogue page `dashboard.integrations.tsx` (285): hardcoded `INTEGRATIONS` array (:25-187), 25 entries, **22 "live"** (Google/MS/Apple calendar, Meet/Zoom/Teams, Stripe/PayPal/Stripe Connect, Resend/SMTP/Twilio/UltraMsg, Zapier/Make/n8n/Outbound Webhooks, SAML/SCIM, GTM/Sentry/Prometheus) + 3 "byo-keys" CRMs; copy "Everything Que talks to out of the box. Most integrations require no setup" (:214-218); cards link to calendar/meetings/payments/notifications/admin-sso/analytics or dead-end "Use Outbound Webhooks". Contradicted by known state: Stripe parked, SMS/WhatsApp off beta v1 (UltraMsg explicitly rejected 2026-11-20), webhooks contained (§11), conferencing/CRM/PayPal unbuilt. Substrate: `integration-registry.server.ts` (286; 10-connector registry with readiness levels — itself more honest: Stripe `future`, UltraMsg `future`/rejected) used only by `admin.integrations.tsx` (legacy admin, inline server fns auth-only, no AAL2/super-admin check in-file); `integration-health.server.ts` (333; circuit breakers/health) — type-only import + tests, never runs; `integration_health_status` table (migration `20260818000010`). Real status surface: `dashboard.integrations.status.tsx` (450) wiring `getIntegrationStatus:85` (calendar connections/feeds, masked company secrets, webhooks hardcoded `[]`), `disconnectStaffCalendar:171`, tenant AI BYO (§2). Orphaned in same file: `saveCompanySecrets:146` (writes Stripe secrets, no UI), `testIntegrationWebhook:279` (throws disabled), `triggerIntegrationSync:289` (marks sync queued, no UI, no worker evidenced).
2. **Intended use/user.** Tenant owner connecting stack; platform admin viewing connector health. Evidence: catalogue June 2026 (`9b4a87bc`); registry/health `02d231be` 2026-08-18 phase-25; `docs/integration-platform.md`.
3. **History.** Catalogue 2026-06-26, Signal Atlas redesign 2026-08-20, untouched since (claims froze while product decisions moved: Stripe park 2026-11-17, UltraMsg rejection 2026-11-20, channels off 2026-12-17). Registry partially updated with those decisions; catalogue never was.
4. **Exposure.** (a) Direct-URL (`/dashboard/integrations`, capability `integrations.manage`; not rail/palette per prism-shell, but linked from status page and reachable by any owner who guesses/bookmarks; audit counted it URL/hub-only). Owner sees 22 live claims, clicks into parked/retired/absent features. (b) Catalogue itself static (Low); `saveCompanySecrets` callable by tenant admin writing payment secrets into `company_secrets` with no UI and no consumer while Stripe parked — credential-storage surface without purpose; secret-encryption fallback defaults flagged in register 03 (deterministic material if env unset). Admin integrations fns auth-only. Risk **High** truthfulness / Medium security. **Fix in flight (parallel round)** — fabricated-surfaces item; flag overlap.
5. **Completeness.** Backend ~50% (registry/health/secrets/status pieces; no connector runtime for most catalogue entries, health never populated). Frontend ~60% built but content false; status page real. Remaining: catalogue generated from registry/readiness truth, per-integration connect flows only where real, foundation-UX pass.
6. **Roadmap.** Integrations span MVP (calendar sync, email) → ecosystem (CRM/automation/SSO). Catalogue must reflect stage per entry, per expandable-workspace rule.
7. **Duplicates.** Two sources of truth (hardcoded catalogue vs registry) disagreeing — registry should be canonical and catalogue derived. Two status surfaces (tenant status page vs legacy admin integrations).
8. **Recommendation: gate harder now** via in-flight fix (truthful statuses or hide page for beta); derive catalogue from registry thereafter.

---

## Appendix — orphaned server functions & components in this cluster

Orphaned = no route/component/hook caller in `src/` at 49b28dd0 (word-match verified; tests/lib-internal callers noted). Mapped to feature for reconciliation.

### Server functions with no frontend caller

| Function | Location | Feature | Notes |
|---|---|---|---|
| `createKey`, `revokeKey`, `listKeys`, `getUsage` | `src/lib/admin.api-keys.functions.ts:17,29,38,47` | §9 legacy keys | Inert/throwing; name-matches in developers/mcp pages are local variables for governed fns, not imports |
| `listSupportTickets`, `updateSupportTicket`, `sendSupportRecoveryEmail` | `src/lib/tickets.functions.ts:33,50,76` | §6 | Superseded by control-support |
| `listWebhooks`, `upsertWebhook`, `deleteWebhook`, `testWebhook`, `listDeliveries` | `src/lib/webhooks.functions.ts:39,53,98,108,135` | §11 | CRUD callable, delivery inert |
| `listSubscriptionsFn`, `getDeliveryLogsFn`, `sendTestFn`, `redeliverLastFn`, `reactivateFn` | `src/routes/_authenticated/admin.webhooks.tsx` (inline) | §11 | Route component is null placeholder |
| `listWorkflows`, `upsertWorkflow`, `deleteWorkflow` | `src/lib/workflows.functions.ts:6,19,61` | §12 | Executor exists, UI none |
| `listRoutingForms`, `upsertRoutingForm`, `submitRoutingForm` | `src/lib/workflows.functions.ts:269,282,323` | §12 | Public submit unauthenticated |
| `joinWaitlist` | `src/lib/workflows.functions.ts:167` | §12 / recovery | MVP-loop gap; fix in flight (waitlist) |
| `saveCompanySecrets`, `testIntegrationWebhook`, `triggerIntegrationSync` | `src/lib/integrations.functions.ts:146,279,289` | §13 | Secrets write / disabled throw / queue-without-worker |
| `getIntegrationsFn`, `getHealthStatusFn` | `src/routes/_authenticated/admin.integrations.tsx` (inline) | §13 | Wired only within legacy admin route; auth-only |

### Backend modules with no product caller (test-only or zero importers)

| Module | Feature | Caller state |
|---|---|---|
| `src/lib/ai/knowledge-indexer.server.ts` (`indexTenantCatalog`) | §4 | tests only — KB never populated |
| `src/lib/ai/data-immortality.server.ts` | §5 | tests only — pseudonymizer never runs |
| `src/lib/developer-abuse.server.ts` | §9 | zero importers |
| `src/lib/webhook-retry.server.ts` | §11 | zero importers |
| `src/lib/webhook-catalog.server.ts` | §11 | tests only |
| `src/lib/integration-health.server.ts` | §13 | type-only import + tests — health never runs |
| `src/lib/api-v1-auth.server.ts` | §9 | tests only |
| `src/sdk/` (client/types/index) | §8 | zero importers |
| RPC `admit_public_chat_session` | §3 | defined in migration, zero callers — root of session seam |
| RPC `record_api_key_usage` | §9 | no `src/` caller (audit §7) |

### Components

No fully orphaned components in this cluster: `support-chat-widget.tsx` (mounted tenant layout §3), `support-queue-panel.tsx` + `support-moderation-panel.tsx` + `settings-panel.tsx` (mounted `/root` §2/§5/§6) are all wired. The orphaned *surfaces* are routes, not components: `admin.webhooks.tsx` null placeholder (§11), `dashboard.support.tsx`/`dashboard.tickets.tsx`/`dashboard.integrations.tsx`/`dashboard.developers.tsx` direct-URL-only (§3/§6/§9/§13), `dashboard.agent.tsx`/`dashboard.mcp.tsx` palette-only shells (§1/§7).

## Cross-cluster flags

- **Fix in flight (parallel round)** overlaps: §13 integrations catalogue, §10 developers claims, §3/§5/§6 security items, §12 waitlist. Catalogue states pre-fix main; re-verify after that round lands.
- §3 widget mount touches tenant/CMS cluster surface (`u.$slug.tsx`); §12 workflow reminders touch notifications cluster; §13 calendar entries touch calendar-sync cluster. Canonical-owner decisions noted in each section.


---


# Part 4 — Commerce & money

# Cluster 4 — Commerce & money catalogue

Catalogued read-only at `origin/main` **49b28dd0** (verified head on QueSystem2 `/opt/quesystem2`), 2026-12-19. Sources: repo code/migrations/routes at that head, git history, `docs/core-deferrals.md`, and the 2026-12-19 full-repository audit + file registers (claims re-verified against current main; where they differ, current main wins and the difference is noted). History was rewritten 2026-12-06; pre-rewrite SHAs are historical. No secret values are quoted.

Owner framing applied throughout: these are **staged** capabilities built ahead of their frontend/foundation UI-UX, sequenced MVP core booking → CMS → agent/MCP. Nothing here is called dead. Classifications used: staged / built-backend-awaiting-frontend / partially exposed / exposed-but-unfinished / superseded-duplicate / genuinely abandoned (history evidence only) / unknown intent.

**Cross-cutting facts**

- Stripe parked by owner decision **2026-11-17** ("Keep stripe out for now"); deposits/card-on-file/revenue reporting **formally deferred 2026-11-25** — verified in `docs/core-deferrals.md:3,14-16` (commit `47e54b09`, 2026-11-25) and `src/lib/payments.server.ts:3-15`. Card-on-file **does not exist at all** (no table, no SetupIntent, no server fn — `docs/core-deferrals.md:15`); it cannot be switched on, it must be designed.
- Tenant money pages (`/dashboard/billing|coupons|payments|wallet`) are **not in the workspace sidebar or command palette** (no hits in `workspace-sidebar-v2.tsx`, `workspace-command-palette.tsx`, `dashboard-shell.tsx`); they are capability-gated (`src/lib/capability-registry.ts:417,480,598,707` — `billing.manage`/`coupons.manage`/`payments.manage`/`wallet.view`) and reachable by direct URL, plus incidental links: billing from quota panel/trial banner (`quota-panel.tsx:37`, `trial-banner.tsx:33,46,62`), payments from the orphaned `owner-performance.tsx:244`, coupons from the control-plane promotions panel. So: exposed, but not discoverable in normal nav — consistent with staged, foundation-UI-not-ready.
- Product definition (2026-11-21): predictable subscription, **no booking take-rate, no commission on a business's own customers**. Several staged subsystems below were built on the opposite model (platform commission / application fees / payouts). That contradiction is flagged per feature; it is the single biggest design decision this cluster forces before any un-parking.
- Parallel fix round (8 audit items: security/fabricated surfaces/waitlist/eligible-matches/CI/skills removal) overlaps flagged inline as **"fix in flight (parallel round)"** where applicable.

---

## 1. Booking payments & deposits — hosted checkout (`createBookingCheckout`)

**Classification: staged (built-backend-awaiting-frontend), fail-closed.**

1. **What was built.** Server fn `createBookingCheckout` `src/lib/payments.functions.ts:60` (auth + active-session middleware, `requireCompanyAccess` on the booking's company, then unconditional `throw PAYMENTS_DEFERRED_MESSAGE` at :104 before any provider call). Below the gate, unreachable resume code: provider selection (stripe/paypal/twocheckout/authorizenet), `payment_accounts` lookup, credential decryption at point of use, `provider.createCheckout(...)`, booking flipped to `payment_status='pending'` with `stripe_session_id`. Amount logic: `deposit_cents` if >0 else `total_cents` (:~155). Helpers: `computeChargeable` (none/deposit/full, percent-or-fixed deposit) and `getStripe` in `src/lib/payments.server.ts:17,23` — both orphaned except tests. Schema (migration `20260621200511`): bookings money fields (`total_cents`, `deposit_cents`, `payment_status`, `stripe_session_id`, `stripe_payment_intent`, `paid_at`), `services.payment_mode/deposit_amount_cents/deposit_percent`, `companies.payments_enabled/default_payment_provider`. Frontend: **no caller anywhere** (verified grep over `src/`); services page shows deposit rule display-only (`dashboard.services.tsx:57-61,416`, `src/lib/service-deposit.ts:22` label helper wired there); no deposit editor, no customer pay step, no booking-flow payment state. `docs/core-deferrals.md:14`: no writer ever sets `deposit_cents`, `payments_enabled` false everywhere.
2. **Intended use/user.** Customer pays deposit/full amount for a booking; business reduces no-shows. Evidence: code comments `payments.functions.ts:50-58` ("customer-facing auth design… today it has no customer caller"), deferral record, product definition lifecycle (deposits/card-on-file support Book→Confirm→Remind→Attend).
3. **History.** First built 2026-06-21 (`7ee326f3`, Lovable-era "Changes"); provider abstraction added 2026-06-25. Parked 2026-11-17, formally deferred + fail-closed gate added 2026-11-25 (`47e54b09`). Last substantive touch is the gate; later commits are lint.
4. **Exposure.** (a) User cannot click into it: no UI caller; direct server-fn call by an authenticated company member returns the honest deferred error, no state change. (b) Security: **low**. Was anonymously callable for any booking UUID (H-1); now auth + company-access + throw. Service-role client is used inside but only after the membership check. No cross-tenant path found.
5. **Completeness.** Backend ~60% (checkout creation + webhook settlement exist; missing: customer/guest auth design — signed-token pay link, deposit configuration writes, refund/cancel-release money rules, idempotency on session creation, tax/receipts). Frontend ~10% (display-only deposit label). Foundation UI/UX needed: service deposit editor, booking-flow pay step with real queued/pending/paid states, owner payment-state visibility on the run sheet.
6. **Roadmap.** Later than MVP core; natural slot is post-CMS or alongside agent/MCP only if owner re-prioritises — deposits strengthen the core loop, so arguably before agent work. No contradiction with product definition *if* money flows business↔customer with no QUE take (see §4 for the built-in commission that does contradict).
7. **Duplicates.** None for checkout itself; `computeChargeable` duplicates amount logic inline in the fn (deposit-vs-total) — canonical should be one.
8. **Recommendation: keep staged.** Gate is correct and honest. Owner decision needed only on sequencing + commission model (§4) before un-parking.

## 2. Payment provider accounts & onboarding (Stripe Connect / PayPal / 2Checkout / Authorize.net, BYO credentials)

**Classification: partially exposed / exposed-but-unfinished.**

1. **What was built.** `src/lib/payments-accounts.functions.ts`: `listPaymentAccounts:16`, `upsertPaymentAccount:37`, `deletePaymentAccount:119`, `startOnboarding:138` — all owner-only (`requireCompanyOwner`). Encrypted credential storage `src/lib/payment-credentials.server.ts` (encrypt/decrypt/redact/merge, versioned), list never returns values. Provider implementations: `src/lib/payments/stripe-provider.ts` (100L, Connect + checkout with `application_fee_amount`), `paypal-provider.ts` (145L), `invoice-providers.ts` (2Checkout + Authorize.net, 118L), registry `registry.ts`, types `providers.ts`. Tables `payment_accounts`, `platform_payment_settings`, `payouts` (migration `20260625113659`, re-dumped `20260728122932`). Frontend: `/dashboard/payments` (275L) wired to all four fns but every connect/onboard/save control `disabled={PAYMENTS_PARKED}` with honest paused copy (`dashboard.payments.tsx:32-38,90-96,269-272`); stored accounts listed read-only. Stripe BYO explicitly rejected server-side while parked (`payments-accounts.functions.ts:54-68`, `STRIPE_BYO_REJECTED_MESSAGE`).
2. **Intended use/user.** Business owner connects a payment provider (platform-mode Connect onboarding or BYO keys) so bookings can be charged. Evidence: route copy, onboarding return/refresh URLs to `/dashboard/payments`, deferral record §4.2.
3. **History.** Built 2026-06-25 (`62667658`/`7d59bef7`); re-dumped 2026-07-28; owner-only hardening + BYO rejection 2026-11-25; credential encryption (H-3) in the same hardening era. Stopped at the park.
4. **Exposure.** (a) Direct-URL only; owner sees an honest "payments are paused" page, controls disabled — not fabricated. (b) Security: **low-medium**. UI disabled but server fns live: non-Stripe BYO credential upsert and `startOnboarding` have **no park gate server-side** (only Stripe BYO is rejected; Stripe onboarding fails for lack of platform key). An owner can therefore store PayPal/2Checkout/Authorize.net credentials today via direct fn call — encrypted at rest, owner-only, but credential collection for a parked feature is unnecessary surface. `payment_accounts` RLS owner-manage (migrations `20261125061000`, `20261204130000`); plaintext legacy columns `companies.stripe_secret_key/stripe_webhook_secret` (migration `20260621200511:22-23`) remain in schema — column-level exposure was hardened in the 2026-12-18 role-security round (PR #80) per audit; values NULL. **Fix in flight (parallel round)** may touch the fabricated-surface/security side; the missing server-side park gate on non-Stripe providers is not obviously in that set.
5. **Completeness.** Backend ~70% (accounts CRUD, onboarding links, encryption; missing: account health/webhook-per-account, disconnect consequences, KYC state sync). Frontend ~40% (page exists, disabled, pre-foundation-UX styling). Needs foundation UI: provider choice UX, connection state machine (not-connected/pending/connected/action-required), error recovery.
6. **Roadmap.** Same slot as §1 — it is §1's prerequisite. Multi-provider breadth (4 providers) vs Canada-first beachhead: owner decision whether PayPal/2Checkout/Authorize.net survive or Stripe-only simplifies. BYO mode fits "no commission on own customers"; platform mode with application fee does not (§4).
7. **Duplicates.** `company_secrets` can also store a Stripe key (write-only, no consumer — `docs/core-deferrals.md:131-137`); canonical credential store must be `payment_accounts` only. Legacy `companies.stripe_*` columns are superseded-duplicate.
8. **Recommendation: keep staged; gate harder now** — add the park gate server-side to `upsertPaymentAccount`/`startOnboarding` for all providers so the disabled UI is not the only barrier to credential collection.

## 3. Stripe webhook (checkout completion, disputes, refunds, subscription events) + carding-velocity

**Classification: staged, fail-closed by configuration.**

1. **What was built.** `src/routes/api/public/webhook.stripe.ts` (295L): signature verification, 503 when `STRIPE_WEBHOOK_SECRET` unset (:38-40), 400 on missing/bad signature, idempotent claim via RPC `claim_inbound_webhook_event` (migration `20260814091000`, execute revoked from public/anon, service-role only), then handlers: `checkout.session.completed` → booking paid + `wallet_ledger` upsert (ownership read from booking row, not metadata), dispute created/updated, charge refunded → ledger, `customer.subscription.*` → plan mapping via `plans.stripe_price_id` + audit. `src/lib/carding-velocity.server.ts` (payment-attempt/dispute records, velocity checks, fraud metadata) imported by the webhook. No frontend (machine endpoint).
2. **Intended use/user.** Stripe as caller; settles booking payments and QUE subscription state. Evidence: handler comments, deferral record ("keep… webhook").
3. **History.** Built 2026-06-21; idempotency + ownership hardening Aug–Nov 2026; inert since park (no secret configured).
4. **Exposure.** (a) Not user-clickable; public URL returns 503 today. (b) Security: **low** as configured — fail-closed verified in audit §18 and re-verified in code. Residual: error response echoes signature-verification message (minor info leak); subscription handler trusts Stripe price→plan mapping (correct once configured). Service-role writes are post-signature only.
5. **Completeness.** Backend ~75% (events covered for the built flows; missing: `payment_intent` failures, invoice events for subscription dunning, replay/ops tooling). Frontend 0% (none needed; an ops view of webhook events exists only via control-plane activity). Foundation need: none until un-park; then event-log visibility in Finance.
6. **Roadmap.** With §1/§8. Subscription-event half belongs to QUE billing (§8); booking half to §1 — one endpoint serving both is fine but the two un-parks are separate owner decisions.
7. **Duplicates.** None. Note `wallet_ledger` writes here vs `recordPayout` (§4) vs domain-addon charges (§5) — three writers, one ledger, by design.
8. **Recommendation: keep staged.** No action until a Stripe decision; keep 503 posture.

## 4. Platform commission settings & payouts (the take-rate machinery)

**Classification: partially exposed (control plane) / built-backend-awaiting-frontend (recordPayout); contradicts product definition as built.**

1. **What was built.** `listCommissionSettings:203` / `updateCommissionSetting:215` (super-admin + AAL2, audited `finance.commission_update`), `listPayouts:254` (owner or super-admin+AAL2), `recordPayout:280` (super-admin + AAL2; inserts `payouts` row + negative `wallet_ledger` payout row via service role; **not atomic** — comment at :317-322 admits payout can stand without ledger row). `computeCommission` `providers.ts:73`; Stripe/PayPal split at gateway via application fee/partner fee when `mode='platform'` (`stripe-provider.ts:59,87`, `paypal-provider.ts:80`); invoice providers accrue commission in ledger. Table `platform_payment_settings` (per-provider bps/flat/min-fee/enabled), RLS super-admin read after `20261120183100` dropped the any-authenticated read. Frontend: commission + payouts panels inside control-plane Finance (`src/components/admin/finance-panels.tsx:5-15,92`, wired to list/update/listPayouts); **`recordPayout` has no frontend caller** (verified). Tenant-facing: none (wallet page shows payout totals only).
2. **Intended use/user.** Platform operator sets per-provider commission and records payouts to tenants — i.e. QUE as marketplace taking a cut and settling. Evidence: schema, panel placement, `providers.ts:49-51` split comments. This predates the 2026-11-21 definition.
3. **History.** Built 2026-06-25 with provider accounts; commission UI re-homed into control-plane Finance 2026-12-18 (wave 4/5); `recordPayout` ledger half added in M-3 hardening (Nov 2026). Never operated (no payments).
4. **Exposure.** (a) Super-admin only, via `/root` Finance tab (`root-nav.ts:46`); tenants cannot see commission settings. Payments page copy now explicitly disavows commission (`dashboard.payments.tsx:90`). (b) Security: **low** (AAL2 + super-admin + audit; payouts RLS owner-read after `20261218160000`). Integrity risk only: non-atomic `recordPayout`, negative/unbounded amounts not validated (`amountCents` any int).
5. **Completeness.** Backend ~60%, frontend ~50% (settings/list wired; record-payout UI missing; no payout run/reconciliation workflow). Foundation UI: none until model decided.
6. **Roadmap / contradiction.** **Direct contradiction** with 2026-11-21 definition (no booking take-rate, no commission on own customers) and with live payments-page copy. Either the machinery is retired when payments un-park (BYO/direct-to-business only), or the definition changes. It must not silently become live because the code exists.
7. **Duplicates/supersession.** `platform_financial_ledger` (§10) is the platform's own books; `payouts`/`wallet_ledger` are tenant funds — separation is intentional and labelled in Finance. Commission settings duplicate nothing; they are the odd one out commercially.
8. **Recommendation: owner decision** (retire vs keep for a future marketplace motion), and until then **keep staged** behind super-admin. Do not build record-payout UI before that decision.

## 5. Tenant wallet & `wallet_ledger`

**Classification: exposed-but-unfinished.**

1. **What was built.** Table `wallet_ledger` (migration `20260621200511:53`, extended with gross/fee/net/payout columns; unique provider/kind/external_ref index `20260814091000:95`). Writers: Stripe webhook (earning/refund), `recordPayout` (payout), `recordDomainAddonCharge/Credit` (`src/lib/tenant-domain-billing.server.ts:65,85`, wired via tenant-domains/registrar). Reader: `listWalletLedger` `payments.functions.ts:339` (owner-only; returns rows + legacy per-kind `totals` + corrected `balance` from `computeWalletBalance`, `src/lib/wallet-balance.server.ts:93` — earning counted net, gated kinds excluded). Frontend: `/dashboard/wallet` (101L) wired, but computes balance from the **legacy totals formula** (`dashboard.wallet.tsx:47-48`: earning+refund+adjustment−payout), ignoring the corrected `balance` the server already returns — the exact bug M-3 fixed server-side, with comment "the wallet page formula itself is Codex's work; it should consume `balance`" (`payments.functions.ts:362-365`). No currency handling beyond per-row; limit 200 rows silently.
2. **Intended use/user.** Business owner sees earnings/refunds/payouts balance. Evidence: page, M-3 comments, deferral record (revenue reporting deferred; ledger rows empty live).
3. **History.** Built 2026-06-21; owner-only RLS `20261125053000`; balance semantics corrected Nov 2026 (backend half only). Page untouched since lint.
4. **Exposure.** (a) Direct-URL only; owner sees zeroed cards + "No transactions yet" — honest while empty, but the balance formula will be **wrong the day rows exist** (gross vs net, gated adjustments counted). (b) Security: **low**. Owner-only fn + owner-read RLS; no anon grant. Cross-tenant read closed in Nov hardening.
5. **Completeness.** Backend ~70% (ledger + corrected balance; missing: pagination, currency separation, payout-status reconciliation). Frontend ~35% (renders, wrong formula, pre-foundation styling, no states). Foundation UI: money surfaces need the workspace design contract + per-currency, net/gross labelling.
6. **Roadmap.** Later, with §1. If commission model is retired (§4), wallet's purpose shrinks to domain-addon charges + payment history — owner decision shapes this.
7. **Duplicates.** Intentionally separate from `platform_financial_ledger` (tenant funds ≠ platform cash, labelled in Finance). Legacy `totals` vs `balance` in one response is a transitional duplicate — canonical is `balance`.
8. **Recommendation: keep staged;** fix the page formula to consume `balance` before any ledger writer goes live (small, but do it as part of un-parking, not now). Not fabricated today; becomes misleading later.

## 6. Tenant coupons (CRUD, validation, redemption)

**Classification: partially exposed (CRUD) / built-backend-awaiting-frontend (validate + redeem). Worst exposure in this cluster — see 4b.**

1. **What was built.** CRUD fns `listCoupons:257`/`upsertCoupon:272`/`deleteCoupon:318` (`payments.functions.ts`, owner-only, percent capped ≤100). `validateCoupon:22` — **unauthenticated, no middleware, service-role lookup by companyId+code (ilike), no rate limit**. `redeemCoupon:211` — auth, calls RPC `public.redeem_coupon` (migration `20261125061000:135`: atomic increment, one redemption per booking via `coupon_redemptions` unique booking_id, row lock, gated on `payments_enabled`; execute revoked from public/anon, granted authenticated+service_role). Tables `coupons` (`20260621200511:27`), `coupon_redemptions` (`20261125061000:106`). Frontend: `/dashboard/coupons` (190L) wired CRUD (create/list/delete; no edit-in-place, no usage view). **No caller** for `validateCoupon` or `redeemCoupon` anywhere in `src/` (verified) — no booking flow accepts a coupon.
2. **Intended use/user.** Owner creates discount codes; customer applies at booking checkout. Evidence: page, redemption-primitive comment (`payments.functions.ts:190-210`: "NO checkout caller today… Do not present coupon redemption as working in any UI until a checkout flow actually calls this").
3. **History.** Built 2026-06-21; anon-read policy dropped 2026-06-25 (`20260625140135:69`) then **re-created by the 2026-07-28 re-dump** (`20260728122648:86`) and never dropped since; owner-only management Nov 2026; redemption primitive 2026-11-25. CRUD page live throughout.
4. **Exposure.** (a) Direct-URL; owner can create real coupons today that do nothing at booking — exposed-but-unfinished, no warning copy on the page that redemption isn't wired. (b) Security: **MEDIUM — worst in cluster.** Two enumeration paths: (i) RLS policy `"anon can read active coupons for validation" FOR SELECT TO anon USING (is_active=true)` + anon SELECT grant — anyone can list **all active coupon codes/values cross-tenant** via PostgREST (audit §18.3, re-verified in migration chain at 49b28dd0; the audit register's "later narrowed" note at migration #16 is wrong for current main). (ii) `validateCoupon` unauthenticated oracle confirming code+discount per company, unrate-limited. Impact capped while checkout is parked (codes can't be spent), becomes discount abuse the day checkout un-parks. **Fix in flight (parallel round)** — security item; flag overlap, do not duplicate.
5. **Completeness.** Backend ~75% (CRUD + atomic redemption; missing: booking-flow integration, discount application to totals, per-customer limits). Frontend ~45% (CRUD only, no customer apply UI, no honest staged copy). Foundation UI: coupon field in booking flow + owner usage reporting.
6. **Roadmap.** With §1 (coupons only matter at payment). Distinct from platform promotions (§10) — tenant coupons discount the business's own price; platform promotions discount QUE's subscription. Keep both, label clearly (promotions panel already cross-links and distinguishes).
7. **Duplicates.** Not a duplicate of platform promotions (different money). `validateCoupon` duplicates what `redeem_coupon` validates — canonical validation should be the RPC path; the anon fn is the risky extra.
8. **Recommendation: gate harder now** (drop anon policy/grant, auth+rate-limit or remove `validateCoupon` until checkout exists — via the parallel fix round, not a second change); keep CRUD staged with honest copy.

## 7. Checkout sessions (abandoned-checkout tracking)

**Classification: staged / partially exposed via analytics; unknown intent for revival.**

1. **What was built.** Table `checkout_sessions` (migration `20260625063431:94`: tenant/service/booking, step, amount, email, abandoned/completed timestamps; `mark_abandoned_checkouts` + pg_cron). No writer in current `src/` (grep: only reader `getTenantAnalytics` `src/lib/analytics.functions.ts:43`, computing abandoned/completed/in-progress + `lostRevenueCents`). RLS history: anon insert+update `USING(true)` at birth → update dropped + anon SELECT revoked `20261120183100:42-43` → read narrowed to owner+super `20261218160000:207-212`. **Anon INSERT policy + grant deliberately left in place** (`20261120183100` comment: out of scope then).
2. **Intended use/user.** Track booking-checkout funnel/abandonment for owner analytics; recover lost revenue. Evidence: schema, analytics reader, deferral record warning never to render `lostRevenueCents` as revenue.
3. **History.** Built 2026-06-25 (CMS/analytics wave); re-dumped 2026-07-28 re-creating the anon policies; hardened Nov–Dec 2026. No frontend writer ever wired in current tree.
4. **Exposure.** (a) Not directly clickable; surfaces only inside analytics numbers. (b) Security: **low-medium**. Anon INSERT remains: anyone can spam fake checkout rows for any tenant (amount/email/step), polluting owner analytics/`lostRevenueCents`; no update/read for anon anymore. Grant-without-full-policy noted in audit.
5. **Completeness.** Backend ~40% (table + abandonment marker + reader; no writer, no recovery flow). Frontend ~20% (analytics aggregates only). Foundation: funnel UX belongs with booking-flow redesign.
6. **Roadmap.** Later; only meaningful once a paid checkout exists (§1) or as booking-funnel analytics (then rename/repurpose deliberately).
7. **Duplicates.** Overlaps `analytics_events` funnel (`checkout_started` etc. in same fn) — two funnel sources, neither fed by a writer today. Canonical funnel source is an owner/architecture decision.
8. **Recommendation: gate harder now** (revoke anon INSERT until a writer exists) or owner decision to repurpose; keep staged otherwise.

## 8. QUE subscription billing — tenant-facing (plan, portal, plan-change requests)

**Classification: partially exposed / exposed-but-unfinished; manual-beta model.**

1. **What was built.** `getMySubscription` `admin.functions.ts:114` (auth; first company membership → subscription+plan), `listPlans:67` (public, active plans), `openBillingPortal:136` (auth; looks up/creates Stripe customer by email, creates billing-portal session; 503 "Stripe not configured" without key). Plan change = support ticket (`dashboard.billing.tsx:64-96`, honest copy "no payment is taken"). Frontend `/dashboard/billing` (202L) wired: current plan, plan cards from canonical `plans`, "Manage billing" button that calls the portal fn and error-toasts the parked explanation (`:46-62,111-120`) — designed failure path. No loading/error state (undefined renders "Free" + empty grid — audit). Trial/quota banners link here. Subscription state changes only via super-admin (§10) or Stripe webhook (§3, inert).
2. **Intended use/user.** Business owner sees plan, upgrades, manages billing. Evidence: page copy, Phase C comment ("a real upgrade path without Stripe (parked)").
3. **History.** Built 2026-06-21/26; ticket-based upgrade added in Phase C (Nov/Dec 2026); portal fn predates park. Stopped at manual beta (owner, 2026-12-17 beta scope: no provider-confirmed billing).
4. **Exposure.** (a) Reachable via quota/trial links + direct URL; owner sees real plan data, honest manual process, one button whose only outcome today is an explanatory toast. Not fabricated. (b) Security: **low-medium**. `openBillingPortal` creates a Stripe customer for any authenticated email if a key ever appears — account-creation side effect + email-based lookup (shared-email collision) needs redesign before un-parking; `returnUrl` is caller-supplied URL (open-redirect into Stripe portal return, low). `getMySubscription` picks arbitrary first membership (multi-company owners may see wrong plan). `subscriptions` RLS: member/owner read, admin manage; authenticated write grants exist but policy-gated (dead grant, audit).
5. **Completeness.** Backend ~45% (read + manual change; missing: checkout for subscription, dunning, proration, invoices, entitlement enforcement tie-in). Frontend ~55%. Foundation UI: billing page pre-dates workspace contract; needs states (trialing/past-due/cancelled) designed before provider billing.
6. **Roadmap.** MVP-adjacent: manual beta is the MVP answer; provider billing is the first post-MVP commercial step, arguably before CMS. Fits product definition (predictable subscription is the model).
7. **Duplicates.** Legacy admin plan fns (§9) vs control-plane (§10). Portal-via-email vs future customer-id-on-company (`companies.stripe_customer_id` exists) — canonical should be stored customer id.
8. **Recommendation: keep staged (manual)**; owner decision on when provider billing starts. Fix loading/error honesty opportunistically with foundation UI.

## 9. Pricing & plan configuration sources

**Classification: canonical source live; superseded-duplicate components staged/orphaned.**

1. **What was built.** Canonical: `plans` table (seeded Free/Pro/Premium/Enterprise $0/29/79/299 in `20260621212407:82-87`; quotas/flags/trial/stripe_price_id columns; public SELECT policy "Plans are public", admin manage). Readers: `listPlans` (pricing page `src/routes/pricing.tsx:46-66` — reads canonical, honest error instead of stale rates; billing page; admin panels), `getMarketingConfig` `marketing-config.public.functions.ts:95` (plans + social/trust from platform_settings, empty fallback). `plan-features.ts` (labels/descriptions/order for plan feature keys, wired in billing). Duplicates: hard-coded $29/$79/$199 in homepage `src/routes/index.tsx:568,581,594`, orphaned `que-flagship-landing.tsx:1019,1057,1093` (no importer), `comparison-data.ts:47,125,198,271` ("starting at $29"), and orphaned `que-pricing-page.tsx` (1175L, no importer; hard-coded Starter/Growth $39/$99, annual $29/$79, "Stripe card holds", 14-day trial claims `:4-6,61-93,263-287`). `pricing-content-contract.ts` validates long-form pricing markdown (test/contract only). Legacy admin fns `listAllPlans:177`/`upsertPlan:225`/`deletePlan:245`/`setTenantPlan:79` in `admin.functions.ts` — **no frontend caller** (verified; superseded by control-plane §10).
2. **Intended use/user.** Public pricing + owner plan comparison from one source; operator edits plans once. Evidence: pricing route comment ("same data Plans & Entitlements edits… we do not publish stale rates").
3. **History.** Plans table 2026-06-21; flagship pricing component 2026-08-18 (`b93f5dc7`); canonical-read pricing page Dec 2026 marketing rounds; hard-coded homepage prices survive at 49b28dd0 (marketing overhaul commissioned 2026-12-19 targets exactly this — **fix in flight (parallel round / marketing overhaul)**).
4. **Exposure.** (a) Public: `/pricing` honest canonical; homepage hard-coded prices clickable today and can drift from `plans` (fabricated-surface risk if plans change). Orphaned components not reachable. (b) Security: **low** (public plan read intended; `listPlans` select('*') exposes `stripe_price_id` etc. — harmless). Integrity risk is pricing drift, not access.
5. **Completeness.** Backend ~80% (canonical table + versioning in §10). Frontend ~60% (pricing/billing wired; homepage + comparison + orphans not). Foundation: marketing persona overhaul in flight.
6. **Roadmap.** MVP surface — pricing honesty is MVP. Orphaned pricing/flagship components: staged design assets or superseded-duplicate; owner framing says built-ahead, but their copy contradicts current commercial truth (trial, card holds) and must never be re-wired as-is (audit).
7. **Duplicates.** Canonical = `plans` table via `listPlans`/`getMarketingConfig`. Superseded: hard-coded prices (homepage/comparison), `que-pricing-page.tsx`, `que-flagship-landing.tsx`, legacy admin plan fns. `plan_versions` (§10) versions the canonical table — intentional layering.
8. **Recommendation: finish next** (homepage/comparison read canonical or link to pricing — already commissioned); keep orphans staged but labelled do-not-rewire; retire legacy admin plan fns when control plane is sole authority (owner decision).

## 10. Platform control-plane commercial modules (plans, subscriptions, promotions, finance ledger)

**Classification: partially exposed (super-admin), honest not-connected finance. Newest build in cluster.**

1. **What was built.** Server fns (all auth+session+AAL2+`assertSuperAdmin`, audited): plans `control-plans.functions.ts` (`listPlansAdmin:47`, `listPlanVersions:73`, `upsertPlanAdmin:144`, `setPlanAvailability:243`, `deletePlanAdmin:279`); subscriptions `control-subscriptions.functions.ts` (`listSubscriptionsAdmin:91`, `getSubscriptionDetailAdmin:157`, `adminSubscriptionAction:200`); promotions `control-promotions.functions.ts` (`listPromotionsAdmin:40`, `upsertPromotionAdmin:65`, `revokePromotionAdmin:112`, `listPromotionRedemptions:142`, `adminTestRedeemPromotion:176` — idempotent redemption RPC); finance `control-finance.functions.ts` (`getFinanceSummary:46`, `listLedgerEntries:138`, `recordManualLedgerEntry:174`, `setLedgerReconciliation:207`). Tables/migrations 2026-12-19 set: `plan_versions`+`subscription_events` (`20261219020000`, append-only events), `platform_promotions`+redemptions (`20261219030000`), `platform_financial_ledger` (`20261219040000`, immutable guard trigger, per-currency, idempotency key + external_ref), admin mutation RPCs (`20261219050000`). RLS: revoke public/anon/authenticated, authenticated SELECT gated by super-admin policy, service-role writes. Frontend: `/root` Commercial tabs Plans & Entitlements / Subscriptions & Billing / Promotions & Coupons / Finance & Reconciliation (`root-nav.ts:43-46`), panels `plans-panel.tsx`, `plan-matrix.tsx`, `subscriptions-panel.tsx`, `promotions-panel.tsx`, `finance-ledger-panel.tsx`, `finance-panels.tsx` (commission/payouts §4). Finance honesty: provider section `Not connected: no payment provider feed exists (Stripe parked)` and MRR/ARR `unavailable… not computed or estimated` (`control-finance.functions.ts:126-135`); tenant funds labelled ≠ platform cash. **`listPlanVersions` has no frontend caller** (verified) — plan history built, not shown.
2. **Intended use/user.** Platform operator (owner/super-admin) runs QUE's own commercial operations: versioned plans, manual subscriptions, promotions, manual ledger + reconciliation until provider feed exists. Evidence: module headers, wave 4/5 commits, control-plane report (PR #83).
3. **History.** Built 2026-12-18 (`6462e38e` wave 4, `45583040`, `4d924436` wave 5 fixes), merged PR #83 → main `6edc1e45`; migrations applied to production 2026-12-18 (ledger 214) with integrated deploy. Actively finished, not stopped — frontend exists; gaps are provider connection + plan-version viewer.
4. **Exposure.** (a) Super-admin only via `/root`; operator sees real manual data + honest unavailable sections — not fabricated. (b) Security: **low**. Uniform AAL2+allowlist+role boundary, fail-closed audit, append-only/immutable ledgers. Residual: manual ledger entries are operator-asserted money (by design, audited); finance summary caps reads at 10,000 rows with `truncated` flag (honest).
5. **Completeness.** Backend ~85% (missing: provider ingestion, subscription billing automation, tax/invoice). Frontend ~80% (missing: plan-version history view, ledger export). Foundation UI: control plane has its own shell; tenant-facing consequences (promotion redemption by tenant, plan-change effect) not built — promotions are admin-test-redeem only.
6. **Roadmap.** Operator tooling supporting MVP manual beta now; provider-connected finance later with §8. Promotions tenant redemption belongs with provider billing. No product-definition contradiction (this is QUE's subscription money, correctly separated from tenant booking money).
7. **Duplicates.** Supersedes legacy `admin.functions.ts` plan/tenant fns (§9) — canonical is control-*; legacy remains as drift risk until removed. Platform promotions ≠ tenant coupons (§6). Platform ledger ≠ wallet ledger (§5) — intentional.
8. **Recommendation: keep staged / finish next** for plan-version viewer only if operator needs it; otherwise hold until provider billing decision. Retire legacy admin duplicates in a cleanup round (owner decision).

## 11. Dispute-evidence export

**Classification: built-backend-awaiting-frontend.**

1. **What was built.** `exportDisputeEvidence` `src/lib/dispute-evidence.functions.ts:23` (GET, auth+session): returns booking + service cancellation policy as-configured-at-export (explicitly unversioned, note in payload :106) + reminders + communication intents; excludes management token/idempotency key. Gate: owner, super-admin, or assigned staff only (mere membership insufficient — D7 fix, :36-62); otherwise "Booking not found". **No frontend caller** (verified; audit agrees). No table (reads bookings/services/reminders/intents via service role after gate).
2. **Intended use/user.** Merchant defending a payment dispute / proving cancellation-policy communication. Evidence: header "Phase 2.2 (D5, proposed scope)".
3. **History.** Built 2026-11-19 (`34b8c449`, Phase 2.2 confirm/waitlist round); session guard 2026-12-04; D7 gate tightened 2026-12-18 (`650bd7d9`, part-2 role hardening). Stopped before UI.
4. **Exposure.** (a) Not clickable; direct fn call only by owner/assigned staff/super-admin. (b) Security: **low** now (PII export correctly gated; earlier member-wide access fixed). GET method for a PII export is a minor hygiene point (logs/caching) if UI is added.
5. **Completeness.** Backend ~70% (missing: policy versioning — the stated limitation; payment/dispute linkage since payments parked; PDF/zip packaging). Frontend 0%. Foundation UI: booking-detail action + export view.
6. **Roadmap.** Later, with payments (§1) — evidence export matters when chargebacks exist; policy versioning is the prerequisite that also serves cancellation-fee enforcement.
7. **Duplicates.** None. Webhook dispute handlers (§3) record disputes; this exports evidence — complementary.
8. **Recommendation: keep staged.** Add UI only with payments un-park + policy versioning.

---

## Appendix — orphaned server functions & components in this cluster (for reconciliation)

Orphaned = no frontend caller in `src/` at 49b28dd0 (tests/comments excluded). Mapped to feature above.

**Server functions**

| Function | Location | Feature |
|---|---|---|
| `validateCoupon` | `payments.functions.ts:22` | §6 coupons (also unauthenticated — gate harder) |
| `createBookingCheckout` | `payments.functions.ts:60` | §1 booking checkout (fail-closed) |
| `redeemCoupon` | `payments.functions.ts:211` | §6 coupons |
| `recordPayout` | `payments-accounts.functions.ts:280` | §4 payouts |
| `exportDisputeEvidence` | `dispute-evidence.functions.ts:23` | §11 dispute export |
| `listPlanVersions` | `control-plans.functions.ts:73` | §10 control-plane plans |
| `setTenantPlan` | `admin.functions.ts:79` | §9 legacy admin (superseded by §10) |
| `listAllPlans` | `admin.functions.ts:177` | §9 legacy admin (superseded) |
| `upsertPlan` | `admin.functions.ts:225` | §9 legacy admin (superseded) |
| `deletePlan` | `admin.functions.ts:245` | §9 legacy admin (superseded) |

**Plain server-module exports with no production caller** (tests only): `getStripe`, `computeChargeable` (`payments.server.ts:17,23`, §1); `getMarketingConfig` has no `src/` caller found outside its own file at this head (§9 — marketing pages currently hard-code or use `listPlans`; verify before relying).

**Components**

| Component | Location | Feature |
|---|---|---|
| `QuePricingPage` (1175L) | `src/components/que-pricing-page.tsx:359` | §9 pricing (superseded-duplicate, stale claims) |
| `QueFlagshipLanding` | `src/components/que-flagship-landing.tsx:254` | §9 pricing/homepage (hard-coded $29/$79/$199) |

Wired-but-unfinished (not orphaned): `/dashboard/wallet` legacy balance formula (§5), `/dashboard/coupons` CRUD without redemption (§6), `/dashboard/payments` disabled controls (§2), `/dashboard/billing` portal error-toast path (§8), control-plane Finance commission/payout panels (§4/§10).

**Worst exposure in cluster:** tenant coupons — anon PostgREST read of all active coupon codes cross-tenant (policy re-created by 2026-07-28 re-dump, still live at 49b28dd0) plus unauthenticated `validateCoupon` oracle; MEDIUM, impact capped while checkout parked, **fix in flight (parallel round)**. Next: anon INSERT on `checkout_sessions` (analytics pollution), non-Stripe BYO credential collection behind a disabled UI.


---


# Part 5 — Workspace & platform extras

# Cluster 5 — Workspace & platform extras: built-backend / unfinished-frontend catalogue

Catalogue as of `origin/main 49b28dd0` (verified HEAD on QueSystem2 `/opt/quesystem2`, 2026-12-19). Listing only, read-only; nothing changed. Sources: full-repository audit 2026-12-19 (§§2,7,17,18 + registers `03-src-lib-server`, `05-routes-authenticated`, `08-components`), repo code/migrations at `49b28dd0`, `git log --follow` per file. History was rewritten 2026-12-06; pre-rewrite SHAs are historical. Commit dates below are repo commit dates (2026-06→12, largely generic "Changes" early — intent evidence is therefore mostly code comments, migration names, and later hardening commits, cited as such).

Owner framing applied throughout: these are staged capabilities built ahead of foundation UI/UX, sequence MVP core → CMS → agent/MCP. Nothing is labelled "dead"; classifications used: staged / built-backend-awaiting-frontend / partially exposed / exposed-but-unfinished / superseded-duplicate / genuinely abandoned (history evidence only) / unknown intent. Retired fail-closed stubs are called superseded-duplicate/retired-by-design where the code itself says so.

Cross-cutting caveats:
- Security ratings are migration-chain + code state. Live ACL/policy drift vs chain is documented in-repo (audit §18); no production DB was queried. "Anon/authenticated reachable" means chain grants/policies + server-fn middleware as written.
- A parallel fix round is running on branches for 8 audit items (security / fabricated surfaces / waitlist / eligible-matches / CI / skills removal). Overlaps are flagged **fix in flight (parallel round)** — this catalogue still records `49b28dd0` state.
- Nav truth at `49b28dd0`: owner rail = Home, Calendar, Bookings, Recovery, Services, Customers, Team, Availability (`src/components/team-shell.tsx:88-97`); palette/staged = Locations, Reports, Communications, QUE Agent, MCP (`team-shell.tsx:104-117`). Everything else in this cluster is direct-URL-only or unreachable. That is the single biggest exposure pattern: built surfaces a beta user can only find by URL, several presenting as working.

## Summary table

| # | Feature | Classification | Backend % | Frontend % | Worst exposure |
|---|---|---|---|---|---|
| 1 | Custom roles / RBAC editor | built-backend-awaiting-frontend | 85 | 0 (editor); platform matrix 90 | `role_assignments_view` authenticated read (chain) |
| 2 | Meetings | partially exposed | 80 | 70 | direct-URL, owner-only, presents live |
| 3 | Calendar sync — Google + iCal | partially exposed | 85 | 75 | in Calendar tab; live-proof unknown |
| 4 | Calendar sync — Microsoft | built-backend-awaiting-frontend | 80 | 10 | orphan sync fn; catalogue claims "live" |
| 5 | SSO (SAML config) | exposed-but-unfinished (UI unreachable) | 40 | 60 (unreachable) | super-admin w/o AAL2; marketing claims shipped |
| 6 | SCIM provisioning | staged, live endpoint | 75 | 30 (unreachable) | static bearer = full Users CRUD if token set |
| 7 | Experiments | partially exposed (UI unreachable) | 70 | 60 (unreachable) | public `getActiveExperiment`; never assigned |
| 8 | Feature flags | built-backend-awaiting-frontend (table only) | 30 | 0 | anon SELECT; no code reads it |
| 9 | Backup/restore triggers | superseded-duplicate (retired stubs) | n/a retired | 0 | none — fail-closed 410 |
| 10 | Time-machine / DR console | partially exposed | 70 read-only | 60 | honest; snapshot list ≠ restore proof |
| 11 | Company secrets writers | superseded-duplicate + 1 live orphan | 70 | 20 | orphan live Stripe-secret writer |
| 12 | Session-customer RPC family | built-backend-awaiting-frontend | 85 | 0 (RPCs unused) | authenticated EXECUTE, ownership-locked |
| 13 | Entity search | unknown intent / not built | 20 | 40 (nav palette) | palette searches nav only |
| 14 | Legacy `/admin/*` vs `/root` | superseded-duplicate | 90 (`/root`) | 90 (`/root`) | ~16 unreachable pages, fns still callable |
| 15 | Notifications tables ×6+ | superseded-duplicate + canonical pair | 80 canonical | 50 | three answers to "was customer told?" |
| 16 | Communications channels staged | staged (beta v1 off) | 75 | 70 honest shell | stale copy ("adapters not built", email) |
| 17 | Voice / QBX telephony tables | staged | 55 | 0 | none user-facing; QBX boundary |
| 18 | Customers read-only gap | exposed-but-unfinished | 60 | 75 | in nav; no create/edit/delete |
| 19 | Integrations catalogue | exposed-but-unfinished, fabricated | 20 | 80 | 25 hardcoded "live" — **fix in flight** |

---

## 1. Custom roles / RBAC editor

**Classification:** built-backend-awaiting-frontend (tenant editor); platform role-permission matrix is partially exposed and working.

1. **What was built.** Backend: `src/lib/permissions.functions.ts` (329L) — `listPermissions:11`, `getMyPermissions:41` (wired via `src/hooks/use-permissions.tsx`), `listRolePermissions:127` + `setRolePermission:142` (AAL2, platform matrix), and the 5 custom-role fns with **zero callers in `src/`**: `listCustomRoles:225`, `createCustomRole:244`, `setCustomRolePermission:263`, `deleteCustomRole:292`, `assignCustomRole:302`. Tables: `permissions`, `role_permissions`, `custom_roles` (`20260625103451:4,18,30`), `custom_role_permissions`, `user_custom_roles`. Enforcement is real, not decorative: scoped-manager SQL reads `user_custom_roles ⨝ custom_roles ⨝ custom_role_permissions` (`20261208110000_scoped_manager_membership.sql:54-56`, `20261214120000_manager_booking_lifecycle.sql:21-39`). Plan gate: `assertCustomRolesEnabled` requires Team/Enterprise (`permissions.functions.ts:200`, "Custom roles require a Team or Enterprise plan"). Frontend: **no tenant editor at all**; only `src/routes/_authenticated/admin_.permissions.tsx` (161L, layout-escape route) edits the platform role→permission matrix. `src/components/permission-gate.tsx` consumes `getMyPermissions`.
2. **Intended use/user.** Owner defines named roles with permission sets and assigns them to team members (evidence: plan gate + manager-scope SQL consuming the grants; audit F13 comment `permissions.functions.ts:206-213` — fns originally had no server-side auth, owner-only RLS was the only gate, hardened later). Platform matrix intended for super-admin.
3. **History.** Tables 2026-06-25 (`1a0cdabe` era); file touched 2026-08-27 governed-review slice, Dec hardening (2361ee0f, fc52f2e1 observability). Editor UI never started — stopped at backend, consistent with foundation-UI-first sequencing.
4. **Exposure.** (a) Tenant editor: unreachable — no nav, palette, hub, or route. Platform matrix: direct URL `/admin/permissions` only (deliberate exception to the `/admin` redirect, `admin.tsx:15-19`), super-admin + AAL2. (b) Security: custom-role fns now owner-checked server-side (`requireCustomRoleOwner:210-223`) + auth + active-session; cross-tenant write blocked by owner resolution from the role's company. **Worst item in cluster (chain-level): `role_assignments_view`** (`20260819000012_security_superadmin_fix.sql:153,165`) — view over `auth.users` without `security_invoker`, SELECT granted to `authenticated`, never revoked in chain: any authenticated user can likely read all emails + roles (audit §2.3). **Fix in flight (parallel round — security).** Risk: **HIGH if live as chained** (PII + role disclosure to any signed-in user); custom-role fns themselves LOW.
5. **Completeness.** Backend ~85% (CRUD + assign + plan gate + SQL enforcement; missing: audit trail on role changes, permission-key catalogue validation beyond length, manager-delegated role admin). Frontend 0% for tenant editor; ~90% platform matrix. Remaining incl. foundation: role list/editor/assignment UX inside Team settings, permission descriptions in business language, role-aware nav proof.
6. **Roadmap.** Later/Core (post-MVP; manager scope already depends on it, so editor is Core-adjacent). No contradiction with 2026-11-21 definition — permissions enforced by system is explicitly required; editor absence is the gap, not the feature.
7. **Duplicates.** Five identity/role sources coexist (audit §17.5): `user_roles`, `company_members`, custom roles, `has_role`/`has_permission` helpers, profiles. Canonical for tenant customisation = custom_roles family; canonical for platform roles = `user_roles` + matrix. `role_assignments_view` is a superseded reporting view, not canonical anything.
8. **Recommendation:** gate harder now (`role_assignments_view` — fix in flight); keep staged, finish editor in Core when Team settings UX lands; owner decision: is custom-role editing a paid-plan headline or internal manager-scoping only?

## 2. Meetings

**Classification:** partially exposed.

1. **Built.** `src/lib/meetings.functions.ts` (196L): `listMeetings:18`, `createMeeting:50`, `cancelMeeting:155` — all wired to `src/routes/_authenticated/dashboard.meetings.tsx` (274L). Table `meetings` (`20260625154233:2`). Providers: `google_meet` (via host's `staff_calendar_connections`, creates Calendar event + conference link, `:71-110`), `zoom` (server-to-server OAuth via `calendar.server`, `:112-123`), `manual`. Owner-only: `ownerCompanyId` resolves company by `owner_id` (`:8-14`) — managers/staff cannot use it.
2. **Intended use/user.** Owner schedules video/manual meetings with staff host; evidence: provider enum + host join (`host:staff_members`). Overlaps appointment lifecycle but is a separate object from bookings.
3. **History.** 2026-06-25 (`3cbde502`) → 2026-07-28; Dec touches are lint/session-guard only (501ee3b2, 9d1f04ac). Feature work stopped ~July.
4. **Exposure.** (a) Direct URL `/dashboard/meetings` only — not in rail/palette; linked from integrations catalogue cards (Google Meet/Zoom/Teams "live"). What user sees: working-looking CRUD. (b) Auth + active session; company scoped to owner; no cross-tenant path seen. Risk LOW (data), MEDIUM (expectation: Teams card links here but no Teams provider exists in the enum).
5. **Completeness.** Backend ~80% (no reschedule/edit, no invitee email, no reminder tie-in). Frontend ~70% (list/create/cancel; no foundation-UX pass). Remaining: decide meetings vs appointments boundary, invitee handling, manager/staff access.
6. **Roadmap.** Later. Tension with product definition: appointment is the central object; a parallel meetings object risks a second calendar truth. Not in MVP loop.
7. **Duplicates.** Partial duplicate of bookings + calendar sync (Google event creation exists in both meetings and `pushBookingToCalendar`). Canonical scheduling object = booking/appointment.
8. **Recommendation:** keep staged, remove from integrations claims (**fix in flight — fabricated surfaces**); owner decision: fold video-link generation into appointments and retire standalone meetings, or keep as internal-meetings module post-Core.

## 3. Calendar sync — Google + external iCal feeds

**Classification:** partially exposed (closest to finished in this cluster).

1. **Built.** `src/lib/calendar.functions.ts` (666L): `startGoogleCalendarConnect:74`, `disconnectGoogleCalendar:99`, `listStaffCalendarConnections:113`, `listExternalFeeds:129`, `addExternalFeed:153`, `removeExternalFeed:191`, `syncExternalFeed:204`, `syncGoogleCalendarNow:335` — all wired to `src/routes/_authenticated/-dashboard.calendar-integrations.tsx` (451L), lazy-loaded as a tab in `-dashboard.calendar-page.tsx:19-21,78`. OAuth callback `src/routes/api/public/oauth.google.callback.ts` (state-checked, audit §18). Tables: `staff_calendar_connections` (`20260621201632:2`), `external_calendar_feeds` (`20260625150608:7`), `staff_calendar_busy_blocks` (`20261125040000:149`). Busy-block import feeds availability authority; `pushBookingToCalendar` (calendar.functions.ts, after :559) best-effort pushes bookings out.
2. **Intended use/user.** Owner connects staff Google calendars / iCal feeds so external busy time blocks booking slots — directly supports filled-calendar promise (capacity truth). Evidence: busy-block horizon comment `:10`, provider-busy replacement path.
3. **History.** 2026-06-21 (`cb718ed5`) → Phase 01 candidate 2026-12-15 (`12a7f5e2`). Actively maintained into MVP; manual sync only — "no scheduled re-sync… until an owner-approved timer/worker exists" (`:465-471`, written for Microsoft, same model).
4. **Exposure.** (a) Clickable today: Calendar (rail) → integrations tab. Working UI. (b) Auth + active session; owner-scoped company resolution; tokens in `staff_calendar_connections` read via service role in sync paths. Audit: "Google sync live-proof unknown from code" (§7). Risk LOW-MEDIUM (OAuth token custody; no scheduled refresh means stale busy blocks silently).
5. **Completeness.** Backend ~85% (connect/disconnect/manual sync/feeds; missing scheduled re-sync, token-refresh failure surfacing to owner, two-way update/delete propagation proof). Frontend ~75%. Remaining incl. foundation: sync-state honesty in UI (last sync, error, stale warning) per operational-states rule.
6. **Roadmap.** MVP-adjacent/Core — availability truth strengthens Book step. No definition contradiction.
7. **Duplicates.** Token split noted audit §17.5 (calendar-sync tokens in connections table vs secrets stores). `disconnectStaffCalendar` also exists in `integrations.functions.ts:171` (wired in integrations status page) vs `disconnectGoogleCalendar:99` — two disconnect paths; canonical should be calendar.functions.
8. **Recommendation:** finish next (scheduled re-sync + stale-state UI) after MVP loop proof; keep exposed.

## 4. Calendar sync — Microsoft

**Classification:** built-backend-awaiting-frontend.

1. **Built.** `syncMicrosoftCalendarNow` (`calendar.functions.ts:473`, zero callers), `microsoftEventToBusyBlock:435` (unit-testable mapping), `calendar-msft.server.ts` (`msftRefresh`, `msftListEvents`, Graph `Prefer: outlook.timezone="UTC"`), OAuth callback `src/routes/api/public/oauth.microsoft.callback.ts`. Same tables as Google (`provider='microsoft'` rows). No connect-start fn and no UI button: integrations panel has no Microsoft references at all (grep: only calendar.functions.ts).
2. **Intended use/user.** Owner syncs staff Outlook calendars into busy blocks — parity with Google (comment `:465` "Microsoft equivalent of syncGoogleCalendarNow (G4)").
3. **History.** G4 work inside calendar.functions; file last feature-touched 2026-12-15 Phase 01. Connect UX never built.
4. **Exposure.** (a) Unreachable for users; yet integrations catalogue claims "Microsoft Outlook — Two-way sync + Teams meeting links — live" (`dashboard.integrations.tsx:35-41`) and "Microsoft Teams … live" (`:64-70`). Fabricated claim. **Fix in flight (parallel round — fabricated surfaces).** (b) Fn itself auth + owner-scoped, service-role token read; risk LOW as code, MEDIUM as claim.
5. **Completeness.** Backend ~80% (refresh/list/map/replace; missing connect-start, disconnect parity, scheduled sync). Frontend ~10% (callback route only).
6. **Roadmap.** Core, alongside Google finish. No definition contradiction.
7. **Duplicates.** Shares busy-block pipeline with Google (good layering, canonical). Catalogue card duplicates claim without capability.
8. **Recommendation:** keep staged; either wire connect+sync button into existing integrations tab (small) or keep claim removed until wired. Owner decision on Outlook demand vs Google-only beta.

## 5. SSO (SAML config)

**Classification:** exposed-but-unfinished; UI currently unreachable.

1. **Built.** `src/lib/sso-scim.functions.ts` (121L): `getSsoConfig:49`, `setSsoConfig:71`, `generateScimToken:95` writing `platform_settings` keys (`SAML_METADATA_URL`, `SAML_DOMAINS`, `SAML_ENTITY_ID`, `SAML_ACS_URL` — two explicitly "informational, set in Cloud", `:14-33`). Table `sso_configs` exists (`20260818000011_phase27_auth_depth.sql:87`) but the fns don't use it. UI: `src/routes/_authenticated/admin.sso.tsx` (164L) — **unreachable**: `/admin/*` parent redirects to `/root?tab=infrastructure` (`admin.tsx:38-63`), and `/root` has no SSO module. No SAML login flow in app code; GoTrue/Cloud-side config is the presumed other half (unproven, audit §7 "live IdP unproven").
2. **Intended use/user.** Platform operator configures enterprise SAML; marketing promises it shipped: `src/lib/marketing-content.ts:1543,1561,1584,1613` ("SAML 2.0 SSO with all major IdPs…"). Intended buyer: enterprise procurement.
3. **History.** 2026-06-26 (`c747a1cc`); Dec touches lint/session only. Phase 27 auth-depth migration Aug. Stopped before IdP proof.
4. **Exposure.** (a) No user can click into it; direct URL redirects away. Public marketing presents as live — fabricated-surface overlap, **fix in flight (parallel round)** for claims. (b) **Security: fns assert super_admin via `has_role` RPC only (`sso-scim.functions.ts:7-15`) — no AAL2, no control-plane allowlist** — weaker than `/root` boundary (session+AAL2+role+allowlist, audit §18). A super-admin session without step-up can rewrite SAML/SCIM settings via direct server-fn call. Risk MEDIUM.
5. **Completeness.** Backend ~40% (settings storage; no metadata fetch/validation, no domain routing, no login path proof). Frontend ~60% built, 0% reachable.
6. **Roadmap.** Later/ecosystem (enterprise). Contradiction: marketing claims vs 2026-11-21 definition honesty rule (unavailable capabilities must not masquerade as working).
7. **Duplicates.** `sso_configs` table vs `platform_settings` keys — two stores, fns use the latter; canonical undecided. Settings/secrets ≥3 stores cluster (audit §17.5).
8. **Recommendation:** gate harder now (AAL2 + allowlist parity with control plane, or retire fns until enterprise stage); keep staged; owner decision: enterprise identity timing.

## 6. SCIM provisioning

**Classification:** staged, but endpoint is live-shaped.

1. **Built.** `src/routes/api/public/scim.v2.$.ts` — SCIM 2.0 Users endpoint for Okta/Azure AD/OneLogin (`:5`), bearer compared to `platform_settings.SCIM_BEARER_TOKEN` (`:42`), tenant binding via `SCIM_DEFAULT_COMPANY_ID` + role/custom-role defaults in `src/lib/scim-admin.server.ts` (`:37-114`, hardened 2026-11-27 `8fb3a875`: single-tenant binding, membership checks). Token generation UI in unreachable `admin.sso.tsx` via `generateScimToken`.
2. **Intended use/user.** Enterprise IdP auto-provisions/deprovisions users into one bound tenant (evidence: scim-admin comments `:41-46`; marketing `marketing-content.ts:1590,1718`).
3. **History.** 2026-06-26 with SSO; hardening 2026-11-27; lint Dec. No beta IdP.
4. **Exposure.** (a) No UI path; endpoint reachable by anyone holding the token. (b) Audit §18.7: **MEDIUM if token set (unknown)** — full Users CRUD via service role behind one static bearer, fail-closed when unset. This catalogue did not check whether a token is set in production (read-only repo scope). Risk MEDIUM conditional, LOW if unset.
5. **Completeness.** Backend ~75% (Users CRUD, tenant binding; Groups/attribute mapping claimed in marketing, not evidenced in route). Frontend ~30% unreachable.
6. **Roadmap.** Later/ecosystem with SSO. Same marketing-claim contradiction as §5.
7. **Duplicates.** Provisioning overlaps invitations/team fns; canonical for enterprise = SCIM, for beta = invitations. `SCIM_DEFAULT_CUSTOM_ROLE_ID` ties into §1 custom roles (another consumer of the editor-less backend).
8. **Recommendation:** gate harder now — confirm token unset in prod or rotate/bind; keep staged. Owner decision with SSO.

## 7. Experiments

**Classification:** partially exposed (admin UI built, unreachable; assignment never wired).

1. **Built.** `src/lib/experiments-config.functions.ts` (104L): `listExperiments:38`, `upsertExperiment:50`, `deleteExperiment:76` (all AAL2), `getActiveExperiment:93` — **public, no auth middleware, zero callers**. `src/lib/experiments.functions.ts` (85L): `getExperimentMetrics:35`, `exportExperimentCsv:47` (AAL2). Table `experiments` (`20260627121537:2`). UIs: `admin.experiments.tsx` (267L), `admin.experiments-config.tsx` (373L) — both unreachable via `/admin` redirect to `/root?tab=infrastructure`; no experiments module in `/root`.
2. **Intended use/user.** Platform operator runs landing/product experiments; `getActiveExperiment` comment: "used by landing page" (`experiments-config.functions.ts:92`) — but no landing caller exists, so experiments are never assigned in product UI (register 03).
3. **History.** 2026-06-27 (`0cc77b80`/`af92e753`); AAL2 added Dec (9a16f9ec, d28459e3 control-plane wave 2). Stopped before assignment wiring.
4. **Exposure.** (a) Unreachable UI. (b) `getActiveExperiment` anon-callable by design, returns enabled experiment variants by key; `experiments` also anon-readable in chain (audit §18.6). Risk LOW (variant disclosure; no PII). Admin fns AAL2 — but note they lack control-plane allowlist, same class as §5, mitigated by AAL2.
5. **Completeness.** Backend ~70% (CRUD+metrics+CSV; no assignment/exposure logging consumer). Frontend ~60% built, 0% reachable; 0% assignment surface.
6. **Roadmap.** Later (growth tooling). No definition contradiction; simply not booking-loop.
7. **Duplicates.** experiments-config vs experiments split (register 03 duplicate list) — config CRUD vs metrics; feature flags (§8) are the other gating answer. Canonical gating undecided (4 answers, audit §17.5).
8. **Recommendation:** keep staged; owner decision: experiments vs feature flags as the one gating system before either gets UI.

## 8. Feature flags

**Classification:** built-backend-awaiting-frontend — table only, no code.

1. **Built.** Table `feature_flags` (replay-block creation `20260728092319:692`; original creating migration absent from chain — `20261218160000:227` notes "feature_flags exists in production; its creating migration does not [in chain]"). Grants: anon SELECT + public-read policy (`:703,709-710`), authenticated CRUD narrowed Dec 18 to owner-manage (`20261218160000:231-242`). **Zero references in `src/`** outside generated types — no server fn, no hook, no UI.
2. **Intended use/user.** Per-company feature gating (company_id-scoped, owner-managed after hardening). Intent evidence is schema only — unknown intent beyond that.
3. **History.** Pre-July table; only Dec 18 hardening touched it. Never wired.
4. **Exposure.** (a) Unreachable. (b) Anon can read all companies' flag rows (chain); authenticated owner can write own. Cross-tenant read of flag configuration. Risk LOW-MEDIUM (config disclosure, no PII; write side fixed Dec 18 — that fix is already in `49b28dd0`, not parallel round).
5. **Completeness.** Backend ~30% (table+RLS). Frontend 0%. Remaining: everything — evaluation fn, caching, admin UI, or retirement.
6. **Roadmap.** Later; gating is infrastructure for staged rollout (CMS/agent stages will want it).
7. **Duplicates.** One of 4 feature-gating answers (audit §17.5): feature_flags, experiments, plan entitlements (`plans.custom_roles_enabled` etc.), staged-links hardcoding. Canonical today = plan entitlements + code.
8. **Recommendation:** owner decision with §7; gate harder now is cheap (revoke anon SELECT) but that's a fix-round item — flag overlap **fix in flight (parallel round — security)** if anon-read revokes are in scope there.

## 9. Backup / restore triggers

**Classification:** superseded-duplicate — deliberately retired, fail-closed.

1. **Built.** `src/lib/backup.functions.ts` (33L): `listBackupRuns:7`, `getBackupHealth:14`, `runBackupNow:21`, `restoreFromLatestBackup:28` — every handler asserts super-admin (AAL2 middleware) then returns `retiredDisasterRecoveryOperation()` (410-style). Zero importers. Tables `backup_runs` (`20260625145814:2`), `backup_health_config` (`20260818000004:65`). Real backup/DR reads live in control-operations + time-machine (§10); real backups are host-side (verified in release records, not app-triggered).
2. **Intended use/user.** Originally super-admin in-app backup/restore; superseded by host-run scripts + read-only evidence console (Phase 17.2 design, §10 header).
3. **History.** 2026-06-25 (`79ae5eac`); retired in control-plane wave 2, 2026-12-18 (`d28459e3`).
4. **Exposure.** (a) Unreachable, no UI. (b) AAL2 + super-admin + retired stub: risk NEGLIGIBLE. This is the good pattern (audit §18 "410 stubs good pattern").
5. **Completeness.** Retired by design; backend/frontend % n/a. Remaining: eventual deletion once stale-caller window passes.
6. **Roadmap.** Internal ops, done. No contradiction.
7. **Duplicates.** Superseded by `/root` Backups & DR tab + time-machine reads. Canonical = host scripts + `/root`.
8. **Recommendation:** keep staged as retired stub; delete in a later cleanup. No owner decision needed.

## 10. Time-machine / DR evidence console

**Classification:** partially exposed (read-only evidence in `/root`).

1. **Built.** `src/lib/time-machine.functions.ts` (294L): `listTimeMachineSnapshots:131` + `getVaultPreservationMetrics:210` wired to `src/components/admin/backups-panel.tsx` (`/root` Backups & DR tab); `triggerTimeMachineSnapshot:184` + `runRestoreDryRunDrill:197` retired 410 stubs, zero callers. Reads snapshot archives from `BACKUP_TARGET_DIR`/`/tmp/que_backups` and drill-evidence JSON from `docs/evidence/dr-rehearsals`; vault metrics count `conversation_sessions/messages`, `visitor_personas` with honest `deriveVaultHealthStatus` (absence of evidence = DEGRADED, `:84-95`).
2. **Intended use/user.** Super-admin operator verifying DR evidence. Header (`:1-16`) is explicit: execution runs outside app boundary via `scripts/ops/`; previous in-app execution fabricated snapshots/drill success and was retired 2026-11-18.
3. **History.** Phase 17 console 2026-09-10 (`2148e7d9`); honest-DR rewrite 2026-11-18 (`9ba1ee54`); AAL2 Dec.
4. **Exposure.** (a) `/root` tab, super-admin+AAL2+allowlist. (b) Risk LOW; residual: snapshot filename/filepath disclosure to super-admin only; presence of archive explicitly not a restore guarantee (comment `:126-129`) — UI must keep that honesty.
5. **Completeness.** Backend ~70% read-only (by design); frontend ~60%. Remaining: drill-evidence freshness surfacing, backup-health config read model.
6. **Roadmap.** Internal ops. Aligns with definition honesty rule (real states, no fake success) — model example.
7. **Duplicates.** Overlaps §9 (retired) and control-operations backup reads; canonical evidence surface = this + `/root` backups panel. `admin.dr.functions.ts:getLastRestore:19` is another orphan stub in same family.
8. **Recommendation:** keep staged/exposed as-is; finish evidence-freshness display when `/root` gets its next pass.

## 11. Company secrets writers

**Classification:** superseded-duplicate family with one live orphan writer.

1. **Built.** Three writer surfaces: (a) `saveCompanySecrets` (`src/lib/integrations.functions.ts:146`) — **live, zero callers**, upserts Stripe keys into `company_secrets` (`:162-163`), tenant-admin checked (`getAdminCompanyId`), audited (`integration.credentials.updated`); reader `getIntegrationStatus:85` masks to last-4, wired in `dashboard.integrations.status.tsx`. (b) `getMyCompanySecrets:390` + `updateMyCompanySecrets:399` (`companies.functions.ts`) — both **410 retired** ("Legacy communication credential … disabled"). (c) `company_notification_provider_secrets` (`20261212090000:25`) — encrypted Meta/Telegram/Discord credentials, read server-side by channel status (`communication-channels.functions.ts:166-178`); no writer UI found. Table `company_secrets` (`20260625140135:3`), RLS narrowed member→owner-only 2026-12-04 (`20261204130000:21-36`); legacy comm-credential writes blocked by trigger (`20260827140000:344-346`).
2. **Intended use/user.** Owner stores per-tenant provider credentials (Stripe, Twilio, WhatsApp…). Evidence: migration header "Move sensitive credentials out of companies (publicly readable)" (`20260625140135:2`).
3. **History.** June 2026 table; Aug encrypted columns (phase 25); Dec owner-only RLS + provider-secrets split + legacy writers retired. Payments deferral froze the Stripe writer's UI.
4. **Exposure.** (a) No UI writes secrets today; status page shows masked presence. (b) `saveCompanySecrets` is callable by any tenant admin via direct server-fn invocation despite no UI — writes real Stripe secret keys into DB while payments are parked/fail-closed elsewhere. Cross-tenant: no (admin-company resolution). Risk MEDIUM (credential custody without product need; plaintext columns vs encrypted provider-secrets table). `communication-channels.functions.ts:12` comment still says "members may read it under RLS" — stale after Dec 4 owner-only narrowing.
5. **Completeness.** Backend ~70%; frontend ~20% (status read only). Remaining: one canonical encrypted store + writer UI tied to payments/channel enablement.
6. **Roadmap.** Later (payments/channels stage). Contradiction risk only if UI implies Stripe is live (integrations catalogue does — §19, fix in flight).
7. **Duplicates.** ≥3 secrets stores (audit §17.5): `company_secrets`, `company_notification_provider_secrets`, `platform_settings`. Canonical direction evidenced: encrypted provider-secrets for comms; `company_secrets` legacy/payment. SMTP config three places is the platform-level twin (audit §17).
8. **Recommendation:** gate harder now (retire/410 `saveCompanySecrets` until payments un-park, matching its siblings) — candidate for parallel security round, flag overlap **fix in flight (parallel round — security)** if in scope; owner decision on canonical store.

## 12. Session-customer RPC family

**Classification:** built-backend-awaiting-frontend.

1. **Built.** Four SECURITY DEFINER RPCs: `confirm_booking_for_session_customer`, `cancel_booking_for_session_customer`, `reschedule_booking_for_session_customer`, `reschedule_offered_slots_for_session_customer` (`20261203210000_customer_session_booking_actions.sql:64,155,243,417`), ownership-locked next day (`20261204170000_lock_session_booking_ownership.sql:15,103,189`). Grants: REVOKE from PUBLIC/anon, GRANT authenticated + service_role (`20261203210000:494-501`). **Zero callers in `src/`** — customer account UI uses `customer.functions.ts` (`listMyCustomerBookings:269`, `changeCustomerBooking:322`, bind/unbind `:362/:513`) instead.
2. **Intended use/user.** Signed-in customer confirms/cancels/reschedules own bookings directly via RPC (session identity, not token link) — the customer-experience leg of the lifecycle.
3. **History.** Built 2026-12-03, hardened 2026-12-04 — recent, deliberate, then not wired (customer fns won).
4. **Exposure.** (a) No UI. (b) Any authenticated user can EXECUTE; body checks session-customer ownership (post-lock migration). Cross-tenant/other-customer action blocked by ownership lock as chained. Risk LOW-MEDIUM (direct PostgREST surface duplicating server-fn path; final catalog state unverified from chain alone, audit §7).
5. **Completeness.** Backend ~85%; frontend 0% for RPC path (customer UI exists on other path). Remaining: wire-or-retire decision, parity tests vs `changeCustomerBooking`.
6. **Roadmap.** MVP customer experience if wired; otherwise later cleanup. Supports lifecycle directly — no contradiction.
7. **Duplicates.** Duplicate of `customer.functions.ts` actions + token-manage RPCs: three customer-action paths, one should be canonical (server fns today).
8. **Recommendation:** owner decision wire-or-retire; keep staged meanwhile (grants are sane). If retired, revoke authenticated EXECUTE.

## 13. Entity search

**Classification:** unknown intent / not built (nav search only).

1. **Built.** Command palette searches navigation entries only: `src/components/workspace-command-palette.tsx` + `filterPaletteEntries` (`src/lib/workspace-command-palette.ts:27`), entries = rail + staged links (`team-shell.tsx:661`). No booking/customer/service search anywhere. Only entity-ish search is platform `searchActivity` (`control-activity.functions.ts:282`) wired in `/root` activity panel — audit-log search for super-admin, not workspace entity search. Docs palette (`docs-command-palette.tsx`) searches docs content.
2. **Intended use/user.** Unknown — no commit/doc evidence of entity-search intent; palette was built as nav (2026-11-22 `187273b1` "restrain workspace rail… add staged section + command palette").
3. **History.** Palette Nov 22 → Stitch shell Dec 13 (`db0b537a`). Entity search never started.
4. **Exposure.** (a) Palette clickable in shell; user typing a customer name gets nav matches or empty state — expectation gap, not fabrication. (b) Risk NEGLIGIBLE (no data surface).
5. **Completeness.** Backend ~20% (activity search only), frontend ~40% (palette shell reusable). Remaining: scoped search fn (bookings/customers/services, role-filtered), result routing, foundation UX.
6. **Roadmap.** Core (daily ops speed). No contradiction.
7. **Duplicates.** None; three palettes (workspace/docs) share pattern not code.
8. **Recommendation:** finish next in Core if owner wants it; keep staged. Owner decision: search scope (customers+bookings first).

## 14. Legacy `/admin/*` vs `/root` control plane

**Classification:** superseded-duplicate (legacy) / partially exposed→working (`/root`).

1. **Built.** `/root`: `src/routes/_authenticated/root.tsx` (300L), 15 tabs (`src/components/admin/root-nav.ts:36-52`, groups Control/Commercial/Governance/Operations), 21 panels (`src/components/admin/*-panel.tsx`), 11 `control-*.functions.ts` files (~59 server fns), migrations `2026121901-08` (ledger 206→214), boundary session+AAL2+super_admin+2-entry email allowlist fail-closed (audit §18). Legacy: 17 `admin.*.tsx` child routes + 10 `admin.*.functions.ts` files (~40 fns: tenants/plans, moderation, partner, erasure, security, domain-health, embed, api-keys, dr…). Parent `admin.tsx` beforeLoad redirects every authenticated `/admin/<child>` to mapped `/root` tab (`admin.tsx:38-63`); child files "render nothing (no Outlet)" (`:31-35`); `admin.webhooks.tsx` is `component: () => null` placeholder; sole working legacy route `/admin/permissions` (§1).
2. **Intended use/user.** Platform operator (super-admin). `/root` built 2026-12-18 owner assignment (14→15 modules, truthful states); legacy admin was the June-era operator console.
3. **History.** Legacy June 2026; `/root` waves Dec 18 (`b6ae9c2b` wave 4 nav, `d28459e3` wave 2 boundary). Legacy fns still partially reused by `/root` panels (`admin.functions.ts` wired into promotions/security/subscriptions/tenants/users panels per register 03) — not cleanly separable yet.
4. **Exposure.** (a) `/root` direct-URL (no workspace nav entry; owner account got 403 allowlist — by design). Legacy pages unreachable; their backing fns remain callable by super-admin+AAL2 directly. Orphaned legacy fns: `admin.api-keys` (4, mutations default GET — register 03), `admin.embed` (4), `admin.dr:getLastRestore`. (b) Risk LOW-MEDIUM: AAL2-gated, but two admin authorities = boundary drift (SSO/experiments fns in §5/§7 are legacy-family and weaker). Allowlist is app-layer only; direct PostgREST by super_admin+AAL2 bypasses it (documented, audit §18).
5. **Completeness.** `/root` backend ~90%, frontend ~90% (finance/MRR honest "Not connected"). Legacy deletion ~30% (redirects done, files/fns remain).
6. **Roadmap.** Internal; deletion is MVP-adjacent attack-surface reduction (audit §17.3). No product-definition contradiction.
7. **Duplicates.** This is the duplication: tenants/plans/users/security exist in both. Canonical = `/root` + `control-*`; exception permissions matrix until it moves.
8. **Recommendation:** finish next (delete legacy except permissions + fns `/root` still imports, migrate those imports); gate harder now for weaker legacy fns (§5). Owner decision: permissions matrix home.

## 15. Notifications tables ×6+

**Classification:** superseded-duplicate family around a canonical pair.

1. **Built.** Tables: `notification_templates` + `notification_log` (`20260621195301:20,51`), `notifications` (`20260728092319:562`, in-app inbox, empty per `team-shell.tsx:603-604` comment), `reminders` (`20260816100000:65` — real pipeline), `booking_communication_intents` + `booking_communication_intent_events` (`20260827140000:26,96` — governed ledger), `company_notification_provider_secrets` (§11). Legacy fns `src/lib/notifications.functions.ts` (60L): `listMyTemplates:47` returns `[]`, `upsertMyTemplate:51` throws, `listMyNotificationLog:58` returns `[]`, `dispatchBookingNotification:35` returns `delivery_disabled` — deliberately inert retirement boundary (header `:8-16`). UI: `dashboard.notifications.tsx` (27L retired shell, honest disabled copy `:17-19`); bell in shell has no source.
2. **Intended use/user.** Originally owner templates/logs/inbox; now governed intents = lifecycle facts, reminders = dispatch pipeline. Evidence: Phase 7 retirement header; audit §17.5 "three answers to 'was customer told?'".
3. **History.** June templates/log → Aug reminders + governed intents → Dec router/adapters (§16). Legacy delivery retired, not abandoned silently.
4. **Exposure.** (a) Notifications route direct-URL only, honest shell; integrations catalogue links Resend/SMTP cards to it claiming "live". (b) Legacy fns auth-gated inert; templates table grant-without-policy in chain (audit §18.6, net anon none). Risk LOW.
5. **Completeness.** Canonical pair backend ~80%; legacy tables ~0% intended future. Frontend ~50% (communications console §16; no inbox/templates UI by design).
6. **Roadmap.** MVP loop depends on reminders/intents (confirm/remind); templates/inbox later. Definition: queued ≠ delivered — current vocabulary honours it.
7. **Duplicates.** Canonical: `booking_communication_intents` (fact) + `reminders` (pipeline). Superseded: templates (0 reads, hardcoded instead), log, notifications inbox. 
8. **Recommendation:** keep staged; owner decision to drop/archive superseded tables in a later migration; fix catalogue links (**fix in flight**).

## 16. Communications channels staged (SMS/WhatsApp/Telegram/Discord off beta v1)

**Classification:** staged — correctly off for beta v1, honest shell, stale copy.

1. **Built.** Adapters: `src/lib/notification-adapters.server.ts` — SMTP `:53`, Twilio SMS `:69`, Meta WhatsApp `:89`, Telegram `:119`, Discord `:134`, registry `:150`, `dispatchNotification:196`, `sendBusinessAlert:233`; router `notification-router.ts` (channels `:49`, provider enable keys `:58`, suppressed-by-default reports `:145-157`); reminder orchestration `reminder-orchestration.ts` (waves, idempotency, dispatch `:788`); status fn `getCommunicationChannelStatus` (`communication-channels.functions.ts:109`, presence-only booleans, manager-checked) + `listGovernedCommunicationIntents` (`governed-communication-intents.functions.ts:68`), both wired to `dashboard.communications.tsx` (425L, palette/staged link). Email via owner SMTP is live in prod (release record); SMS/WhatsApp/Telegram/Discord OFF beta v1 (owner 2026-12-17, issues #73/#77; beta v2 = alert channels + basic agent).
2. **Intended use/user.** Owner sees channel state + lifecycle intents; customers receive confirm/remind (SMS-first per definition); business gets Telegram/Discord alerts in beta v2.
3. **History.** Staged shells 2026-11-22 (`63287b2a`); router/adapters 2026-12-12 (`df577759` "off by default, SMTP-only, Meta WhatsApp + Telegram/Discord alerts").
4. **Exposure.** (a) Palette → Communications: honest "Channels — staged, not live" (`dashboard.communications.tsx:233`), "no delivered state anywhere" (`:312`). But copy is stale: "Meta WhatsApp adapter is not built… existing code is rejected UltraMsg" (`:270-271`) contradicts Dec 12 Meta adapter; email line says sender not configured / recovery cannot send (`:304`) contradicting live SMTP. Audit §7 flags stale copy. (b) Channels outbound-only suppressed, no inbound webhooks (audit §18); status fn presence-only, no credential leak. Risk LOW; expectation risk MEDIUM from stale copy.
5. **Completeness.** Backend ~75% (adapters+router+suppression; missing enablement flow, per-channel credential UI, delivery webhooks/receipts, two-step SMS confirmation loop proof). Frontend ~70% status console, 0% configuration.
6. **Roadmap.** Beta v2 / Core — this IS the MVP loop's confirm/remind leg long-term (SMS-first), staged behind beta v1 core booking per owner sequence. No contradiction; copy staleness contradicts honesty rule in reverse (under-claiming email, mis-describing WhatsApp).
7. **Duplicates.** UltraMsg legacy path vs Meta adapter (canonical = Meta, owner 2026-11-20, cited in UI copy); `sms-gateway.ts` vs Twilio adapter; governed intents vs legacy dispatch (§15).
8. **Recommendation:** keep staged off; finish next = copy truth pass (small, possibly **fix in flight — fabricated surfaces** overlap) then beta v2 enablement. Owner decision: channel enable order.

## 17. Voice / QBX telephony tables

**Classification:** staged (QBX ecosystem, not QUE MVP).

1. **Built.** Tables: `phone_numbers` + `voice_call_schedules` (`20260816100000_phase15_reminders_productivity.sql:10,136`), `callback_requests` (`20260910000000:126`, used by AI action-tools `src/lib/ai/action-tools.server.ts:257`). Code: `src/lib/phone-registry.ts` (upsert/list/consent `:121,159,183`; header `:21-22` "qbx.qubickle.com consumes phone_numbers and voice_call_schedules… only contract"), `src/lib/telephony-provider.ts` (provider registry `:213-226`, call statuses/intents `:62,71`, contract 1.0.0), reminder-orchestration reads `phone_numbers` (`:401`). No voice UI, no server fns for calls.
2. **Intended use/user.** QBX telephony consumes QUE phone registry + voice reminder schedules; QUE may consume QBX calling later. Boundary per definition: separate product, separate billing, never merged.
3. **History.** Phase 15 telephony readiness 2026-08-15 (`722ea13c`); sequencing decision 2026-11-17 QBX later, QUE only (QBX SMS adapter/call handling/number billing deferred).
4. **Exposure.** (a) Unreachable, no UI/nav. (b) No user-facing surface; registry code server-side. Risk LOW. Host-level QBX listeners exist (audit §18.1, named not audited) — outside repo scope.
5. **Completeness.** Backend ~55% (registry+schedule schema+provider abstraction; no provider implementation wired, no call execution in QUE). Frontend 0%.
6. **Roadmap.** Ecosystem expansion after CMS/agent stages; explicitly not MVP. No contradiction if boundary held; contradiction only if QUE UI starts selling telephony.
7. **Duplicates.** Phone numbers also on bookings/customers/staff (registry is the governed copy — canonical for telephony); callback_requests overlaps support queues (audit §17.5 support ×3).
8. **Recommendation:** keep staged; owner decision only when QBX stage opens. No gating needed.

## 18. Customers read-only gap

**Classification:** exposed-but-unfinished (in nav, core-adjacent).

1. **Built.** Single backend fn `listWorkspaceCustomers` (`src/lib/customers.functions.ts:205`, 335L) aggregating bookings (grouped by email else name, cap 5000 rows `:74`), wired to owner `dashboard.customers.tsx` (482L), `staff_.customers.tsx`, manager customers route. **No create/edit/delete fn exists.** UI is honest: disabled "Add customer" with explanation "customers appear after their first booking" (`dashboard.customers.tsx:147-172`), empty state builds from real bookings (`:214-215`), spend column deliberately omitted (`:288-292`).
2. **Intended use/user.** Owner/manager/staff directory with visit history (D7 role-scoped; staff assignment-scoped Dec 8 `2eaf9e5f`). Evidence: module ported 2026-11-24 (`62d4a627`) from Step 4 design (`d15cf501`).
3. **History.** Nov 22-24 build; Dec 8 staff scoping. Create/edit never built — booking-derived model was the design.
4. **Exposure.** (a) In rail for owner/staff/manager — fully clickable, working read-only. (b) Auth + active session; D7 scoping (staff see assigned customers); PII exposure is the feature, scoped. Risk LOW-MEDIUM (grouping by name merges distinct people — UI discloses `:365`).
5. **Completeness.** Backend ~60% (read model only; no customer entity table write path, no merge/dedupe, no notes/tags, no export). Frontend ~75%. Remaining incl. foundation: decide customer entity vs booking-derived projection before building CRUD on sand.
6. **Roadmap.** MVP? (audit §7) — directory is MVP, CRUD is Core. Definition: customer + history is part of appointment object; manual customer creation supports phone/walk-in booking (acquiring customers) — arguably Core, not contradiction.
7. **Duplicates.** Booking-derived customers vs customer accounts (`customer.functions.ts` bind/unbind) vs `profiles` — three customer notions; canonical entity undecided.
8. **Recommendation:** owner decision (entity model first), then finish next in Core. Keep exposed read-only meanwhile — honesty is correct.

## 19. Integrations catalogue (adjacent exposure surface)

**Classification:** exposed-but-unfinished, fabricated claims. **Fix in flight (parallel round — fabricated surfaces).**

1. **Built.** `dashboard.integrations.tsx` (285L) hardcodes 25 integrations with `status:"live"` (`:24-187`): Stripe/PayPal/Stripe Connect, HubSpot/Salesforce/Pipedrive (byo-keys), Resend/SMTP/Twilio, Microsoft/Teams, etc. Real backing: `dashboard.integrations.status.tsx` (wired `getIntegrationStatus`, `disconnectStaffCalendar`) and calendar/meetings routes for a few cards. Most cards link to parked/unfinished pages or nowhere.
2. **Intended use/user.** Owner discovery hub for integrations — built ahead of the integrations themselves.
3. **History.** June-era catalogue; status page added later; catalogue never reconciled.
4. **Exposure.** (a) Direct URL only (not rail/palette), but any owner with URL sees 25 "live" claims including payments that are fail-closed parked. (b) Risk MEDIUM expectation/trust; no data risk.
5. **Completeness.** Backend ~20% of claimed; frontend ~80% as catalogue.
6. **Roadmap.** Later; direct contradiction with definition rule "unavailable capabilities must not masquerade as working features."
7. **Duplicates.** Duplicates communications status (§16), calendar integrations (§3), payments parked page — three integration truths; canonical = status page + channel status.
8. **Recommendation:** gate harder now / truth pass — already **fix in flight**; catalogue records pre-fix state only.

---

## Appendix — orphaned server functions & components in this cluster (for reconciliation)

Orphan = no route/component/hook caller in `src/` at `49b28dd0` (word-match, verified this catalogue; lib/test callers noted). "Unreachable-wired" = caller exists but route redirects away (§14) — counted separately so appendix totals reconcile with audit's 103/518.

### Orphaned server functions (no frontend caller)

| Function | Location | Feature |
|---|---|---|
| `listCustomRoles` | permissions.functions.ts:225 | §1 custom roles |
| `createCustomRole` | permissions.functions.ts:244 | §1 |
| `setCustomRolePermission` | permissions.functions.ts:263 | §1 |
| `deleteCustomRole` | permissions.functions.ts:292 | §1 |
| `assignCustomRole` | permissions.functions.ts:302 | §1 |
| `syncMicrosoftCalendarNow` | calendar.functions.ts:473 | §4 Microsoft sync |
| `getActiveExperiment` | experiments-config.functions.ts:93 | §7 experiments (public) |
| `listBackupRuns` | backup.functions.ts:7 | §9 retired stub |
| `getBackupHealth` | backup.functions.ts:14 | §9 retired stub |
| `runBackupNow` | backup.functions.ts:21 | §9 retired stub |
| `restoreFromLatestBackup` | backup.functions.ts:28 | §9 retired stub |
| `triggerTimeMachineSnapshot` | time-machine.functions.ts:184 | §10 retired stub |
| `runRestoreDryRunDrill` | time-machine.functions.ts:197 | §10 retired stub |
| `getLastRestore` | admin.dr.functions.ts:19 | §10/§14 legacy DR stub |
| `saveCompanySecrets` | integrations.functions.ts:146 | §11 live Stripe-secret writer |
| `testIntegrationWebhook` | integrations.functions.ts:279 | §19 integrations |
| `triggerIntegrationSync` | integrations.functions.ts:289 | §19 integrations |
| `getMyCompanySecrets` | companies.functions.ts:390 | §11 retired 410 (verify caller count in reconciliation; no UI writer found) |
| `updateMyCompanySecrets` | companies.functions.ts:399 | §11 retired 410 |
| `listMyTemplates` | notifications.functions.ts:47 | §15 inert legacy |
| `upsertMyTemplate` | notifications.functions.ts:51 | §15 inert legacy |
| `listMyNotificationLog` | notifications.functions.ts:58 | §15 inert legacy |
| `createKey` / `revokeKey` / `listKeys` / `getUsage` | admin.api-keys.functions.ts:17,29,38,47 | §14 legacy admin (GET mutations) |
| `listEmbedAllowlist` / `addEmbedOrigin` / `removeEmbedOrigin` / `getEmbedAnalytics` | admin.embed.functions.ts:20,25,30,35 | §14 legacy admin (embed cluster proper is another catalogue) |

Session-customer RPCs (§12) are orphaned at SQL level, not server fns: `confirm/cancel/reschedule/reschedule_offered_slots_for_session_customer` — no `src/` caller.

### Unreachable-wired (caller exists, `/admin` redirect makes UI unreachable)

`getSsoConfig`, `setSsoConfig`, `generateScimToken` (admin.sso.tsx, §5/§6); `listExperiments`, `upsertExperiment`, `deleteExperiment` (admin.experiments-config.tsx, §7); `getExperimentMetrics`, `exportExperimentCsv` (admin.experiments.tsx, §7); legacy admin fns wired only into redirecting child pages: `admin.erasure` (4), `admin.moderation` (5), `admin.partner` (7), `admin.security`/`security-ops`/`domain-health` — exact per-fn split belongs to §14 deletion pass; several `admin.functions.ts` fns are genuinely wired via `/root` panels and are **not** orphans.

### Orphaned / unreachable components & routes in cluster

| Item | State | Feature |
|---|---|---|
| `admin.sso.tsx`, `admin.experiments.tsx`, `admin.experiments-config.tsx` | built, unreachable (redirect) | §5–§7 |
| 14 other `admin.*.tsx` child routes (db-health, dr, embed, erasure, hardening-gate, integrations, moderation, partner-ecosystem, retention, security, security-overview, system, webhooks-null) | built/placeholder, unreachable | §14 |
| `dashboard.meetings.tsx`, `dashboard.notifications.tsx`, `dashboard.integrations.tsx`, `dashboard.integrations.status.tsx` | wired, direct-URL only (no nav/palette) | §2, §15, §19 |
| Custom-role editor component | does not exist | §1 |
| Feature-flag UI / hook | does not exist | §8 |
| Voice/QBX UI | does not exist | §17 |
| Entity-search results component | does not exist (palette = nav) | §13 |

### Audit-claim verification notes

- Audit §7 "custom roles (5) orphan", "Microsoft calendar sync no caller", "company secrets (3 writers)", "backup/restore triggers orphan", "customers read-only", "legacy admin redirect except permissions", "SCIM token risk", "notifications ×6": **all confirmed at `49b28dd0`**, with refinements: backup/time-machine triggers are retired 410 stubs (not live triggers); one company-secrets writer pair is 410-retired, one live orphan remains; SSO/experiments UIs are unreachable-wired, not merely partial.
- Audit §2.3 `role_assignments_view`, §2.7 integrations fabrication: confirmed in chain/code; both flagged fix-in-flight per parallel round.
- New this catalogue: SSO fns lack AAL2/allowlist (weaker than `/root`); communications copy contradicts Dec 12 adapters + live SMTP; meetings owner-only (no manager/staff); `getActiveExperiment` public with zero assignment consumer.


---


# Part 6 — Census appendix: every no-caller function, unreachable component, and staged asset mapped to its feature

# Cluster 6 census — no-caller server functions, unreachable components, public assets

Read-only listing at `origin/main` **49b28dd0** on QueSystem2 (`/opt/quesystem2`), 2026-12-19. Framing per owner: these are built capabilities staged behind MVP core → CMS → agent/MCP, awaiting their frontend foundation UI/UX — classified below as **awaiting-frontend**, **partially exposed**, **superseded-duplicate**, or **unknown intent**, never as discardable mass.

## Method (exact)

- **Snapshot:** git objects at 49b28dd0 (`git ls-tree`/`cat-file`), not the working tree. Head verified: `HEAD = origin/main = 49b28dd07b1c…`.
- **Server functions:** every `export const NAME = createServerFn…` in `src/lib/**/*.functions.ts` (119 files). 515 definitions, 514 distinct names (`signMediaPaths` defined twice: `gallery.functions.ts:98`, `media.functions.ts:714`), 515 `createServerFn(` calls in those files, 521 in all of `src/lib` (6 more exported server functions live outside `*.functions.ts`, listed in reconciliation).
- **Caller test, two ways:** (1) *word-match* — whole-word identifier occurrence in `src/routes`, `src/components`, `src/hooks` (audit-comparable); (2) *import graph* — a route/component/hook/API-route file actually imports the name (named/namespace/dynamic/side-effect imports parsed, `@/` and relative specifiers resolved). Import graph is the primary list below; word-match is reported alongside. `src/cms/*`, `src/lib/*`, other `src/*`, and `tests/*` mentions are recorded separately per function.
- **Components:** all 203 tracked files under `src/components/` (same scope as audit shard 08: TSX, pure TS, CSS, and the animate-ui licence). Unreachable = not reachable by import edges from entry set (all `src/routes/**`, `src/router.tsx`, `src/start.ts`, `src/server.ts`, `src/routeTree.gen.ts`). Direct-importer and test-importer status recorded per file.
- **Assets:** all 81 tracked files under `public/`, bytes from git tree; reference/reachability classification cross-checked against audit shard 15 (basename reference + live-reachability of the referencing route/component/CSS selector/data-map entry), with git-history spot-checks for era. A coarse basename+reachable-file recount is reported in reconciliation to show why selector/map-entry-level analysis matters.

## Reconciliation vs audit

| Measure | Audit (55e13faa) | This recount (49b28dd0) | Why they differ |
|---|---:|---:|---|
| Server functions, denominator | 518 | **515** in `*.functions.ts` (514 distinct names); 521 exported `createServerFn` in all `src/lib` | Audit shard 03 scope = server layer: 515 + 3 exported server functions in non-`*.functions.ts` shard-03 files (`exportRlhfDataset` ai/dataset-exporter.server.ts:29, `publishGovernedPageBuilder` builder-publish.server.ts:270, `getPublicTenantNav` public-tenant.server.ts:61) = 518. The other 3 (`get404PageTree`, `save404PageTree`, `runTenantCrawlAudit`) sat in shard 04. All 6 have frontend callers except the two builder-404 functions, which have none. |
| No frontend caller | 103/518 | **104/515 word-match**; **112/515 import-graph**; 114 with no reachable importer at all | 104 = prior audit figure exactly (104/514 distinct names). Audit final 103 is explained by `submitForm` (`forms.public.functions.ts:14`): no route/component/hook caller, but imported by `src/cms/renderer.tsx` + `renderer-v2.tsx` — shard 03 records it wired, so 104−1=103. Import graph adds 8 word-mention-only names that no frontend file actually imports (revokeKey, listKeys, listAllPlans, upsertPlan, signMediaPaths@media, cancelSchedule, getOwnerWorkspacePulse, getStaffWorkspacePulse — mentions are comments/other identifiers/name collision). Reachable-importer test adds getDocsSearchIndex, getCompanyQuotaUsage, hasFeature (imported only by unreachable frontend) and drops submitForm (CMS renderer is reachable): 112+3−1=114. |
| Components unreachable | 70/203, 936,440 B (37%) | **70/203, 936,440 B** — identical set | Shell merge 55e13faa→49b28dd0 touched only 4 component files (team-shell, workspace-sidebar-v2, workspace-navigation.css, business-home.css), all reachable; total component bytes grew 2,471,094 → 2,482,594 (+11,500) and lines 64,098 → 64,452, so unreachable share is now 37.7%. Breakdown: 60 with no `src/` importer (2 of those test-importer-only) + 10 transitive-only (imported solely by unreachable files). |
| Public assets not reachable | 39/81 files, 110,568,088 B (77%) | **39/81, 110,568,088 B (77.0%)** of 143,603,566 B — identical | `public/` unchanged by the shell merge; census bytes match shard 15 to the byte. Coarse basename+reachable-file recount gives 44 files / 89,716,296 B (62.5%) because it counts hero PNGs referenced by unused selectors in reachable `styles.css` and que-*.png entries in the reachable page-evidence map whose specific entries no live route renders; shard 15 selector/entry-level analysis is the correct figure and is adopted here. |

Head movement 55e13faa→49b28dd0 (shell merge, 7 files) changed none of the three censuses: no `src/lib` or `public/` file changed, and the 4 changed component files were and remain reachable.

## Server functions — summary by feature

112 of 515 definitions (21.7%) have no route/component/hook/API-route importer; plus 3 imported only by unreachable frontend (Appendix A2). Caller depth among the 112: 66 with no mention anywhere in src/tests, 26 test-mention only, 12 with a lib/CMS mention but no frontend mention, 8 with a frontend word mention but no import.

| Feature | Functions awaiting frontend |
|---|---:|
| CMS governed pages (legacy pages API) | 11 |
| Page builder | 9 |
| Legacy admin (platform tenants / plans / audit) | 7 |
| Custom roles | 5 |
| Webhooks | 5 |
| MCP / SDK / API (legacy admin API keys) | 4 |
| Embeds | 4 |
| Backup / restore | 4 |
| Page builder (templates) | 3 |
| Company secrets | 3 |
| Notifications (templates / log) | 3 |
| Tickets / support | 3 |
| Workflows | 3 |
| Forms (routing forms) | 3 |
| Shell / dashboard (staff flow view) | 2 |
| CMS governed pages | 2 |
| Media | 2 |
| Coupons | 2 |
| Blog (tenant posts) | 2 |
| Plan quotas | 2 |
| Staff directory (MVP core) | 2 |
| Test access (internal) | 2 |
| Time-machine / restore drills | 2 |
| Shell / dashboard (workspace pulse) | 2 |
| Backup / restore (legacy admin DR) | 1 |
| Tickets / support moderation | 1 |
| Public booking cancellation (MVP core) | 1 |
| Calendar sync | 1 |
| Tenant / company lookup | 1 |
| Onboarding / access repair | 1 |
| Onboarding / setup readiness | 1 |
| CMS / SEO (published slugs) | 1 |
| Wallet / billing (platform plans) | 1 |
| Dispute export | 1 |
| Domains | 1 |
| Experiments | 1 |
| Forms (builder) | 1 |
| Forms (public submit) | 1 |
| Integrations / webhooks | 1 |
| Integrations / sync | 1 |
| Marketing config | 1 |
| Newsletter | 1 |
| Wallet / billing (payouts) | 1 |
| Payments (booking checkout) | 1 |
| Shell / dashboard (persona workline) | 1 |
| Blog (tenant, public RSS) | 1 |
| Domains / tenant routing | 1 |
| Reviews / testimonials | 1 |
| Waitlist / recovery (MVP core) | 1 |
| Workspace feedback / signals | 1 |
| Search (docs) | 1 |
| Plan feature gating | 1 |

Notable clusters: legacy pages API (11, superseded-duplicate of governed publishing), workflows+routing forms (7, incl. `joinWaitlist` — MVP-core waitlist join with no customer UI yet), webhooks (5), custom roles (5), legacy admin tenants/plans (7, parallel to control plane), builder satellites (brand-sync/header-footer/maintenance/site-routing/templates, 11), company secrets (3 writers/readers across two files), coupons+checkout (3), notifications templates/log (3), tickets (3).

## Components — summary by feature

| Feature | Files | Bytes |
|---|---:|---:|
| Marketing components | 26 | 749,589 |
| Design-system primitives (shadcn stock) | 34 | 112,430 |
| Shell / dashboard leftovers | 3 | 52,240 |
| Search (docs) | 1 | 10,404 |
| Design-system animated icons | 4 | 8,500 |
| Plan quotas | 1 | 2,736 |
| Custom roles / permissions | 1 | 541 |

Marketing pages dominate bytes: the 9 superseded `que-*-page.tsx` files plus flagship/documentation are ~645 KB of the 936 KB. The 34 shadcn-stock primitives under `src/components/ui/` (29 with no importer, 5 transitive-only) are the largest file count. Shell/dashboard leftovers are small (live-workline, owner-performance, workspace-exception). The 3 vendored animate-ui icons (calendar-plus, check, plus-sign) plus their licence have no importer at this head — the QueIcon adapter in `src/components/icon.tsx` does not import them.

## Public assets — grouped summary

81 files, 143,603,566 bytes (143.6 MB). Reachable: 42 files / 33,035,478 B (23.0%). Not reachable from any live route: **39 files / 110,568,088 B (77.0%)** — staged marketing art from earlier design generations, awaiting a reuse/replace decision when those pages are rebuilt.

| Group | Files | Bytes | Not reachable | Not-reachable bytes |
|---|---:|---:|---:|---:|
| Marketing editorial/product PNGs (public/marketing/que-*.png) | 20 | 71,371,260 | 15 | 53,518,931 |
| Feature illustrations (public/images/feature-*.png) | 9 | 34,534,092 | 9 | 34,534,092 |
| Hero backgrounds (public/images/hero-*.png) | 10 | 31,566,691 | 7 | 21,548,437 |
| Studios/salons WebP set (public/studios/) | 8 | 966,628 | 8 | 966,628 |
| Root / identity / convention files | 16 | 435,552 | 0 | 0 |
| Fonts (public/fonts/) | 12 | 947,364 | 0 | 0 |
| Blog OG images (public/marketing/og-*.png) | 6 | 3,781,979 | 0 | 0 |

What the not-reachable assets are:
- **Feature illustrations + hero backgrounds** (`public/images/`, 16 of 19 files, 56.1 MB): 9 square 1920×1920 feature PNGs (3.1–4.3 MB each) referenced only by the superseded solutions/why pages, and 7 of 10 hero-background PNGs (2688×1152) referenced only by unused `styles.css` selectors. Added 2026-08-19 (`4b1e856d`, Signal Atlas visual pass). The 3 reachable heroes (docs/legal/resources) are faint backdrops at 0.06–0.12 opacity.
- **Marketing editorial/product PNGs** (`public/marketing/que-*.png`, 15 of 20, 53.5 MB): 2560×1440 / 2176×1632 PNGs from the 2026-08-16/17 flagship redesign (`8890e1b1`, `18f96f7d`, `ed7c372e`), referenced by superseded flagship/features/why/booking-engine/pricing components or unrendered page-evidence map entries. `que-mineral-field.png` (5.9 MB, largest single unreferenced asset) has no src/test reference at all, docs only. 5 que-*.png remain reachable via trust-page evidence figures / resources OG image and are themselves oversized (2.3–5.0 MB).
- **Studios/salons WebP set** (`public/studios/`, 8/8, 0.97 MB): referenced only by superseded `que-studios-page.tsx`; ironically the best-optimized set (88–184 KB WebP at 2560×1440, 2026-08-18 `76bffec8`) — the format the PNG generations above never adopted.
- **Fully reachable:** 12 font TTFs (947,364 B, Sora/Manrope/JetBrains Mono via `styles.css`), 6 blog OG PNGs (~0.6 MB each), homepage captures/photos, favicons/logo/manifest, robots/llms (convention), support chime MP3. No video assets exist in `public/`.

Largest not-reachable assets:

| Bytes | Path | Referenced by |
|---:|---|---|
| 6,087,190 | `public/marketing/que-resources-editorial.png` | src/lib/page-evidence-images.ts |
| 5,936,042 | `public/marketing/que-mineral-field.png` | none in src/tests; docs only: docs/redesign-image-log.md, docs/redesign-scope-2026-08-17.md |
| 5,572,635 | `public/marketing/que-contact-warm.png` | src/lib/page-evidence-images.ts |
| 4,413,380 | `public/marketing/que-brand-before.png` | src/components/que-flagship-landing.tsx |
| 4,321,743 | `public/images/feature-partners.png` | src/components/que-solutions-page.tsx |
| 4,311,365 | `public/images/feature-integration.png` | src/components/que-why-page.tsx |
| 4,209,332 | `public/images/feature-security.png` | src/components/que-solutions-page.tsx; src/components/que-why-page.tsx |
| 4,077,467 | `public/images/feature-automation.png` | src/components/que-solutions-page.tsx; src/components/que-why-page.tsx |
| 4,059,030 | `public/marketing/que-sol-studios.png` | src/components/que-flagship-landing.tsx; src/components/que-solutions-page.tsx; src/lib/marketing-content.ts |
| 4,057,811 | `public/marketing/que-why-disconnected.png` | src/components/que-why-page.tsx; src/lib/page-evidence-images.ts |
| 3,930,885 | `public/marketing/que-home-flow.png` | src/components/que-why-page.tsx; src/lib/page-evidence-images.ts |
| 3,857,960 | `public/images/hero-why-que.png` | src/styles.css x2 |
| 3,793,147 | `public/images/feature-reminders.png` | src/components/que-why-page.tsx |
| 3,772,673 | `public/images/feature-multi-location.png` | src/components/que-solutions-page.tsx |
| 3,627,994 | `public/images/feature-embed.png` | src/components/que-solutions-page.tsx |

## Appendix A1 — server functions with no route/component/hook/API-route importer (112)

| Function | Defined | Feature | Exposure | Caller status |
|---|---|---|---|---|
| `listBackupRuns` | `src/lib/backup.functions.ts:7` | Backup / restore | awaiting-frontend | test word mention (1 file) |
| `getBackupHealth` | `src/lib/backup.functions.ts:14` | Backup / restore | awaiting-frontend | test word mention (1 file) |
| `runBackupNow` | `src/lib/backup.functions.ts:21` | Backup / restore | awaiting-frontend | test word mention (1 file) |
| `restoreFromLatestBackup` | `src/lib/backup.functions.ts:28` | Backup / restore | awaiting-frontend | test word mention (1 file) |
| `getLastRestore` | `src/lib/admin.dr.functions.ts:19` | Backup / restore (legacy admin DR) | superseded-duplicate | no caller mention in src/ or tests/ |
| `createPost` | `src/lib/posts.functions.ts:155` | Blog (tenant posts) | awaiting-frontend | no caller mention in src/ or tests/ |
| `listPostCategories` | `src/lib/posts.functions.ts:982` | Blog (tenant posts) | awaiting-frontend | no caller mention in src/ or tests/ |
| `getPublicTenantBlogRss` | `src/lib/posts.public.functions.ts:503` | Blog (tenant, public RSS) | awaiting-frontend | no caller mention in src/ or tests/ |
| `listAllPublishedSlugs` | `src/lib/content.public.functions.ts:42` | CMS / SEO (published slugs) | awaiting-frontend | no caller mention in src/ or tests/ |
| `getGovernedPagePreview` | `src/lib/governed-page-publishing.functions.ts:969` | CMS governed pages | awaiting-frontend | no caller mention in src/ or tests/ |
| `createGovernedPageShareToken` | `src/lib/governed-page-publishing.functions.ts:1007` | CMS governed pages | awaiting-frontend | no caller mention in src/ or tests/ |
| `listMyPages` | `src/lib/pages.functions.ts:20` | CMS governed pages (legacy pages API) | superseded-duplicate | no caller mention in src/ or tests/ |
| `getPageDraft` | `src/lib/pages.functions.ts:39` | CMS governed pages (legacy pages API) | superseded-duplicate | no caller mention in src/ or tests/ |
| `createPage` | `src/lib/pages.functions.ts:68` | CMS governed pages (legacy pages API) | superseded-duplicate | no caller mention in src/ or tests/ |
| `saveDraft` | `src/lib/pages.functions.ts:121` | CMS governed pages (legacy pages API) | superseded-duplicate | no caller mention in src/ or tests/ |
| `publishPage` | `src/lib/pages.functions.ts:181` | CMS governed pages (legacy pages API) | superseded-duplicate | no caller mention in src/ or tests/ |
| `unpublishPage` | `src/lib/pages.functions.ts:221` | CMS governed pages (legacy pages API) | superseded-duplicate | no caller mention in src/ or tests/ |
| `deletePage` | `src/lib/pages.functions.ts:244` | CMS governed pages (legacy pages API) | superseded-duplicate | no caller mention in src/ or tests/ |
| `schedulePage` | `src/lib/pages.functions.ts:287` | CMS governed pages (legacy pages API) | superseded-duplicate | no caller mention in src/ or tests/ |
| `cancelSchedule` | `src/lib/pages.functions.ts:324` | CMS governed pages (legacy pages API) | superseded-duplicate | word mention only (no import) in `src/routes/_authenticated/dashboard.pages.tsx` |
| `listVersions` | `src/lib/pages.functions.ts:343` | CMS governed pages (legacy pages API) | superseded-duplicate | lib word mention: `src/lib/governed-page-publishing.functions.ts`, `src/lib/pages.repository.ts` |
| `revertToVersion` | `src/lib/pages.functions.ts:358` | CMS governed pages (legacy pages API) | superseded-duplicate | lib word mention: `src/lib/governed-page-publishing.functions.ts` |
| `syncMicrosoftCalendarNow` | `src/lib/calendar.functions.ts:473` | Calendar sync | awaiting-frontend | no caller mention in src/ or tests/ |
| `getMyCompanySecrets` | `src/lib/companies.functions.ts:390` | Company secrets | awaiting-frontend | no caller mention in src/ or tests/ |
| `updateMyCompanySecrets` | `src/lib/companies.functions.ts:399` | Company secrets | awaiting-frontend | no caller mention in src/ or tests/ |
| `saveCompanySecrets` | `src/lib/integrations.functions.ts:146` | Company secrets | awaiting-frontend | no caller mention in src/ or tests/ |
| `validateCoupon` | `src/lib/payments.functions.ts:22` | Coupons | awaiting-frontend | no caller mention in src/ or tests/ |
| `redeemCoupon` | `src/lib/payments.functions.ts:211` | Coupons | awaiting-frontend | test word mention (1 file) |
| `listCustomRoles` | `src/lib/permissions.functions.ts:225` | Custom roles | awaiting-frontend | test word mention (1 file) |
| `createCustomRole` | `src/lib/permissions.functions.ts:244` | Custom roles | awaiting-frontend | test word mention (1 file) |
| `setCustomRolePermission` | `src/lib/permissions.functions.ts:263` | Custom roles | awaiting-frontend | no caller mention in src/ or tests/ |
| `deleteCustomRole` | `src/lib/permissions.functions.ts:292` | Custom roles | awaiting-frontend | no caller mention in src/ or tests/ |
| `assignCustomRole` | `src/lib/permissions.functions.ts:302` | Custom roles | awaiting-frontend | no caller mention in src/ or tests/ |
| `exportDisputeEvidence` | `src/lib/dispute-evidence.functions.ts:23` | Dispute export | awaiting-frontend | test word mention (1 file) |
| `listDomainAuditLog` | `src/lib/domain.functions.ts:149` | Domains | awaiting-frontend | no caller mention in src/ or tests/ |
| `resolveTenantByRequestHost` | `src/lib/tenant.functions.ts:19` | Domains / tenant routing | awaiting-frontend | no caller mention in src/ or tests/ |
| `listEmbedAllowlist` | `src/lib/admin.embed.functions.ts:20` | Embeds | awaiting-frontend | no caller mention in src/ or tests/ |
| `addEmbedOrigin` | `src/lib/admin.embed.functions.ts:25` | Embeds | awaiting-frontend | no caller mention in src/ or tests/ |
| `removeEmbedOrigin` | `src/lib/admin.embed.functions.ts:30` | Embeds | awaiting-frontend | no caller mention in src/ or tests/ |
| `getEmbedAnalytics` | `src/lib/admin.embed.functions.ts:35` | Embeds | awaiting-frontend | no caller mention in src/ or tests/ |
| `getActiveExperiment` | `src/lib/experiments-config.functions.ts:93` | Experiments | awaiting-frontend | test word mention (1 file) |
| `getForm` | `src/lib/forms-builder.functions.ts:77` | Forms (builder) | awaiting-frontend | no caller mention in src/ or tests/ |
| `submitForm` | `src/lib/forms.public.functions.ts:14` | Forms (public submit) | partially exposed | imported by `src/cms/renderer-v2.tsx`, `src/cms/renderer.tsx` |
| `listRoutingForms` | `src/lib/workflows.functions.ts:269` | Forms (routing forms) | awaiting-frontend | no caller mention in src/ or tests/ |
| `upsertRoutingForm` | `src/lib/workflows.functions.ts:282` | Forms (routing forms) | awaiting-frontend | no caller mention in src/ or tests/ |
| `submitRoutingForm` | `src/lib/workflows.functions.ts:323` | Forms (routing forms) | awaiting-frontend | no caller mention in src/ or tests/ |
| `triggerIntegrationSync` | `src/lib/integrations.functions.ts:289` | Integrations / sync | awaiting-frontend | test word mention (1 file) |
| `testIntegrationWebhook` | `src/lib/integrations.functions.ts:279` | Integrations / webhooks | awaiting-frontend | test word mention (1 file) |
| `listTenants` | `src/lib/admin.functions.ts:21` | Legacy admin (platform tenants / plans / audit) | partially exposed | lib word mention: `src/lib/control-plane/pagination.ts`; test word mention (1 file) |
| `setTenantSuspension` | `src/lib/admin.functions.ts:35` | Legacy admin (platform tenants / plans / audit) | awaiting-frontend | test word mention (1 file) |
| `setTenantPlan` | `src/lib/admin.functions.ts:79` | Legacy admin (platform tenants / plans / audit) | awaiting-frontend | test word mention (1 file) |
| `listAuditLog` | `src/lib/admin.functions.ts:101` | Legacy admin (platform tenants / plans / audit) | awaiting-frontend | test word mention (1 file) |
| `listAllPlans` | `src/lib/admin.functions.ts:177` | Legacy admin (platform tenants / plans / audit) | awaiting-frontend | word mention only (no import) in `src/components/admin/plan-matrix.tsx`, `src/components/admin/plans-panel.tsx`; test word mention (1 file) |
| `upsertPlan` | `src/lib/admin.functions.ts:225` | Legacy admin (platform tenants / plans / audit) | awaiting-frontend | word mention only (no import) in `src/components/admin/plan-matrix.tsx`; test word mention (1 file) |
| `deletePlan` | `src/lib/admin.functions.ts:245` | Legacy admin (platform tenants / plans / audit) | awaiting-frontend | test word mention (1 file) |
| `createKey` | `src/lib/admin.api-keys.functions.ts:17` | MCP / SDK / API (legacy admin API keys) | superseded-duplicate | no caller mention in src/ or tests/ |
| `revokeKey` | `src/lib/admin.api-keys.functions.ts:29` | MCP / SDK / API (legacy admin API keys) | superseded-duplicate | word mention only (no import) in `src/routes/_authenticated/dashboard.developers.tsx`, `src/routes/_authenticated/dashboard.mcp.tsx` |
| `listKeys` | `src/lib/admin.api-keys.functions.ts:38` | MCP / SDK / API (legacy admin API keys) | superseded-duplicate | word mention only (no import) in `src/routes/_authenticated/dashboard.developers.tsx`, `src/routes/_authenticated/dashboard.mcp.tsx` |
| `getUsage` | `src/lib/admin.api-keys.functions.ts:47` | MCP / SDK / API (legacy admin API keys) | superseded-duplicate | no caller mention in src/ or tests/ |
| `getMarketingConfig` | `src/lib/marketing-config.public.functions.ts:95` | Marketing config | awaiting-frontend | no caller mention in src/ or tests/ |
| `createSignedMediaUrl` | `src/lib/media.functions.ts:687` | Media | awaiting-frontend | no caller mention in src/ or tests/ |
| `signMediaPaths` | `src/lib/media.functions.ts:714` | Media | superseded-duplicate | word mention only (no import) in `src/routes/_authenticated/dashboard.gallery.tsx`; lib word mention: `src/lib/gallery.functions.ts`; test word mention (1 file) |
| `subscribeToNewsletter` | `src/lib/newsletter.functions.ts:78` | Newsletter | awaiting-frontend | no caller mention in src/ or tests/ |
| `listMyTemplates` | `src/lib/notifications.functions.ts:47` | Notifications (templates / log) | awaiting-frontend | no caller mention in src/ or tests/ |
| `upsertMyTemplate` | `src/lib/notifications.functions.ts:51` | Notifications (templates / log) | awaiting-frontend | no caller mention in src/ or tests/ |
| `listMyNotificationLog` | `src/lib/notifications.functions.ts:58` | Notifications (templates / log) | awaiting-frontend | no caller mention in src/ or tests/ |
| `repairMyCompanyAccess` | `src/lib/companies.functions.ts:191` | Onboarding / access repair | awaiting-frontend | test word mention (1 file) |
| `getOnboardingReadiness` | `src/lib/companies.functions.ts:211` | Onboarding / setup readiness | partially exposed | lib word mention: `src/lib/setup-checklist.ts`; test word mention (2 files) |
| `detectBrandDrift` | `src/lib/builder-brand-sync.functions.ts:23` | Page builder | awaiting-frontend | no caller mention in src/ or tests/ |
| `syncBuilderThemeFromCompany` | `src/lib/builder-brand-sync.functions.ts:90` | Page builder | awaiting-frontend | no caller mention in src/ or tests/ |
| `getGlobalHeaderFooter` | `src/lib/builder-header-footer.functions.ts:14` | Page builder | awaiting-frontend | no caller mention in src/ or tests/ |
| `saveGlobalHeaderFooter` | `src/lib/builder-header-footer.functions.ts:48` | Page builder | awaiting-frontend | no caller mention in src/ or tests/ |
| `getMaintenanceConfig` | `src/lib/builder-maintenance.functions.ts:124` | Page builder | awaiting-frontend | no caller mention in src/ or tests/ |
| `saveMaintenanceConfig` | `src/lib/builder-maintenance.functions.ts:158` | Page builder | awaiting-frontend | no caller mention in src/ or tests/ |
| `getSiteRouteSettings` | `src/lib/builder-site-routing.functions.ts:50` | Page builder | awaiting-frontend | no caller mention in src/ or tests/ |
| `updateSiteRouteSettings` | `src/lib/builder-site-routing.functions.ts:120` | Page builder | awaiting-frontend | no caller mention in src/ or tests/ |
| `publishBuilderDocument` | `src/lib/builder.functions.ts:213` | Page builder | awaiting-frontend | no caller mention in src/ or tests/ |
| `listStarterTemplates` | `src/lib/builder-templates.functions.ts:18` | Page builder (templates) | awaiting-frontend | no caller mention in src/ or tests/ |
| `listCompanyTemplates` | `src/lib/builder-templates.functions.ts:29` | Page builder (templates) | awaiting-frontend | no caller mention in src/ or tests/ |
| `getCompanyTemplateTree` | `src/lib/builder-templates.functions.ts:121` | Page builder (templates) | awaiting-frontend | no caller mention in src/ or tests/ |
| `createBookingCheckout` | `src/lib/payments.functions.ts:60` | Payments (booking checkout) | partially exposed | lib word mention: `src/lib/payment-credentials.server.ts`; test word mention (2 files) |
| `assertQuota` | `src/lib/quota.functions.ts:52` | Plan quotas | awaiting-frontend | no caller mention in src/ or tests/ |
| `cancelPublicBooking` | `src/lib/booking.functions.ts:613` | Public booking cancellation (MVP core) | superseded-duplicate | lib word mention: `src/lib/que-docs-content.ts`; test word mention (1 file) |
| `listPublicTestimonials` | `src/lib/testimonials.functions.ts:6` | Reviews / testimonials | awaiting-frontend | no caller mention in src/ or tests/ |
| `getPersonaWorkline` | `src/lib/persona-context.functions.ts:272` | Shell / dashboard (persona workline) | partially exposed | lib word mention: `src/lib/workspace-diagnostics.server.ts`, `src/lib/workspace-health.functions.ts`; test word mention (1 file) |
| `getStaffFlowView` | `src/lib/flow-view.functions.ts:255` | Shell / dashboard (staff flow view) | partially exposed | lib word mention: `src/lib/execution-routes.ts`, `src/lib/flow-view.ts`, `src/lib/workspace-diagnostics.server.ts`, `src/lib/workspace-health.functions.ts`; test word mention (4 files) |
| `getStaffTodaySchedule` | `src/lib/flow-view.functions.ts:823` | Shell / dashboard (staff flow view) | partially exposed | lib word mention: `src/lib/flow-view.ts`, `src/lib/today-schedule.functions.ts`, `src/lib/today-schedule.server.ts`; test word mention (3 files) |
| `getOwnerWorkspacePulse` | `src/lib/workspace-pulse.functions.ts:233` | Shell / dashboard (workspace pulse) | partially exposed | word mention only (no import) in `src/components/workspace-health.tsx`; lib word mention: `src/lib/workline-signature.ts`, `src/lib/workspace-diagnostics.server.ts`, `src/lib/workspace-health.functions.ts`; test word mention (5 files) |
| `getStaffWorkspacePulse` | `src/lib/workspace-pulse.functions.ts:414` | Shell / dashboard (workspace pulse) | partially exposed | word mention only (no import) in `src/components/workspace-health.tsx`; lib word mention: `src/lib/workline-signature.ts`, `src/lib/workspace-diagnostics.server.ts`, `src/lib/workspace-health.functions.ts`; test word mention (4 files) |
| `listServicesForStaff` | `src/lib/services.functions.ts:44` | Staff directory (MVP core) | awaiting-frontend | test word mention (1 file) |
| `listStaffForStaff` | `src/lib/staff.functions.ts:39` | Staff directory (MVP core) | awaiting-frontend | test word mention (1 file) |
| `getCompanyBySlug` | `src/lib/companies.functions.ts:92` | Tenant / company lookup | awaiting-frontend | no caller mention in src/ or tests/ |
| `requestTestAccess` | `src/lib/test-access.functions.ts:41` | Test access (internal) | awaiting-frontend | no caller mention in src/ or tests/ |
| `redeemTestAccessCodeFn` | `src/lib/test-access.functions.ts:91` | Test access (internal) | awaiting-frontend | no caller mention in src/ or tests/ |
| `listSupportTickets` | `src/lib/tickets.functions.ts:33` | Tickets / support | awaiting-frontend | test word mention (1 file) |
| `updateSupportTicket` | `src/lib/tickets.functions.ts:50` | Tickets / support | awaiting-frontend | test word mention (1 file) |
| `sendSupportRecoveryEmail` | `src/lib/tickets.functions.ts:76` | Tickets / support | awaiting-frontend | test word mention (1 file) |
| `submitAbuseReport` | `src/lib/admin.moderation.functions.ts:33` | Tickets / support moderation | awaiting-frontend | test word mention (1 file) |
| `triggerTimeMachineSnapshot` | `src/lib/time-machine.functions.ts:184` | Time-machine / restore drills | awaiting-frontend | test importer only |
| `runRestoreDryRunDrill` | `src/lib/time-machine.functions.ts:197` | Time-machine / restore drills | awaiting-frontend | test importer only |
| `joinWaitlist` | `src/lib/workflows.functions.ts:167` | Waitlist / recovery (MVP core) | awaiting-frontend | test word mention (1 file) |
| `recordPayout` | `src/lib/payments-accounts.functions.ts:280` | Wallet / billing (payouts) | partially exposed | lib word mention: `src/lib/wallet-balance.server.ts`; test word mention (2 files) |
| `listPlanVersions` | `src/lib/control-plans.functions.ts:73` | Wallet / billing (platform plans) | awaiting-frontend | test word mention (1 file) |
| `listWebhooks` | `src/lib/webhooks.functions.ts:39` | Webhooks | awaiting-frontend | no caller mention in src/ or tests/ |
| `upsertWebhook` | `src/lib/webhooks.functions.ts:53` | Webhooks | partially exposed | lib word mention: `src/lib/state-integrity.ts`; test word mention (1 file) |
| `deleteWebhook` | `src/lib/webhooks.functions.ts:98` | Webhooks | awaiting-frontend | no caller mention in src/ or tests/ |
| `testWebhook` | `src/lib/webhooks.functions.ts:108` | Webhooks | awaiting-frontend | no caller mention in src/ or tests/ |
| `listDeliveries` | `src/lib/webhooks.functions.ts:135` | Webhooks | awaiting-frontend | no caller mention in src/ or tests/ |
| `listWorkflows` | `src/lib/workflows.functions.ts:6` | Workflows | awaiting-frontend | no caller mention in src/ or tests/ |
| `upsertWorkflow` | `src/lib/workflows.functions.ts:19` | Workflows | awaiting-frontend | no caller mention in src/ or tests/ |
| `deleteWorkflow` | `src/lib/workflows.functions.ts:61` | Workflows | awaiting-frontend | no caller mention in src/ or tests/ |
| `getSignals` | `src/lib/workspace-feedback.functions.ts:147` | Workspace feedback / signals | awaiting-frontend | no caller mention in src/ or tests/ |

## Appendix A2 — server functions imported only by unreachable frontend (3)

| Function | Defined | Feature | Exposure | Caller status |
|---|---|---|---|---|
| `getCompanyQuotaUsage` | `src/lib/quota.functions.ts:10` | Plan quotas | partially exposed (frontend importer itself unreachable) | imported only by unreachable frontend: `src/components/quota-panel.tsx` |
| `getDocsSearchIndex` | `src/lib/content.public.functions.ts:52` | Search (docs) | partially exposed (frontend importer itself unreachable) | imported only by unreachable frontend: `src/components/docs-command-palette.tsx` |
| `hasFeature` | `src/lib/features.functions.ts:66` | Plan feature gating | partially exposed (frontend importer itself unreachable) | imported only by unreachable frontend: `src/hooks/use-feature.ts` |

## Appendix B — unreachable components (70)

| Component | Lines | Bytes | Feature | Exposure | Caller status |
|---|---:|---:|---|---|---|
| `src/components/permission-gate.tsx` | 18 | 541 | Custom roles / permissions | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/animate-ui/icons/hugeicons/calendar-plus.tsx` | 102 | 2,684 | Design-system animated icons | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/animate-ui/icons/hugeicons/plus-sign.tsx` | 97 | 2,254 | Design-system animated icons | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/animate-ui/LICENSE.md` | 40 | 1,943 | Design-system animated icons | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/animate-ui/icons/hugeicons/check.tsx` | 75 | 1,619 | Design-system animated icons | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/sidebar.tsx` | 744 | 23,975 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/menubar.tsx` | 229 | 8,546 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/dropdown-menu.tsx` | 188 | 7,596 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/context-menu.tsx` | 187 | 7,391 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/calendar.tsx` | 177 | 7,210 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/carousel.tsx` | 240 | 6,200 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/navigation-menu.tsx` | 120 | 5,152 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/command.tsx` | 143 | 4,876 | Design-system primitives (shadcn stock) | partially exposed (transitive only) | imported only by unreachable: `src/components/docs-command-palette.tsx` |
| `src/components/ui/form.tsx` | 171 | 4,201 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/drawer.tsx` | 98 | 2,973 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/table.tsx` | 94 | 2,820 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/breadcrumb.tsx` | 101 | 2,749 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/pagination.tsx` | 98 | 2,739 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/input-otp.tsx` | 69 | 2,161 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/accordion.tsx` | 51 | 2,015 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/tabs.tsx` | 53 | 1,934 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/toggle-group.tsx` | 57 | 1,752 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/scroll-area.tsx` | 44 | 1,635 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/alert.tsx` | 49 | 1,589 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/resizable.tsx` | 37 | 1,552 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/toggle.tsx` | 42 | 1,534 | Design-system primitives (shadcn stock) | partially exposed (transitive only) | imported only by unreachable: `src/components/ui/toggle-group.tsx` |
| `src/components/ui/avatar.tsx` | 47 | 1,413 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/radio-group.tsx` | 36 | 1,405 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/popover.tsx` | 31 | 1,352 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/tooltip.tsx` | 32 | 1,278 | Design-system primitives (shadcn stock) | partially exposed (transitive only) | imported only by unreachable: `src/components/ui/sidebar.tsx` |
| `src/components/ui/hover-card.tsx` | 27 | 1,246 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/switch.tsx` | 27 | 1,156 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/slider.tsx` | 23 | 1,025 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/progress.tsx` | 25 | 781 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/sonner.tsx` | 23 | 734 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/separator.tsx` | 24 | 723 | Design-system primitives (shadcn stock) | partially exposed (transitive only) | imported only by unreachable: `src/components/ui/sidebar.tsx` |
| `src/components/ui/collapsible.tsx` | 11 | 335 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/ui/skeleton.tsx` | 7 | 239 | Design-system primitives (shadcn stock) | partially exposed (transitive only) | imported only by unreachable: `src/components/ui/sidebar.tsx` |
| `src/components/ui/aspect-ratio.tsx` | 5 | 143 | Design-system primitives (shadcn stock) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/que-multilocation-page.tsx` | 2076 | 96,604 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/que-clinics-page.tsx` | 2021 | 90,101 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/que-why-page.tsx` | 1772 | 76,599 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/que-studios-page.tsx` | 1864 | 76,214 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/que-booking-engine-page.tsx` | 1447 | 61,501 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/que-solutions-page.tsx` | 1529 | 56,784 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/que-pricing-page.tsx` | 1175 | 50,286 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/que-flagship-landing.tsx` | 1133 | 49,152 | Marketing components | awaiting-frontend (test importer only) | test importer only: `tests/unit/landing-architecture.test.ts` |
| `src/components/que-documentation-page.tsx` | 1297 | 48,124 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/que-features-page.tsx` | 955 | 40,040 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/marketing-page.tsx` | 559 | 26,911 | Marketing components | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/layout-blocks.tsx` | 410 | 14,991 | Marketing components | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/bento-icon.tsx` | 324 | 11,566 | Marketing components | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/glass-tile.tsx` | 191 | 7,296 | Marketing components | partially exposed (transitive only) | imported only by unreachable: `src/components/layout-blocks.tsx` |
| `src/components/governed-phase-8-content-page.tsx` | 178 | 6,851 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/que-ui-primitives.tsx` | 191 | 6,005 | Marketing components | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/governed-marketing-content-page.tsx` | 131 | 4,844 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/reveal.tsx` | 117 | 4,018 | Marketing components | partially exposed (transitive only) | imported only by unreachable: `src/components/layout-blocks.tsx` |
| `src/components/product-moment.tsx` | 135 | 3,929 | Marketing components | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/count-up.tsx` | 109 | 3,674 | Marketing components | partially exposed (transitive only) | imported only by unreachable: `src/components/layout-blocks.tsx` |
| `src/components/scrub-panel.tsx` | 96 | 3,332 | Marketing components | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/home-content-page.tsx` | 74 | 3,280 | Marketing components | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/evidence-badge.tsx` | 49 | 2,327 | Marketing components | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/site-nav.tsx` | 64 | 2,305 | Marketing components | superseded-duplicate | no importer in src/ or tests/ |
| `src/components/global-site-shell.tsx` | 61 | 2,248 | Marketing components | partially exposed (transitive only) | imported only by unreachable: `src/components/marketing-page.tsx` |
| `src/components/scrub-factors.ts` | 22 | 607 | Marketing components | partially exposed (transitive only) | imported only by unreachable: `src/components/scrub-panel.tsx` |
| `src/components/quota-panel.tsx` | 75 | 2,736 | Plan quotas | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/docs-command-palette.tsx` | 294 | 10,404 | Search (docs) | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/live-workline.tsx` | 696 | 24,204 | Shell / dashboard leftovers | awaiting-frontend | no importer in src/ or tests/ |
| `src/components/owner-performance.tsx` | 534 | 20,044 | Shell / dashboard leftovers | awaiting-frontend (test importer only) | test importer only: `tests/unit/dashboard-ui-fixes.test.ts` |
| `src/components/workspace-exception.tsx` | 196 | 7,992 | Shell / dashboard leftovers | awaiting-frontend | no importer in src/ or tests/ |

## Appendix C — not-reachable public assets (39)

| Asset | Bytes | Group | Referenced by |
|---|---:|---|---|
| `public/marketing/que-resources-editorial.png` | 6,087,190 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/lib/page-evidence-images.ts |
| `public/marketing/que-mineral-field.png` | 5,936,042 | Marketing editorial/product PNGs (public/marketing/que-*.png) | none in src/tests; docs only: docs/redesign-image-log.md, docs/redesign-scope-2026-08-17.md |
| `public/marketing/que-contact-warm.png` | 5,572,635 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/lib/page-evidence-images.ts |
| `public/marketing/que-brand-before.png` | 4,413,380 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-flagship-landing.tsx |
| `public/images/feature-partners.png` | 4,321,743 | Feature illustrations (public/images/feature-*.png) | src/components/que-solutions-page.tsx |
| `public/images/feature-integration.png` | 4,311,365 | Feature illustrations (public/images/feature-*.png) | src/components/que-why-page.tsx |
| `public/images/feature-security.png` | 4,209,332 | Feature illustrations (public/images/feature-*.png) | src/components/que-solutions-page.tsx; src/components/que-why-page.tsx |
| `public/images/feature-automation.png` | 4,077,467 | Feature illustrations (public/images/feature-*.png) | src/components/que-solutions-page.tsx; src/components/que-why-page.tsx |
| `public/marketing/que-sol-studios.png` | 4,059,030 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-flagship-landing.tsx; src/components/que-solutions-page.tsx; src/lib/marketing-content.ts |
| `public/marketing/que-why-disconnected.png` | 4,057,811 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-why-page.tsx; src/lib/page-evidence-images.ts |
| `public/marketing/que-home-flow.png` | 3,930,885 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-why-page.tsx; src/lib/page-evidence-images.ts |
| `public/images/hero-why-que.png` | 3,857,960 | Hero backgrounds (public/images/hero-*.png) | src/styles.css x2 |
| `public/images/feature-reminders.png` | 3,793,147 | Feature illustrations (public/images/feature-*.png) | src/components/que-why-page.tsx |
| `public/images/feature-multi-location.png` | 3,772,673 | Feature illustrations (public/images/feature-*.png) | src/components/que-solutions-page.tsx |
| `public/images/feature-embed.png` | 3,627,994 | Feature illustrations (public/images/feature-*.png) | src/components/que-solutions-page.tsx |
| `public/images/hero-home.png` | 3,320,466 | Hero backgrounds (public/images/hero-*.png) | src/styles.css x3 |
| `public/images/feature-analytics.png` | 3,285,029 | Feature illustrations (public/images/feature-*.png) | src/components/que-solutions-page.tsx; src/components/que-why-page.tsx |
| `public/images/feature-queue.png` | 3,135,342 | Feature illustrations (public/images/feature-*.png) | src/components/que-why-page.tsx |
| `public/images/hero-solutions.png` | 3,078,191 | Hero backgrounds (public/images/hero-*.png) | src/styles.css x3 |
| `public/marketing/que-hero-cinema.png` | 3,034,025 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-flagship-landing.tsx; src/lib/marketing-content.ts |
| `public/images/hero-contact.png` | 2,980,524 | Hero backgrounds (public/images/hero-*.png) | src/styles.css |
| `public/images/hero-pricing.png` | 2,837,137 | Hero backgrounds (public/images/hero-*.png) | src/styles.css |
| `public/images/hero-blog.png` | 2,788,039 | Hero backgrounds (public/images/hero-*.png) | src/styles.css |
| `public/marketing/que-features-grid.png` | 2,749,375 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-features-page.tsx; src/lib/page-evidence-images.ts |
| `public/marketing/que-product-booking.png` | 2,731,165 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-booking-engine-page.tsx; src/components/que-features-page.tsx; src/components/que-flagship-landing.tsx x2; src/components/que-why-page.tsx |
| `public/images/hero-features.png` | 2,686,120 | Hero backgrounds (public/images/hero-*.png) | src/styles.css |
| `public/marketing/que-product-customer.png` | 2,575,417 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-booking-engine-page.tsx; src/components/que-features-page.tsx; src/components/que-flagship-landing.tsx; src/components/que-why-page.tsx |
| `public/marketing/que-product-team.png` | 2,134,047 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-booking-engine-page.tsx; src/components/que-features-page.tsx; src/components/que-flagship-landing.tsx x2; src/components/que-why-page.tsx |
| `public/marketing/que-brand-after.png` | 2,132,437 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-flagship-landing.tsx |
| `public/marketing/que-pricing-preview.png` | 2,093,134 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/lib/page-evidence-images.ts |
| `public/marketing/que-product-schedule.png` | 2,012,358 | Marketing editorial/product PNGs (public/marketing/que-*.png) | src/components/que-booking-engine-page.tsx; src/components/que-features-page.tsx; src/components/que-flagship-landing.tsx x2; src/components/que-pricing-page.tsx; src/components/que-why-page.tsx |
| `public/studios/hero-day.webp` | 184,346 | Studios/salons WebP set (public/studios/) | src/components/que-studios-page.tsx |
| `public/studios/front-desk.webp` | 170,314 | Studios/salons WebP set (public/studios/) | src/components/que-studios-page.tsx |
| `public/studios/day-with-que.webp` | 114,308 | Studios/salons WebP set (public/studios/) | src/components/que-studios-page.tsx |
| `public/studios/schedule-capacity.webp` | 106,732 | Studios/salons WebP set (public/studios/) | src/components/que-studios-page.tsx x2 |
| `public/studios/day-timeline.webp` | 105,016 | Studios/salons WebP set (public/studios/) | src/components/que-studios-page.tsx |
| `public/studios/team-pay.webp` | 99,264 | Studios/salons WebP set (public/studios/) | src/components/que-studios-page.tsx |
| `public/studios/waitlist-engine.webp` | 98,544 | Studios/salons WebP set (public/studios/) | src/components/que-studios-page.tsx |
| `public/studios/member-flow.webp` | 88,104 | Studios/salons WebP set (public/studios/) | src/components/que-studios-page.tsx |



---


## Closing statement

This catalogue is a listing only. Nothing in the repository or production was touched, changed, deleted, fixed, branched, merged, or deployed. Every recommendation is for the owner's decision; the parallel fix round's overlaps are flagged in place. The features above are QUE's staged future — CMS after MVP core, agent/MCP after CMS — and the work now is gating what is exposed today until its foundation UI/UX is built.
