# QUE redesign image library verification log — 2026-08-17

Verified assets in `public/marketing/`. All three inspected images match the brief: dark navy mineral world, electric lime signal, premium glass/product finish, no watermarks, no text claims.

| File | Dimensions | Verified | Notes |
|---|---|---|---|
| que-hero-cinema.png | 2688x1152 | Yes | Cinematic dark hero: customer profile card, timeline nodes (calendar, people, bell, check) connected by lime signal waves across rocky mineral terrain. Strong hero backdrop. |
| que-brand-flow.png | 2176x1632 | Yes | Light canvas flow diagram: scattered lime threads converge to a navy system core and resolve to a calm ring. Fits the "fragmented to one operating layer" narrative. |
| que-brand-before.png | (Phase 2) | Pending view | Before-transformation image. |
| que-brand-after.png | (Phase 2) | Pending view | After-transformation image. |
| que-product-booking.png | 2176x1632 | Yes | Premium flat-lay mockup of booking workspace, warm paper canvas, navy chrome, lime accents. Usable as product evidence frame. |
| que-product-schedule.png | — | Pending view | — |
| que-product-team.png | — | Pending view | — |
| que-product-customer.png | — | Pending view | — |
| que-product-resources.png | — | Pending view | — |
| que-mineral-field.png | (existing) | — | Pre-existing hero background, being replaced by que-hero-cinema.png. |

## Home page (Phase 4) wiring plan confirmed
1. Hero: replace `.que-flagship__hero-backdrop` background image with `/marketing/que-hero-cinema.png`, keep pointer radial glow and navy linear fade; keep grain overlay.
2. System chapter product frames: replace inline `.que-product-surface` CSS mockup with real mockup PNGs per chapter/role mapping — capacity→booking, follow-up→customer, authority→team; schedule→schedule, resources→resources. Use createEvidenceCrossfade for tab switching.
3. Fragmentation/convergence: replace CSS fragment cluster with que-brand-flow.png illustration block.
4. Add TransformationScene: que-brand-before.png + que-brand-after.png side-by-side (or draggable divider via createTransformationWipe).
5. Visual interlude: empty `.que-flagship__visual-image` div → use que-brand-flow.png or que-brand-after.png.
6. Motion: use drawSignalPath on systems-map SVG; keep existing reveal timeline, add stagger per section; respect reduced motion.

## Verified (after view)
que-brand-before.png (2560x1440): warm gray paper-collage illustration — scattered calendars, crumpled schedule sheet, message bubbles, sticky notes, dashed question-mark paths. Perfect "fragmented" visual.
que-brand-after.png (2560x1440): warm paper canvas, navy booking cards connected by a lime signal line through a navy team card to a lime glowing check ring. Perfect "one operating layer" visual.
Both 16:9, same canvas world (warm paper) — pairs perfectly for the TransformationScene draggable divider. que-brand-flow.png (2176x1632) is 4:3 — use in visual interlude at cover with object-position center.

## Product mockup mapping (final)
capacity → /marketing/que-product-booking.png (booking workspace)
follow-up → /marketing/que-product-customer.png (customer/communication)
authority → /marketing/que-product-team.png (team flow)
schedule (system chapter variant) → /marketing/que-product-schedule.png
resources → /marketing/que-product-resources.png

## Phase 4 edit map (que-flagship-landing.tsx, 607 lines)
- L47-52: `QueFlagshipLanding` component; activeChapter/role state; useLayoutEffect hero GSAP (L54-98); pointer tracking (L109-125).
- L136-137: hero backdrop div `.que-flagship__hero-backdrop` (CSS bg: radial pointer + navy gradient + url("/marketing/que-mineral-field.png")).
- L177-185: hero product area renders `<ProductSurface chapter/role>` + caption "WORKLINE / ILLUSTRATIVE".
- L193-214: proof-band section.
- L216: `<FragmentationScene />` (L354-399): CSS fragment-cluster cards + convergence card. REPLACE with before/after transformation image scene.
- L218-265: system section w/ chapter tabs (capacity/follow-up/authority); tab content renders `<ProductSurface compact/>`.
- L267: `<WorkflowScene />` (L401-443): 5-step workflow list, no imagery.
- L269-313: roles section w/ owner/staff/customer switcher; renders `<ProductSurface>`.
- L315: `<SystemsMapScene />` (L445-492): SVG lines + 6 system nodes.
- L317-326: visual-interlude: empty `.que-flagship__visual-image` div — wire que-brand-flow.png.
- L328: `<ProofScene />` (L494-526): 3 proof slots (customer story/measured result/product evidence placeholders — keep truthful).
- L528-606: `ProductSurface` inline CSS mockup. Replace with image-based EvidencePanel (chapter→image map below) with crossfade + keep CSS mockup as fallback when image fails? Simpler: keep ProductSurface for roles; add EvidencePanel for system tabs & hero.

