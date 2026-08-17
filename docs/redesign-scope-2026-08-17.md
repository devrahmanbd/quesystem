# QUE Public Site Redesign — Scope & Audit (2026-08-17)

## Brief source
`/home/ubuntu/upload/pasted_content_4.txt` — 42-section brand-led redesign direction (Calendly clarity + Cal.com product credibility + HubSpot commercial architecture + QUE operational vision).

## Current state (audit)
- Home: `src/components/que-flagship-landing.tsx` (606 lines) composed in `src/routes/index.tsx`. Hero is a dark cinematic mineral field with headline animation.
- `src/lib/phase-2-design.ts` (205 lines): Signal Atlas tokens (mineral night + electric signal).
- `src/styles.css` (10,700 lines): huge marketing stylesheet.
- Fonts in `public/fonts`: Inter (latin + ext), Inter Tight, JetBrains Mono, Manrope, Sora.
- Only 2 images exist: `public/marketing/que-mineral-field.png` and 3 reference-direction PNGs. **No product surfaces, no business-context imagery, no icon set beyond inline SVG.**
- Navigation: `src/components/public-site-nav.tsx` (already mega-menu parent groups: Product, Solutions, Resources, Company).
- Content per page: governed long-form markdown artifacts in `docs/marketing-content/`.

## Design direction (from brief)
1. Visual system: warm/light working canvas for product communication; deep mineral/navy ONLY for major vision moments (hero, future section). One electric signal accent (lime/signal) + restrained secondary colors. Flat, clean, layered surfaces — NOT glass everywhere.
2. Contrast: very high for headings; comfortable for body; avoid grey-on-grey.
3. Imagery priorities: (1) product surfaces, (2) brand world (operations, movement, coordination), (3) human/business context only where it adds meaning. NO generic stock (people staring at laptops, fake handshakes).
4. Motion: GSAP for hero choreography, product state transitions, operational flow (booking → capacity → assignment → notification), before/after. NO repetitive card-float. Respect reduced motion.
5. Sections to build/rebuild on Home: Hero (cinematic product composition), Big Idea, Transformation (before/after), Product evidence with interactive tabs (Bookings, Schedule, Team, Customers, Resources, Automation), Business Outcome, Role-Based Story, The Future (signal → decision → action).
6. Emotional stages: Confidence → Possibility → Ambition. Professionalism tests: 5s / 30s / 3m.

## Deliverables
- Image library (product surfaces + brand + business context) in `public/marketing/`.
- Rebuilt visual foundation: light working palette tokens, typography scale (display grotesk: keep Inter Tight/Sora; body Manrope; mono JetBrains for system details).
- GSAP motion primitives (choreography helpers, operational-flow animation) honoring reduced motion.
- Rebuilt Home (`que-flagship-landing.tsx`) + refreshed page surfaces with imagery.
- Validation: typecheck, lint, build, responsive QA, reduced motion.

## Status
- Working tree has committed IA correction (6bf057a, 3c287df).
- Live site = old build; GitHub push blocked by missing deploy key.

## Image library generation plan (Phase 2)
Destination: `public/marketing/` (served as /marketing/). Brand: mineral navy #0d1424-ish working deeps, warm light canvas #f8f7f4 for product sections, electric signal lime #c8f92e-ish accent, restrained aqua/violet/coral support. Modern grotesk UI, clean flat surfaces, light/dark product surfaces. NO generic stock.

| File | Job |
|---|---|
| que-hero-cinema.png | Deep navy hero canvas: booking appears → signal path → team assigned → customer updated, elegant operational flow, cinematic, no text needed |
| que-product-booking.png | Light product surface: booking detail / operational timeline UI (dark app frame, lime accent states) |
| que-product-schedule.png | Product surface: weekly schedule with team availability grid |
| que-product-team.png | Product surface: team availability / capacity view |
| que-product-customer.png | Product surface: customer profile + booking history + payment status |
| que-product-resources.png | Product surface: resource/room management board |
| que-product-automation.png | Product surface: automation workflow (signal → condition → action nodes) |
| que-brand-flow.png | Conceptual signal→decision→action composition on light canvas, elegant lines/nodes/pulses |
| que-brand-before.png | "Before QUE": scattered messages/spreadsheets/calendars feel, muted |
| que-brand-after.png | "With QUE": one coordinated operational timeline |
| que-business-medspa.png | Business context: medspa/service business coordinating staff & rooms (not stock office) |
| que-business-studio.png | Business context: salon/studio operational day |

