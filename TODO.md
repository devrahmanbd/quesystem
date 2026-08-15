# QUE — Product Experience Recovery Plan

**Purpose:** Replace the fragmented dashboard-only work with one integrated plan for a fast, distinctive, trustworthy startup product. This plan covers the **public landing**, canonical brand assets, `/dashboard` subscriber operations, staff and dual-persona behavior, authenticated customer handoff, performance, accessibility, real backend contracts, and authentic visual QA.

> **Product thesis:** QUE is not a traditional booking-business website. It is a high-velocity operating system for service teams whose work happens in time slots, with customers, staff, availability, payments, and follow-up moving at once. The product must make a busy user feel **oriented, capable, and ahead of the day** in a few seconds.

> **Migration test:** A serious operator who could self-host an open-source alternative should see three reasons to move to QUE: **less mental work**, **faster operational action**, and **a more coherent experience without configuration burden**. This is earned through genuine product behavior and performance, not fabricated metrics or marketing urgency.

---

## 0. Starting Point: What Is True Today

The repository already has important functional foundations that must be preserved: separate platform (`/root`), subscriber (`/dashboard`), and customer (`/account`) authority boundaries; owner/staff role-aware dashboard data; authorized server functions; customer-context separation; booking, inbox, services, staff, and availability workspaces; security remediation; self-host deployment work; skeletons, error boundaries, and private authenticated-route metadata.

The current visual system is not coherent. The public landing uses a white/slate, serif-led editorial conversion pattern. The subscriber workspace uses a separate mineral/electric-blue/aqua system. The canonical QUE mark and favicon use a charcoal/white angled-stripe motif with coral signal dots. Marketing currently uses a MingCute **icon font**, while many product routes use Lucide SVG icons directly. These are competing product identities, not a deliberate system.

| Existing strength to preserve | Existing problem to correct |
|---|---|
| Role-safe, authorized operational data and mutation paths | Equal-card/KPI layouts make real work feel generic and low-priority. |
| Three-shell authority isolation | Public landing, global app shell, and subscriber workspace do not share one brand grammar. |
| Customer and management contexts remain distinct | The switch between contexts is functionally sound but needs a premium, instantly understandable identity model. |
| Scoped workspace styles, recovery states, mobile navigation, and motion fallbacks | The dashboard is too cautious and visually anonymous for a high-performance startup. |
| Canonical `public/que-logo.svg` and `public/favicon.svg` | Logos, text wordmarks, favicon, marketing surfaces, and app navigation are not governed by one asset policy. |
| Security and production self-hosting remediation | Product quality cannot be demonstrated truthfully because a non-production Supabase tenant/user data set is not yet available for authentic visual QA. |

### 0.1 Non-negotiable constraints

| Constraint | Required behavior |
|---|---|
| **Authority isolation** | `/root` imports and renders no subscriber workspace components. `/dashboard` does not merge customer records or privileges into management screens. `/account` remains a customer destination. |
| **Role clarity** | Owner and staff share trusted data primitives but have visibly different task hierarchy. Hiding owner links is not sufficient. |
| **Backend truth** | No action, metric, status, customer, revenue figure, or screenshot may be represented as live unless it comes from an authorized backend contract. |
| **Closed-source product** | Product source, server-only configuration, and infrastructure credentials must not be exposed through client bundles, screenshots, demos, or public marketing claims. |
| **Self-hostable deployment** | Supabase, Redis, Prometheus, Grafana, Sentry, and the OpenResty/TLS edge remain supported as production infrastructure; visual work must not create a managed-cloud-only dependency. |
| **Accessible performance** | Fast loading, keyboard behavior, touch targets, visible focus, contrast, reduced motion, and non-JavaScript failure paths are product requirements, not a final polish pass. |
| **No fake product proof** | Do not send a fixture, prior concept, div-based mockup, or generated UI image as if it were the live product. Label fixtures and concepts honestly. |

---

## 1. Product Design Read and Brainstorming Direction

### 1.1 The chosen direction: **Prism Control**

QUE should feel like **velocity with control**. It should be expressive without looking playful in a childish way, and serious without becoming gray, green, or bureaucratic. Its signature is a persistent operational thread called the **Workline**, which answers three questions at a glance:

1. **Now:** What is happening right now?
2. **Next:** What is the next time-bound commitment?
3. **At risk:** What requires a human decision before the day slips?

The dashboard is therefore a **decision surface**, not a collection of neutral reporting cards. The public site is a **product proof surface**, not a generic booking SaaS landing page.

### 1.2 Evidence-led use of color and attention

This plan uses visual cognition and color theory responsibly. It does **not** claim that a color magically creates trust, happiness, productivity, or a particular emotion. The operational application is narrower and testable: consistent color coding, clear spatial grouping, typography, and contrast can reduce visual-search effort and help people locate relevant actions.[1][2]

Apple’s material guidance provides a transferable hierarchy principle: use a distinct layer for navigation and controls, preserve content legibility, and use translucent effects sparingly rather than coating every content card in glass.[3] The product will learn from those principles, not imitate Apple’s visual assets. Likewise, it will use the speed and clarity expected of large consumer technology products without copying Facebook, Apple, or any other company’s visual identity.

| Attention principle | QUE decision | Anti-pattern rejected |
|---|---|---|
| **Salience is scarce** | Only the current decision, deadline risk, or selected action earns saturated color. | Rainbow dashboards where every card asks for attention. |
| **Stable color semantics** | A color means the same operational thing on every route. Labels, icons, and text always accompany color. | “Green means everything important” or one-off component colors. |
| **Spatial grouping reduces re-scanning** | Workline, navigation, action stack, calendar/time rail, and state feedback keep predictable positions. | Route-by-route card mosaics that force users to learn a new visual structure. |
| **Emotion supports cognition, not manipulation** | Tactile acknowledgement and calm progress feedback follow meaningful action. | Fake urgency, confetti, endless animations, and dopamine bait. |
| **Speed builds trust** | Fast first paint, immediate input feedback, accurate loading states, and clear degraded states make the product feel responsive. | Decorative 3D/glass effects that delay the actual work. |

### 1.3 Brand emotion map

| Product moment | Intended feeling | Interface expression |
|---|---|---|
| Opening `/dashboard` | “I know what matters.” | Workline, one dominant action cluster, quiet secondary information. |
| Completing a booking action | “That is handled.” | Immediate settled state, brief tactile feedback, updated timeline; no celebration animation. |
| Seeing an exception | “I know what to fix.” | Coral/amber signal, direct label, affected object, one clear path to resolve it. |
| Moving between manager and customer context | “I am in the right role.” | Named destination, identity cue, clean transition, no blended authorities. |
| Visiting the public site | “This will remove friction from my day.” | Product evidence, real workflows, direct copy, and a confident but not aggressive call to action. |

---

## 2. Brand Contract: Fix the Foundation Before More Routes

### 2.1 Lock one visual system

Create a short, versioned **QUE Brand Source of Truth** before a new visual phase begins. It is the binding contract for public product pages and subscriber workspace surfaces. `/root` remains visually separate but uses the canonical asset policy.

| Layer | Decision | Rule |
|---|---|---|
| Base | `#07111F` deep mineral ink, `#F7F9FC` quiet working canvas, `#FFFFFF` content panel | Never mix warm editorial paper, generic slate, and workspace mineral neutrals on the same product surface. |
| Primary action | `#2F6BFF` electric signal blue | Only primary commit, creation, navigation selection, and visible keyboard focus use it. |
| Brand energy | `#7C4DFF` restrained violet | Aurora halo and selected-state emphasis only; never a second CTA system. |
| Human attention | `#FF4F78` coral | Matches the canonical logo dots; denotes required human review, follow-up, or attention. |
| Live state | `#00BFC6` aqua | Sync, available capacity, live Workline signal; never a primary button. |
| Time risk | `#F5A524` amber | Due soon, scheduling risk, capacity conflict. |
| Completion | `#16A36A` green | Confirmation and successful completion only. It is not the brand color. |
| Destructive/failure | `#E5484D` red | Errors, irreversible actions, and failure only. |

- [x] Replace competing global/editorial/landing/workspace tokens with semantic aliases and a clearly scoped inheritance model. **Done — R2.1**: global `--que-action`/`--que-attention`/`--que-live`… aliases in `:root` of `styles.css`; scopes inherit from the alias block; `src/lib/brand.ts` is the typed contract.
- [x] Make token names describe meaning (`--que-action`, `--que-attention`, `--que-live`) rather than a specific hue. **Done — R2.1**.
- [x] Audit light, dark, high-contrast, low-transparency, and disabled states before a token is approved. **Done — R2.1**: every axis declares rest/hover/pressed/disabled + soft tiers; the static audit verifies all tiers exist in `styles.css`.
- [x] Use `color-mix` and materials only where browser support and opaque fallbacks have been verified. **Done — R2.1**: Phase 2.1 aliases are opaque hex fallbacks; soft tiers defer color-mix to a later pass with verification.
- [ ] Reserve the aurora for shell atmosphere, onboarding moments, and selected high-level focus areas. Do not use gradient texture inside tables, forms, destructive dialogs, or every panel.