## Image map for JSX imports (relative `/marketing/`)
capacity→que-product-booking.png, follow-up→que-product-customer.png, authority→que-product-team.png, schedule→que-product-schedule.png, resources→que-product-resources.png, hero→que-hero-cinema.png, before→que-brand-before.png, after→que-brand-after.png, flow→que-brand-flow.png.

## Motion lib functions (que-motion-choreography.ts, verified typed)
createRevealTimeline(targets,{delayMs,staggerMs,durationMs,direction,distancePx,opacity,ease,fromScale}), drawSignalPath(el|selector,{durationMs,delayMs}), createEvidenceCrossfade({fromEl,toEl,durationMs}), createTransformationWipe({container,divider,positionRatio}) (reduced motion => no-op), createOperationalFlow({steps,lines,stepDurationMs,delayMs}), disposeQueMotion, readMotionContext/getMotionContext.

## Palette tokens (styles.css :root ~265-297)
--que-canvas-warm #f8f7f4, --que-canvas-paper #ffffff, --que-canvas-paper-soft #fcfbf9, --que-canvas-line-soft #eceae4, --que-canvas-line-mid #dddbd4, --que-ink-deep #0f1a30, --que-ink-muted #4b5263, --que-ink-secondary #6b7180, --que-vision-night #070c17, --que-vision-deep #0f1a30, --que-vision-field #16223a, --que-vision-surface #1e2b45, --que-ink-dark #eef1f6, --que-ink-dark-muted #9aa5bd, --que-signal #c8f92e, --que-signal-soft #eefba3, --que-signal-on-light #87b911, --que-support-aqua/coral/violet/amber.

## Styles.css qf notes
flagship vars block near line ~8270 uses --qf-* prefixes. Hero h1 clamp(4.8rem,9vw,8.8rem). Add new CSS for: .que-evidence-frame (img wrap), .que-transformation (divider), .que-flow-image (flow interlude), role-tab product image frames.

## Remaining plan
1. Add EvidencePanel component (img src by chapter map, crossfade on chapter change via createEvidenceCrossfade in useLayoutEffect; reduced-motion-safe, object-contain, alt text descriptive).
2. Hero: set --qf hero backdrop layering with que-hero-cinema.png (dark already) — simplest: CSS-only update of backdrop url in styles.css hero class.
3. FragmentationScene → TransformationScene: before/after images + GSAP parallax or swipe divider.
4. Visual interlude → flow image block.
5. Roles ProductSurface → image frames (3 role images).
6. System tabs → EvidencePanel images.
7. Add GSAP reveals on scroll: use createRevealTimeline in useLayoutEffect on pageRef for new blocks.
8. tsc, prettier, eslint (targeted flagship/motion/phase-2-design/styles.css), build, diff --check.
9. Commit `feat(redesign): phase 4 home rebuild` + phase 5 per-page imagery after.

