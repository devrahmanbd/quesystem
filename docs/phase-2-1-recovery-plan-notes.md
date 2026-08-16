# Phase 2.1 recovery-plan notes

## Source

- `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`
- Pages reviewed so far: 1–5.

## Global constraints that still govern Phase 2.1

The plan frames QUE as a self-hosted, high-velocity operating system for service teams, not a generic booking website. The product must preserve three-shell authority isolation (`/root`, `/dashboard`, `/account`), backend truth, closed-source discipline, self-hostable deployment, accessible performance, and honest product proof. Visual work must not create cloud-only dependencies or represent fixtures as live data.

## Product direction already established by §§1.1–1.3

The chosen direction is **Prism Control**: QUE should feel like velocity with control, centered on a persistent operational thread called the **Workline** that answers three questions at a glance: what is happening now, what is next, and what is at risk. The dashboard is a **decision surface** rather than a card mosaic. Color and attention must stay scarce, stable, and evidence-led. The brand emotion map binds moments to intended feelings and interface expressions.

## Exact Phase 2.1 scope extracted from the PDF

Section heading on page 5:

> **2. Brand Contract: Fix the Foundation Before More Routes**
>
> **2.1 Lock one visual system**
>
> Create a short, versioned **QUE Brand Source of Truth** before a new visual phase begins. It is the binding contract for public product pages and subscriber workspace surfaces. `/root` remains visually separate but uses the canonical asset policy.

The table on page 5 defines the locked visual system:

| Layer | Decision | Rule |
|---|---|---|
| Base | `#07111F` deep mineral ink, `#F7F9FC` quiet working canvas, `#FFFFFF` content panel | Never mix warm editorial paper, generic slate, and workspace mineral neutrals on the same product surface. |
| Primary action | `#2F6BFF` electric signal blue | Only primary commit, creation, navigation selection, and visible keyboard focus use it. |
| Brand energy | `#7C4DFF` restrained violet | Aurora halo and selected-state emphasis only; never a second CTA system. |
| Human attention | `#FF4F78` coral | Matches the canonical logo dots; denotes required human review, follow-up, or attention. |
| Live state | `#00BFC6` aqua | Sync, available capacity, and live Workline signal; never a primary button. |
| Time risk | `#F5A524` amber | Due soon, scheduling risk, and capacity conflict. |
| Completion | `#16A36A` green | Confirmation and successful completion only. It is not the brand color. |
| Destructive/failure | `#E5484D` red | Errors, irreversible actions, and failure only. |

## Immediate implementation implications for the codebase

Phase 2.1 should produce a short, versioned brand source of truth that is authoritative across public and subscriber surfaces, while preserving `/root` visual separation. The likely code shape is a new or extended contract module plus CSS token enforcement and tests that prevent hue drift, role confusion, or multiple competing CTA systems.

## Acceptance criteria inferred directly from the PDF text

1. One canonical visual system is explicitly versioned.
2. Public product pages and subscriber workspace surfaces bind to the same source of truth.
3. `/root` may stay visually distinct, but asset policy must remain canonical.
4. Each semantic hue has a single meaning and bounded usage.
5. Mixed legacy palettes (warm editorial paper, generic slate, workspace mineral neutrals on one surface) are rejected.
6. Primary action and brand-energy channels cannot become competing CTA systems.

## Next document pages to inspect

Pages 6–12 likely contain downstream implementation checklists and later route/application phases that may add specific acceptance criteria or evidence requirements relevant to §2.1.

## Additional Phase 2.1 checklist details from pages 6–10

Page 6 continues the **2.1 Lock one visual system** checklist with concrete implementation requirements:

- Replace competing global/editorial/landing/workspace tokens with semantic aliases and a clearly scoped inheritance model.
- Make token names describe meaning (`--que-action`, `--que-attention`, `--que-live`) rather than a specific hue.
- Audit light, dark, high-contrast, low-transparency, and disabled states before a token is approved.
- Use `color-mix` and material effects only where browser support and opaque fallbacks have been verified.
- Reserve the aurora for shell atmosphere, onboarding moments, and selected high-level focus areas; never use gradient texture inside tables, forms, destructive dialogs, or every panel.

## Nearby downstream phases that define boundaries for Phase 2.1

Page 6 also begins §2.2–§2.4. They are **not** Phase 2.1 itself, but they clarify sequencing and boundaries:

- §2.2 Typography and data rhythm standardizes Sora / Manrope / JetBrains Mono and tabular numerals.
- §2.3 Logo, favicon, and wordmark repair governs canonical logo assets and automated checks against improvised logos.
- §2.4 Icon-system cleanup targets Hugeicons React SVG as the one product icon family.

The page 7 acceptance statement for **Phase 2** says a user should see one QUE identity across the logo, favicon, public header, subscriber shell, typography, action color, and icon language. That means §2.1 is foundational and must not conflict with later typography/logo/icon phases.

## Later pages relevant to future phases, but not part of §2.1

Pages 8–10 describe §3 public-site recovery and §4 shell rebuild. They reinforce the product-proof, performance, and shell constraints but are not the build target for Phase 2.1.

## Refined acceptance criteria for Phase 2.1

From pages 5–6, Phase 2.1 should deliver all of the following:

1. A short, versioned **QUE Brand Source of Truth** exists in code.
2. Public and subscriber surfaces share the same semantic token language and inheritance rules.
3. Token names express **meaning**, not literal hues.
4. The canonical eight layers are locked: base, primary action, brand energy, human attention, live state, time risk, completion, destructive/failure.
5. Legacy competing token families are reconciled behind semantic aliases rather than allowed to coexist ad hoc.
6. Light, dark, forced/high-contrast, reduced-transparency/opaque fallback, and disabled-state behavior are all audited by contract tests.
7. Aurora usage is bounded to atmosphere/onboarding/high-level focus and explicitly banned from dense operational surfaces such as tables, forms, destructive dialogs, and generic panels.
8. Material/color-mix usage must prove opaque fallback behavior instead of assuming browser support.

## Likely code touchpoints implied by the notes

- Extend or reconcile `src/lib/brand.ts`, `src/lib/prism-control.ts`, `src/lib/evidence-attention.ts`, and aurora-related audits.
- Add or tighten `src/styles.css` token scopes for semantic aliases and fallback behavior.
- Add focused unit tests proving inheritance, meaning-first token names, state audits, and aurora restrictions.
- Document the Brand Source of Truth as a short, versioned contract for future phases.
