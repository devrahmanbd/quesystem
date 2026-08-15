# QUE Operational OS — Corrected Dashboard Direction

**Status:** Design direction for approval before the next implementation phase.
**Product:** A high-velocity operating system for subscription-based service teams managing bookings, people, capacity, and customer follow-up.
**Audience:** Business owners and staff who need to make time-sensitive decisions quickly, often between appointments.

> **Design read:** QUE is a tech-startup operating system for teams whose business moves in time slots. It should feel alive, decisive, and highly legible — not like a traditional back-office booking application, and not like a generic dark “AI” dashboard.

## The Correct Use of Neuroscience and Color Theory

The redesign will **not** claim that a color can manufacture trust, productivity, or emotion. Those claims are simplistic and unreliable. The defensible design goal is to reduce visual-search cost, make urgent work salient, preserve context, and create positive but non-manipulative feedback.

Research on interface visual search finds that color, typography, layout, and grouping influence where attention goes; consistent color coding and spatial grouping can improve visual search performance and reduce interference.[1][2] Apple’s guidance makes the same operational point in practice: use material layers to distinguish controls and navigation from content, and use effects sparingly so hierarchy stays clear.[3]

| Principle | QUE implementation | What it avoids |
|---|---|---|
| **One color, one operational meaning** | Blue commits or navigates; coral requires human attention; aqua indicates a live or synchronized signal; yellow indicates a time-sensitive risk; red indicates destructive or failed action; green is limited to confirmed completion. | “Everything is green because success” and rainbow decoration. |
| **Salience is scarce** | Only the current task, deadline risk, or selected control gets saturated color. | Every panel competing for attention. |
| **Grouping lowers search cost** | The work rail, live workline, day queue, and action stack retain stable location and color rules. | A card mosaic that forces users to re-scan each route. |
| **Motion explains change** | Motion communicates route entry, status changes, queue movement, or task completion. | Decorative perpetual movement and dopamine-bait effects. |
| **Joy is feedback, not noise** | Acknowledge meaningful completion with a brief colored pulse, tactile press response, and a clear next state. | Confetti, fake urgency, or game-like manipulation in serious business decisions. |

## Design Thesis: **Velocity with Control**

QUE should feel like a fast, contemporary product that understands the rhythm of a service business. The signature interaction is the **Workline**: a persistent time-aware thread that tells a person what is happening now, what comes next, and what needs intervention. It replaces generic KPI-card clutter with a clear operational narrative.

The emotional balance is deliberate:

- **Playful:** color reveals state, action pills have tactile response, time and progress visibly move, and subtle aurora light reacts to the current operational mode.
- **Serious:** actions are explicit, data is quiet and stable, destructive changes stay sober, and there is always exactly one primary next action.
- **High trust:** no fake revenue claims, no invented performance scores, no ambiguous status colors, and no animation that hides a system transition.

## Visual System: Prism Control

The current green-forward and generic blue/aqua treatments should be replaced by a branded operational palette with a deep mineral anchor and energetic state cues. It is not a copy of Apple or Facebook; it borrows the transferable ideas of semantic color, high information hierarchy, and material separation.

| Token | Hex | Role | Usage rule |
|---|---:|---|---|
| `--que-ink` | `#07111F` | Deep mineral anchor | Navigation, dark focus surfaces, high-emphasis type. |
| `--que-surface` | `#F7F9FC` | Quiet working canvas | Primary content background. |
| `--que-panel` | `#FFFFFF` | Content surface | Tables, details, non-active panels. |
| `--que-signal` | `#2F6BFF` | Commit / navigate / create | The single primary action color. |
| `--que-violet` | `#7C4DFF` | Brand energy | A restrained halo, selected-state accent, and onboarding emphasis; never a second primary CTA. |
| `--que-coral` | `#FF4F78` | Needs a human decision | Pending approvals, customer attention, unresolved follow-up. |
| `--que-aqua` | `#00BFC6` | Live system signal | Sync, available capacity, live workline state. |
| `--que-amber` | `#F5A524` | Time-sensitive risk | Soon, due today, capacity risk. |
| `--que-success` | `#16A36A` | Completed / confirmed only | Never the brand or default navigation color. |
| `--que-danger` | `#E5484D` | Destructive / failed | Delete, unavailable, irreversible failure only. |

The coral dots in the canonical QUE mark become the brand’s human-attention signal. The blue/violet/aqua layer becomes the operational energy. This gives the logo, public landing, and dashboard a shared visual grammar without turning the product into a traditional green scheduling app.

## Typography, Iconography, and Material

