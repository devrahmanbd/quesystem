# Public Website Audit — que.qubickle.com

**Date:** 2026-09-10
**Method:** Automated headless-browser audit of the live deployment at five viewports
(375×812, 390×844, 768×1024, 1280×900, 1536×960) across 12 public routes, plus static
analysis of `src/styles.css` and the marketing component tree.
**Scope:** Audit only. No code was changed.

---

## 1. Executive summary

The public site is **not shippable as a real-world marketing site today**. Four of the
most commercially important routes render nothing or an error screen in a real browser,
and the pages that do render are built on an unbounded, hand-rolled stylesheet with no
enforced design system: 111 distinct breakpoint values, 546 hard-coded colours, 36 distinct
font sizes on the home page alone, and 19–34 different button styles on a single page.

| Severity | Count | Theme |
| --- | --- | --- |
| P0 — Blocking | 4 | Broken routes: `/features`, `/why-que`, `/solutions`, `/pricing` |
| P1 — Critical | 6 | Responsive overflow, tap targets, typography floor, button chaos |
| P2 — Major | 7 | Copy quality, IA clutter, contrast, CSS architecture |
| P3 — Polish | 5 | Motion, imagery, SEO metadata, footer density |

---

## 2. P0 — Blocking defects (site is broken in production)

### 2.1 `/features`, `/why-que`, `/solutions` render a blank page
Measured body text: **1 word** at every viewport. HTTP status is 200, so monitoring is
green while users see white.

Console cause:
```
Error during hydration for route /features:
  Error: metadataForRoute(/features): invalid copy — title exceeds 60 characters
Error during hydration for route /why-que:  ... title exceeds 60 characters
Error during hydration for route /solutions: ... title exceeds 60 characters
```
A **content-governance assertion is throwing inside render**. An SEO copy-length rule is
being enforced as a runtime exception rather than a build/lint failure, so a 61-character
title takes down the entire page. These are the three highest-intent pages on the site.

### 2.2 `/pricing` shows an error screen
Rendered `<h1>` is literally **"This page didn't load"** (18 words total on the page).

```
ReferenceError: useState is not defined
  at assets/pricing-BTZa_mNG.js:1:9851
```
A missing React import in the pricing bundle. **Every viewport, every device.** There is
currently no way for a prospect to see a price.

### 2.3 Blast radius
`/features` + `/why-que` + `/solutions` + `/pricing` = the entire consideration and
conversion path. Home and Blog point at them; every path from the hero CTA dead-ends.

---

## 3. P1 — Critical responsive and interaction defects

### 3.1 Horizontal overflow at mobile widths
Elements pushed outside the 375px viewport (`right` edge measured in px):

| Route | Overflowing nodes | Worst offender | Right edge |
| --- | --- | --- | --- |
| `/docs` | 12 | `.que-docs-page__drawer` | 695px (320px off-screen, on **all** viewports incl. 1280) |
| `/resources` | 12 | `.que-resources__topics` (689px wide) | 727px |
| `/blog` | 9 | `.que-journal__topic` filter row | 678px |
| `/contact` | 3 | off-screen `-left-[10000px]` input | −9799px |
| `/` | 1 | `.que-hero-aurora` decorative layer | 583px |

The docs drawer is off-canvas but **not removed from layout** — it inflates document width
at desktop too. Filter chip rows (`resources`, `blog`) are laid out as unwrapped rows with
no horizontal scroll container, so options are simply unreachable on a phone.

### 3.2 Tap targets below the 44×44px minimum
| Route | Sub-44px interactive elements (375px) |
| --- | --- |
| `/docs` | 75 |
| `/legal/privacy` | 73 |
| `/security` | 49 |
| `/blog` | 41 |
| `/contact` | 33 |
| `/resources` | 33 |
| `/` | 21 |

Examples: the logo link is 32×32; primary nav links are 22px tall; the docs search input is
22px tall; contact email links are 20px tall. This fails WCAG 2.2 **2.5.8 Target Size
(Minimum)** and makes the mobile nav genuinely hard to use.

### 3.3 Type scale collapses below legibility
The home page renders **36 distinct font sizes**, from **8.96px** to 84.48px:

```
8.96 9.12 9.28 9.76 9.92 10.24 10.56 10.88 11.2 11.52 12 12.16 12.48 12.8
13.12 13.36 13.6 13.76 14 14.4 14.72 15.2 16 16.8 17.92 18.4 18.88 20 22.4
24.8 41.6 46.08 56.32 69.12 79.36 84.48
```
83 text nodes on the home page render below 14px. Values like 9.12px and 13.36px are not
design decisions — they are `clamp()` and `rem`-scaling accidents. There is no type scale.

### 3.4 Buttons have no system
Distinct computed button/link style signatures per page: **home 19–22, blog 30–34,
docs 21–25, contact 14–18**. The same visual role is expressed with different radii
(0px / 6px / 12px / 14px / 999px), different padding (0/4.8/11/16/32px), different weights
(400/500/700/750) and different sizes (10.24px → 18.4px text). There is no `Button`
primitive governing the public site — buttons are ad-hoc CSS classes per section.

### 3.5 Breakpoint anarchy
`src/styles.css` contains **206 media queries using 111 distinct width values**, including
near-duplicates that fight each other: 639/640/620/720/760/767/768px and
34/36/38/40/42/43/44/46/48/52rem. Layout at any given width is decided by whichever
near-miss rule wins the cascade, which is exactly why overflow appears at 375px on some
pages and not others.

### 3.6 Mobile navigation
The header exposes a 32×32 logo, 22px-tall links and no reliably reachable primary CTA at
375px. The mega-menu links are 28–30px tall — below the touch minimum — and the hero CTA
region is the only comfortable target on the page.

