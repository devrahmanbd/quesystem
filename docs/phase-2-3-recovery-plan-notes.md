# Recovery Plan — Phase 2.3 extraction notes

Source: `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`
Date: 2026-08-16

## First pass: pages 8–11

The initially inspected range does **not** define Recovery Plan Phase 2.3. Instead, it covers later sections of the plan:

| PDF page | Covered section | Key observation |
|---|---|---|
| 8 | Phase 3.1 and 3.2 | Public-site narrative and evidence capture rules. |
| 9 | Phase 3.2, 3.3, 3.4 | Real evidence, landing architecture, performance, and SEO requirements. |
| 10 | Phase 4.1 and start of 4.2 | Prism Control shell and Workline signature rules. |
| 11 | Phase 4.2, 4.3, and start of 5.1 | Workline details, dual-persona context switching, and owner home direction. |

## Captured later-phase details

### 3.1 Rewrite the public narrative
- Replace serif/editorial booking copy with product-first proof.
- Establish one public message: QUE gives time-based teams a fast operating system for bookings, capacity, customers, and follow-up.
- Remove invented or unverified numbers.
- Reduce repeated urgency sections and duplicated CTA intent.
- Keep the hero within the first viewport on desktop and mobile.
- Structure the page around real operator outcomes.
- Only make security, data-control, and self-hosting claims that implementation can prove.

### 3.2 Replace fake dashboard visuals with real evidence
- Use a non-production tenant and representative persistent test records.
- Capture screenshots from authenticated real routes.
- Maintain a screenshot manifest with route, persona, viewport, source environment, data-seed revision, capture date, and whether the visual is live or fixture.
- Generated imagery may only be used for conceptual/editorial moments, never as fake product proof.
- Require approval before publishing customer, business, revenue, or appointment information in marketing imagery.

### 3.3 Landing architecture
- Hero explains the operational promise in one scan using real product state.
- Workline proof shows now/next/at-risk clarity.
- Capability story demonstrates bookings, capacity, staff, customer follow-up, and context separation.
- Control and ownership cover privacy, self-hosting, roles, and portability with verified documentation.
- Conversion provides one clear next action.

### 3.4 Public performance and SEO
- Preserve server rendering for public routes.
- Keep authenticated routes private with `noindex`, `nofollow`, and `noarchive`.
- Code-split heavy public media/charts/tour layers and defer analytics until after meaningful content.
- Preload only the logo and first-viewport font resources.
- Audit Lighthouse/Web Vitals budgets on production-style Node builds and throttled mobile.
- Generate title, description, canonical, Open Graph, favicon, app icon, structured data, sitemap, and robots from one brand-aware metadata policy.

### 4.1 Build the Prism Control shell
- Keep `TeamShell` dedicated; do not share root shell/root tokens/root navigation.
- Rebuild around a compact SVG icon rail that expands by explicit preference, keyboard focus, or mobile sheet interaction.
- Keep company identity, active role, profile control, and contextual live signal in a purposeful header cluster.
- Use a material-like rail/top bar only to separate navigation from content.
- Preserve role-filtered navigation and `preload="intent"` behavior, ordered around daily work.
- Trap focus for mobile navigation and prevent body scroll without layout shift.
- Standardize spacing with explicit desktop grid and mobile collapse behavior.

### 4.2 Make the Workline the signature
- Keep a compact Workline directly under the shell header, driven only by authorized real data.
- Render exactly Now, Next, and At risk.
- Combine text, time, icon, and color semantically.
- Reveal a compact detail/action panel with an interruptible, keyboard-safe transition.
- Refresh on a bounded interval with stale-data indicators.
- Instrument load/refresh latency and failure categories without sending personal booking content.

### 4.3 Dual-persona context without authority confusion
- Use a named context switcher: Manage [company] and My appointments.
- Show the switcher only after deferred authorized customer-context checks complete.
- Preserve isolated caches, authorization checks, private metadata, and independent shells after switching.
- Keep sign-out separate and failure-safe.

