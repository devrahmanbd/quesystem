---
version: 2.0.0
name: QUE-design-system
description: The workspace identity, applied to the public site. Slate-blue ink on a pale blue-grey canvas, one decision first, evidence beside it, the day's work in order. Derived from QUE's own workspace surfaces, not from a generic SaaS kit. Built for appointment businesses (clinics, salons, studios) that need calm, precise operations.

colors:
  # Source values are the product's own --ws-* tokens (src/styles.css).
  # Tokens are mixed in OKLCH in the stylesheet; hex values below are the
  # product's recorded source values.
  ink: "#202B3A"
  body: "#202B3A"
  muted: "#5D6B7C"
  hairline: "rgba(32, 43, 58, 0.13)"
  hairline-strong: "rgba(32, 43, 58, 0.22)"
  canvas: "#F7F8FC"
  surface: "#FFFFFF"
  surface-muted: "#F1F4F9"
  on-dark: "#FFFFFF"
  on-dark-soft: "#C6D0DC"
  action: "#2459F3"
  action-strong: "#173798"
  action-pressed: "#1F46C6"
  action-soft: "rgba(36, 89, 243, 0.10)"
  on-action: "#FFFFFF"
  focus: "rgba(36, 89, 243, 0.38)"
  # Signal tones: inside product demonstrations/fragments and status states
  # ONLY. Never decoration. All pass AA on white (see §2.1).
  signal-coral: "#B74B59"
  signal-live: "#117A9F"
  signal-success: "#16795B"
  signal-warning: "#9A6208"
  signal-danger: "#B33349"
  signal-violet: "#6D5BD0"
  # The logo mark's fixed coral dots (#FB7185 -> #F43F5E) are brand truth
  # INSIDE THE MARK ONLY (see §9). They are not page tokens. There is no
  # pink surface, pink band, or pink accent anywhere on marketing pages.
  # The favicon's mint dot (#33CC99) is a browser-chrome artifact, never
  # a page token.

typography:
  display:
    fontFamily: "Sora, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 84px
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: -2px
  section:
    fontFamily: "Sora, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 52px
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: -1.25px
  title:
    fontFamily: "Sora, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 26px
    fontWeight: 650
    lineHeight: 1.2
    letterSpacing: -0.5px
  lead:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 20px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  body-md:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: 0
  body-sm:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: 0
  caption:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0
  data:
    fontFamily: "JetBrains Mono, ui-monospace, monospace"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 1.5
    letterSpacing: -0.2px
  button:
    fontFamily: "Sora, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1
    letterSpacing: -0.2px
  nav-link:
    fontFamily: "Manrope, -apple-system, BlinkMacSystemFont, sans-serif"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: 0

rounded:
  surface: 12px
  control: 8px
  pill: 9999px

spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
  section-s: 120px
  section: 144px
  section-l: 176px

components:
  button-primary:
    backgroundColor: "{colors.action}"
    textColor: "{colors.on-action}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: 12px 24px
    height: 48px
  button-primary-hover:
    backgroundColor: "{colors.action-strong}"
    textColor: "{colors.on-action}"
  button-secondary:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline-strong}"
    typography: "{typography.button}"
    rounded: "{rounded.control}"
    padding: 12px 24px
    height: 48px
  top-nav:
    backgroundColor: transparent
    textColor: "{colors.ink}"
    typography: "{typography.nav-link}"
    height: 68px
  text-input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline-strong}"
    typography: "{typography.body-md}"
    rounded: "{rounded.control}"
    padding: 12px 16px
    height: 48px
  text-input-focused:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    borderColor: "{colors.action}"
    boxShadow: "0 0 0 3px {colors.focus}"
    rounded: "{rounded.control}"
  ruled-list-row:
    borderColor: "{colors.hairline}"
    typography: "{typography.body-md}"
  pricing-table:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    borderColor: "{colors.hairline}"
    rounded: "{rounded.surface}"
  product-slot:
    rounded: "{rounded.surface}"
    outline: "1px solid rgba(32, 43, 58, 0.08)"
---

