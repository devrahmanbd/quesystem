# DESIGN.md — QUE Public Design Framework

**Version:** 1.0.0 · **Date:** 2026-09-10 · **Scope:** all public marketing surfaces
(`/`, `/features`, `/pricing`, `/why-que`, `/solutions/*`, `/platform/*`, `/blog`, `/docs`,
`/resources`, `/about`, `/contact`, `/security`, `/legal/*`) and the public nav + footer.

This file is the **single source of truth** for public-site design. It is written to be read
by humans and agents alike. Any rule here overrides ad-hoc CSS. If a change conflicts with
this file, the file is updated first, in the same commit.

> Authority order: `DESIGN.md` → `design-system/que-platform/MASTER.md` → page overrides.
> `src/styles.css` is an *implementation* of this file, never a source of new decisions.

---

## 1. Principles

1. **One promise per screen.** Every page states who it is for, what changes for them, and
   the next action — above the fold, in plain language.
2. **Tokens or nothing.** No raw hex, no raw px font sizes, no raw px spacing in components.
3. **Mobile is the default composition.** Design at 375px first; larger screens add space
   and columns, never new information.
4. **Touch first.** If it can be tapped, it is at least 44×44px, at every breakpoint.
5. **Legibility beats density.** Nothing below 14px carries meaning.
6. **One primitive per role.** Exactly one Button, one Card, one Chip, one Field. Variants,
   not new components.
7. **Evidence over adjectives.** Real numbers, real screens, real prices. No "governed",
   "signal layer", or internal vocabulary in customer-facing copy.
8. **Accessibility is a build gate**, not a review comment.

---

## 2. Tokens

### 2.1 Colour

Defined once in `:root` in `src/styles.css`. Components reference the semantic layer only.

| Token | Value | Use |
| --- | --- | --- |
| `--color-ink` | `#07111F` | Primary text, dark surfaces |
| `--color-ink-muted` | `#3A4A5C` | Secondary text (AA on paper) |
| `--color-ink-subtle` | `#5B6B7C` | Tertiary text — **min 14px only** |
| `--color-paper` | `#EDF2F0` | Default page background |
| `--color-surface` | `#FFFFFF` | Cards, panels |
| `--color-surface-inverse` | `#07111F` | Dark sections |
| `--color-border` | `#D6DEDB` | Hairlines, card edges |
| `--color-accent` | `#D2FF3F` | Signal lime — primary emphasis on dark |
| `--color-brand` | `#2459F3` | Primary action on light |
| `--color-info` | `#00BFC6` | Live / capacity |
| `--color-automation` | `#7C4DFF` | Automated behaviour |
| `--color-decision` | `#FF4F78` | Human decision required |
| `--color-warn` | `#F5A524` | Risk |
| `--color-success` | `#12A150` | Confirmed |

**Semantic aliases** (the only names components may use):
`--bg`, `--bg-elevated`, `--fg`, `--fg-muted`, `--fg-subtle`, `--border`, `--action`,
`--action-fg`, `--action-hover`, `--focus-ring`.

Rules:
- **Contrast:** body text ≥ 4.5:1, text ≥ 24px or bold ≥ 18.66px ≥ 3:1, UI borders ≥ 3:1.
- Never place text on a surface with alpha below `0.9` over imagery.
- Accent lime is **never** used for text on light backgrounds (fails AA).
- Max **2** accent hues visible in one viewport.

### 2.2 Typography

| Family | Token | Use |
| --- | --- | --- |
| Sora | `--font-display` | h1–h3, eyebrows, buttons |
| Manrope | `--font-body` | body, UI, labels |
| JetBrains Mono | `--font-mono` | numbers, code, data facts |

No other family may be introduced. `IBM Plex Mono` is deprecated and must be removed.

**Type scale — these 9 steps are the complete set.** Fluid via `clamp()`, but each step
must resolve to a value in this table at 375px and at 1280px.

| Step | Token | 375px | 1280px | Weight | Line height | Use |
| --- | --- | --- | --- | --- | --- | --- |
| Display | `--text-display` | 40px | 72px | 700 | 1.05 | Hero h1 only |
| H1 | `--text-h1` | 32px | 52px | 700 | 1.10 | Page h1 |
| H2 | `--text-h2` | 26px | 38px | 650 | 1.15 | Section |
| H3 | `--text-h3` | 21px | 26px | 600 | 1.25 | Card / subsection |
| Lead | `--text-lead` | 18px | 20px | 400 | 1.55 | Hero sub, intros |
| Body | `--text-body` | 16px | 17px | 400 | 1.60 | Default |
| Small | `--text-small` | 15px | 15px | 400 | 1.50 | Captions, meta |
| Label | `--text-label` | 14px | 14px | 600 | 1.40 | Form labels, chips |
| Eyebrow | `--text-eyebrow` | 14px | 14px | 700 | 1.20 | Uppercase, `0.08em` tracking |