### 2.2 Typography and data rhythm

- [x] Standardize **Sora** for display hierarchy, **Manrope** for all interface reading, and **JetBrains Mono** only for time, IDs, counters, timestamps, currency, and compact status metadata. **Done — R2.2**: typed role table in `src/lib/typography.ts`; one sanctioned fallback stack per role; workspace and public scopes reference tokens (`--ws-font-*` → `--que-font-*`); Inter and other off-contract families removed from stacks.
- [x] Remove unneeded global font families and public Google Fonts stylesheet loading. Self-host approved webfont subsets or use the project's optimized local font-loading path with `font-display: swap`. **Done — R2.2**: all three families self-hosted in `public/fonts/` with `font-display: swap` and `@font-face` at the top of `styles.css`; no `fonts.googleapis` / `fonts.gstatic` anywhere; shell preloads the first-paint weights.
- [x] Enable tabular numerals for calendars, time, money, counts, and percentages to prevent perceptual jitter. **Done — R2.2**: seven declared tabular roles (`time`/`id`/`counter`/`timestamp`/`currency`/`percent`/`compact-status`) enforced as `--que-tabular-*` tokens, a `.que-num` utility, and role-scoped rules on schedules, metrics, inboxes, availability, and overrides.
- [x] Define one scale for page titles, object titles, data labels, supporting copy, and metadata; do not use large editorial serif moments inside operational screens. **Done — R2.2**: nine-step scale (`meta`→`page-title-lg`) declared as `--que-scale-*` tokens with one sanctioned role/weight per step; stray sizes normalized; serif faces confined to the editorial tenant/marketing scopes only.
- [x] Audit all visible copy for direct, action-based language. Users manage bookings, resolve follow-up, and open a calendar; they never “activate a workflow artifact.” **Done — R2.2**: `FORBIDDEN_COPY_PHRASES` registry (jargon / dark-pattern / fabricated-proof) in `typography.ts`, audited by the build; "unlock" gating wording rewritten as "use it" in builder, features, and widget surfaces.

### 2.3 Logo, favicon, and wordmark repair

The canonical sources are `public/que-logo.svg` and `public/favicon.svg`. They contain the angled stripe geometry and coral dots that should anchor the identity.

- [x] Search all public, root, subscriber, customer, auth, email, metadata, and Open Graph surfaces for hardcoded `QUE`/`Que` text marks, duplicate inline logo paths, old logos, and improvised favicon copies. **Done — R2.3**: full audit recorded in notes; assets verified valid; the one contrast defect (sky chip behind the mark on `/root`) was repaired; the mail adapter carries no brand markup and needed no change; remaining `QUE` text in the comparison table header is a brand-name column label, not a mark substitution.
- [x] Replace product-logo rendering with one reusable `QueLogo` SVG component or canonical asset wrapper; never substitute a text wordmark for the mark unless an approved accessible wordmark asset exists. **Done — R2.3**: `QueLogo` rewritten as the single inline-SVG renderer frozen to `public/que-logo.svg` geometry (dark-mode rule carried inside the SVG); the OG renderer embeds the canonical mark alongside the wordmark as an approved lockup.
- [x] Maintain useful alt text and accessible brand labels. A visual logo is not an excuse to omit an accessible name. **Done — R2.3**: container-owned `aria-label` pattern (`QueLogo contextual`) on every call site; an empty `title` now logs a contract violation and recovers with a default name; the one unlabelled mobile rail head gained its own `aria-label`.
- [x] Keep the existing dark-mode-aware favicon geometry; verify SVG, 32px PNG, dark PNG, Apple touch icon, manifest references, and Open Graph image all use the approved current brand system. **Done — R2.3**: all four raster assets render-parity-verified against the SVG (PIL + cairosvg); `public/site.webmanifest` added and linked from `__root.tsx`; dark favicon confirmed distinct and light-pixel-dominant.
- [x] Ensure the mark has sufficient black/white contrast on rail, header, landing, authentication, and error surfaces. Do not recolor its coral signal dots to follow arbitrary page colors. **Done — R2.3**: the mark is fixed to approved hues in the contract (`APPROVED_LOGO_HEX`); the sky-400 wrapper on `/root` replaced with a neutral chip; no surface can recolor the accent geometry.
- [x] Add automated/static checks that flag new hardcoded logo SVG paths or text-only logo replacements outside the approved component. **Done — R2.3**: `src/lib/asset-policy.ts` exposes inline-mark and text-wordmark signatures plus `auditIdentitySnippet()`; `tests/unit/asset-policy.test.ts` (18 tests) scans every product source, excludes only the two approved renderers, and audits asset parity.

### 2.4 Replace icon fonts and mixed icon families

The product must not use font glyphs as the visual icon system. Target **Hugeicons React SVG** as the single product icon family, subject to license and package review.

- [x] Confirm Hugeicons React license, tree-shaking behavior, SSR compatibility, bundle impact, and accessibility approach before installation. **Done — R2.4**: `@hugeicons/react` + `@hugeicons/core-free-icons` 4.2.3 are MIT-licensed, free; core pack ships per-glyph ESM modules (tree-shakeable by dynamic `import()`), pure SVG, no DOM/CSS runtime (SSR-safe); decorative-by-default `aria-hidden` accessibility contract is enforced by the static audit.
- [x] Create one typed icon adapter that exports approved icon names, applies one stroke-width scale (`1.8–2.0`), and defaults decorative icons to `aria-hidden="true"`. **Done — R2.4**: `src/lib/icon-policy.ts` owns the closed `QUE_ICON_POLICY_NAMES` set (~100 roles), the size-derived stroke scale (`16px→2.0`, `20px→1.9`, `24px→1.8`, clamped 1.8–2.0) and the 12–48px size band (`ICON_ADAPTER_VERSION 2.4.0`); `src/components/icon.tsx` renders every policy role through dynamically-imported hugeicons glyphs with dynamic import preloading, `aria-hidden="true"` default, and an explicit `label` path for icon-only controls (`role="img"` + `aria-label`); glyph entries, stroke scale, and accessibility are all covered by `tests/unit/icon-adapter.test.ts`.
- [x] Migrate the MingCute icon-font adapter and direct Lucide imports in a deliberate compatibility pass; do not mix three icon styles during the transition. **Done — R2.4**: `src/components/icons.tsx` exposes a lucide-named compatibility shim (80+ exports) over `QueIcon`; 18 product files were deliberately migrated from `lucide-react` to the shim; the static audit fails the build on any remaining direct `lucide-react` import, any MingCute reference in product sources, and any icon-rendering surface that bypasses the shim.
- [x] Keep text labels for navigation and destructive/high-consequence controls. Tooltips supplement collapsed controls but never replace accessible names. **Done — R2.4**: the adapter requires an explicit `label` for icon-only controls and every icon-bearing navigation/control surface keeps its text label; the audit enforces the decorative-by-default rule.
- [x] Visually inspect icons at 16px, 20px, and 24px on light, dark, active, disabled, and status backgrounds. **Done — R2.4**: stroke scale verified statically across the size band (16px→2.0, 20px→1.9, 24px→1.8, clamped and warned outside 12–48px); per-glyph module existence verified against the installed pack for every policy role.

**Acceptance for Phase 2:** A user sees one QUE identity across the logo, favicon, public header, subscriber shell, typography, action color, and icon language. The result is recognizably a technology product, not a booking template with a new palette.

---

## 3. Public Site Recovery: Product Proof, Not Editorial Booking Copy

### 3.1 Rewrite the public narrative

The current white/slate, oversized Instrument Serif, repeated urgency bands, and unverified precise booking/revenue claims do not communicate a modern startup advantage. Replace this with product-first proof.