> **Scope (reconciled 2026-11-21 against main @ `5a208a54`).** This document governs **marketing-page composition** — the public site's layout, type hierarchy, components, motion, and honesty rules. The colour and type **contracts** for the whole product are `src/lib/brand.ts` v2.1.0 and `src/lib/typography.ts` v2.2.0. The palette in the front matter is the legacy `--ws-*` workspace token layer exactly as implemented in `src/styles.css` (last-wins block at line 34438), declared in OKLCH as `--mkt-*` tokens in `src/styles/marketing-v3.css`; it is accurately recorded here but it is **not** the brand contract — ink `#202B3A` / canvas `#F7F8FC` / action `#2459F3` differ from the contract's `#07111F` / `#F7F9FC` / `#2F6BFF`. Do not copy this palette onto workspace/dashboard surfaces; new workspace work follows the contracts. The dashboard's own `--ds-*` layer (`src/styles/dashboard-fixes.css`: page `#f8f8f6`, accent `#3e63dd`) is a third, separate palette whose migration is plan steps 2–5.

# QUE Design System & Architectural Contract

## 1. System Overview & Core Aesthetic Philosophy

QUE is the workspace that decides the day for appointment businesses —
salons, studios, clinics, and multi-location practices. The public site
thinks the way the product thinks: one decision first, the evidence for it
beside it, and the day's work in order below.

The visual identity is the product's own working identity, adopted
wholesale. It is founded on three principles:

1. **One canvas, slate-blue ink:** The workspace canvas (`#F7F8FC`) and
   slate-blue ink (`#202B3A`) from the product's `--ws-*` system. One
   ground across the whole page. Sections are separated by space, surface,
   scale, and a single field change — never by alternating bands.
2. **One action colour on marketing pages, the legacy workspace blue (`#2459F3`):** the action colour the marketing pages use (declared as `--mkt-action` in `src/styles/marketing-v3.css`). It appears on the action and
   almost nowhere else: under ~5% of any viewport. White text on it passes
   AA at 5.53:1.
3. **Ruled lists, counts as evidence, one action per surface:** The
   product shows the day as a chronological list, states as pills, and
   counts as proof. The site does the same. No card grids, no pill badges,
   no decorative icons, no gradients, no glass, no shadows on things at
   rest. Nothing on the page that the product would not say about itself.

Version 2.0.0 replaces the v1.0.0 system (black/white + Facebook blue +
calm pink, alternating surfaces, card components) in full. The v1 system
produced pages indistinguishable from any booking tool; the revision is
the user-mandated correction. No page may keep v1 tokens, v1 components,
or v1 section rhythm beside this document unchanged.

---

## 2. Color Tokens & Architecture

### 2.1 Contrast Matrix (computed from the actual tokens, WCAG 2.1)

| Element | Foreground | Background | Ratio | Rating |
| :--- | :--- | :--- | :---: | :--- |
| Headings, body | `#202B3A` ink | `#F7F8FC` canvas | 13.48:1 | AAA |
| Headings, body | `#202B3A` ink | `#FFFFFF` surface | 14.30:1 | AAA |
| Secondary text | `#5D6B7C` muted | `#F7F8FC` canvas | 5.13:1 | AA |
| Secondary text | `#5D6B7C` muted | `#FFFFFF` surface | 5.44:1 | AA |
| Button text | `#FFFFFF` | `#2459F3` action | 5.53:1 | AA |
| Button text (hover) | `#FFFFFF` | `#173798` action-strong | 10.31:1 | AAA |
| Coral status text | `#B74B59` | `#FFFFFF` | 5.04:1 | AA |
| Live status text | `#117A9F` | `#FFFFFF` | 4.87:1 | AA |
| Success status text | `#16795B` | `#FFFFFF` | 5.36:1 | AA |
| Warning status text | `#9A6208` | `#FFFFFF` | 5.09:1 | AA |

The v1.0.0 contrast matrix used slate colours (`#0F172A` / `#334155` /
`#475569`) that were never the implemented tokens. That contradiction is
resolved: the matrix above uses the tokens the stylesheet declares.

### 2.2 Rules of Application
- **One ground:** Every marketing page sits on the canvas. Sections are
  separated by different rungs at different seams: varied whitespace
  (120–220px desktop, never the same gap twice in a row), one tinted well
  (a white surface, e.g. the pricing table), scale steps, and at most ONE
  whole-field colour change per page (the ink close band). Never
  alternating bands. Never two field changes.