Hard rules:
- **14px is the absolute floor.** No rendered text below it, ever, including footers,
  legal, badges and counters.
- Measure: 60–75 characters for body prose (`max-width: 68ch`).
- No more than **3** type steps visible in a single card.

### 2.3 Spacing

4px base. The complete scale — no other values in component CSS:

`--space-1: 4px` · `2: 8` · `3: 12` · `4: 16` · `5: 24` · `6: 32` · `7: 48` · `8: 64` ·
`9: 96` · `10: 128`

Section rhythm: `padding-block: var(--space-8)` mobile, `var(--space-10)` desktop.
Gutter: `var(--space-4)` mobile, `var(--space-6)` ≥768px.

### 2.4 Radius, elevation, motion

| Token | Value |
| --- | --- |
| `--radius-sm` | 8px (chips, inputs) |
| `--radius-md` | 14px (buttons, small cards) |
| `--radius-lg` | 22px (cards, panels) |
| `--radius-pill` | 999px (filter chips only) |
| `--shadow-1` | `0 1px 2px rgb(7 17 31 / .06)` |
| `--shadow-2` | `0 8px 24px -12px rgb(7 17 31 / .18)` |
| `--shadow-3` | `0 24px 60px -28px rgb(7 17 31 / .28)` |
| `--ease` | `cubic-bezier(.2,.8,.2,1)` |
| `--dur-fast` | 120ms (hover, focus) |
| `--dur-base` | 200ms (open/close) |
| `--dur-slow` | 320ms (page-level reveal) |

No animation exceeds 320ms. All motion is wrapped by
`@media (prefers-reduced-motion: reduce) { animation: none; transition: none; }`.

### 2.5 Z-index — the complete ladder

`base 0` · `raised 10` · `sticky-nav 100` · `dropdown 200` · `overlay 300` ·
`modal 400` · `toast 500`. Nothing else. No bare integers in component CSS.

---

## 3. Breakpoints — exactly three

| Name | Query | Container | Columns |
| --- | --- | --- | --- |
| `sm` (default) | `< 768px` | 100% − 32px gutter | 4 |
| `md` | `@media (min-width: 768px)` | max 720px | 8 |
| `lg` | `@media (min-width: 1200px)` | max 1200px | 12 |

Rules:
- **Mobile-first**: base styles are `sm`; only `min-width` queries are permitted.
- No other width values may appear in the stylesheet. The current 111 distinct values
  collapse to these two queries.
- Design must be verified at **375, 390, 768, 1024, 1280, 1536**.
- `html, body { overflow-x: clip }` is not a fix — no element may exceed the viewport.
  Decorative layers are clipped by their section (`overflow: clip` on the section).

---

## 4. Layout

- **Container:** `.container` — the only width-limiting class. Never set widths inline.
- **Section:** every page is a stack of `<section>` blocks, each with one heading, optional
  eyebrow, and one primary action at most.
- **Grid:** CSS Grid with `repeat(auto-fit, minmax(280px, 1fr))` for card sets, so cards
  reflow without breakpoint-specific rules.
- **Overflow rows** (filter chips, tables, comparisons) use a scroll track:
  `overflow-x: auto; scroll-snap-type: x proximity; -webkit-overflow-scrolling: touch`,
  with visible edge fade and keyboard-reachable items.
- **Off-canvas panels** (docs drawer, mobile menu) must be `display: none` or
  `visibility: hidden; position: fixed` when closed — never merely translated off-screen.

---

## 5. Components

Each public component below has exactly one implementation. Adding a new public component
requires adding it to this section first.

### 5.1 Button
Variants: `primary` · `secondary` · `ghost` · `link`. Sizes: `md` (default) · `lg` (hero).

| Property | md | lg |
| --- | --- | --- |
| Height | 48px | 56px |
| Padding inline | `--space-5` | `--space-6` |
| Font | `--text-label` / Sora 600 | 16px / Sora 650 |
| Radius | `--radius-md` | `--radius-md` |

- `primary`: `--action` bg, `--action-fg` text, `--shadow-1`.
- `secondary`: transparent bg, 1px `--border`, `--fg` text.
- `ghost`: transparent, no border, hover `--bg-elevated`.
- `link`: underline offset 3px, no padding — inline in prose only.
- States required for all: default, hover, active, focus-visible, disabled, loading.
- Focus: `outline: 2px solid var(--focus-ring); outline-offset: 2px`. Never `outline: none`.
- **Full-width on `sm`** when it is a section's primary CTA.

