# QUE Identity Source of Truth

**Recovery Plan:** Phase 2.3 — Logo, favicon, and wordmark repair  
**Policy module:** `src/lib/asset-policy.ts`  
**Canonical mark:** `public/que-logo.svg`  
**Policy version:** `2.3.0`

## Identity decision

QUE has one product identity mark: the angled-stripe geometry with fixed coral signal dots in `public/que-logo.svg`. Product surfaces render it through `QueLogo` (`src/components/que-logo.tsx`) or, where React imports are unavailable, through an explicitly audited server-side renderer. A styled text `QUE` is not a substitute for the mark.

The mark's approved hues are closed: `#0A0A0A` for light-surface ink, `#FFFFFF` for dark-surface ink, `#F43F5E` for the coral signal, and `#FB7185` for its highlight. Tenant palettes, route themes, and arbitrary component colors must not recolor the signal dots.

## Rendering rules

| Surface | Authority | Accessible-name rule |
|---|---|---|
| React product surfaces | `QueLogo` | Use `contextual` only when the nearest link or landmark owns the brand name. |
| Root control room | `QueLogo` inside the platform home link | The home link exposes `QUE platform control room home`. |
| Subscriber workspace | `QueLogo` inside the workspace home link | Desktop and mobile home links expose `QUE workspace home`. |
| Customer/account surfaces | `QueLogo` inside the account home link | The link owns the accessible name; the mark remains contextual. |
| Auth/error/help surfaces | `QueLogo` inside the home link | The link exposes `QUE home` or a context-specific equivalent. |
| Per-tenant OG SVG | Audited server renderer | The mark geometry and hues are imported from `asset-policy`; the paired text is an approved lockup, not a mark replacement. |

A brand mark is never silently decorative. `QueLogo` rejects an empty explicit title in development and requires `contextual` to be intentional when a parent owns the accessible name.

## Favicon and metadata chain

The public identity registry is closed in `asset-policy.ts`:

| Asset | Purpose |
|---|---|
| `/que-logo.svg` | Primary product mark. |
| `/favicon.svg` | Dark-mode-aware SVG favicon. |
| `/favicon-32.png` | Light 32px favicon. |
| `/favicon-32-dark.png` | Dark 32px favicon. |
| `/apple-touch-icon.png` | 180px Apple touch icon. |
| `/og-preview.jpg` | Site-level social preview. |
| `/site.webmanifest` | Installable icon metadata referencing the favicon chain. |

`src/routes/__root.tsx` is the head authority for favicon, Apple touch, manifest, and social-image links. No route should introduce a competing favicon or metadata copy.

## Server-rendered OG safety

The per-tenant OG renderer keeps the approved mark geometry as an audited exception because the server response must be a standalone SVG. It imports the approved identity hues rather than redeclaring them, uses Sora for the identity/display lockup and Manrope for supporting text, and validates tenant background colors against a strict six-digit hex format before interpolating them into SVG attributes. Invalid tenant colors fall back to safe defaults.

The OG renderer may pair the mark with `QUE` or `Powered by QUE` text because this is an approved identity lockup. That text must never be used alone in a product header, navigation rail, favicon, or authentication surface.

## Enforcement

`tests/unit/asset-policy.test.ts` statically checks:

1. The policy version and closed approved-hue set.
2. Canonical asset existence and expected favicon dimensions.
3. Manifest and root-head references.
4. Duplicate inline geometry signatures outside approved renderers.
5. Text-only wordmark substitutions outside approved lockup exceptions.
6. Empty `title=""` usage on `QueLogo`.
7. OG renderer binding to canonical hue constants and the canonical Sora/Manrope typography stack.
8. Accessible home-link ownership in root and workspace mobile identity headers.

This is intentionally a source-level gate. It prevents a visually plausible but unauthorized duplicate mark from entering through a new route or component.

## Acceptance evidence

The Phase 2.3 acceptance condition is satisfied when a user sees one QUE identity across the logo, favicon, public header, subscriber shell, authentication/error surfaces, and social preview output. The Phase 2.3 focused suite passes with **88 tests** across asset policy, SEO metadata, and typography contracts. Full-suite verification and production build remain required before commit/push.