- **No hairline dividers as decoration:** Sections separate by space, tone
  step, or scale — not by rules. Exception: real tables and real ruled
  lists keep their rules; those rules are the content, not decoration.
- **Accent footprint:** The action colour stays under ~5% of any viewport.
  If colour carries a page, the page is wrong, not the rule.
- **Signal tones stay in the product:** Coral, live teal, success green,
  and warning amber appear only inside product demonstrations, product
  captures, and genuine status states — in their real meanings (coral =
  human review, teal = live, green = success, amber = time risk). Never
  as decoration, never as section colour.
- **No washed-out grays:** Muted copy never drops below 4.5:1. The
  workspace `--ws-subtle` (`#718095`, 4.02:1 on white) is NEVER body text
  on marketing surfaces.
- **No gradients, no glass, no shadows at rest:** Shadows appear only on
  true floats (menus, dialogs). Product surfaces carry the product's own
  inset outline, never a drawn frame.
- **Concentric Radii:** Outer container radius = Inner element radius +
  Padding (e.g. surface `12px` = control `8px` + padding `4px`).
- **OKLCH mixing:** Colour tokens are declared in OKLCH in the stylesheet
  (the hex values in this document are the product's recorded source
  values). No literal colour or `font-family` appears past the token
  block.

---

## 3. Typography Contract

Three type families with strict functional separation. They are the
product's own type system, self-hosted, preloaded for the first viewport:
1. **Sora:** Display headings and primary button labels. Confident,
   geometric, the product's display face.
2. **Manrope:** Body prose, descriptions, form inputs, captions, and all
   marketing labels. Optimized for reading ease.