All product-surface images: visual mockups, plausible booking-operations UI, dark mineral frame with light inner surface and lime signal accents, no literal text required (keep any text minimal/generic).

## Next phases reminder
- Phase 3: palette progression tokens in phase-2-design.ts (+light mode working surfaces), typography scale, GSAP choreography helpers (src/lib or component) with reduced-motion respect.
- Phase 4: rebuild que-flagship-landing.tsx sections per brief (hero cinematic, big idea, transformation, product tabs evidence, outcome, role story, future).
- Phase 5: imagery on Features/Why/Solutions/Pricing/Resources/Blog/Contact/trust.
- Keep governance: content artifacts in docs/marketing-content remain source of truth; don't break governed renderers or Phase 11/12 contracts.
- Validation: format, tsc, eslint (targeted), build, git diff --check.
- Commit + note push blocked by SSH key; command: git -C /home/ubuntu/quesystem2-full push origin main

## Image library status (Phase 2 complete)
All 9 images generated in `public/marketing/`, all verified visually, consistent style (warm light canvas, deep mineral navy #0f1a30 UI frames, electric lime #c8f92e accents, restrained aqua/coral support).

| File | Status |
|---|---|
| que-hero-cinema.png (21:9) | DONE — dark navy operational flow, headline-safe top space |
| que-brand-flow.png (4:3) | DONE — signal→decision→action on light canvas |
| que-brand-before.png (16:9) | DONE — scattered disorganized fragments, muted |
| que-brand-after.png (16:9) | DONE — coordinated timeline, lime signal line |
| que-product-booking.png (4:3) | DONE — booking record + operational timeline |
| que-product-schedule.png (4:3) | DONE — weekly team schedule grid with now-line |
| que-product-team.png (4:3) | DONE — capacity rings + hour-tile grid |
| que-product-customer.png (4:3) | DONE — profile, history, insights, payment chip |
| que-product-resources.png (4:3) | DONE — resource board + daily timeline |
| que-business-medspa.png | NOT generated (skip; before/after covers transformation) |
| que-business-studio.png | NOT generated (skip) |
| que-product-automation.png | NOT generated — merge automation into home as tab/section using que-brand-flow |

Note: que-brand-after.png serves as the style reference for all product surfaces. Image paths for JSX: `/marketing/que-*.png`.
Existing files in public/marketing kept: que-mineral-field.png, reference-direction-0{1,2,3}.png.
Fonts available: public/fonts/{inter-latin,inter-latin-ext,inter-tight-latin,inter-tight-latin-ext}.woff2, sora-{400,500,600,700,800}.ttf, manrope-{400,500,600,700}.ttf, jetbrains-mono-{400,500,600}.ttf.

## Phase 3 status (visual foundation complete)
- `src/lib/phase-2-design.ts` bumped to 2.1.0: added `QUE_PALETTE_PROGRESS`, `PALETTE_PROGRESS_MARKERS`, `QUE_MOTION_CHOREOGRAPHY`; markers added to `REQUIRED_CSS_MARKERS` so the audit covers them.
- `src/styles.css` :root: palette progression block added (~lines 265-297) with tokens: --que-canvas-warm, --que-canvas-paper, --que-canvas-paper-soft, --que-canvas-line-soft, --que-canvas-line-mid, --que-ink-deep/muted/secondary, --que-vision-night/deep/field/surface, --que-ink-dark/dark-muted, --que-signal/-soft/-on-light, --que-support-{aqua,coral,violet,amber}. Phase 2.1 block untouched.
- `src/lib/que-motion-choreography.ts` CREATED: readMotionContext/getMotionContext (prefers-reduced-motion + data-que-motion="off" cache w/ observer), setGlobalMotion, createRevealTimeline, drawSignalPath, createEvidenceCrossfade, createTransformationWipe, createOperationalFlow, disposeQueMotion. All GSAP+ScrollTrigger, reduced-motion safe.
- gsap already a dependency (used by flagship landing); verify gsap/ScrollTrigger imports resolve at build.

## Phase 4 plan (Home rebuild — que-flagship-landing.tsx, composed in src/routes/index.tsx)
Sections per brief: (1) Hero dark cinematic with que-hero-cinema.png + GSAP headline choreography; (2) Big Idea strip (one sentence of operational ambition); (3) Transformation before/after using que-brand-before.png + que-brand-after.png with divider wipe; (4) Product evidence tabs (Bookings, Schedule, Team, Customers, Resources + Automation as brand-flow image) using product PNGs with crossfade; (5) Business Outcome metrics strip (truthful, no fabricated stats — frame as "what operations look like" descriptions, keep existing governed claims only); (6) Role-based story (owner / staff / customer); (7) Future section dark (signal→decision→action, que-brand-flow.png).
Governed long-form HomeContentPage stays OFF home (per IA correction); link to /documentation.
Keep governed content-artifact contract untouched. Navigation: import PublicSiteNav.
After Phase 4: re-run pnpm exec prettier on touched files, tsc, targeted eslint (public-site-nav, que-flagship-landing, que-motion-choreography, phase-2-design, styles.css), build (pnpm run build), git diff --check.
Then Phase 5: imagery on Features/Why/Solutions/Pricing/Resources/Blog/Contact/trust — add product PNGs into governed renderers as evidence panels (do not shrink governed content below 4k meaningful words).
Commit message pattern: feat(redesign): <phase> ...
Push blocked: `git@github.com: Permission denied (publickey)`; command when ready: git -C /home/ubuntu/quesystem2-full push origin main

## Phase 4 working state (important for continuation)
- que-motion-choreography.ts DONE (types fixed, tsc green). Functions: readMotionContext, getMotionContext, setGlobalMotion, createRevealTimeline(targets, {delayMs,staggerMs,durationMs,direction,distancePx,opacity,ease,fromScale}), drawSignalPath(el|selector, {durationMs,delayMs}), createEvidenceCrossfade({fromEl,toEl,durationMs}), createTransformationWipe({container,divider,positionRatio}) (reduced motion => divider left 0% + return null), createOperationalFlow({steps,lines,stepDurationMs,delayMs}), disposeQueMotion.
- styles.css :root palette tokens at ~lines 265-297: --que-canvas-warm #f8f7f4, --que-canvas-paper #ffffff, --que-canvas-paper-soft #fcfbf9, --que-canvas-line-soft #eceae4, --que-canvas-line-mid #dddbd4, --que-ink-deep #0f1a30, --que-ink-muted #4b5263, --que-ink-secondary #6b7180, --que-vision-night #070c17, --que-vision-deep #0f1a30, --que-vision-field #16223a, --que-vision-surface #1e2b45, --que-ink-dark #eef1f6, --que-ink-dark-muted #9aa5bd, --que-signal #c8f92e, --que-signal-soft #eefba3, --que-signal-on-light #87b911, --que-support-{aqua,coral,violet,amber}.
- Flagship CSS notes: hero uses --qf-acid (acid lime), --qf-paper, --qf-ink, --qf-muted vars (qf- prefix block exists; check around line 8270 `:root`-like block `.que-flagship` vars). Hero backdrop: radial pointer + linear navy gradient + url("/marketing/que-mineral-field.png") 70% center / cover. Hero h1: clamp(4.8rem,9vw,8.8rem), weight 500, lh 0.88. Hero grid: copy 0.86fr / product 1.14fr min 32rem.
- Existing hero GSAP lives in que-flagship-landing.tsx useLayoutEffect (lines 54-98): [data-que-hero-line] clipPath reveal, [data-que-reveal] fade+rise, [data-que-pulse] x-pulse loop. Pointer tracking at lines 109-125.
- ProductSurface is an inline CSS mockup (que-product-surface, ~lines 528-606) — NOT an image.
- Image library in public/marketing/: que-hero-cinema.png (16:9 cinematic dark hero w/ lime timeline), que-brand-flow.png (flow narrative), que-brand-before.png, que-brand-after.png (transformation), que-mineral-field.png (existing), que-product-{booking,schedule,team,customer,resources}.png (flat light mockups).
- Plan for Phase 4 edits: (1) Replace hero backdrop url with que-hero-cinema.png (hero image) + keep navies; (2) swap ProductSurface inline mockups for the generated product PNGs with tab crossfade via createEvidenceCrossfade + ScrollTrigger; (3) add TransformationScene (before/after swipe using que-brand-before/after, createTransformationWipe on drag/slider); (4) replace visual-interlude div with que-brand-flow.png; (5) use drawSignalPath for systems-map SVG; (6) keep all existing copy/governance; (7) keep reduced-motion paths.
- Styles must update: hero caption WORKLINE/ILLUSTRATIVE stays; image frames need rounded 16px + soft lime keyline on vision surfaces.
- PublicSiteNav imported already in flagship (line 19). index.tsx composes QueFlagshipLanding.