---

## 4. P2 — Major issues

### 4.1 Stylesheet architecture
| Metric | Value | Comment |
| --- | --- | --- |
| `src/styles.css` | **35,374 lines / 873 KB** | Single file, all surfaces |
| `!important` | 207 | Specificity firefighting |
| Hard-coded hex colours | 1,715 uses / **546 distinct** | Tokens exist but are bypassed |
| CSS custom properties | 408 | Too many to be a system |
| `que-` prefixed selectors | 4,952 | One bespoke class per section |
| `z-index` values | 20 distinct, unlayered | 1,2,3,5,10,20,30,35,40,50,70,80,90,95,96,100,120 |
| `font-family` declarations | 10 variants of 4 families | Includes stray "IBM Plex Mono" |

This is a per-page CSS museum, not a design system. Every new page adds another ~500 lines
and another set of near-duplicate breakpoints.

### 4.2 Marketing copy is written for the author, not the buyer
Live H1s:
- `/` — "The booking engine that runs your entire floor."
- `/resources` — "The resources library for teams that run on kept promises."
- `/legal/privacy` — "A privacy notice that names the boundary."
- `/security` — "Security claims should point to evidence."

The register is abstract and self-referential ("signal", "governed", "operating layer",
"kept promises"). A salon owner or clinic manager cannot tell **what the product does, who
it is for, or what it costs** in the first viewport. There are no prices, no named
customers, no screenshots of the real product with real data, no testimonials, no
comparison against the tool they are actually using today.

### 4.3 Content-volume imbalance
Body word count per route: `/legal/privacy` 6,910 · `/security` 4,742 · `/resources` 1,139 ·
`/` 1,320 · `/blog` 938 · `/docs` 763 · `/contact` 438 · `/about` 169 · **`/pricing` 18 ·
`/features` 1**. The legal page has 380× the content of the features page. Effort has gone
into governance prose while the commercial pages are empty or broken.

### 4.4 Clutter on the home page
1,320 words and 12 images before the fold-to-footer journey ends, with an in-page table of
contents on a landing page (documented previously in `docs/ia-audit-live-2026-08-17.md` and
still present). A landing page should carry one promise, one proof, one price signal, one
CTA — not a documentation index.

### 4.5 `/about` is a stub
169 words, no team, no company detail, no proof. It reads as placeholder copy.

### 4.6 Contact page has no working conversion path
438 words, three `mailto:` links, and a hidden honeypot input that is itself an overflow
source. No qualification fields, no confirmation state visible.

### 4.7 Colour and contrast risk
Body colour `rgb(38,61,75)` on light surfaces is fine, but the site also renders
`rgba(237,242,240,0.86)` and `rgb(89,100,125)` text at 10–13px, and translucent surfaces
(`rgba(248,247,244,0.04)`) behind text. With 546 hard-coded colours there is no way to
assert AA contrast programmatically.

---

## 5. P3 — Polish

1. **SEO metadata** — the same governance rule that crashes pages indicates titles are
   over-length across the marketing set; they should be validated at build time.
2. **Decorative layers** — `.que-hero-aurora` overflows the viewport instead of being
   clipped by its parent.
3. **Imagery** — 12 hero/section images on home, all `alt`-labelled (good), but none show a
   real product screen with realistic data.
4. **Footer density** — the global footer contributes a large share of the sub-44px links.
5. **Motion** — reveal timelines run per-component with bespoke durations rather than a
   shared motion token set.

---

## 6. What is already good

- No missing `alt` attributes anywhere (0 of 33 images across the site).
- A "Skip to content" link is present and first in tab order on every page.
- Semantic `h1` per page; no duplicate-H1 pages found.
- Brand direction (Sora / Manrope / JetBrains Mono, Signal Atlas palette) is distinctive
  and worth keeping — the problem is enforcement, not taste.
- `prefers-reduced-motion` and `forced-colors` blocks already exist in the stylesheet.

---

## 7. Recommended remediation order

**Phase 0 — Stop the bleeding (hours)**
1. Fix `useState is not defined` in the pricing bundle.
2. Convert `metadataForRoute` copy-length assertions from runtime `throw` to build-time lint
   + safe truncation fallback, then shorten the offending titles.
3. Re-verify `/features`, `/why-que`, `/solutions`, `/pricing` render at 375px.

**Phase 1 — Adopt the design framework (`DESIGN.md`)**
4. Freeze the token set: 1 colour ramp, 1 type scale, 1 spacing scale, 3 breakpoints.
5. Ship a single `Button`, `Container`, `Section`, `Card`, `Chip`, `Field` primitive set and
   route every public page through them.
6. Enforce 44px minimum targets and a 14px text floor globally.

**Phase 2 — Responsive repair**
7. Take the docs drawer out of flow when closed; make chip rows a scroll-snap track;
   clip decorative layers with `overflow: clip` on their section.
8. Delete the 111-value breakpoint set down to the three tokens in `DESIGN.md`.

**Phase 3 — Copy and IA rewrite**
9. Rewrite home, features, pricing, solutions for a named buyer (salon / clinic / studio
   owner) with concrete outcomes, real prices, and product screenshots.
10. Move editorial/reference material off the landing page to its dedicated routes.

**Phase 4 — Guardrails**
11. Lint rule banning raw hex and raw px font sizes in components.
12. Playwright assertion per public route: no horizontal overflow, no sub-44px target, no
    sub-14px text, at 375 / 768 / 1280.

---

## 8. Evidence

- Static analysis: `src/styles.css` (35,374 lines), `src/components/que-*.tsx` (16,070 lines)
