---
name: QUE
status: Source of truth
references: User-supplied Cal.com and Notion design specifications, 2026-08-24
---

# QUE Design System

> **Scope.** This document governs all future QUE interface work. It translates the supplied references into an original QUE system; it does not authorize copying their names, fonts, product chrome, assets, content, or exact branded layouts. Where an older visual rule conflicts with this document, this document wins. Booking, authentication, authorization, and workspace data behavior remain out of scope for visual changes.

## Overview

QUE is a confident booking workspace with a **bright operational canvas**. Its public experience uses an editorial product-story structure: a decisive message, a concrete product artifact, and one clear next action. Its authenticated experience uses document-like planes that make schedules, decisions, and team work easy to scan. The system borrows the references’ content-first discipline, restrained elevation, compact controls, and responsive hierarchy while keeping QUE’s distinctive relay-blue action language and cloud/lilac contextual fields.

### Key Characteristics

- A porcelain and mineral canvas that keeps real product information dominant.
- One decisive accessible blue action color rather than an overused accent palette.
- Graphite typography, short labels, and governed spacing that support quick scheduling decisions.
- Product UI fragments and real workspace state used as evidence, never generic illustration wallpaper.
- Light glass is a rare contextual material; all actionable text remains on opaque, contrast-safe surfaces.
- Aurora color is an atmospheric landmark behind product framing only, never a substitute for hierarchy.

## 1. Visual Theme & Atmosphere

The public site should alternate between porcelain editorial bands, cloud product frames, and calm light-gray data surfaces. The authenticated workspace should feel like a high-clarity working document: bright enough for long sessions, structured enough for fast scheduling operations, and expressive only where it reinforces orientation.

The page may close with the existing dark footer, but dark surfaces must remain scarce. No dashboard console mood, blue wallpaper, or repeated translucent cards is permitted.

## 2. Color Palette & Roles

### Brand & Action

| Token                      | Value     | Role                                                              |
| -------------------------- | --------- | ----------------------------------------------------------------- |
| `--que-canvas`             | `#F7F7F3` | Main light canvas and long-form page floor.                       |
| `--que-porcelain`          | `#FFFEFA` | Opaque reading and input surface.                                 |
| `--que-relay-blue`         | `#4355F5` | The singular primary action, focused control, and key link color. |
| `--que-relay-blue-pressed` | `#303FC7` | Pressed primary action and high-emphasis focus edge.              |
| `--que-graphite`           | `#202C3A` | Headlines, primary text, and high-emphasis icons.                 |
| `--que-body`               | `#455261` | Running copy and operational descriptions.                        |
| `--que-muted`              | `#657486` | Secondary labels only; never primary actions.                     |

### Context, Surface, and Semantic Tokens

| Token                   | Value                    | Role                                                              |
| ----------------------- | ------------------------ | ----------------------------------------------------------------- |
| `--que-cloud`           | `#E8F1FF`                | Product frames, selected contextual surfaces, secondary controls. |
| `--que-lilac-mist`      | `#F0ECFF`                | Rare aurora context and low-priority visual grouping.             |
| `--que-hairline`        | `rgba(32, 44, 58, 0.12)` | Inputs, ruled rows, and light-card boundaries.                    |
| `--que-hairline-strong` | `rgba(32, 44, 58, 0.2)`  | Focus-adjacent and selected structural boundaries.                |
| `--que-success`         | `#14785D`                | Confirmed/completed status only.                                  |
| `--que-attention`       | `#B95245`                | Errors, blocking attention, and destructive actions only.         |
| `--que-warning`         | `#9A6200`                | Caution states with an opaque supporting surface.                 |

### Contrast Rules

- Normal interactive text must achieve **WCAG AA 4.5:1 unrounded** against its rendered background.
- Primary-action labels are porcelain on opaque relay blue. Never place button text directly on aurora, blur, photo, or transparent glass.
- Glass may tint a surrounding field; the actual content slab, label, input, and button must retain an opaque contrast base.
- Accent coral, evergreen, lilac, and sky are semantic or contextual signals, not alternate primary CTA colors.

## 3. Typography

### Font Family

QUE preserves its existing loaded display and UI font stacks. Do **not** import or emulate Cal Sans or NotionInter. The hierarchy takes the references’ functional split rather than their proprietary typefaces: display typography is confident and slightly tight; UI and body typography is neutral, readable, and tabular-data-safe.

### Hierarchy

| Token        | Desktop | Mobile | Weight | Line height | Tracking | Use                                           |
| ------------ | ------- | ------ | ------ | ----------- | -------- | --------------------------------------------- |
| `display-xl` | 64px    | 42px   | 600    | 1.05        | -0.04em  | Flagship hero only.                           |
| `display-lg` | 48px    | 34px   | 600    | 1.1         | -0.03em  | Editorial section heading.                    |
| `display-md` | 36px    | 28px   | 600    | 1.15        | -0.02em  | Workspace landing and major product sections. |
| `title-lg`   | 24px    | 22px   | 600    | 1.25        | -0.01em  | Decision, card, and route titles.             |
| `title-md`   | 18px    | 18px   | 600    | 1.4         | 0        | Feature and panel titles.                     |
| `body-md`    | 16px    | 16px   | 400    | 1.5         | 0        | Running copy and explanations.                |
| `body-sm`    | 14px    | 14px   | 400    | 1.45        | 0        | Secondary operational information.            |
| `label`      | 13px    | 13px   | 600    | 1.25        | 0.01em   | Controls, tags, and compact metadata.         |