### 5.2 Card
`--radius-lg`, `--shadow-1`, 1px `--border`, `padding: var(--space-5)`.
Structure: optional media → eyebrow → h3 → body → single action. Max 3 type steps.
Hover elevation only on `md`+ (no hover state design on touch).

### 5.3 Chip / filter
Height 40px, `--radius-pill`, `--text-label`. Sits in a scroll track (§4).
Selected state uses fill + text colour, never colour alone — add a check glyph.

### 5.4 Field
Label always visible above input (never placeholder-as-label). Input height 48px,
`--radius-sm`, 1px `--border`, 16px text (prevents iOS zoom). Error text `--color-decision`
at `--text-small` with an icon. Required fields marked in the label, not with colour alone.

### 5.5 Navigation
- Header height 64px (`sm`) / 72px (`lg`), sticky, `z-index: 100`.
- Logo link ≥ 44×44px hit area.
- `sm`: hamburger (48×48) → full-screen sheet; every item ≥ 48px tall, 1 column.
- `lg`: max 5 top-level items + 1 primary CTA + 1 sign-in link. Mega menu opens on
  click and hover, closes on `Esc`, traps nothing, and is fully keyboard navigable.

### 5.6 Footer
Max 4 link columns on `lg`, accordion on `sm`. Every link ≥ 44px tall.
Legal line at `--text-small`, never below 14px.

### 5.7 Section header
`eyebrow → h2 → lead`. Lead capped at 2 lines on `sm`.

---

## 6. Content & copy rules

1. **Buyer language only.** Say "salon", "clinic", "studio", "client", "no-show",
   "deposit", "reminder". Banned in customer copy: *governed, signal layer, operating
   surface, kept promises, evidence-labelled, contract, authority*.
2. **H1 formula:** outcome for a named audience. e.g. "Booking software that fills your
   chairs and stops no-shows."
3. **Sub-headline:** ≤ 22 words, names the audience and the mechanism.
4. **Every page has a price signal** or a direct link to `/pricing` above the fold.
5. **Proof within the first two sections:** a number, a named customer, or a real product
   screenshot with realistic data.
6. **One primary CTA per page**, repeated at most 3 times, same label every time.
7. **Landing page ceiling:** 7 sections, ≤ 700 words. Long-form belongs on its own route.
8. **Titles:** ≤ 60 characters. **Meta descriptions:** ≤ 155 characters. Validated at build
   time — never thrown at runtime.

---

## 7. Accessibility contract

- WCAG 2.2 AA is the minimum for every public route.
- Target size ≥ 44×44px (2.5.8).
- Visible focus on every interactive element (2.4.7, 2.4.11).
- Single `h1`; heading levels never skip.
- All images have meaningful `alt`, decorative images `alt=""`.
- Colour is never the only carrier of meaning.
- Keyboard: full site operable, skip-link first, no traps, `Esc` closes overlays.
- `prefers-reduced-motion`, `prefers-contrast`, `forced-colors` all honoured.
- Text reflows at 320px width and 200% zoom with no horizontal scroll (1.4.10).

---

## 8. Performance budget (public routes)

| Metric | Budget |
| --- | --- |
| LCP (mobile, 4G) | ≤ 2.5s |
| CLS | ≤ 0.05 |
| INP | ≤ 200ms |
| CSS shipped per route | ≤ 90KB gzip |
| JS shipped per route | ≤ 180KB gzip |
| Hero image | ≤ 180KB, AVIF/WebP, explicit `width`/`height` |

Images below the fold are `loading="lazy"` with `decoding="async"`.

---

## 9. Enforcement

**Lint (fails CI)**
- No raw hex colours in `src/components/**` and no new raw hex in `src/styles.css`.
- No `font-size` in px in component code — tokens only.
- No `@media` width value outside `768px` / `1200px`.
- No `!important` in new rules (current 207 tracked down to 0).
- No bare `z-index` integers.

**Automated review (Playwright, per public route, at 375 / 768 / 1280)**
- `document.scrollWidth <= innerWidth + 1`
- zero interactive elements below 44×44px
- zero text nodes below 14px
- zero console errors, and rendered word count > 50
- axe-core: zero serious/critical violations

**Definition of done for any public-facing change**
1. Uses only tokens and primitives from this file.
2. Passes the automated review at all three widths.
3. Copy passes §6 (buyer language, one CTA, title ≤ 60 chars).
4. Screenshots at 375 and 1280 attached to the change.

---

## 10. Change log

| Version | Date | Change |
| --- | --- | --- |
| 1.0.0 | 2026-09-10 | Initial framework, derived from the live audit in `REPORT.md`. |
