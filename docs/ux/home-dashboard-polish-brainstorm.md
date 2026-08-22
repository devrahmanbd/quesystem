# QUE Home and Dashboard Polish Brainstorm

**Date:** 2026-08-22
**Scope:** Public home page and authenticated workspace dashboard
**Reference principles:** [Uiverse Design](https://uiverse.io/design/), [Magic UI](https://magicui.design/), [shadcn/ui](https://ui.shadcn.com/), [daisyUI](https://daisyui.com/), and [Float UI](https://floatui.com/). Reference review notes are maintained in `docs/ux/ui-polish-reference-notes.md`.

The intention is to borrow **principles**, not branded visuals, assets, code, or claims. QUE should feel like a serious booking operating system: composed, legible, active, and intentionally responsive—not like a component-library showcase.

## Three directions

| Theme name                            | Very brief intro                                                                                                                                                                                                                       | Probability |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| **Signal Atlas: Tactical Luminosity** | A deep mineral workspace uses electric lime only for decisions and aqua only for live system context. Public pages express the same operating rhythm through confident type, evidence-led product panels, and carefully staged motion. | 0.07        |
| **Booking Ledger**                    | An editorial light-first system with ink rules, tabular intelligence, and one warm signal color. It conveys reliability through disciplined records and quiet spatial density.                                                         | 0.04        |
| **Soft Fieldwork**                    | A textured, warm interface where calendar time blocks appear as layered paper markers, reducing perceived administrative weight through tactile restraint.                                                                             | 0.03        |

## Selected direction — Signal Atlas: Tactical Luminosity

### Design movement

**Signal Atlas: Tactical Luminosity** combines command-center clarity with contemporary editorial product design. Its influences are systems-first component composition, purposeful motion, and limited material contrast—not glassy futurism or generic dark-mode neon. It makes the booking operation feel observable and under control.

### Core principles

1. **One visible decision per region.** Each surface has a clear focal action or status, with subordinate controls receding instead of competing.
2. **Contrast is operational.** Electric lime denotes a committed action, aqua denotes a live or informational state, and mineral surfaces carry structure. Accent colors never decorate indiscriminately.
3. **Density follows task urgency.** The dashboard compresses repeated operational controls, while the home page gives product narrative and proof space to breathe.
4. **Motion confirms; it does not entertain.** Hover, press, disclosure, progress, and recovery states use short transform-and-opacity transitions. Motion never delays booking work and respects reduced-motion preferences.

### Color philosophy

QUE’s mineral-night canvas establishes focus and reduces visual fatigue in a high-frequency workspace. **Electric lime** is reserved for primary commitments such as creating a workspace, confirming a booking action, or entering the product. **Aqua** describes present system state and navigational orientation. Pale mineral planes make data and copy readable without excessive white glare. This color system is shared across public and authenticated contexts, but the home page can use larger mineral-to-ink fields while the dashboard uses tighter panel layering.

### Layout paradigm

The home page becomes a **narrative signal path**: an offset hero with an operating-status product composition, followed by alternating proof bands and task-shaped product vignettes. It avoids a homogeneous center-column card wall.

The dashboard becomes a **workbench with a quiet perimeter**: identity and account controls remain in the rail and header, while the main surface is framed by a directional workline, outcome-oriented decision bands, and contextual actions that appear next to the work they affect. On small screens, the workbench collapses into stacked focus zones while the mobile dock preserves only resolved workspace navigation.

### Signature elements

1. **Signal seams:** Fine horizontal or vertical rules with a small lime or aqua segment indicate a transition, live context, or current position. They are used in hero product visualization, dashboard section headers, and focused empty/recovery states.
2. **Decision stamps:** Compact, high-contrast status labels pair a mono timestamp or count with an explicit human-readable state. They clarify urgency without turning every state into a badge.
3. **Orbit controls:** Primary actions use a narrow outer ring on focus and hover, a 0.97 active-scale response, and an accompanying directional glyph where helpful. This gives action controls a physical, intentional feel.

### Interaction philosophy

Controls should be immediate and explainable. Primary actions use a clear filled treatment; secondary actions are quiet but visibly actionable; destructive or unavailable states are explicit. Inputs preserve their labels when focused. Empty and recovery states explain what is unavailable, what has _not_ been shown, and the next safe action. Dashboard navigation remains hidden when workspace resolution is incomplete.

### Animation

Default enters should use opacity and a four-to-eight-pixel vertical transform with 160–240 ms custom easing. Button presses use `scale(0.97)` over approximately 140 ms. A short, delayed signal-seam reveal may stage major page sections, but dashboard tables, calendar work, keyboard actions, and route changes must remain instant. Every nonessential animation is disabled or reduced under `prefers-reduced-motion`.

### Typography system

Use **Sora** for display and decision labels, **Manrope** for navigation, paragraphs, and controls, and **JetBrains Mono** for compact operational metadata such as time, availability, and booking addresses. Home-page display type uses a tight, assertive rhythm with asymmetrical line breaks. Dashboard headings are compact and sentence-cased; data labels use mono only where scanning benefits from fixed character width.

### Brand essence

> **QUE is the booking workspace for service teams that want every customer commitment to move with clarity.**

The personality is **precise**, **assured**, and **attentive**.

### Brand voice

Headlines describe the operational shift, not an empty promise. Calls to action name the user’s next commitment. Microcopy is brief, observational, and clear about system state.

> “Make the next customer commitment obvious.”

> “Name your workspace. We’ll prepare the booking address.”

### Wordmark and logo

The QUE mark remains a compact orbit or queue glyph: a strong geometric loop with a decisive cut, suggesting an appointment moving from intention to commitment. It should appear at a legible size in the rail, header, and favicon—not as a tiny decorative badge.

### Signature brand color

**Signal Lime** — the decisive action color used only when QUE is asking the user to commit, continue, or confirm.

## Surface-specific commitments

| Surface   | Polish commitment                                                                                                                                                                                          | Explicitly avoided                                                                                                                                |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home page | Stronger editorial hierarchy, a product-led hero composition, signal seams, credible product UI visualization, narrative action bands, and a constrained primary CTA system.                               | Repeated equal cards, decorative gradients that impair contrast, generic startup claims, copied reference assets, and motion that delays reading. |
| Dashboard | Clear workbench hierarchy, tactile action controls, more deliberate empty/loading/recovery states, compact operational metadata, and responsive navigation that never implies unresolved workspace access. | A PHP-admin appearance, dense border grids, gratuitous glass, unreadable muted text, and unavailable workspace links.                             |

## Acceptance criteria

The polish pass is complete only when the home page and dashboard share the same action hierarchy, typography, material logic, focus behavior, and reduced-motion posture. It must preserve tenant isolation and existing first-run, unlinked, unavailable, and ready access states. Browser verification must cover the home page plus dashboard loading, recovery, and resolved-workspace behavior across mobile, tablet, desktop, and wide desktop widths.