### Principles

- Emphasize by increasing size and spacing before increasing weight beyond 600.
- Preserve 16px body copy on mobile. Reduce display sizes, not readability.
- Use tabular numerals where schedules, times, and counts are compared.
- Never use muted text for information required to complete a booking or workspace decision.

## 4. Layout Principles

### Spacing System

**Base unit:** `4px`.

| Token      | Value | Use                                         |
| ---------- | ----- | ------------------------------------------- |
| `space-1`  | 4px   | Inline icon-to-label spacing.               |
| `space-2`  | 8px   | Compact control and form gaps.              |
| `space-3`  | 12px  | Tightly related metadata.                   |
| `space-4`  | 16px  | Standard component padding.                 |
| `space-5`  | 20px  | Dense panel separation.                     |
| `space-6`  | 24px  | Card padding and ordinary grid gaps.        |
| `space-8`  | 32px  | Panel and content-block rhythm.             |
| `space-12` | 48px  | Major workspace or public-group separation. |
| `space-16` | 64px  | Editorial band transition.                  |
| `space-24` | 96px  | Public-page section spacing.                |

### Grid & Container

- Public content uses a capped editorial container with an asymmetric 7/5 or 6/6 composition when a product artifact is present.
- Workspace data uses a fluid reading column with a contextual rail only where it improves the next action. Never add a rail merely to fill space.
- Marketing grids collapse **3 → 2 → 1**; operational grids collapse by reflowing controls and preserving content legibility rather than shrinking type.
- The primary public product frame must display real QUE interface evidence or the established authored fallback—not a generic decorative mockup.

### Whitespace Philosophy

Whitespace is an orientation tool. Public editorial bands use 64–96px breathing room on desktop and 32–48px on mobile. Workspace panels use tighter 16–32px rhythms so schedule information remains dense enough to operate. Do not place two visually identical surface bands consecutively when a contrast in material, product evidence, or layout can establish a clearer narrative beat.

## 5. Elevation & Depth

| Level        | Treatment                                            | Use                                               |
| ------------ | ---------------------------------------------------- | ------------------------------------------------- |
| Base         | Flat canvas or porcelain; no shadow                  | Long-reading surfaces and ordinary page bands.    |
| Hairline     | 1px `--que-hairline`                                 | Inputs, ruled booking rows, and structured cards. |
| Product card | Opaque porcelain/cloud plus hairline; minimal shadow | Product UI fragments and work panels.             |
| Float        | Low-alpha layered shadow plus opaque surface         | Menus, popovers, and sheet-adjacent controls.     |
| Dialog       | Opaque surface, stronger shadow, dimmed backdrop     | Modal decisions only.                             |

### Light Glass and Aurora

Glass may appear once per major surface as an **opaque-first** porcelain layer with a limited translucent highlight and a no-backdrop fallback. Aurora fields may use cloud and lilac gradients behind a product frame or top-level decision header. They must not animate layout properties, impair contrast, or recur as a decorative wallpaper pattern.

## 6. Shapes

| Token         | Value  | Use                                               |
| ------------- | ------ | ------------------------------------------------- |
| `radius-sm`   | 6px    | Inputs and compact utility controls.              |
| `radius-md`   | 8px    | Standard buttons, menu items, and cards.          |
| `radius-lg`   | 12px   | Feature cards and product frames.                 |
| `radius-xl`   | 16px   | Marquee product framing only.                     |
| `radius-pill` | 9999px | Status chips and controlled segmented navigation. |
| `radius-full` | 50%    | Avatars and circular icon controls.               |

No consumer-app over-rounding, amorphous blobs, or oversized radii. Use pills for meaningful grouping only.

## 7. Components

### Top Navigation

The public header is a quiet porcelain bar with a durable brand mark, concise parent navigation, an accessible menu dialog on compact widths, and one primary action. It does not become transparent over mixed content. Grouped sub-navigation may use a light pill container with an opaque selected segment only when users genuinely need to change modes.

### Buttons and Links

| Component          | Default                                                                              | Active / focus behavior                                                                |
| ------------------ | ------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| `button-primary`   | Opaque relay blue, porcelain label, 40px desktop / 44px mobile minimum, `radius-md`. | Darker pressed state, 2px visible focus treatment, 100–160ms transform/color feedback. |
| `button-secondary` | Opaque porcelain or cloud surface, graphite label, hairline edge.                    | Cloud emphasis; retains a visible focus ring.                                          |
| `button-ghost`     | Transparent only over a stable opaque parent, graphite label.                        | Low-alpha graphite hover field; no border required.                                    |
| `text-link`        | Relay blue or graphite depending on semantic context.                                | Underline or clear color change, never color alone for keyboard focus.                 |
| `icon-button`      | 44px mobile target and a visible label/tooltip path.                                 | Inset hover field and clear focus ring.                                                |