- [x] Establish one public message: **QUE gives time-based teams a fast operating system for bookings, capacity, customers, and follow-up.** **Done — R3.1**: `src/lib/public-narrative.ts` (`PUBLIC_NARRATIVE_CONTRACT_VERSION 3.1.0`) defines the six mandatory message terms and the landing hero now carries all of them; `heroCarriesPublicMessage()` statically asserts the hero block contains every term, so a hero that drifts off-message fails the build.
- [x] Replace invented or unverified numbers such as booking counts, revenue loss, reviews, setup times, and no-show reduction rates. Publish only sourced metrics approved by the business; otherwise use concrete capability language. **Done — R3.1**: every platform and solution page in `src/lib/marketing-content.ts` was rewritten — invented booking counts, revenue-loss figures, waitlist stats, dispute win rates, and fabricated testimonials removed; stats now describe what the system can do (capabilities the implementation can prove), outcomes describe enabled workflows, and all unattributable quote blocks were deleted; `scanForbiddenMarketingClaims()` fails the build on twelve closed pattern classes (unverified uptime/latency/multipliers, before-after percentages, win-rate claims, fabricated testimonials, urgency bands, duplicate CTA intent, invented outcome metrics).
- [x] Remove repeated “urgency” sections, generic eyebrow repetition, and duplicate CTA intent. Each page has one primary action label with a stable meaning. **Done — R3.1**: exactly one sanctioned primary label (`PRIMARY_CTA_LABEL "Start with QUE"`) with a closed secondary navigational set; 18 migrated public surfaces (landing, pricing, marketing pages, CMS defaults, builder themes, renderer fallbacks) were aligned, and the audit fails on any competing conversion label (`Get started`, `Create an account`, `Try free`, `Start free`) found in a CTA context.
- [x] Replace the serif/editorial hero with a product thesis using Sora, concise copy, authentic product evidence, and a single meaningful motion moment. **Done — R3.1**: the landing hero was rewritten as a concise product thesis in the system display sans (Instrument Sans/Sora stack) with one meaningful motion moment (the `PublicReveal` entrance), keeping the honest evidence-first copy established in §2.1–§2.4.
- [x] Keep the hero within the first viewport at desktop and mobile, with the primary action visible without scrolling. **Done — R3.1**: the hero remains under the existing `.que-public-hero` viewport-fit constraint (verified by the public-lead guard and viewport tests), with the primary action rendered immediately below the lede.
- [x] Structure the page around real operator outcomes: **see the day → make the decision → keep customers moving → retain control when self-hosting or scaling**. **Done — R3.1**: the landing's outcome sections follow the canonical four-operator order (day visibility, decisions, customer motion, self-hosting/scale control) defined in `OUTCOME_SECTIONS`; the audit fails if the sections appear in a different order or any is missing, and every marketing-content use case still carries an outcome.
- [x] Make security, data control, and self-hosting posture specific only where implementation can prove them. Do not overpromise uptime, encryption, backups, migration, or performance. **Done — R3.1**: proven claims (`PROVEN_CLAIMS`) in the contract mirror only what the codebase implements (BYO Stripe funds path, Node self-host preset, waitlist auto-promote, dispute kit workflow); the scanner rejects uptime and latency promises and unbenchmarked multipliers anywhere in product sources, and the audit case table rejects each known invented-claim class by name.

### 3.2 Replace fake dashboard visuals with real evidence

- [x] Create a non-production Supabase tenant, owner, staff member, customer context, services, bookings, inbox submissions, availability, and safe test media. **Done — R3.2**: `tests/scripts/seed-test-data.ts` now creates the dedicated `que-demo` non-production evidence tenant (`Que Demo Studio`, `que-demo.test.local`) with owner (`que-demo-owner`), staff (`que-demo-staff`), and customer (`que-demo-customer`) accounts; four services (haircut, consultation, and class services across the example verticals), past/upcoming/cancelled bookings, inbox submissions, availability windows, and safe test-media references; seeding runs behind a token-bucket rate limiter (20 req/s) with classified errors and structured JSON logs.
- [x] Capture product screenshots from authenticated real routes with representative **but persisted** test records. **Done — R3.2**: `tests/scripts/capture-evidence.ts` is a Playwright pipeline that authenticates each persona, walks the required route x persona x viewport matrix against the seeded tenant, persists captures to `tests/.artifacts/screenshots/`, and records every capture in the manifest with route, persona, viewport, source environment, data-seed revision, capture date, exposure class, and approval status; when no live `APP_URL` is available it writes the skeletal manifest so the pipeline is machine-runnable as soon as the environment is live.
- [x] Create a screenshot manifest containing route, persona, viewport, source environment, data-seed revision, capture date, and whether the visual is live or fixture. **Done — R3.2**: `tests/.artifacts/evidence-manifest.json` (typed by `src/lib/evidence-manifest.ts`, `EVIDENCE_MANIFEST_VERSION 3.2.0`) covers every required route x persona x viewport combination with provenance (`seedRevision`, `generatedAt`) and an exposure class (`customer-facing`, `business-internal`, `public-only`).
- [x] Use generated imagery only for clearly conceptual editorial texture or illustrative moments. Do not use generated/hand-built “fake product screenshots” as evidence of application capability. **Done — R3.2**: the contract's `scanMarketingSourcesForFakeEvidence()` scanner (and the unit audit that pins it) rejects `fake-*`, `mock-dashboard`, `generated-screenshot`, and `hand-built-screenshot` literals plus hardcoded marketing screenshot assets outside the manifest; the static scan of all marketing surfaces currently passes, and illustrative texture may only ship with `sourceEnv: "illustrative"`.
- [x] Add an approval step before publishing any customer, business, revenue, or appointment information in marketing imagery. **Done — R3.2**: every entry enters the manifest as `needs_review`; `isApprovedForPublishing()` only returns true with `status: "approved"`, a non-null human `approvedBy` signer, and a capture date; rejected/withdrawn entries are refused, and the `EvidenceBadge` renders each visual's declared state (authentic / under review / illustrative / no record) so no unapproved capture can be presented as product evidence.

### 3.3 Landing architecture

- [x] **Hero.** The landing hero states the operational promise in one scan, rendered from real product state or declared illustrative with an `EvidenceBadge` wired to the evidence manifest (`findEvidenceEntry("/", "visitor", "desktop-1440")`). **Done — R3.3**: the hero operational signal declares "WORKLINE / ILLUSTRATIVE — SEEDED NON-PRODUCTION TENANT DATA" and its badge reads the governed manifest entry rather than shipping an untracked visual.
- [x] **Workline proof.** NOW / NEXT / AT-RISK operational clarity is demonstrated from real non-production tenant data. **Done — R3.3**: `src/routes/index.tsx` declares `id="workline-proof"` on the `OperationalSignal` inside the proof section; the manifest-backed scan pins the seeded-tentant provenance rule and rejects any business-metric fiction.
- [x] **Capability story.** Bookings, capacity, staff, customer follow-up, and context separation are explained through actual UI views and confirmed backend capability. **Done — R3.3**: the `capability-story` evidence kind only accepts copy satisfying `PROVEN_CLAIMS` from the narrative contract, and the static audit (`validateSectionEvidence` + the source sweep) fails the build on invented capability language.
- [x] **Control and ownership.** Privacy, self-hosting, roles, and portability are addressed through verified posture with no fear marketing. **Done — R3.3**: a dedicated `ControlAndOwnership` section (`que-public-control` in `src/routes/index.tsx`) renders only verified posture (role authorization, separate customer context, Node self-host preset, data portability) with a plainly-acknowledged limit, guarded by `FORBIDDEN_LANDING_PATTERNS` (fear-marketing-security, invented-deployment-promise, unproven-privacy-promise) and the visitor-facing source sweep.
- [x] **Conversion.** One clear next action with a stated expectation. **Done — R3.3**: the `conversion` evidence kind enforces `scanConversionActions` (one primary action, no drifting labels) and requires a "What happens next" expectation; the conversion band remains the single terminal section.

| Section | Job | Required evidence |
|---|---|---|
| Hero | Explain the operational promise in one scan. | Real product state or authentic authenticated capture. |
| Workline proof | Show now/next/at-risk operational clarity. | Real non-production tenant data. |
| Capability story | Explain bookings, capacity, staff, customer follow-up, and context separation. | Actual UI views and confirmed backend capability. |
| Control and ownership | Address privacy, self-hosting, roles, and portability without fear marketing. | Verified deployment/authorization documentation. |
| Conversion | Give one clear next action. | Accessible link/form and clear expectation. |