### 5.1 Owner home: Decision Deck
- Replace equal pulse cards with one source-backed decision composition.
- Lead with one owner-specific Decision Deck based on the highest real operational priority.

## Next extraction step

Phase 2.3 must be on earlier PDF pages than this range. The next pass should inspect the preceding pages around the Phase 2 section directly and append the exact 2.3 checklist and acceptance criteria here before implementation begins.

## Second pass: pages 3–7

The earlier Phase 2 section confirms that **Phase 2.3 is `Logo, favicon, and wordmark repair`**. It sits after the locked visual system and typography/data-rhythm work and before icon-family replacement.

| PDF page | Covered section | Phase 2.3 relevance |
|---|---|---|
| 5 | 2.1 lock one visual system | Confirms Phase 2.3 follows the brand/token/typography foundation already completed. |
| 6 | 2.2 typography and data rhythm; start of 2.3 | Establishes the typography baseline that logo/wordmark work must now align with. |
| 7 | 2.3 and 2.4; Phase 2 acceptance | Contains the concrete Phase 2.3 checklist and the acceptance statement for the whole Phase 2 block. |

## Exact Phase 2.3 scope

The section heading is:

> **2.3 Logo, favicon, and wordmark repair**

The PDF states that the canonical sources are `public/que-logo.svg` and `public/favicon.svg`, and that these assets contain the angled stripe geometry and coral dots that should anchor the identity.

### Phase 2.3 checklist

| Requirement area | Exact requirement distilled from the PDF |
|---|---|
| Search and inventory | Search all public, root, subscriber, customer, auth, email, metadata, and Open Graph surfaces for hardcoded `QUE` / `Que` text marks, duplicate inline logo paths, old logos, and improvised favicon copies. |
| Reusable component | Replace product-logo rendering with one reusable `QueLogo` SVG component or canonical asset wrapper; never substitute a text wordmark for the mark unless an approved accessible wordmark asset exists. |
| Accessibility labels | Maintain useful alt text and accessible brand labels. A visual logo is not an excuse to omit an accessible name. |
| Favicon family | Keep the existing dark-mode-aware favicon geometry; verify the SVG, 32px PNG, dark PNG, Apple touch icon, manifest references, and Open Graph image all use the approved current brand system. |
| Contrast and recolor discipline | Ensure the mark has sufficient black/white contrast on rail, header, landing, authentication, and error surfaces. Do not recolor its coral signal dots to follow arbitrary page colors. |
| Static enforcement | Add automated or static checks that flag new hardcoded logo SVG paths or text-only logo replacements outside the approved component. |

## Neighboring Phase 2.4 context

The following section, **2.4 Replace icon fonts and mixed icon families**, begins immediately after Phase 2.3. That confirms Phase 2.3 should finish the core logo/wordmark asset authority before icon-family consolidation begins.

## Acceptance for Phase 2

The page closes with the acceptance statement for the whole Phase 2 block:

> A user sees one QUE identity across the logo, favicon, public header, subscriber shell, typography, action color, and icon language. The result is recognizably a technology product, not a booking template with a new palette.

## Implementation implications for the repository audit

Phase 2.3 therefore requires a repository-wide search for brand-mark drift, followed by canonicalization across:

| Surface family | Expected implementation implication |
|---|---|
| Root and route heads | Canonical favicon, apple-touch-icon, manifest, and OG references must align with approved assets. |
| Public marketing | Navigation and hero/header brand rendering must use the approved mark component/asset rather than typed text marks or duplicate inline SVGs. |
| Subscriber shell | Shell identity cluster must use the same approved mark system and preserve contrast on mineral surfaces. |
| Auth and error states | Brand rendering must remain accessible and contrast-safe on stripped-down surfaces. |
| Emails / metadata / OG | Brand labels and references must remain consistent, with no legacy copies or ad hoc paths. |
| Tests | Static audits should fail the build if new hardcoded text-only logos or duplicate inline logo paths are introduced outside the approved authority. |