### Cards, Product Frames, and Data Surfaces

- **Feature card:** Cloud or pale neutral surface, 24–32px internal padding, a direct title, and a short operational benefit.
- **Product frame:** Opaque porcelain container with a real QUE UI fragment, light structural edge, and one aurora context field outside the readable content plane.
- **Workspace decision surface:** A fact-bound priority, a next action, and a schedule/context reading surface. Never invent metrics or activity.
- **Booking ledger:** Ruled data rows with status color used as a supporting signal, never the only differentiator.

### Inputs, Menus, and Dialogs

Inputs have opaque porcelain bases, 40px desktop/44px mobile heights, hairline edges, and relay-blue focus affordances. Floating UI uses a layered light shadow, not repeated blur. Dialogs and sheets preserve focus trapping, escape behavior, and existing navigation semantics.

## 8. Motion & Interaction

Motion confirms orientation and state; it does not perform for its own sake.

- Use transform, opacity, and color only; do not animate layout, height, padding, or route geometry.
- Primary press feedback: 100–160ms. Menu and sheet transitions: 180–240ms. Flagship entrance: one time only, under 300ms.
- GSAP is permitted only for the existing hero/product entry and any future bounded narrative reveal. It must clean up on unmount and be omitted when reduced motion is requested.
- Keyboard-initiated changes are immediate. No looping aurora, scroll-jacking, or motion that delays booking or workspace tasks.
- `prefers-reduced-motion` removes non-essential transforms and all decorative aurora motion while leaving state changes understandable.

## 9. Do's and Don'ts

### Do

- Use a single clear primary action per visual cluster.
- Prefer product evidence, real schedule structure, and direct language over decorative storytelling.
- Keep body copy at 16px and interactive content on opaque contrast-safe surfaces.
- Alternate editorial surface modes deliberately: porcelain → cloud/product frame → porcelain → footer closure.
- Preserve 44px minimum mobile targets and at least 8px separation between adjacent targets.
- Use sparse semantic color for status, attention, and success—not as a competing brand palette.

### Don't

- Do not copy Cal.com or Notion logos, content, typography, component chrome, layout compositions, or assets.
- Do not replace QUE’s relay-blue action language with Cal.com’s black or Notion’s exact blue.
- Do not turn all cards into glass or place text directly over an aurora field.
- Do not add dark dashboard panels, blue wallpaper, fake metrics, testimonials, or generic 3D artwork.
- Do not create unbounded animation, blur-dependent contrast, or motion that harms reduced-motion users.
- Do not shrink operational controls to make dense layouts fit; reflow them instead.

## 10. Responsive Behavior

| Breakpoint             | Public behavior                                                                               | Workspace behavior                                                             |
| ---------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Mobile: `<640px`       | Single-column hero; product frame follows message; full menu sheet; 32–48px editorial rhythm. | 48px dock targets, stacked decision/context content, persistent readable rows. |
| Tablet: `640–1023px`   | Two-column cards where content supports it; wrapped grouped navigation; 48–64px bands.        | Rail reflows below primary work; controls wrap without reduced hit areas.      |
| Desktop: `1024–1439px` | Asymmetric product compositions and three-up grids where appropriate.                         | Sidebar, decision column, and bounded context rail operate together.           |
| Wide: `≥1440px`        | Container caps; additional whitespace never stretches reading measures.                       | Data planes stay capped and aligned; no additional ornamental panels.          |

## 11. Implementation Mapping

| Owner                                     | Responsibility                                                       | Primary validation                           |
| ----------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------- |
| `src/styles.css`                          | Scoped Daylight Relay tokens and public/workspace primitive layers.  | Public contrast/a11y scripts; diff check.    |
| `src/components/que-flagship-landing.tsx` | Public editorial hierarchy, product evidence, bounded GSAP entrance. | Public visual and reduced-motion checks.     |
| `src/components/public-site-nav.tsx`      | Public header, menu dialog, CTA behavior, focus/escape behavior.     | Public keyboard and mobile navigation audit. |
| `src/components/team-shell.tsx`           | Workspace structural plane, top bar, dock, account path.             | Sidebar/mobile-dock fixture.                 |
| `src/components/workspace-sidebar-v2.tsx` | Desktop rail, compact sheet, grouped route access.                   | Sidebar fixture at desktop/tablet/mobile.    |
| `src/components/decision-deck.tsx`        | Fact-governed dashboard hierarchy and next-decision surface.         | Populated dashboard visual fixture.          |

## 12. Iteration Guide

1. Start with this document and the owning component before changing a token or selector.
2. Make one complete component/system change at a time; do not solve a composition problem with isolated color swaps.
3. Keep public and workspace scopes separate. Validate the owner route at mobile, tablet, desktop, and wide sizes where applicable.
4. Run contrast, keyboard, reduced-motion, and overflow tests after material or color changes.
5. Treat the source documents supplied by the user as references for principles. This QUE document is the implementation authority for original work in this repository.