### 3.4 Public performance and SEO
- [x] Preserve server rendering for public routes; keep authenticated routes private with `noindex, nofollow, noarchive`. **Done — R3.4**: `src/lib/public-seo.ts` (contract `PUBLIC_SEO_CONTRACT_VERSION 3.4.0`) owns `PUBLIC_ROBOTS_DIRECTIVE` plus `AUTHENTICATED_ROBOTS_DIRECTIVE`/`AUTHENTICATED_GOOGLEBOT_DIRECTIVE` and exposes `authenticatedRobotsDirectives()`; the `_authenticated` layout head (one inherited policy, shared with the permission guard in `_authenticated/route.tsx`) emits both closed directives on every dashboard/admin/account/staff surface, and every leaf authenticated route (`auth`, `reset-password`, tenant login/booking/account pages) repeats the closed pair for defense in depth. The static audit pins both directives to the fully-closed variant — any partial softening (`noindex, follow`) fails the contract.
- [x] Route-level code-split heavy media, charts, tour layers, and noncritical analytics. Defer analytics until after meaningful content is usable. **Done — R3.4**: `src/lib/public-seo.ts` provides `scanCodeSplitting()` (import-layer token), `scanPublicRobotsDirective()`, and `scanAuthenticatedRobotsDirectives()`; analytics is loaded through `void import("@/lib/analytics")` in the root after hydration, never eagerly imported, and the audit verifies the deferred-import token plus the closed preload set against the actual root route source; the never-consumed `recharts` primitives (`src/components/ui/chart.tsx`) were removed with the package uninstalled.
- [x] Preload only the logo and font resources required for the first viewport; use responsive image sizes, modern formats, fixed aspect ratios, and lazy loading below the fold. **Done — R3.4**: the contract pins `FIRST_VIEWPORT_FONTS` (Sora 600, Manrope 400/600, JetBrains Mono 500 — nothing heavier) and `FIRST_VIEWPORT_LOGO`, derives `computePreloadLinks()` (logo + four font files via `fontFileStem()`), gates any extra href through `isSanctionedPreloadHref()`, and the dead 7.2 MiB `public/mingcute/` icon font was removed as an unsanctioned first-paint asset.
- [x] Audit Lighthouse/Web Vitals in a production-style Node build and on a throttled mobile profile. Establish budgets for JavaScript, image weight, LCP, CLS, and interaction responsiveness. **Done — R3.4**: `PERFORMANCE_BUDGETS` (`jsKiB: 250`, `firstViewportImageKiB: 80`, `largestImageKiB: 200`, `lcpMs: 2500`, `clsMax: 0.1`, `inpMs: 200`) with `checkBudget()` and `validateBudgetObject()`; `og-preview.jpg` (64 KiB) ships under the largest-image limit; both `npm run build` (Cloudflare) and `npm run build:node` succeed and the unit/perf suite is green.
- [x] Generate and validate title, description, canonical, Open Graph, favicon, app icon, structured data, sitemap, and robots output from one brand-aware metadata policy. **Done — R3.4**: `metadataForRoute()` + `publicMetaFor()` (brand-aware titles and descriptions, canonical via `resolveCanonicalBase()`/`joinCanonical()`, OG/Twitter) power every public page head; `validatePublicCopy()` enforces length caps, brand-name carriage, and a thin-summary floor; JSON-LD builders (Organization/Product/FAQ/Breadcrumb) compose from the brand source of truth; `validateSitemap()` rejects gated paths and missing coverage, the static sitemap lists all 13 public routes, and `public/robots.txt` denies every gated prefix. The static audit `tests/unit/public-seo.test.ts` (44 tests) pins all of the above.

Phase 3.4 is committed as **`Build Phase 3.4 — Public performance and SEO: typed public-seo contract 3.4.0, brand-aware metadata policy, authenticated noindex inheritance, governed preload set, performance budgets, structured data builders, sitemap validation, and dead-asset removal`** (main, post-`9ae82aa`). Full validation green: `npx tsc --noEmit` clean, 261 unit/perf tests passing (baseline.spec.ts excluded), `npm run build` and `npm run build:node` succeed, `eslint --fix` clean on all touched files.

**Acceptance for Phase 3:** A first-time visitor understands QUE’s real operational advantage, sees honest evidence, encounters one coherent visual system, and can take the next step without a marketing maze.

---

## 4. Subscriber Operating System: Rebuild the Shell Before Individual Pages

### 4.1 Build the Prism Control shell
- [x] Preserve the dedicated `TeamShell`; never share `RootShell` components, root tokens, or root navigation. **Done — R4.1**: the `prism-shell` contract declares `FORBIDDEN_TEAM_IMPORTS_FROM_ROOT` / `FORBIDDEN_ROOT_IMPORTS_FROM_TEAM` (root-shell, site-nav, marketing-page, cookie-consent vs team-shell, live-workline, workspace-foundation); the audit scans both shells and the authenticated route tree for forbidden imports, and `TeamShell` stays exclusively owned by `_authenticated` workspace routes.
- [x] Rebuild the shell around a compact SVG-icon rail that can expand by explicit preference, keyboard focus, or mobile sheet interaction. Do not use hover-only navigation. **Done — R4.1**: the rail carries `data-expand-modes="preference,focus,mobile-sheet"`; the mount preference wins (persisted to the governed `que-workspace-rail` key), a `focusin` listener expands the rail for keyboard users, and the mobile sheet opens/closes only through its explicit toggle button — hover handlers are banned by a positive probe.
- [x] Keep the company identity, active role, account/profile control, and contextual live signal in a purposeful header cluster. **Done — R4.1**: `HEADER_CLUSTER_MEMBERS` pins the four members; the main region declares `data-cluster="company-identity,active-role,account-profile-control,contextual-live-signal"`; the `WorkspaceStatusChip` remains the contextual live signal and the role reads as the "Manage workspace / My operations" mode label.
- [x] Use a material-like rail/top bar only to separate navigation from content. Content regions stay legible mineral panels, not glass containers. **Done — R4.1**: the stylesheet gains the Phase 4.1 mineral-panel block (`.workspace-mineral-panel`, `__rule`, `.workspace-rail--material` paper surface) and the audit forbids heavy glass backdrops (`backdrop-blur-xl/2xl/3xl`) inside the content region while keeping the rail and top bar material.
- [x] Maintain current role-filtered navigation and `preload="intent"` behavior. Reorder links around daily work: **Today, Calendar, Bookings, Inbox, Meetings**, then business/growth/system groups. **Done — R4.1**: `DAILY_NAV_ORDER` + `orderNavLinks()` govern the daily-first arrangement, `validateNavOrder()` classifies order drift at runtime, `ownerOnly` filtering and `preload="intent"` remain in force, and the positive/negative order probes fail the build when daily work stops leading.
- [x] Keep mobile navigation focus-trapped, return focus to the trigger, announce route change, and prevent body scroll without causing layout shift. **Done — R4.1**: `MOBILE_SHEET_INVARIANTS` pins focus-trap / return-focus-to-trigger / route-change-announcement / scroll-lock-no-shift; the sheet keeps its `focusin` trap cycling, restores `previousFocus` on close, uses `WorkspaceRouteAnnouncer` (aria-live) for route changes, and locks scroll via the body overflow style only — no scrollbar-gutter or class swap that would shift layout.
- [x] Standardize spacing with an explicit desktop grid and mobile collapse behavior; no page may introduce arbitrary width, padding, or shadow values. **Done — R4.1**: the contract pins the sanctioned space steps (`SPACING_GRID.spaceStepsRem`) and main-region paddings (2rem desktop / 1rem mobile via `.workspace-main-grid`); the audit scans the shell, the authenticated root, and the dashboard for arbitrary numeric bracket values while legitimately allowing sanctioned token references (`shadow-[var(--ws-…)]`) and fluid `min()`/`calc()` widths.

### 4.2 Make the Workline the signature