## Phase 4 state after JSX wiring (as of 2026-08-17)
DONE: flagship landing edits — hero cinema img inside backdrop; TransformationScene replaces FragmentationScene (before/after imgs + wipe divider w/ labels BEFORE/WITH QUE); system tabs render EvidencePanel (chapter→img map: capacity/followUp/authority/schedule/resources); roles render ROLE_IMAGE_MAP frames; visual interlude img = que-brand-flow.png; ProofScene kept (3 placeholders).
Motion lib API (confirmed): createRevealTimeline(targets,{delayMs,staggerMs,durationMs,direction,distancePx,opacity:[from,to],ease,fromScale}); createTransformationWipe({container,divider,revealSide:"after",positionRatio}) returns Tween|null (null on reduced); readMotionContext() returns {reduced,canAnimate}; createEvidenceCrossfade({fromEl,toEl,durationMs}); createOperationalFlow({steps,lines?,stepDurationMs,delayMs}); drawSignalPath; disposeQueMotion; setGlobalMotion. Note opacity is tuple [0,1].
Typecheck errors were fixed; next: add CSS classes to styles.css flagship vars block (~8270+, uses --qf-* vars) — .que-evidence-frame/__img/__label/__note, .que-flagship__hero-cinema (abs, inset, object-cover, fade), .que-flagship__transformation* (grid, stage, frame rel overflow-hidden, before rel, after abs inset, divider abs top-0 h-full z-10 w-1px + labels abs), .que-flagship__transformation-fragments (inline tags row), .que-flagship__role-evidence-note, .que-flagship__visual-image-img (w-full object-cover). Then: prettier, eslint targeted (flagship,motion,phase-2-design), tsc, build, diff --check. Then Phase 5: per-page imagery on features/why/pricing/solutions/contact/resources/blog (reuse EVIDENCE_MAP images via new shared component maybe). Then visual QA screenshots (browser). Then commit `feat(redesign): ...` + phase-5 commit.
CSS note: existing .que-flagship__visual-image likely has background-image; must replace/override with img. Existing --qf vars: check styles.css for .que-flagship__fragmentation selectors to remove or repurpose.

## Phase 5 state (2026-08-17)
DONE Phase 4: flagship landing full wiring (hero cinema img, TransformationStage before/after wipe w/ divider labels .before/.after, EvidencePanel per chapter, ROLE_IMAGE_MAP frames, interlude img, ProofScene unchanged). CSS appended to styles.css (evidence-frame, transformation, cinema, role note, visual-image-img). Typecheck + eslint pass on flagship/motion/styles.
Phase 5 started: governed-marketing-content-page.tsx got PAGE_EVIDENCE_IMAGES map (features/why-que/pricing/solutions → booking/schedule/team/customer pngs), figure .governed-marketing-content-page__hero after header + figcaption "Illustrative operating surface — not a measured customer outcome", GSAP reveal via createRevealTimeline (opacity tuple). NOTE: used useMemo with ref+cleanup pattern — check lint prefers useEffect.
REMAINING Phase 5: (1) add .governed-marketing-content-page__hero css (figure img 16/9 rounded, border, figcaption muted small); (2) Phase 8 renderer (governed-phase-8-content-page.tsx) add hero img (use que-product-resources.png for both docs/resources or split); (3) Phase 10 renderer (governed-phase-10-trust-page.tsx) add security imagery que-product-customer.png or skip (trust pages may not need); (4) Blog hub/articles: add hero img que-product-schedule.png; (5) Contact page: keep; (6) Solutions.$slug maybe reuse customer/team images.
REMAINING Phase 6: tsc, eslint targeted (add touched renderers), build, diff --check, visual QA via browser on http preview (port issue earlier; use PORT free + NODE/ nitro; if fails, skip claiming). 
Phase 7: commit with message "feat(redesign): rebuild brand visuals, hero imagery, transformation scene, and page evidence frames" (split home vs pages if preferred), push via ssh blocked; report sync instructions.
Image map final: /marketing/que-hero-cinema.png, que-brand-flow.png, que-brand-before.png, que-brand-after.png, que-product-booking.png, que-product-schedule.png, que-product-team.png, que-product-customer.png, que-product-resources.png.

## Phase 5/8/10 completion (2026-08-17)
- .governed-marketing-content-page__hero CSS added to styles.css (figure 16:9, rounded 20px, border, figcaption w/ status dot).
- Phase 8 renderer: hero figure w/ PHASE_8_EVIDENCE_IMAGES (documentation→resources.png, resources→team.png) + GSAP scale reveal (direction none).
- Phase 10 trust renderer: hero figure w/ TRUST_EVIDENCE_IMAGES per route (privacy→schedule, terms→team, security→cinema, refund→flow, contact→customer).
- NEW shared module src/lib/page-evidence-images.ts (image maps + evidenceForPage resolver) to satisfy react-refresh lint rule.
- Motion lib: createRevealTimeline now supports direction "none" (scale-based reveal).
- Validation: prettier OK, tsc OK, eslint 0 errors, git diff --check OK, pnpm run build OK, live smoke test all public pages 200 (root/features/pricing/why-que/solutions/documentation/resources/security/contact/blog + legal 308→200, /marketing images 200).
- Note: vite preview needs dist/server which vite build doesn't emit; use .output prebuilt via RUNTIME=node start:node.