3. **JetBrains Mono:** DATA ONLY — times, counts, prices, measurements,
   and text inside real product-interface fragments (where mono is the
   product's own data voice). Never for marketing labels, captions, or
   decorative meta strings. Figures that are data (times, counts, prices) use the data token (JetBrains Mono, tabular-nums); running prose uses Manrope.

### 3.1 Type Hierarchy

| Token | Size | Weight | Line Height | Tracking | Role |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `display` | 84px | 700 | 1.02 | -2px | Hero h1 only |
| `section` | 52px | 700 | 1.08 | -1.25px | Section heads |
| `title` | 26px | 650 | 1.20 | -0.5px | List heads, plan names |
| `lead` | 20px | 400 | 1.50 | 0 | Hero sentence, section ledes |
| `body-md` | 17px | 400 | 1.60 | 0 | Default running copy, in FULL ink |
| `body-sm` | 14px | 400 | 1.50 | 0 | Captions, footnotes, table data |
| `caption` | 14px | 500 | 1.40 | 0 | Figure captions, annotations |
| `data` | 14px | 500 | 1.50 | -0.2px | Times, counts, prices |
| `button` | 15px | 600 | 1.00 | -0.2px | Button text |
| `nav-link` | 15px | 500 | 1.40 | 0 | Navigation menu items |

Two to three sizes do the work on any screen; the headline-to-body ratio
is ~4.3. Five sizes is the ceiling for a page.

### 3.2 Non-Negotiable Invariants
- **The 14px Floor:** No element on any device may render below **14px**
  font size. Captions, timestamps, footers, and copyright text must all
  be $\ge 14\text{px}$. (on marketing pages; the workspace contract's compact `meta` step is 11px JetBrains Mono for operational metadata only.)
- **Line Length:** Maximum body measure is **68 characters**
  (`max-width: 68ch`). Prose never spans edge-to-edge on desktop.
- **Headline rules:** Headlines run at most 2 lines at every width.
  Sentence case everywhere. No eyebrows, no pill badges, no short inert
  type announcing a heading, no styled accent word inside a headline.
  Statements are paragraphs at section size, not decorated labels.
- **Left-aligned default:** Headings align left. The single centred
  moment on a page, if any, is the close band.

---

## 4. Layout, Grid & Breakpoints

Three viewport gates:

| Name | Query | Container Max-Width | Horizontal Margin | Grid Columns |
| :--- | :--- | :--- | :--- | :--- |
| `sm` (Mobile) | `< 768px` | 100% | 16px | 4 |
| `md` (Tablet) | `@media (min-width: 768px)` | 720px | 24px | 8 |
| `lg` (Desktop)| `@media (min-width: 1200px)` | 1240px | 32px | 12 |

One container width, one column gap below the hero (24px), one radius per
nesting level, one primary button style per page.

### 4.1 Composition Rules
- **6–9 sections** per page including hero and footer (5 on a thin page,
  never fewer). **450 visible words at most** on the homepage.
- **One idea per screen, set big.** Each section uses a different
  composition from its neighbours; never the same composition twice in a
  row. Order follows the argument the page makes, never
  hero/three-features/CTA/footer.
- **Every section introduces distinct information.** Each fact is said
  once, where it does work. The same workflow is never repeated in a
  timeline, a feature list, a role section, and a card grid.
- **The product gets substantial emphasis.** In the hero, the product
  demonstration spans 6–7 columns, stands at least 60% of the screen
  tall, and its focal point is visible without scrolling. The product is
  never shrunk into a small visual under the headline.
- **Show, do not describe.** Pictures are big or not at all: a picture
  spans at least 6 of 12 columns and stands at least 440px, or runs
  full-bleed. Below the hero, photographs are at most ~1/3 of the page.

### 4.2 Mobile Invariants (375px & 390px Viewports)
- **Zero Horizontal Overflow:** Every section must enforce `overflow: clip`
  on background effects. `document.scrollWidth` must exactly equal
  `window.innerWidth`.
- **44×44px Minimum Touch Target:** Every button, menu trigger, tab, chip,
  and link must provide at least a 44×44px tap zone (WCAG 2.2 Criterion
  2.5.8).
- **Horizontal Scroll Tracks:** Filter chips and tabular comparisons must
  be placed in a dedicated scroll container:
  ```css
  overflow-x: auto;
  scroll-snap-type: x proximity;
  -webkit-overflow-scrolling: touch;
  ```
- **Drawer De-flow:** Off-canvas mobile navigation sheets and drawers must
  be removed from document flow (`display: none` when closed) rather than
  merely pushed off-canvas with `transform: translateX()`.

---

## 5. Component Primitives

Marketing pages use these primitives. Bespoke per-page button, card, and
badge classes are forbidden. There are no card components, no pill badges,
no testimonial components, and no icon-topped feature tiles in this system.

### 5.1 Button
- **Height:** 48px standard, 54px hero.
- **Radius:** 8px. Flat, no shadow at rest.
- **Variants (exactly two):**
  - `primary`: Background `#2459F3`, text `#FFFFFF`. Hover `#173798`.
    Active `#1F46C6`.
  - `secondary`: Transparent background, 1px border hairline-strong,
    text ink. Hover background surface-muted.
- **Mobile Rule:** On `sm` viewports, the primary call-to-action in any
  section expands to full width (`width: 100%`).

### 5.2 Ruled List
- Rows separated by hairline rules; each row carries one titled fact and
  one supporting line. No icons, no tiles, no side stripes.

### 5.3 Ledger
- A chronological list in the product's run-sheet language: time, title,
  detail line, status. Used only for demonstrations of real product
  behaviour, with sample data labelled.

### 5.4 Table
- Real tables keep rules. Used for pricing and comparisons. One table
  style: white surface, hairline rules, 12px radius, tabular figures.

### 5.5 Product Slot
- A `data-slot` container with the theme radius and an inset outline
  (`1px solid ink at 6–10%`, offset `-1px`). Captures and demonstrations
  sit in slots, never inside drawn browser bars, device frames, traffic
  lights, or notches. A slot always shows something; a slot showing only
  its wash is an empty picture.

### 5.6 Input & Form Field
- **Height:** 48px.
- **Radius:** 8px.
- **Border:** 1px solid hairline-strong.
- **Focus Ring:** 2px solid `#2459F3` with 2px offset, plus the focus
  shadow.
- **Font:** 16px minimum text size (prevents iOS Safari auto-zoom).

---

## 6. Motion & Micro-Interactions

- **Static-first:** Pages are still by default. At most ONE hero entrance
  (transform/opacity only, ≤320ms), and all other motion is user-triggered
  (hover states, accordions, menus). No scroll animation, no parallax, no
  counters, no hover zoom on images.
- **The 320ms Rule:** No marketing animation may exceed 320ms duration.
- **Easing:** `cubic-bezier(0.16, 1, 0.3, 1)` for entrances.
- **Reduced Motion:** When `prefers-reduced-motion: reduce` is active, all
  CSS transitions and tweens immediately collapse to duration 0:
  ```css
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
  ```

---

## 7. Commercial Marketing Voice & Honesty Rules

### 7.1 Target Audience
Owners, clinic directors, and practice managers running:
- Medical spas & cosmetic clinics (laser, injectables, skincare).
- Wellness & physiotherapy practices (rehab, chiropractic, massage).
- High-end hair & beauty salons.
- Appointment fitness studios & private trainers.

### 7.2 Verified Claims Only

No marketing copy may state a capability, metric, testimonial, customer
count, or maturity the product does not have. The claim ledgers
(`docs/claim-ledger.md` and the content ledgers) are the truth system:
a claim ships only if the ledger verifies it against code or live
behaviour. Mechanism language ("admission runs in a single database
transaction") is preferred over outcome promises ("never double-book").

Banned claims (each was found in v1.0.0 copy or marketing files and is
false or unproven — never reinstate without new evidence):
- "Zero no-shows" / "Guaranteed on-time appointments"
- "HIPAA-compliant records"
- "Automatic deposit collection & refund protection"
- Any no-show rate, revenue figure, time saving, or customer count
- "Visual page builder" (maps to an unstarted Elementor-class builder;
  the shipped copy says "page builder")
- A time-grid calendar, a deposits dashboard, or any product surface
  that does not exist in code
- Testimonials, logo walls, or case studies (no customers exist to quote)
- Trial terms beyond what the owner has published (kept as found, flagged)

Internal architectural vocabulary ("signal layer", "governed floor",
"immutable ledger") stays out of marketing copy. Say what the operator
gets, in plain nouns, from verified behaviour.

### 7.3 Calls to Action & Terms
- Primary action: "Create your workspace" → the signup flow. Secondary:
  "Contact us" → the contact page. Both name real destinations. No stock
  second actions ("Learn more", "Get started", "Book a demo").
- Trial terms, prices, and plan names are the owner's published material:
  kept as found, flagged where unverified, never invented or rounded.
- The close of a sign-up page ends on the hero's action in a short band.
  Never a newsletter signup.

---

## 8. Accessibility & Quality Contracts

1. **WCAG 2.2 AA Compliance:** 100% compliance across color contrast
   ($\ge 4.5:1$), tap target sizes ($\ge 44\times44\text{px}$), and
   keyboard navigation.
2. **Title Length Invariant:** All SEO titles must be $\le 60$ characters.
   All descriptions $\le 155$ characters. Build-time linting must catch
   copy length without throwing runtime rendering exceptions.
3. **No New Console Errors:** A redesign must not introduce console errors
   or hydration mismatches on any public route. Pre-existing product
   defects (React #419 on `/` and `/admin`, #418 on `/auth`) are tracked
   separately and must not be masked or claimed as fixed.

---

## 9. Brand Truth, Imagery & Process

### 9.1 The Mark
The QUE mark is rendered by `src/components/que-logo.tsx` from
`public/que-logo.svg`: black stripes with FIXED coral dots (radial
`#FB7185` → `#F43F5E`). The dots never follow page colours; there is no
prop that recolors them. The wordmark and mark stay at every depth,
values read from project files. The mark's pink is brand truth inside the
mark only — it is not a page token. `public/favicon.svg` is a separate
mark (swirl + mint dot) and contributes no page colours.

### 9.2 Imagery Order
1. The user's own images. 2. Screenshots of the real product, taken by the
   build whenever the product can be reached. 3. The product built in
   HTML/CSS, ONLY when capture is impossible for that specific screen —
   from the product's own classes, tokens, and governed copy, with sample
   values that read as samples, in a `data-slot`, labelled as an
   illustration, and named in the handoff. 4. Library photographs (only
   what the theme script printed, credited). Never: drawn illustrations
   past icon size, stock faces as proof, logo walls without the user's
   logos, mesh blobs behind text, or a photo of a screen showing someone
   else's interface. Never retouch what the product shows. Never present a
   built demonstration as a genuine screenshot.

### 9.3 Process
This document is the locked system: pages share it, and a redesign that
leaves it unchanged behind local overrides is not a redesign. Changes to
this document go through the same honesty rules as the pages: tokens from
the product, claims from the ledgers, ratios computed, never asserted.
