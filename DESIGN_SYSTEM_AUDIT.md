# QUE Design-System Audit

**Date:** 2026-08-14
**Scope:** Live public landing route, canonical logo and favicon, scoped subscriber workspace tokens, icon implementation, motion implementation, and available design tooling.

> **Verdict:** The current product is not yet a coherent 2026 QUE design system. The public landing, global application shell, and subscriber workspace each contain individually reasonable decisions, but they resolve to three competing identities. The previous dashboard screenshot was an older representative concept rather than a live authenticated product capture; it must not be used as evidence of the current implementation.

## Honest Skill Status

The answer to “did you use all of the design skills?” is **no—not consistently during the earlier implementation phases**. The following relevant installed skills have now been read and applied to this audit: `frontend-design`, `ui-ux-pro-max`, `design-taste-frontend`, `motion-framer`, `gsap-react`, `gsap-performance`, `vercel-react-best-practices`, and `imagegen`.

| Resource | Current state | Audit consequence |
|---|---|---|
| `frontend-design` | Reviewed | The visual work needs a product-specific design thesis rather than a generic editorial/SaaS blend. |
| `ui-ux-pro-max` | Reviewed and queried | Accessibility, responsive behavior, loading, and one consistent icon/palette system require a formal quality gate. |
| `design-taste-frontend` | Reviewed | The landing uses prohibited default patterns for this brief: serif-heavy defaulting, repeated eyebrows, card-grid repetition, and fake-precise marketing claims. |
| `motion-framer`, `gsap-react`, `gsap-performance` | Reviewed | Motion should be purposeful, transform/opacity-based, scoped, cleaned up, and disabled for reduced-motion—not a global 700ms reveal applied by direct DOM mutation. |
| `vercel-react-best-practices` | Reviewed | Fonts, analytics, and optional visual behavior should be loaded with a clearer bundle and hydration budget. |
| `imagegen` | Reviewed | A dashboard screenshot must be either a genuine product capture or clearly named a visual mockup. A hardcoded local preview must never be represented as the product. |
| 21st MCP | Present but disabled | It was not available for use. |
| shadcn/ui MCP | Present but disabled | It was not available for use. |

## What the Live Landing Actually Shows

A live local render of `src/routes/index.tsx` confirms a white, serif-led marketing page: an oversized Instrument Serif hero, nearly-black slate CTA, repeated uppercase labels, white/silver card grids, and a generic booking-conversion copy pattern. It does **not** show the requested restrained aurora or a coherent modern-tech-startup system.

| Area | Evidence | Assessment |
|---|---|---|
| Visual thesis | `src/routes/index.tsx` explicitly sets `Instrument Serif` for headline treatment and uses a white/slate page shell. | It reads as editorial service-business marketing, not QUE’s requested modern operational technology product. |
| Typography | The global head loads Hanken Grotesk, Inter, Space Grotesk, DM Sans, Sora, Manrope, Instrument Serif, and JetBrains Mono. The live landing root explicitly uses Inter; headings then override to Instrument Serif. | Excessive font directions create inconsistent voice and an avoidable loading cost. |
| Landing tokens | `.que-landing` defines Sora, Manrope, and blue SaaS tokens, yet the active landing root does not apply the `que-landing` class and instead declares direct Inter/slate classes. | The documented landing system is not the rendered system. |
| Conversion copy | Hero defaults include `2,400+ owners`, `38,000 clients`, `$1,800`, `6 hrs`, and `7 min` claims in source. | These must be backed by verified product data or removed; unverified precise figures make the experience feel fabricated. |
| Layout rhythm | The landing repeats eyebrows, card grids, urgency bands, and CTAs across a long marketing sequence. | The content architecture feels templated and dilutes the hero rather than creating a recognisable QUE moment. |
| Motion | `Reveal` applies direct DOM opacity/transform styles with the same 700ms transition to all revealed content. | It lacks an explicit reduced-motion branch and lacks role-specific motion choreography. |

## Logo and Favicon Audit

The **canonical mark itself is sound**. `public/que-logo.svg` and `public/favicon.svg` use the same angled three-stripe geometry and coral-pink signal dots. The favicon provides a sensible dark-mode tile inversion and is correctly wired into the root document head alongside PNG and Apple touch alternatives.

The problem is not the mark; it is the surrounding system. The mark’s charcoal, white, and coral-pink visual language is barely reflected in the live landing’s Inter/slate/Instrument Serif language and is unrelated to the workspace’s electric-blue/aqua system. The product currently makes one identity appear to belong to three brands.

## Icon-System Audit

Marketing routes import a MingCute wrapper from `src/components/icons.tsx`, while the dashboard and many shared components import `lucide-react` directly. The current codebase contains **6 MingCute-adapter imports** and **34 direct Lucide imports**.

> The corrective rule is one product icon family. Because MingCute is already packaged and used in marketing, it is the lowest-risk open-source candidate to standardize across public and subscriber surfaces. The dashboard should not continue with a separate Lucide visual language.

## Workspace Comparison

The subscriber workspace is stronger structurally than the landing: its scoped `que-workspace` tokens use mineral surfaces, electric blue (`#155EEF`), restrained blue/aqua aurora, Sora display, Manrope body, JetBrains Mono data, bounded radius, and explicit operational state colors. Those choices are closer to the requested product direction.

However, it still does not belong to the same explicit brand system as the public landing or canonical mark. The work should not add more page-level styling until that contradiction is resolved.

## Corrective Direction

The recommended direction is **Precise Operational Minimalism**: a single product identity built from QUE’s striped signal mark, mineral ink surfaces, electric blue for primary action, coral-pink only as a brand-signal detail, and aqua only for live operational status. The landing should introduce this system at a lower density; the dashboard should express the same system at a higher density.

| System decision | Required correction |
|---|---|
| Typography | Standardize public and subscriber product surfaces on Sora (display), Manrope (body), and JetBrains Mono (data). Keep editorial fonts only for a deliberately separate tenant-publishing product if that product actually needs them. |
| Color | Use one mineral base. Make electric blue the only primary action color. Reserve coral-pink for the canonical QUE signal dots and limited emphasis. Do not mix slate CTA, indigo marketing, coral editorial, and electric-blue workspace systems. |
| Logo/favicons | Retain the existing canonical SVG and favicon; do not redraw them. Place the mark on surfaces that preserve its black/white contrast and let its coral dots act as the signature. |
| Icons | Standardize dashboard and public product UI on MingCute, with one stroke/weight rule and accessible text labels or aria labels. |
| Landing | Replace the white editorial-serf conversion page with a product-first composition: decisive operational thesis, real product/capability visuals, one authenticated data-safe product moment, evidence only where source-backed, and no repeated urgency bands. |
| Motion | Use one orchestrated landing entrance and meaningful product-state transitions. Respect `prefers-reduced-motion`; use transform and opacity only. Do not add GSAP merely because it exists. |
| Screenshots | Share only real authenticated captures once Supabase has a non-production user, tenant membership, and seed data. Otherwise label a generated or fixture image as a visual mockup. |

## Required Next Step

Before another visual dashboard phase, create a short **QUE Brand Source of Truth** that locks these tokens, type roles, icon family, motion intent, copy guardrails, and data-claim policy. Then rebuild the public landing and dashboard against that document instead of adding more isolated page styling.