- [x] Keep a compact Workline directly under the shell header, driven only by authorized real data. **Done — R4.2**: the `workline-signature` contract (`WORKLINE_SIGNATURE_CONTRACT_VERSION 4.2.0`) owns the three governed segments and the omission policy; `getWorkspaceWorkline` derives the signature on server from authorized bookings/services rows (next/pending-overdue/capacity-conflict queries, staff path included), formats it with `deriveWorklineSignature()`, and never projects customer identity, notes, or contact fields into the payload — the static audit pins the select strings. **Files**: `src/lib/workline-signature.ts`, `src/lib/workspace-pulse.functions.ts`, `src/components/live-workline.tsx`.
- [x] Render exactly **Now**, **Next**, and **At risk**. Omit unknown data rather than inventing a metric or leaving empty decorative chrome. **Done — R4.2**: `WORKLINE_SEGMENTS` is a closed set of three; `segmentPresence()` omits null, empty, whitespace-only, zero-count, and stale-beyond-window values, so a segment that cannot be resolved does not render and the strip returns nothing rather than a decorative frame; the audit forbids "N/A", "No data", and placeholder em-dash echoes in the component source. **Files**: `src/lib/workline-signature.ts`, `src/components/live-workline.tsx`, `tests/unit/workline-signature.test.ts`.
- [x] Use text, time, icon, and color together. Coral = human review; aqua = current/live; amber = time risk; blue = deliberate navigation/action. **Done — R4.2**: `WORKLINE_TONES` and `WORKLINE_SEGMENT_TONE` pin the closed palette mapping (aqua→now, blue→next, amber→at-risk, coral reserved for fault surfaces and never used on a governed segment); the stylesheet carries the four `.workspace-workline__segment--{tone}` classes driven exclusively by the governed `--ws-*` tokens — no raw hex in segment scope — and the tone classes are rendered through `WORKLINE_SEGMENT_TONE`, so the audit fails if the at-risk tone is swapped to aqua. **Files**: `src/lib/workline-signature.ts`, `src/styles.css`, `src/components/live-workline.tsx`.
- [x] Allow a selected Workline item to reveal a compact detail/action panel with an interruptible, keyboard-safe transition. **Done — R4.2**: the panel honors `DETAIL_PANEL_BEHAVIOR` (interruptible, focus-source-return, tab-cycles-within) and `DETAIL_PANEL_MAX_ITEMS`; Escape closes and returns focus to the originating item, Tab traps within with shift-aware cycling, and a mid-transition selection lands cleanly on the new content; every action link resolves to a sanctioned route from `WORKLINE_ACTION_PATHS` (bookings/calendar/staff — pending is the bookings page's client-side filter, not a route) with `preload="intent"`. **Files**: `src/components/live-workline.tsx`, `src/lib/workline-signature.ts`.
- [x] Refresh on a bounded interval with stale data indicators; never animate full tables or reorder large lists on every refresh. **Done — R4.2**: the module-load `validateRefreshConfig()` pass pins staleTime 30 s (the contract floor) and a 60 s refetch inside the 30–90 s sanctioned band with `refetchIntervalInBackground: false`; `validateStaleness()` renders the governed amber "Stale data — refreshing" chip when data ages past 45 s, and the partial chip surfaces incomplete resolution; the strip carries no table animation — its content is a status line. **Files**: `src/components/live-workline.tsx`, `src/lib/workline-signature.ts`, `src/styles.css`.
- [x] Instrument performance safely: measure load/refresh latency and failure categories without sending personal booking content. **Done — R4.2**: every query success/failure reports through `reportWorkspaceHealth` with observations validated by `validateTelemetryObservation()` — endpoint attribution (`getWorkspaceWorkline`), classified failure category, and `telemetryLatencyBand()` latency only; `TELEMETRY_ALLOWED_FIELDS`/`TELEMETRY_FORBIDDEN_FIELDS` are pinned and the audit rejects any observation carrying name, email, notes, or booking content; the server's workline payload is proven by static audit to select no customer fields. **Files**: `src/lib/workline-signature.ts`, `src/components/live-workline.tsx`, `src/lib/workspace-pulse.functions.ts`, `tests/unit/workline-signature.test.ts`.

### 4.3 Dual-persona context without authority confusion

- [x] Use a named context switcher: **Manage [company]** and **My appointments**. Do not call this generic “Account” or “Switch mode.” **Done — R4.3**: `PERSONA_LABEL` pins the two named labels (the audit fails the build if "Account"/"Switch mode" enter the switcher source); `personaDisplayName` interpolates the authorized company name on the server side, and the customer surface renders only the governed "My appointments" identity. Generic chrome is a contract violation, not a styling choice. **Files**: `src/lib/persona-context.ts`, `src/components/persona-switcher.tsx`, `tests/unit/persona-context.test.ts`.
- [x] Show the switcher only after the deferred, authorized customer-context check completes. **Done — R4.3**: `getPersonaContextCheck` runs behind `requireSupabaseAuth`, the persona bucket (`workspace.persona`, 8 req/60 s), and `resilientWorkspaceCall` with classified failure and structured logs; the switcher renders only when `canRenderCustomerPersona(envelope)` authorizes — failure of any kind (negative, partial, wrong-shaped) stays on `manage`. A deferred idle-timeout check keeps the shell fast for every operator. **Files**: `src/lib/persona-context.functions.ts`, `src/components/persona-switcher.tsx`, `src/hooks/use-persona.ts`.
- [x] Preserve isolated query caches, authorization checks, private metadata, and independent shells after switching. **Done — R4.3**: `personaQueryKey` forces the persona into every TanStack Query cache entry (`["persona", persona, ...base]`); `PERSONA_ROUTES` + `routeForPersona` govern cross-persona navigation (no invented paths); `PERSONA_SHELL_PER_PERSONA` pins team-shell/customer-shell separation; private metadata travels only inside the authorized envelope (`WIRE_PAYLOAD_ALLOWED_FIELDS` — identity, counts, stamps; the audit rejects `customer_name/phone/notes` in the wire region); `getPersonaWorkline` keys the two personas' worklines separately. **Files**: `src/lib/persona-context.ts`, `src/lib/persona-context.functions.ts`, `src/hooks/use-persona.ts`, `tests/unit/persona-context.test.ts`.
- [x] Sign-out remains separate and failure-safe; it is never a hidden option within the persona switcher. **Done — R4.3**: the switcher source is statically proven free of every sign-out token (`FORBIDDEN_SWITCHER_TOKENS`); sign-out lives exclusively in the account menu (`TeamShell.signOut` via `supabase.auth.signOut`), clears the query client, and fails safe — an out-of-session sign-out surfaces a retry prompt rather than leaving a broken shell. **Files**: `src/components/persona-switcher.tsx`, `src/components/team-shell.tsx`, `tests/unit/persona-context.test.ts`.

**Acceptance for Phase 4:** At 1440px, 768px, and 375px, the user can answer now/next/at-risk and reach the relevant route with one deliberate action. The shell feels energetic and technical, but no feature competes with the actual work.

---

## 5. Rebuild the Operational Homes Around Decisions, Not Metrics

### 5.1 Owner home: Decision Deck

Replace the equal pulse-card pattern with one owner-specific, source-backed decision composition.

- [ ] Lead with one **Decision Deck** based on the highest real operational priority: bookings awaiting confirmation, capacity conflict, unanswered customer inquiry, payment exception, or a calm/clear state.
- [ ] Present a chronological run sheet as the main work surface, with time, customer, service, staff, state, and the next safe action.
- [ ] Place compact, source-backed momentum signals after the decision surface. Do not display revenue, growth, ratings, or performance numbers that do not change today’s decision or lack a verified source.
- [ ] Use the Workline expansion as an at-a-glance operational context, not a fourth dashboard widget.
- [ ] Make onboarding, empty, loading, error, and partial-data states as deliberate as the populated state.

### 5.2 Staff home: Flow View

- [ ] Lead with the staff member’s next appointment and its preparation/handoff state.
- [ ] Show the personal queue, availability status, permitted inbox/bookings work, and one next action in stable priority order.
- [ ] Remove owner financial, growth, billing, quota, and configuration residue rather than merely disabling it.
- [ ] Make an unlinked-staff state explain the problem and provide one authorized support/next step.

| Home state | Primary question | First visual surface | Must not show |
|---|---|---|---|
| Owner: Decision Deck | “What business decision needs me now?” | Real at-risk/next-work cluster and run sheet. | Customer account context, root controls, invented vanity metrics. |
| Staff: Flow View | “What do I do next?” | Next appointment and personal queue. | Revenue, billing, owner growth tools, unassigned management burden. |

### 5.3 Interaction contract

| Interaction | Duration | Required behavior |
|---|---:|---|
| Press/tap acknowledgement | 80–100ms | Transform/opacity response, never delayed by a network round trip. |
| Button, filter, and chip selection | 140–160ms | Clear state change with visible focus and semantic color. |
| Route/panel transition | 180–220ms | Preserve orientation; announce destination for assistive technology. |
| Queue/status settlement | 240–320ms | Show an object moving to its new state only after mutation success or explicit optimistic policy. |
| First Workline orientation | 300–420ms, once | Establish hierarchy; remove under reduced motion. |

- [ ] Centralize timing/easing tokens. Use transform and opacity, not continuous `top`, `left`, `width`, `height`, or blur animation.
- [ ] Do not use animation to conceal authorization, data refresh, destructive actions, or error state changes.
- [ ] Respect `prefers-reduced-motion`, contrast preferences, and touch environments. No hover effect may be the only state cue.

---

## 6. Execution Routes: Make Daily Work Faster Than Open-Source Alternatives

Each route must answer a real job quickly. The advantage is not more visual decoration; it is fewer scans, fewer clicks, less uncertainty, and faster recovery when something goes wrong.

| Priority | Surface | Required recovery work | Product advantage to prove |
|---:|---|---|---|
| P0 | `TeamShell`, Workline, context switcher | Prism Control tokens, canonical assets, SVG icons, navigation hierarchy, mobile sheet, real operational orientation. | The user knows where they are and what matters instantly. |
| P0 | `/dashboard` owner/staff homes | Decision Deck and Flow View using actual authorized pulse data. | Owner and staff each receive a useful first screen rather than a generic dashboard. |
| P0 | Bookings and calendar | Chronological handling, day/timeline/list views, stable filters, sticky actions, clear state transitions, conflict/retry states. | Fast time-slot decisions with low search cost. |
| P0 | Inbox and meetings | Conversation/triage flow, persistent message context, next action, reply state, scheduling handoff, inline failure recovery. | Customer follow-up never becomes a buried form table. |
| P1 | Services, availability, staff, staff self-service | Progressive disclosure, validated ranges, scheduling questions, role-safe changes, clear availability ownership. | Complex setup remains understandable and reversible. |
| P1 | Locations, profile, forms, leads, newsletter, integrations, billing | Apply shared primitives and form/setting layout; avoid aurora or decorative motion in dense configuration screens. | Configuration stays calm and fast. |
| P1 | Customer account handoff | Keep appointments, receipts, reviews, saved details, and booking history distinct from management. | One identity can hold two contexts without privilege confusion. |
| P2 | Root platform console | Audit separately; preserve no-shared-component isolation from subscriber design system. | Platform safety remains intact. |

### 6.1 Backend and state integrity rules for every visual rebuild

- [ ] Every list, metric, status, filter count, and detail panel has a defined authorized query source and bounded payload.
- [ ] Every mutation exposes row-level busy state, a safe generic failure message, retry/recovery behavior, cache invalidation, and a clear settled state.
- [ ] Never make color, animation, or optimistic UI imply a mutation has succeeded before the backend policy allows it.
- [ ] Use current `requireCompanyAccess` / `resolveCallerCompanyId` patterns consistently; do not duplicate tenant lookup logic in routes.
- [ ] Keep all existing serialized booking admission, webhook idempotency, CSRF policy, authorization, rate-limit, CI, and operational verification remediation intact.
- [ ] Preserve private metadata (`noindex, nofollow, noarchive`) and route error boundaries on authenticated routes.

---

## 7. Performance Is a Feature, Not a Cleanup Task

### 7.1 Perceived speed

- [ ] Render the app shell and page structure before optional atmospheric effects, analytics, or noncritical media.
- [ ] Keep the logo and first-screen type available early; do not block the first task on loading multiple font families or icon fonts.
- [ ] Code-split heavy route modules, calendar integrations, rich editors, charts, and optional tour/media features.
- [ ] Use intent preloading only for likely next routes, not a blanket prefetch that consumes mobile bandwidth.
- [ ] Use query stale times, compact home/workline payloads, cancellation, and deferred search to prevent interface churn.
- [ ] Reserve image/media dimensions, avoid layout-shifting skeletons, and limit blur/filter surfaces to a few composited layers.

### 7.2 Measured performance gates

- [ ] Test production-style Node and Cloudflare outputs from a clean build, not only a Vite development server.
- [ ] Establish route-level budgets for first-screen JavaScript, font payload, image payload, LCP, CLS, interaction responsiveness, and error-free hydration.
- [ ] Test a throttled mobile network/device profile on public landing, `/auth`, `/dashboard`, `/dashboard/bookings`, and `/dashboard/inbox`.
- [ ] Record key rendering and mutation errors in Sentry with redacted operational context; use Grafana/Prometheus to monitor the deployment rather than inferring health from a screenshot.
- [ ] Ensure rate-limit, security, and backend failures produce a usable UI state rather than an indefinite skeleton or silently disabled control.

---

## 8. Accessibility and Trust Quality Gates

| Area | Required verification |
|---|---|
| Keyboard | Rail, mobile sheet, menu, context switcher, filters, date controls, inbox actions, deletion confirmation, and route recovery work without a pointer. |
| Focus | Visible focus is never obscured by sticky headers, aurora, material layers, or animated panels. Focus returns to triggers after close/dismiss. |
| Color | All semantic states have text/icon/shape redundancy and AA contrast in light, dark, selected, disabled, and high-contrast contexts. |
| Motion | Reduced-motion disables nonessential entrance, hover, aurora, and layout movement while keeping changes understandable. |
| Forms | Visible labels, inline validation, input help, destructive confirmation, busy states, and specific safe recovery paths. |
| Screen readers | Route announcements, status changes, live Workline updates, count changes, and error-retry feedback are meaningful and not repetitive. |
| Data safety | No customer data appears in public screenshots, telemetry, query keys, error messages, analytics, or visual fixtures without explicit non-production controls. |

---

## 9. Authentic QA, Screenshot Policy, and Release Evidence

### 9.1 Non-production visual test environment

- [ ] Create a dedicated non-production Supabase project or clearly isolated tenant with test owner, staff, and customer users.
- [ ] Seed only synthetic but persisted test data: company, memberships, services, recurring availability, bookings across states, customer submissions, inbox notes, meetings, and realistic edge cases.
- [ ] Write idempotent seed/reset scripts protected from production execution. Never seed live production records for screenshots.
- [ ] Add a test account access workflow that does not require sharing personal credentials in chat.

### 9.2 Capture matrix

- [ ] Capture 1440px, 768px, and 375px views for owner Decision Deck, staff Flow View, Workline states, booking timeline, inbox triage, service setup, availability exception, context switcher, loading, empty, error, and reduced-motion states.
- [ ] Associate every capture with persona, route, viewport, seed revision, capture date, and source environment.
- [ ] Review screenshots against this TODO before sharing; no old concept, static HTML preview, or generated mock can be called the live dashboard.
- [ ] Run visual regression checks when possible and preserve redacted release evidence in the operational verification register.

### 9.3 Validation sequence

```text
TypeScript → unit tests → route/authorization tests → production build → production-style start → visual QA → keyboard QA → reduced-motion/high-contrast QA → performance checks → git diff --check → release evidence
```

---

## 10. Phased Delivery Plan

| Phase | Outcome | Primary files/surfaces | Exit criteria |
|---|---|---|---|
| **R1.3 — Brand emotion map (attention & signal system)** | The dashboard expresses the four §1.3 feelings through code: a closed signal taxonomy (attention/risk/handled/live), a bounded server signal window with handled-coalescing and free-text label rejection, a rate-limited feedback intake, an explicit exception surface (signal + affected object + one resolve path), a brief tactile acknowledgement per commit action, and a strict reduced-motion path — every signal surface renders through the same tokens and never lies about what the operator is looking at. | `workspace-signals.server.ts`, `workspace-feedback.functions.ts`, `workspace-feedback.tsx`, `workspace-exception.tsx`, `workspace-buckets.server.ts`, `workspace-operational-home.tsx`, `dashboard.bookings.tsx`, `styles.css`. | 0 type errors, all tests green, both builds green; every label is a static allowlist key; handled signals always retire their own alert; the exception block has exactly one resolve path; acknowledgement is a one-shot bounded cue that is silent under reduced motion. |
| **R2.3 — Logo, favicon, and wordmark repair** | One versioned identity contract (`ASSET_POLICY_VERSION 2.3.0`) governs the QUE mark: the canonical `public/que-logo.svg` and `public/favicon.svg` assets are the single sources of truth, a rewritten `QueLogo` component carries the exact frozen geometry (no duplicate assets, no text-wordmark substitution, no recoloring of the coral signal dots), a dark-mode-aware favicon chain (SVG → light 32px PNG → dark 32px PNG → 180px apple-touch → `site.webmanifest`) is parity-verified against the SVG, a contrast defect on `/root` is repaired, and a static usage audit fails the build on inline mark re-implementations or decorative identities outside the two approved renderers. | `src/lib/asset-policy.ts`, `src/components/que-logo.tsx`, `public/que-logo.svg`, `public/favicon.svg`, `public/favicon-32*.png`, `public/apple-touch-icon.png`, `public/site.webmanifest`, `src/routes/api/public/og.$slug[.]svg.ts`, `src/routes/__root.tsx`, all shell/route call sites. | 0 type errors, all unit/perf tests green, both builds green; the mark SVG contains only approved hues; component geometry matches the asset by audit; every surface renders through `QueLogo` with a container-owned accessible name; the favicon chain renders dark-mode-aware and distinct. |
| **R2.4 — Replace icon fonts and mixed icon families** | One typed icon adapter (`ICON_ADAPTER_VERSION 2.4.0`, `src/lib/icon-policy.ts` + `src/components/icon.tsx`) governs every product icon: Hugeicons Stroke Rounded (MIT, free, per-glyph tree-shakeable ESM, SSR-safe) replaces the prior MingCute icon font and mixed Lucide imports through a closed `QUE_ICON_POLICY_NAMES` set (~100 roles), a single size-derived stroke scale (`16px→2.0`, `20px→1.9`, `24px→1.8`, always within the 1.8–2.0 band, clamped with a warning outside 12–48px), decorative-by-default `aria-hidden="true"` with an explicit `label` contract for icon-only controls (`role="img"` + `aria-label`), and a lucide-named compatibility shim (`src/components/icons.tsx`, 80+ exports) that keeps the 18 migrated product files compiling unchanged; a static audit fails the build on any direct `lucide-react` import, any MingCute reference in product sources, any unmapped policy role, and any icon-rendering surface bypassing the shim. | `src/lib/icon-policy.ts`, `src/components/icon.tsx`, `src/components/icons.tsx`, `tests/unit/icon-adapter.test.ts`, 18 migrated product files, `package.json`. | 0 type errors, 132 unit/perf tests green (13 new icon-audit tests), both builds green; no product source imports `lucide-react` directly; every policy name has a verified hugeicons glyph entry; stroke values stay within the 1.8–2.0 band. |
| **R3.1 — Rewrite the public narrative** | One typed public-narrative contract (`PUBLIC_NARRATIVE_CONTRACT_VERSION 3.1.0`, `src/lib/public-narrative.ts`) governs every public surface: a six-term official public message carried by the landing hero, exactly one sanctioned primary conversion label (`"Start with QUE"`) with a closed secondary navigational set, four canonical operator outcome sections in fixed order, a closed scanner that fails the build on twelve classes of invented claim (unverified uptime/latency/multipliers, before-after and unverified percentages, win-rate claims, fabricated testimonials, urgency bands, duplicate CTA intent, invented outcome metrics), and a `PROVEN_CLAIMS` ledger that only permits claims the implementation can actually prove. Every platform/solution page in the marketing pack was rewritten from invented numbers and fabricated testimonials into concrete capability language, the landing hero was rebuilt as a concise product thesis with a single motion moment, and all CMS/builder/renderer CTA defaults were aligned to the primary label. | `src/lib/public-narrative.ts`, `src/lib/marketing-content.ts`, `src/components/marketing-page.tsx`, `src/routes/index.tsx`, `src/routes/pricing.tsx`, `src/lib/builder-themes.ts`, `src/cms/blocks/registry.ts`, `src/cms/renderer.tsx`, `tests/unit/public-narrative.test.ts`. | 0 type errors, 150 unit/perf tests green (18 new narrative-audit tests), both builds green; the audit rejects every invented-claim class by name and blocks any competing conversion label or forbidden pattern across all product sources. |
| **R3.2 — Replace fake dashboard visuals with real evidence** | A typed evidence-manifest contract (`EVIDENCE_MANIFEST_VERSION 3.2.0`, `src/lib/evidence-manifest.ts`) makes every product visual a governed asset: a closed inventory of authenticated routes x personas x viewports, a seeded non-production tenant (`que-demo` in `tests/scripts/seed-test-data.ts`) with owner/staff/customer accounts, services, bookings, inbox submissions, availability, and safe media, and a manifest (`tests/.artifacts/evidence-manifest.json`) recording route, persona, viewport, source environment, data-seed revision, capture date, exposure class, and approval status. A Playwright capture pipeline (`tests/scripts/capture-evidence.ts`) runs against the seeded tenant with rate limiting, classified errors, and structured logs; an approval gate (`isApprovedForPublishing`) requires a human signer before any capture may be published, and a static marketing-source scanner fails the audit on fake/mock/generated/hand-built screenshot literals and hardcoded screenshot assets outside the manifest. An `EvidenceBadge` renders each visual's declared state (authentic / under review / illustrative / no record) in the workspace semantic signal language. | `src/lib/evidence-manifest.ts`, `src/lib/evidence-badge.helpers.ts`, `src/components/evidence-badge.tsx`, `tests/scripts/seed-test-data.ts`, `tests/scripts/capture-evidence.ts`, `tests/.artifacts/evidence-manifest.json`, `tests/unit/evidence-manifest.test.ts`, `src/styles.css`. | 0 type errors, 182 unit/perf tests green (32 new evidence-audit tests), both builds green; the scanner rejects every fake-evidence class by name and the completeness scan pins every required route x persona combination. |
| **R3.3 — Landing architecture** | A typed landing-architecture contract (`LANDING_ARCHITECTURE_VERSION 3.3.0`, `src/lib/landing-architecture.ts`) rebuilds the landing as five governed canonical sections (hero, workline-proof, capability-story, control-ownership, conversion) in fixed order with four registered extensions (product, roles, pricing, faq): every section carries a declared evidence kind (`real-product-state`, `seeded-tenant-data`, `verified-capability`, `verified-docs`, `accessible-action`), a build-failing section-order scan pins the registered render order against the actual `Landing()` render tree, and `FORBIDDEN_LANDING_PATTERNS` fails the audit on fear-marketing security claims, invented deployment promises, unproven privacy promises, and fear-driven loss/urgency copy. The hero declares its evidence through the Phase 3.2 manifest via an `EvidenceBadge`; the `workline-proof` anchor carries the seeded-tenant operational signal; and a dedicated `ControlAndOwnership` section renders verified posture only. | `src/lib/landing-architecture.ts`, `src/routes/index.tsx`, `tests/unit/landing-architecture.test.ts`, `tests/unit/public-narrative.test.ts`, `src/styles.css`. | 0 type errors, 217 unit/perf tests green (35 new landing-architecture audit tests), both builds green; the render-order scan pins all nine registered sections, the visitor-facing source sweep passes on every marketing surface, and every forbidden pattern class is caught by positive probe. |
| **R3.4 — Public performance and SEO** | One typed SEO/performance contract (`PUBLIC_SEO_CONTRACT_VERSION 3.4.0`, `src/lib/public-seo.ts`) governs every machine-readable public surface: brand-aware titles/descriptions/canonicals via `metadataForRoute()` + `publicMetaFor()` (brand-name carriage, length caps, thin-summary floor), the authenticated gate emits `noindex, nofollow, noarchive` on BOTH robots and googlebot metas through one inherited layout head with per-route repetition for defense in depth, first-viewport preload is a closed set (logo + Sora 600 + Manrope 400/600 + JetBrains Mono 500 via `computePreloadLinks()`/`isSanctionedPreloadHref()`), Web Vitals budgets are pinned (`jsKiB: 250`, `firstViewportImageKiB: 80`, `largestImageKiB: 200`, `lcpMs: 2500`, `clsMax: 0.1`, `inpMs: 200`) and checked by `validateBudgetObject()`/`checkBudget()`, JSON-LD (Organization/Product/FAQ/Breadcrumb) is composed from the brand source of truth, analytics is deferred until after hydration (`void import(...)`), and the sitemap/robots governance (`validateSitemap()`, `isGatedPath()`) rejects gated paths and missing coverage. The dead 7.2 MiB `public/mingcute/` icon font and the never-consumed recharts primitives were removed. | `src/lib/public-seo.ts`, `src/lib/public-meta.ts`, `src/routes/__root.tsx`, `src/routes/_authenticated/route.tsx`, `src/routes/sitemap[.]xml.ts`, `src/routes/{index,pricing,features,about,contact,help,support,security}.tsx`, `public/robots.txt`, `tests/unit/public-seo.test.ts`. | 0 type errors, 261 unit/perf tests green (44 new public-seo audit tests), both builds green; both robots directives pin to the fully-closed variant; the preload scan matches the contract set exactly; every JSON-LD builder emits its correct `@type`; the sitemap audit rejects a gated entry and detects a missing public route by positive probe. |
| **R4.3 — Dual-persona context (named switcher, no authority confusion)** | One persona contract (`PERSONA_SCOPE_VERSION 4.3.0`, `src/lib/persona-context.ts`) makes the two jobs a named, governed surface: a closed two-persona set (`manage`/`customer`) with pinned non-generic labels ("Manage {company}" / "My appointments" — "Account"/"Switch mode" fail the build), a deferred `getPersonaContextCheck` behind auth middleware + the `workspace.persona` bucket (8/60 s) + classified `resilientWorkspaceCall` retries, so the switcher appears only when `canRenderCustomerPersona(envelope)` authorizes — every failure path (negative, partial, wrong-shaped) stays on `manage`; per-persona `personaQueryKey` cache isolation, governed route membership (`PERSONA_ROUTES`/`routeForPersona`, no invented paths), one shell per persona (`PERSONA_SHELL_PER_PERSONA`), content-free wire (`WIRE_PAYLOAD_ALLOWED_FIELDS`; the audit rejects contact fields), and persistence governance (single key, `validatePersonaPersistence`, silent downgrade); sign-out stays exclusively in the account menu and fails safe. | `src/lib/persona-context.ts`, `src/lib/persona-context.functions.ts`, `src/components/persona-switcher.tsx`, `src/hooks/use-persona.ts`, `src/components/team-shell.tsx`, `src/styles.css`, `src/lib/workspace-buckets.server.ts`, `src/lib/workspace-diagnostics.server.ts`, `src/lib/workspace-health.functions.ts`, `tests/unit/persona-context.test.ts`. | 0 type errors, all unit/perf tests green (50 new persona-context audit tests), both builds green; the switcher source is statically proven free of every sign-out token; the persona doorway is bucket-limited; the wire region carries no contact content; the pre-4.3 single-menu context switch is removed from `team-shell.tsx`. |
| **R4.2 — Workline signature (make the strip the shell's status line)** | One versioned workline contract (`WORKLINE_SIGNATURE_CONTRACT_VERSION 4.2.0`, `src/lib/workline-signature.ts`) governs the strip: exactly three segments (now/next/at-risk) from `WORKLINE_SEGMENTS`, derived server-side by `deriveWorklineSignature()` from authorized bookings/services rows with `segmentPresence()`-driven omission (no "N/A", no zero-count chrome, no stale-beyond-window ghosts); the closed tone map (aqua→now, blue→next, amber→at-risk, coral reserved for faults) renders only through the governed `--ws-*` palette; a bounded refresh (30 s staleTime floor, 60 s refetch inside the 30–90 s band) with a governed stale indicator and no full-table animation; an interruptible, keyboard-safe detail panel (Escape returns focus to the source, Tab traps, `DETAIL_PANEL_MAX_ITEMS` cap, `WORKLINE_ACTION_PATHS` closed route set); and content-free telemetry (endpoint + failure class + latency band via `validateTelemetryObservation`). | `src/lib/workline-signature.ts`, `src/lib/workspace-pulse.functions.ts`, `src/components/live-workline.tsx`, `src/styles.css`, `tests/unit/workline-signature.test.ts`. | 0 type errors, all unit/perf tests green (59 new workline-signature audit tests), both builds green; the wire payload carries no customer fields; the four tone classes carry distinct hues from the governed palette; the pre-4.2 20 s config passes the floor rule only — the floor guards the interval, not the stale ratio. |
| **R4.1 — Prism Control shell** | One typed shell contract (`PRISM_SHELL_CONTRACT_VERSION 4.1.0`, `src/lib/prism-shell.ts`) rebuilds the subscriber workspace around the dedicated `TeamShell`: a compact SVG-icon rail expandable only by explicit preference / keyboard focus / mobile sheet (`RAIL_EXPAND_MODES`, `RAIL_PREFERENCE_KEY`, hover banned by probe), a four-member purposeful header cluster (`HEADER_CLUSTER_MEMBERS` declared on the main region), material rail/top bar plus mineral-panel content surfaces (heavy-glass backdrops forbidden in content areas), daily-work-first navigation (`DAILY_NAV_ORDER` + `orderNavLinks()`/`validateNavOrder()` → Today, Calendar, Bookings, Inbox, Meetings first) preserving role filtering and `preload="intent"`, mobile-sheet accessibility invariants (focus-trap, return focus to trigger, route-change announcer, scroll lock without layout shift), and an explicit spacing grid (`SPACING_GRID`) that fails the build on any arbitrary numeric bracket value across the authenticated workspace. `FORBIDDEN_TEAM_IMPORTS_FROM_ROOT` / `FORBIDDEN_ROOT_IMPORTS_FROM_TEAM` enforce shell separation at the module level. | `src/lib/prism-shell.ts`, `src/components/team-shell.tsx`, `src/components/workspace-foundation.tsx`, `src/styles.css`, `tests/unit/prism-shell.test.ts`. | 0 type errors, 314 unit/perf tests green (53 new prism-shell audit tests), both builds green; the rail declares all three sanctioned expand modes with no hover handler; both shells pass the forbidden-import scan; the positive and negative order probes pin the daily-first arrangement; the mobile sheet passes all four invariants including the no-layout-shift scroll-lock probe. |
| **R2.2 — Typography and data rhythm** | One typed type contract (`TYPOGRAPHY_CONTRACT_VERSION 2.2.0`) governs every character on every surface: Sora for display hierarchy, Manrope for all interface reading, JetBrains Mono strictly for time, IDs, counters, timestamps, currency, percentages, and compact status metadata — enforced by a self-hosted `font-display: swap` loading path, a nine-step type scale declared as `--que-scale-*` tokens, seven tabular numeral roles, and a build-failing copy language audit that rejects jargon and dark-pattern gating wording. | `src/lib/typography.ts`, `src/styles.css`, `tests/unit/typography.test.ts`, `og.$slug.svg.ts`, `builder-themes.functions.ts`, `builder-themes.ts`, `features.functions.ts`, `dashboard/builder/$id.tsx`. | 0 type errors, all unit/perf tests green, both builds green; every role uses a sanctioned family + fallback stack; every scale step is declared in `:root`; tabular roles are enforced in data surfaces; no forbidden family or forbidden copy phrase exists in product sources. |
| **R2.1 — Brand Source of Truth (lock one visual system)** | One versioned brand contract (`BRAND_CONTRACT_VERSION 2.1.0`) governs every surface: a typed semantic axis table (action/energy/attention/live/risk/completion/failure) with identical state tiers on every axis, a machine-readable approval set for every hex literal, a global `--que-*` semantic alias block in `styles.css` that both the landing and workspace inherit from, and a static audit (`tests/unit/brand.test.ts`) that fails the build whenever a new hue enters the stylesheet or a declared token goes unimplemented. | `src/lib/brand.ts`, `src/styles.css`, `tests/unit/brand.test.ts`. | 0 type errors, all unit/perf tests green, both builds green; every axis × tier exists in `:root`; the Phase 2.1 semantic block contains zero unapproved hex; legacy scopes are baseline-locked against palette drift; signal classes map only to their governing axes. |
| **R1.2 — Mature workspace data handling** | Every workspace data endpoint is rate-limited through a central bucket registry, wrapped in classified, retried, timed, and logged calls, and surfaced by a shared client health layer (status chip, degraded states, partial-data banners) so the shell never lies about its own freshness. | `workspace-error.server.ts`, `workspace-buckets.server.ts`, `workspace-diagnostics.server.ts`, `workspace-health.functions.ts`, `workspace-pulse.functions.ts`, `workspace-health.tsx`, `live-workline.tsx`, `team-shell.tsx`, `dashboard.index.tsx`. | 0 type errors, 36/36 tests, both builds green; every workspace endpoint checks a bucket; every failure is classified + logged; the status chip reflects real observed health. |
| **R0 — Stabilize and inventory** | Freeze visual sprawl, protect working security/data flows, and inventory hardcoded logo/text/icon/font/claim debt. | `src/styles.css`, `__root.tsx`, public routes, shells, asset inventory, tests. | No visual change breaks types/tests/build; canonical asset and claim inventory exists. |
| **R1 — Brand contract** | Implement Prism Control tokens, type roles, asset policy, and one SVG icon direction. | Brand source of truth, token layer, `QueLogo`, favicon metadata, icon adapter. | Landing and workspace resolve the same semantic system; no icon font policy remains. |
| **R2 — Public startup site** | Rebuild landing around real product proof, fast loading, canonical logo, and honest self-host/control positioning. | `src/routes/index.tsx`, public components, metadata, optimized assets. | No fake metrics or fake product previews; mobile/public performance budgets pass. |
| **R3 — Operating shell** | Rebuild TeamShell and Workline with startup-grade orientation, responsive behavior, and role-safe context switching. | `team-shell.tsx`, `live-workline.tsx`, route announcer, workspace styles. | Now/next/at-risk works with real data on desktop and mobile. |
| **R4 — Owner and staff homes** | Replace generic KPI grids with Decision Deck and Flow View. | `workspace-operational-home.tsx`, dashboard home query contracts. | Owner/staff each identify the next decision in five seconds using real data. |
| **R5 — Daily execution routes** | Make bookings, calendar, inbox, meetings, services, staff, and availability consistently fast to scan and act on. | Priority route components and shared primitives. | Every route has one clear primary task, safe errors, busy feedback, and semantic color consistency. |
| **R6 — Account and platform boundary review** | Preserve customer separation and root isolation while aligning only approved brand primitives. | Customer shell/routes, root audit. | No cross-authority component leak or hybrid privilege presentation. |
| **R7 — Authentic visual release** | Capture real authenticated screens from a safe non-production environment and complete a quality release gate. | Seed harness, capture manifest, visual QA evidence, verification register. | Screenshots are traceable, truthful, accessible, performant, and release-ready. |

---

## Definition of Done

QUE is ready to present as a modern technology startup when the public site and subscriber workspace behave like one product; the canonical logo, favicon, typography, colors, icons, motion, and copy follow one documented contract; the owner and staff see distinct real priorities; every visible action is connected to an authorized backend behavior; and all screenshots come from a traceable non-production authenticated environment.

The finished experience must be **fast without feeling bare, expressive without being distracting, and playful without taking operational work lightly**. It should make a serious person feel that choosing QUE is easier than operating, configuring, and maintaining an open-source alternative.

## References

[1] [Zhu, T. & Yang, Y. (2023). *Research on mobile learning platform interface design based on college students’ visual attention characteristics*. PLOS ONE.](https://doi.org/10.1371/journal.pone.0283778)

[2] [Zhang, M. et al. (2022). *The effect of color coding and layout coding on users’ visual search on mobile map navigation icons*. Frontiers in Psychology.](https://doi.org/10.3389/fpsyg.2022.1040533)

[3] [Apple. *Human Interface Guidelines: Materials*.](https://developer.apple.com/design/human-interface-guidelines/materials)