| System area | Decision | Rationale |
|---|---|---|
| Display type | **Sora** | Technical, compact, confident; used for page titles, next-action labels, and key time moments. |
| Body type | **Manrope** | Readable under dense operational use. |
| Data type | **JetBrains Mono** | Times, counts, status timestamps, and system facts. |
| Icons | **Hugeicons React SVG** as the target library, with one 1.8–2.0 stroke rule | The product should move away from icon fonts and mixed icon families. Hugeicons is an SVG system, matching the user’s request for serious open-source icons. |
| Materials | Mineral panel surfaces; translucent rail/top-bar only where it separates navigation from content | Use depth to orient people, not as “glass everywhere.” |
| Shape | Crisp 12px controls, 18px panels, full-pill only for short statuses and filters | Playful enough to feel contemporary, disciplined enough to remain operational. |

## Dashboard Information Architecture

### 1. The Workline — the product signature

Every subscriber route retains a compact, stable Workline below the shell header. It answers three questions in one scan:

1. **Now:** current appointment, active task, or an explicit “clear” state.
2. **Next:** next time-bound event, with time left.
3. **At risk:** pending confirmation, overdue customer follow-up, availability conflict, or no urgent work.

The Workline uses the semantic state colors above, but never color alone: time, label, icon, and status text remain present.

### 2. Owner home — decision board, not a KPI gallery

The owner home should have a single large **Decision Deck**, not three equal metric cards. The deck leads with the work requiring judgment: booking confirmations, capacity holes, unanswered customer messages, or payout exceptions. The next appointment timeline is always visible; business metrics become a secondary “momentum” strip.

**Above the fold order:**

1. Current Workline.
2. One dominant decision/action cluster.
3. Chronological near-term timeline.
4. Momentum signals with source-backed numbers.
5. Compact shortcuts only after operational work.

### 3. Staff home — personal flow, not management residue

The staff home emphasizes shift readiness, the next client, needed preparation, and a clear handoff. It should never present owner-only financial or business controls as visual dead weight.

### 4. Inbox — signal triage, not a form table

Inbox becomes a flow of conversations. New and waiting-for-response states use coral/amber sparingly. A resolved conversation becomes quiet rather than celebratory. The original customer message remains the visual anchor; follow-up notes are supporting context.

## Interaction and Motion Contract

| Interaction | Timing | Meaning |
|---|---:|---|
| Press/tap response | 80–100ms | Confirms physical contact. |
| Button and chip state | 140–160ms | Indicates selection or availability. |
| Route/panel transition | 180–220ms | Preserves spatial continuity. |
| Queue reorder or status settlement | 240–320ms | Shows that a task moved to a new state. |
| First-load Workline reveal | 300–420ms, once | Establishes operational orientation. |

All movement uses transform and opacity, not layout-heavy properties. `prefers-reduced-motion` removes nonessential movement while preserving instant state clarity. No route gets constant animation; a dashboard needs calm between moments of change.

## Explicit Rejections

- No green-as-brand palette.
- No generic equal-sized KPI cards at the top of every route.
- No faux terminal, crypto, or “AI purple mesh” aesthetic.
- No icon fonts, hand-drawn SVG icons, or mixed Lucide/MingCute families.
- No fake time-saving, booking, revenue, review, or customer statistics.
- No screenshot represented as the real application unless rendered from an authenticated, data-backed product state.
- No large glass panels inside every content region.
- No motion added merely because a motion library exists.

## Rebuild Sequence

| Phase | Deliverable | Acceptance test |
|---|---|---|
| **R0 — Brand contract** | Replace competing tokens, font declarations, and icon-family policy with the Prism Control system. | Public landing and workspace both resolve the same semantic colors and type roles. |
| **R1 — Shell and Workline** | Rebuild TeamShell, mobile navigation, context switcher, and the Workline around the signature operational thread. | A user can identify now, next, and at-risk work in under one glance. |
| **R2 — Owner and staff homes** | Replace KPI-card layout with owner Decision Deck and staff Flow view. | Owner and staff see different useful priorities using real authorized data. |
| **R3 — Execution routes** | Rebuild bookings, inbox, services, staff, and availability with consistent triage, density, motion, and state semantics. | Every route has one clear primary task; no color conflicts. |
| **R4 — Verification** | Authenticated visual QA using a non-production Supabase tenant; mobile, keyboard, high-contrast, reduced-motion, and performance validation. | Real screenshots, no fixture claims, and no regressions in data/authorization behavior. |

## References

[1] [Zhu, T. & Yang, Y. (2023). *Research on mobile learning platform interface design based on college students’ visual attention characteristics*. PLOS ONE.](https://doi.org/10.1371/journal.pone.0283778)

[2] [Zhang, M. et al. (2022). *The effect of color coding and layout coding on users’ visual search on mobile map navigation icons*. Frontiers in Psychology.](https://doi.org/10.3389/fpsyg.2022.1040533)

[3] [Apple. *Human Interface Guidelines: Materials*.](https://developer.apple.com/design/human-interface-guidelines/materials)
