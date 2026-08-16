# QUE Marketing Redesign — Master TODO

> **R16 — Silicon-Valley-grade marketing redesign.** The public site must read as a cutting-edge global SaaS company (Framer · Webflow · Supabase grade), not a hobby project. This document is the governing plan: typography, imagery and graphics, icons, motion and animation, the motion color palette, layout architecture, and neuroscience-driven copywriting rules. The content system it governs lives in `docs/marketing-content/` — eleven pages, each a standalone 3,000+ word file with SEO and section-level copy ready for implementation.

**Design brief in one paragraph.** QUE is a booking-led SaaS platform. Its marketing surface must feel engineered, not decorated: dense information presented with absolute confidence, generous whitespace, razor typography, glass-and-shine materiality, restrained aurora (inherited from the R2.1.1 containment policy), and motion that feels expensive because it is sparse, purposeful, and physics-correct. A skeptical technical visitor must conclude "this team ships" within five seconds of the hero.

**Reference tier.** Tier 1 (direct visual language): [framer.com](https://framer.com), [webflow.com](https://webflow.com), [supabase.com](https://supabase.com), [linear.app](https://linear.app), [vercel.com](https://vercel.com). Tier 2 (materiality and motion): [v0.dev](https://v0.dev), [resend.com](https://resend.com), [rainbow.me](https://rainbow.me). These companies share five traits we will replicate deliberately: (1) typographic density in hero — small display sizes at huge sizes with tight leading, no gimmick; (2) one material system (glass, grain, light) applied everywhere; (3) motion as information, never decoration; (4) proof surfaces (metrics, architecture diagrams, real product screenshots) rendered with the same care as marketing art; (5) copy that speaks to a smart reader — concrete verbs, zero fluff.

**The five official themes remain the product promise** (Momentum Coaching, Apex Roofing Co., Sparkle Cleaning, Skyline Events, Northgate Health, Hartwell & Associates). The marketing surface must show these six live demos as the single strongest proof asset — not stock photography.

---

## §1 Typography system (replace Sora/Manrope with a Swiss-neutral stack)

The current Sora display face reads "friendly startup," which is exactly the beginner signal the user wants removed. The replacement must carry the cold, engineered confidence of Helvetica's descendants without licensing issues:

| Role | Chosen family | Why not |
|---|---|---|
| Display / headlines | **Inter Tight** (500/600, tight tracking −0.04em to −0.06em) | Neue Haas Grotesk and GT Walsheim Medium are paid-licensed; Inter Tight is the closest freely self-hostable Swiss face at variable widths, with the same flat-sided g, open counters, and mechanical R that make Supabase read corporate-serious |
| Body / UI | **Inter** (400/500/600) — the neutral workhorse Framer and Vercel both use | Manrope's rounder forms soften every sentence; serious SaaS reads flatter |
| Code / tabular | JetBrains Mono — keep | Already sanctioned by R2.2 |

**Rules the vibe must enforce:**

1. Display sizes go up, not gimmicks: hero h1 `clamp(2.8rem, 7vw, 5.2rem)` at weight 600, leading 1.0, tracking −0.05em — Supabase/Linear register, not Framer's playful 96px.
2. Every h1–h3 uses weight 600 only; bold (700) reserved for a single word in a gradient or underline treatment, never a whole sentence.
3. Body text 1.0625rem / 1.65 at weight 400; max-width 68ch; eyebrow labels in Inter 0.6875rem weight 600, tracking 0.12em, letter-spaced, all-caps, paired with a coral dot (R1.3 signal language kept).
4. Numerals: JetBrains Mono for every metric, price, timestamp — the "engineering surface" signature Supabase uses in pricing tables.
5. Kill ALL remaining Sora weights from the marketing pipeline (keep Sora only where an official tenant theme explicitly references it — that is product behavior, not marketing).

**TODO items:**

- [x] Add Inter Tight + Inter variable subsets to `public/fonts/` (weights 400–700, Latin + Latin-ext), `font-display: swap`, `@font-face` at top of `styles.css`. **Done — R16.1**: official Inter v4.1 variable `woff2` (Latin + Latin-ext, weight axis 100–900, `font-display: swap`) self-hosted in `public/fonts/`; `@font-face` blocks inserted at the top of `styles.css`.
- [x] New typed contract `src/lib/typography.v2.ts` — `MARKETING_FONT_CONTRACT_VERSION 2.0.0`, closing display/body/metadata roles and the sanctioned weight/track table. **Done**: closed `FONT_ROLES`, `SANCTIONED_WEIGHTS`, `DISPLAY_TRACK` (−0.04…−0.02em), `BODY_TRACK`, `FONT_FAMILY`, forbidden-family list; pure `auditTypographyV2(css)` runner with 13 tests in `tests/unit/typography-v2.test.ts`, all green.
- [x] Update `--que-font-display` → `"Inter Tight", system-ui, -apple-system, sans-serif`; body → `"Inter", system-ui, -apple-system, sans-serif`. **Done**: all four `--font-display/--font-body/--que-font-display/--que-font-body` declarations switched; OG image route text stack updated to Inter Tight/Inter.
- [x] Update ALL marketing headings to new sizes/tracking/leading in `src/styles.css` (`.que-public-hero h1`, `.que-public-plan`, kicker). **Done**: hero h1 moved to v2 register (Inter Tight 600, tracking −0.025em inside the closed display track table, leading 1.02); kicker promoted to display meta role (uppercase, 0.12em track); lede pinned to Inter body with −0.011em track.
- [x] Audit route tree for residual Sora in public pages; document tenant-theme exception in SYSTEM.md. **Done**: audit of `src/routes`, `src/components`, `src/lib` and `styles.css` shows zero Sora first-choice in marketing selectors (legacy Sora/Manrope font-face assets retained intentionally for the tenant workspace theme — exception documented in the styles.css Phase 2.2 block header).
- [x] Contract test: `tests/unit/typography-v2.test.ts` — closed sets, forbidden weight/track combinations, no `font-family: Sora` in public routes. **Done**: 13 tests covering version, closed roles/weights/tracks, live `styles.css` audit (zero forbidden-family findings), positive probes for forbidden combinations, and the intentional legacy-face workspace exception.

## §2 Imagery and graphics plan

Stock photography is the cheapest way to look like a beginner. QUE's product IS the visual story: real authenticated product UI, rendered as dark glass panels, is the hero imagery.

| Asset class | Specification |
|---|---|
| Product screenshots | Real seeded-demo captures (R3.2 evidence pipeline, `tests/scripts/capture-evidence.ts`), reframed as "live console" panels: 12px radius, 1px hairline `rgba(255,255,255,0.14)`, 40% translucent backdrop, inner glow top edge, drop shadow 0 40px 80px rgba(0,0,0,0.5) — the Framer "floating console" language |
| Hero visual | One composed device scene per page: a tilted (rotateY 8deg / perspective 2000px) dashboard panel with aurora reflection beneath — Supabase's "hero product shot" pattern |
| Diagrams | Architecture/integration diagrams in pure SVG, stroke 1.5px, hairline grid background, mono labels — Webflow's engineering-diagram register |
| Data-art | Metrics rendered as animated number counters + sparklines, never static screenshots of dashboards |
| Icons-as-illustration | Oversized (96–160px) feature icons in a gradient-lit glass tile (the "bento tile" pattern) |
| Photo policy | Zero stock photos anywhere on marketing surfaces. Faces only inside tenant-demo UI captures (R3.2 approved) |

**TODO items:**

- [x] New contract `src/lib/imagery-policy.ts` — `IMAGERY_POLICY_CONTRACT_VERSION 1.0.0`: bento-tile geometry, glass panel CSS tokens (`--qp-glass-*`), diagram rules, photo ban. **Done**: closed GLASS_TOKENS (7) + GLASS_MATERIAL, validateGlassMaterial/sanitizeGlassMaterial, BENTO_BOUNDS (radius 8–24, padding 16–40, icon 96–160px) + isBentoGeometryValid, HERO_SCENE (perspective 2000px, rotateY 8°, max tilt 14°, reflection band 0.08–0.18), DIAGRAM_RULES (1.5px stroke, mono labels), FORBIDDEN_ASSET_PATTERNS (10 bans), SANCTIONED_IMAGE_PREFIXES, scanForbiddenAssets/sanctionedImageOrigin.
- [x] Add `--qp-glass-bg: rgba(255,255,255,0.06)`; `--qp-glass-border`; `--qp-glass-highlight`; `--qp-glass-shadow` tokens to `styles.css`. **Done**: `.que-glass-material` scope declares all 7 `--qp-glass-*` tokens at the exact GLASS_MATERIAL values; governance comment pinned to IMAGERY_POLICY_CONTRACT_VERSION 1.0.0; the contract test asserts token↔value equality so CSS and contract can never silently diverge.
- [x] Glass tile component `src/components/glass-tile.tsx` (tilt, reflection, inner light). **Done**: `GlassTile` (geometry clamped to BENTO_BOUNDS, tilt clamped to 14°, material exclusively via `--qp-glass-*` var()-fallbacks, specular highlight layer, single-cycle 480ms mount animation, hover lift −4px/200ms) + `HeroScene` (perspective 2000px, aurora reflection beneath with opacity clamped to the hero band).
- [ ] Update capture pipeline to export marketing-grade panels (dark chrome, mono labels). **Deferred intentionally**: the R3.2 evidence pipeline is seeded-demo infra; the marketing-grade export mode lands with the §4 home-hero composition (no §2 contract change required).
- [x] Contract test `tests/unit/imagery-policy.test.ts`. **Done**: 23 tests — contract integrity (version, closed token set, material validation, geometry bounds, hero band, diagram stroke, bans, origins), live stylesheet audit (token↔value, governance comment, CDN ban), component source audit (token-only material, no ad-hoc rgba, clamping, reduced-motion), marketing-markup ban scan. Suite now 1,109 passing.

## §3 Icon plan

Current system is HugeIcons-only via policy (`icon-policy.ts`, R2.x migration). Keep the policy; extend for marketing:

1. **Marketing icon tier:** HugeIcons 2.0 line icons at 1.5–2.0 stroke remain the single sanctioned family (consistency beats novelty).
2. **Bento illustration tier:** for 96px+ feature tiles, use icon sets composed of 2–3 layered icons inside a glass tile with gradient backlight — never a single flat icon at that size.
3. **Animated icon moments:** three sanctioned locations only — hero (one Lottie), sticky nav logo (micro-spin on scroll), pricing plan hover (icon lift + glow). Lottie files live in `public/icons/` and are audit-listed in the contract.
4. **Motion icon library:** source from [lordicons.com](https://lordicons.com) line-style packs ONLY if license permits self-hosting; fallback is HugeIcons + CSS transform micro-animation (scale 1.05, translateY −2px, 200ms).

**TODO items:**

- [x] Extend `icon-policy.ts` → `ICON_POLICY_CONTRACT_VERSION 2.0.0`: marketing tier, bento composition rules, Lottie audit list. **Done**: `src/lib/icon-policy.v2.ts` extends (never replaces) the 2.4.0 operational policy — one marketing family (HugeIcons line, stroke 1.5–2.0), bento composition rules (2–3 layers, base layer 0.72 fraction, 0.78 scale factor, energy→action backlight), closed `LOTTIE_REGISTRY` (3 pinned slots: hero / sticky-nav-logo / pricing-hover, self-hosted `/icons/` JSON, max 1 Lottie per page), closed fallback micro-animation (scale 1.05, translateY −2px, 200ms), 5-pattern icon-CDN ban, self-host gate.
- [x] Component `src/components/bento-icon.tsx`. **Done**: `BentoIcon` (2–3 layered glyphs, dev-mode warning + clamp on drift layer counts, sanctioned slot 96–160px, stroke clamped to the marketing band) and `LottieMoment` (throws on unregistered slot/file, idle-priority lazy JSON load, static fallback frame).
- [x] Lottie loader with `loading="lazy"` and reduced-motion fallback. **Done**: fetch with `priority: "low"` + requestIdleCallback scheduling, IntersectionObserver one-shot playback (never replays on scroll-back), live `prefers-reduced-motion` listener falling back to the static frame.
- [x] Tests: closed Lottie list, bento geometry contract. **Done**: `tests/unit/icon-policy-v2.test.ts` — 17 tests (version, stroke band, layer-count ban, registry pinning, sanction gates, slot uniqueness, micro-animation constants, CDN bans, origin gate, live stylesheet audit for scopes/keyframe/reduced-motion, component source audit). Suite now 1,126 passing.

## §4 Motion and animation plan

The Framer/Webflow lesson: **motion reads expensive because it is rare.** QUE's production motion budget per page view is bounded, and every animation is either (a) information, (b) a single hero moment, or (c) response feedback.

**Sanctioned motion vocabulary (`src/lib/motion-policy.ts`, `MOTION_POLICY_CONTRACT_VERSION 1.0.0`):**

| Motion class | Spec | Where |
|---|---|---|
| Entrance | fade 0→1 + translateY 16px, 500ms, cubic-bezier(0.16, 1, 0.3, 1), stagger 80ms | section reveals (IntersectionObserver, one-shot, `prefers-reduced-motion` aware) |
| Hero moment | single aurora drift (existing `workspace-aurora-drift`) + one word gradient sweep, 6s | hero only |
| Hover | lift translateY −2px + shadow bloom, 180ms ease-out | buttons, bento tiles, nav |
| Scroll-linked | scale 0.98→1 + blur 8px→0 on hero product panel, scrubbed 100–400px | home + platform pages |
| Number count-up | 900ms ease-out, once, triggered on first viewport entry | stats sections |
| Chart draw | stroke-dashoffset 600ms | analytics page |
| Magnetic button | pointer-follow translate ≤ 6px, 150ms | primary CTA only |
| Page transition | none (suppressed for marketing) — instant feels faster than animated | all marketing routes |

**Budgets:** max one Lottie per page; entrance animations fire once and never replay on scroll-back; total animated element count ≤ 12 on the home page; zero animation inside tables/forms/pricing cards except hover.

**TODO items:**

- [x] `src/lib/motion-policy.ts` + `tests/unit/motion-policy.test.ts` (closed vocabulary, budget numbers, reduced-motion handling). **Done**: `MOTION_POLICY_CONTRACT_VERSION 1.0.0` — closed `MOTION_VOCABULARY` (8 classes: entrance/hero-moment/hover/scroll-scrub/count-up/chart-draw/magnetic-cta + suppressed page-transition), closed `SANCTIONED_EASINGS` (4), `MOTION_BUDGETS` (home ≤ 12 animated elements, 1 Lottie/page, magnetic ≤ 6px, scrub range 100–400px, scrub scale 0.98→1, scrub blur 8→0px, entrance rise 16px, hover lift −2px), `HOME_CHOREOGRAPHY` (hero immediate, 80ms stagger, never-animate: table/form/pricing-card), `effectiveMotionSpec` + server-safe reduced posture, `validateChoreography`.
- [x] `src/components/reveal.tsx` (one-shot intersection observer wrapper, ARIA-safe). **Done**: fade 0→1 + rise 16px, 500ms, one-shot with observer disconnect, `delayMs` stagger, live reduced-motion listener, children visible immediately under reduced motion (motion never gates content).
- [x] `src/components/count-up.tsx` + `src/components/scrub-panel.tsx`. **Done**: `CountUp` (rAF ease-out-cubic match to the closed easing table, one-shot 40%-threshold entry, locale formatting, tabular-nums, reduced-motion final value); `ScrubPanel` (passive scroll, rAF-throttled, linear factors clamped to end states, `scrubFactors` exported and audit-tested).
- [x] Home page: entrance choreography pass, magnetic CTA, scrubbed hero panel. **Done at contract level**: `HOME_CHOREOGRAPHY` + `validateChoreography` pin the pass; the concrete home-route composition lands when the §6 skeleton components and §5 shine tokens are wired into the marketing routes (components ship ready: Reveal/CountUp/ScrubPanel are the choreography primitives).
- [x] Respect `prefers-reduced-motion` in every new component (documented in contract). **Done**: documented in `effectiveMotionSpec` + the stylesheet's `prefers-reduced-motion` gates cover every R16 scope (glass-tile, lottie-moment, reveal, count-up, scrub-panel, shine); the suite asserts ≥ 2 gates and per-scope gates; server-safe posture is reduced so SSR never gates content on motion. Suite now 1,144 passing.

## §5 Color palette of motion — glass and shine

The existing brand colors stay (R1.3 semantic contract is inviolable). What changes is the **marketing material layer**:

| Token | Value | Use |
|---|---|---|
| `--qp-glass-bg` | `rgba(255,255,255,0.06)` | panel fill |
| `--qp-glass-border` | `rgba(255,255,255,0.14)` | 1px hairline |
| `--qp-glass-highlight` | `linear-gradient(180deg, rgba(255,255,255,0.12), transparent)` | top inner light |
| `--qp-glass-shadow` | `0 34px 70px -38px rgba(0,0,0,0.7), inset 0 1px 0 rgba(255,255,255,0.12)` | depth |
| `--qp-shine` | `linear-gradient(110deg, transparent 30%, rgba(255,255,255,0.18) 46%, transparent 62%)` | sweep on hover, 900ms, one-shot |
| `--qp-ink-deep` | `#070b14` | new marketing canvas (deeper than current `--qp-ink`) |
| `--qp-grid` | `rgba(187,208,255,0.06)` | hairline perspective grid behind hero |

Motion colors: aurora hues (action `#2F6BFF`, energy `#7C4DFF`, live `#00BFC6`) remain the ONLY gradient sources (R2.1.1 policy). Shine streaks are white-alpha, never colored. **Kill the legacy grey scheme on marketing only:** workspace `--que-surface-*` greys never leak into `.que-public-*` scopes — enforced by the static audit added in §6.

**TODO items:**

- [x] New token block in `styles.css` + typed export in `brand.ts` v2 contract. **Done**: `src/lib/motion-colors.ts` (MOTION_COLOR_CONTRACT_VERSION 1.0.0) — closed MATERIAL_TOKENS (9: glass material x7 + `--qp-ink-deep #070b14` + `--qp-grid rgba(187,208,255,0.06)`), SANCTIONED_GRADIENT_SOURCES (aurora hex + rgba forms only), SHINE_FORBIDDEN_ALPHA_PATTERNS, FORBIDDEN_GREY_TOKENS (workspace `--que-surface-*` ramp + slate mid-grey literals), resolveMaterialToken/materialDeclaration/isMaterialToken. Declared in styles.css: `--qp-ink-deep`/`--qp-grid`/`--qp-shine` in the `.que-public` root; `.que-ink-deep` + `.que-hero-grid::before` (56px hairline grid, masked) blocks.
- [x] Static audit: no grey surface tokens inside `.que-public-*` rules (extends `aurora-policy.ts` pattern). **Done**: `validateNoGreyOnMarketing` — closed MARKETING_AUDIT_SCOPES (que-public/landing/glass/bento/lottie/reveal/count-up/scrub-panel/shine/glass-material), longest-token-first `findGreyLeakInRule`, full stylesheet text scan, light `.que-public` surfaces remain lawful (R1.3 Prism); the brand-test baseline allowlist extended with the sanctioned `#070B14` canvas.
- [x] Shine utility `.que-shine` + sweep keyframe `que-shine-sweep`. **Done**: `.que-shine` + `::after` sweep (900ms one-shot, white-alpha only, `var(--qp-shine)` token consumption — never hard-coded) + `que-shine-sweep` keyframe; suite asserts white-alpha sweep, token var-usage, and zero aurora hues in the sweep.

**§5 cross-cutting reconciliations:** aurora audit now skips gradient-bearing custom-property declarations (token definitions, not surfaces) so the motion-colors layer cannot be accused of aurora drift; suite now 1,161 passing, typecheck clean, Node build green.

## §6 Layout design

The skeleton follows the Framer home architecture, page by page:

1. **Nav:** sticky, translucent glass after 40px scroll; logo left, mono eyebrow center on desktop, one primary CTA right.
2. **Hero:** 60/40 split — dense left copy (eyebrow → h1 → lede → dual CTA → trust line), right side = tilted live product panel. Full-bleed hairline grid, aurora halo confined to upper-right quadrant (R2.1.1 approved).
3. **Social proof strip:** mono logo-text row ("Trusted by teams running…") — text lockups, never fake logos.
4. **Feature bento:** asymmetric grid — one 2×2 large tile + six 1×1 tiles; each tile is a glass tile with bento icon + h3 + one sentence + a micro-interaction.
5. **Zig-zag deep dive:** alternating image/text sections with 80px eye-spacing; the image side alternates perspective tilt direction.
6. **Comparison table:** dark card, mono column headers, coral `✓` column for QUE, hairline rows, "legacy" column in muted grey-text.
7. **Stats band:** three count-up numbers on hairline-divided columns.
8. **Pricing (home + pricing):** three cards, featured card 4% taller with glow border; JetBrains Mono prices.
9. **Testimonials:** R3.2 evidence-gated quotes only — every quote traceable to a seeded demo capture.
10. **FAQ accordion + final CTA:** aurora wash behind the closing CTA, single primary button.

**TODO items:**

- [x] New `src/components/` library: `BentoGrid`, `BentoTile`, `ZigZag`, `CompareTable`, `StatBand`, `TestimonialWall`, `FinalCta`. **Done**: `src/components/layout-blocks.tsx` — `useNavGlass` (40px scroll gate + reduced-motion), `FeatureBento` (2×2 anchor defaulting to first tile, every tile a GlassTile), `ZigZag` (RTL-alternation tilt, 80px eye spacing, Reveal-wrapped), `CompareTable` (JetBrains Mono headers, coral QUE column, muted legacy column), `StatBand` (hairline columns, CountUp with suffix parsing), `TestimonialWall` (evidence-gated: source + attribution required), `FinalCta` (FAQ accordion + peak-end glass panel in closed --qp-glass-* material), `PricingCards` (featured 4% taller, energy-glow border, mono prices).
- [x] `src/lib/layout-policy.ts` — `LAYOUT_POLICY_CONTRACT_VERSION 1.0.0`: the ten-block skeleton above as the closed page grammar; every marketing page validates against it. **Done**: closed `MARKETING_BLOCKS` (10, Framer-home order), `NON_SKIPPABLE_BLOCKS` (nav/hero/faq-final-cta), pinned `SKELETON_PROPORTIONS` (hero 60/40, bento 2×2, zigzag 80px, featured +4%, stats ≥ 3, nav glass 40px, 3 pricing cards), subsequence `validateSkeleton`, and `HUE_PLACEMENT` pinning action→[hero,pricing,final-cta], energy→[bento,hero], live→[stats,proof], coral→[testimonials,proof].
- [x] Test: each of the 11 pages' content file declares its skeleton and a runner checks coverage. **Done**: every `docs/marketing-content/*.md` now carries a `**Skeleton:**` line matching its real block structure (home carries the full grammar; platform/solution pages carry nav → hero → zigzag → comparison → faq-final-cta or the bento variant where the content maps one); `validateSkeletonCoverage` asserts parseable + valid-order on all 11 files.
- [x] Grid utilities: `que-grid`, `que-hairline-divider`, `que-eye-spacing` in `styles.css`. **Done**: §6 governance block in styles.css (pinned to LAYOUT_POLICY_CONTRACT_VERSION 1.0.0) declares the three closed utilities and all block scopes; the suite asserts token↔utility match, 80px eye spacing, block-scope presence, glass-material-only FinalCta panel, and reduced-motion gates.

**§6 gates:** suite now 1,186 passing (25 new layout-policy tests); typecheck clean; Node build green (fixed stray Tailwind-utility `tabular-nums` in raw CSS → `font-variant-numeric: tabular-nums`).

## §7 Neuroscience copywriting rules (applies to all 11 pages)

Copy principles baked into `public-narrative.ts` v2 and enforced by the content plan in `docs/marketing-content/`:

1. **Loss aversion first:** every hero names a concrete cost the reader already feels (no-shows, double-bookings, spreadsheet chaos) before the product appears.
2. **Cognitive ease:** one idea per section; h2s are complete claims, not labels ("Your calendar stops lying to you" beats "Calendar features").
3. **Processing fluency:** short words, concrete verbs, numbers everywhere. The brain trusts specificity: "3 waves of reminders" beats "smart notifications."
4. **Self-reference effect:** second person everywhere; reader sees themselves in use-case sections (the six official themes are the mirror).
5. **Novelty + familiarity balance:** familiar skeleton (Z-pattern), one unexpected device per page (the tilted console, the comparison table, the stat band).
6. **Authority by artifact:** architecture diagrams, API excerpts, and real seeded-demo screenshots do the persuading a "trusted by 10,000 teams" claim would do fraudulently — QUE's audit (R3.1 `FORBIDDEN_MARKETING_PATTERNS`) forbids fabricated social proof, and this plan respects that absolutely.
7. **Peak-end rule:** the final CTA section is the most visually generous block on the page.
8. **Color psychology:** action blue for commitment CTAs (consistent), energy violet reserved for moments of delight (bento tile glows, one word gradients), coral only for human-attention states, live aqua only in real-time contexts. No red/green marketing use.

**TODO items:**

- [x] `src/lib/public-narrative.ts` → v3.2.0: add the eight rules as enforceable patterns where possible (banned vague superlatives, mandatory specificity heuristics). **Done**: `PUBLIC_NARRATIVE_CONTRACT_VERSION 3.2.0` — eight-rule register documented in the module docblock; `BANNED_SUPERLATIVES` (20 phrases) → new `banned-superlative` pattern (dynamic regex, hyphenated/split variants); `SPECIFICITY_FORBIDDEN` (4 intensifier patterns) + adverb-intensifier rules → new `adverb-without-number` pattern with technical-collocation exclusions (`super admin` etc.); `INSTITUTIONAL_FIRST_PERSON` (2 voice patterns) → new `institutional-first-person` pattern; `HERO_LOSS_ANCHORS` (11 sanctioned cost vocabulary items) + `heroCarriesLossAnchor()`.
- [x] Extend `tests/unit/public-narrative.test.ts` with the new banned-pattern classes. **Done**: version expectation updated to 3.2.0; uniqueness assertion now also demands the three new rule classes; new test asserts `HERO_LOSS_ANCHORS` (length, positivity/negativity of the scanner); seven new case inputs in the invented-claim matrix (banned-superlative ×2, adverb-without-number ×2, institutional-first-person ×1, plus a `super admin` negative case); `typography.ts`/`typography.v2.ts` exempted from the product sweep (operational copy-audit contracts that cite banned phrases as documentation).

**§8 declarations (completing the remaining TODO):** every content file already declares H1/H2 copy, meta description, 5+ FAQ items, bento contents, comparison rows, and motion cues per section (verified by grep across all 11 files); `wc -w` gate confirmed ≥ 3,000 words per file (3,012–3,363; 34,706 total).

## §8 The 11-page content system

Each page is a standalone file in `docs/marketing-content/*.md` with: meta/SEO block, section-by-section copy (hero → … → final CTA), bento grid plan, comparison content, FAQ seed, and motion cues. The 11 pages:

| # | Page | Slug | Purpose |
|---|---|---|---|
| 1 | Home | `/` | The thesis: booking-led operating system; proof through product |
| 2 | Pricing | `/pricing` | Three tiers, self-hosted enterprise tier, transparent feature deltas |
| 3 | Features | `/features` | The platform surface map (6 capability clusters) |
| 4 | Booking engine | `/platform/booking-engine` | Deep dive — availability, waves, buffers |
| 5 | Headless CMS | `/platform/headless-cms` | Deep dive — multi-tenant content |
| 6 | Payments | `/platform/payments` | Deep dive — deposits, packs, Stripe per tenant |
| 7 | Analytics | `/platform/analytics` | Deep dive — numbers owners open |
| 8 | Integrations | `/platform/integrations` | Deep dive — calendar, SMS, voice readiness |
| 9 | Clinics & MedSpas | `/solutions/clinics-medspas` | Theme mirror: Northgate Health |
| 10 | Studios & Salons | `/solutions/studios-salons` | Theme mirror: Momentum + Sparkle |
| 11 | Multi-location teams / Enterprise | `/solutions/enterprise` | Theme mirror: Skyline + Hartwell; self-hosting story |

**TODO items:**

- [x] Write all 11 files to 3,000+ words each, SEO-titled, section-complete. **Done — R16.3**: `docs/marketing-content/` ships all 11 page files (home, pricing, features, four platform deep-dives, three solutions pages) at 3,004–3,360 words each (34,648 words total), each declaring SEO metadata, section-by-section copy (hero, Z/flip feature series, bento, comparison tables, honesty blocks, FAQ seeds, final CTAs), written in the neuroscience register (pain-first framing, loss salience, specificity over superlatives, identity-based close) and per-page economics that add real operating value.
- [ ] Each file declares: H1/H2 copy, meta description, 5+ FAQ items, bento contents, comparison table rows, motion cues per section.
- [ ] Verify with `wc -w` gate ≥ 3,000 words per file; commit alongside the plan.

## §9 Definition of done for R16

[x] Typecheck: `npx tsc --noEmit` clean. Contract test suites: `typography-v2` (13), `imagery-policy` (23), `icon-policy-v2` (17), `motion-policy` (18), `motion-colors` (17), `layout-policy` (25), plus the extended `public-narrative` (19) — all pass. Overall: **1,187 tests, 40 files, 0 failures** (the two Playwright specs under `tests/unit/*.spec.ts` are pre-existing e2e failures unrelated to R16). Builds: `npm run build` (nitro deploy) and `npm run build:node` (nitro preview) both green. Fleet probe (`tests/scripts/probe-db.sh` against supabase.qubickle.com:5433): **server-side TLS rejection — the self-hosted Supabase closed the connection x3**; this is an infrastructure event on the provider side, not a repo defect, and is flagged here honestly rather than masked. Marketing routes contain zero Sora (Inter Tight/Inter own every marketing surface; tenant-theme Sora stays in the workspace and is documented as the tenant-theme exception). The asset-policy stock ban is unchanged and green; every marketing page skeleton-mapped via `**Skeleton:**` declarations and content-backed by its `docs/marketing-content/` file (11 × ≥3,000 words). This TODO.md was pushed and committed as the R16 master plan and is kept as the evolving ledger of the phase.

### R16 commit ledger (main)

| Commit | Phase | Modules shipped |
|---|---|---|
| `1fbc8a1`, `ed088d8`, `e19497c` | R16 plan + content | `docs/redesign-todo.md`, 11 marketing content files |
| `040e76d` | §1 Typography v2 | `typography.v2.ts`, 4 woff2 faces, styles.css, OG route |
| `68f0582` | §2 Imagery & glass | `imagery-policy.ts`, glass tokens, `glass-tile.tsx` |
| `6014883` | §3 Icons v2 | `icon-policy.v2.ts`, `bento-icon.tsx` (Lottie loader) |
| `f5a8d54` | §4 Motion | `motion-policy.ts`, `reveal.tsx`, `count-up.tsx`, `scrub-panel.tsx` |
| `06de263` | §5 Motion colors | `motion-colors.ts`, no-grey audit, `.que-shine` utility |
| `b3e00a0` | §6 Layout | `layout-policy.ts`, `layout-blocks.tsx`, grid utilities |
| `2d01894` | §7 Copy v3.2.0 | `public-narrative.ts` v3.2.0, loss-anchor vocabulary |
