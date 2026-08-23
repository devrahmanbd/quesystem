# QUE visual-system redesign

## Three visual directions considered

| Theme Name | Very Brief Intro | Probability |
| --- | --- | --- |
| **Signal Meridian** | A confident editorial operating-system brand: warm light marketing pages, deep mineral workspace surfaces, cobalt movement, and signal-coral moments that make booking feel like forward momentum. | 0.08 |
| **Clinic Ledger** | A calm, document-inspired system with paper-white surfaces, clinical blue, soft graphite rules, and carefully measured operational visualizations. | 0.03 |
| **Open Orbit** | An optimistic, dimensional product world built from translucent scheduling planes, a midnight horizon, and adaptive color fields that respond to the stage of the customer journey. | 0.06 |

## Chosen direction: Signal Meridian

### Design Movement

**Signal Meridian** combines contemporary B2B editorial design with an operational product language. It takes the commercial confidence and clear information architecture of scheduling and CRM leaders as a benchmark, but makes QUE distinctive through its own idea: every booking is a signal that moves a team through a day. It is not a clone of a competitor’s page or dashboard.

### Core Principles

1. **The next action is visually inevitable.** Every page makes its primary decision easy to spot through scale, placement, contrast, and a single action color—not a blanket of bright buttons.
2. **Product proof beats decorative abstraction.** Hero and section visuals show a believable operating system: real queues, capacity, ownership, customer movement, and moments of resolution.
3. **One brand, two calibrated environments.** Marketing is a luminous, warm-white editorial canvas; the workspace is a deep mineral instrument panel. Both share type, icon geometry, rhythm, and the same underlying hue logic.
4. **Motion communicates state.** Movement reveals a process, confirms an action, or orients a user. It never becomes ambient noise, blocks reading, or substitutes for a meaningful hierarchy.

### Color Philosophy

QUE stops treating lime as a default primary. The brand is built around an **ink-to-horizon spectrum**: midnight blue creates authority and depth, warm porcelain makes marketing content feel human and high value, **Meridian Blue** makes an intended action unmistakable, and **Signal Coral** adds optimistic forward pressure to milestones, conversion moments, and selected product states. Evergreen is reserved for success; amber and red retain only semantic risk meanings.

| Role | Token | Intent |
| --- | --- | --- |
| Signature brand color | **Meridian Blue — `#356DFF`** | Clear committed action, active state, keyboard focus, and selected product movement. |
| Brand depth | Ink — `#071A33` | Product authority, headings, structured dark surfaces, and visual grounding. |
| Brand optimism | Signal Coral — `#FF6B4A` | Milestones, conversion energy, and editorial emphasis; never a danger replacement. |
| Marketing foundation | Porcelain — `#F8F5EF` | Calm, premium reading surface that avoids sterile pure-white monotony. |
| Product foundation | Mineral — `#0C2441` | Quiet workspace substrate with raised blue-black surfaces, never black-on-black. |
| Success semantic | Evergreen — `#008E6C` | Completed, confirmed, and healthy operating states only. |

### Layout Paradigm

The public site uses an **asymmetric storyboard**, not a uniform stack of centered cards. Hero copy sits on a strong editorial column while a generated product visual occupies a deeper field to the right; lower sections alternate between a large narrative margin, a product proof stage, and a slim operational index. The workspace remains a persistent application frame, but is composed as a focused instrument panel with a visible task horizon rather than dense card wallpaper.

### Signature Elements

1. A **Meridian line**: a thin blue path that travels through hero and selected product visualizations, turning bookings, capacity, and follow-up into a readable chain of momentum.
2. **Signal cards**: deliberate raised surfaces with a colored edge, compact operational timestamp, and one outcome—not generic rounded marketing cards.
3. A **Horizon field**: layered, restrained blue and coral atmospheric shapes used only in major brand moments, never repeated behind data tables, forms, or dense settings.

### Interaction Philosophy

Interactions make the system feel direct and trustworthy. Buttons compress slightly on press; cards reveal one contextual next action; navigation has a clear active state and a predictable escape route. Dashboard hover states are short and quiet. Public product stages may reveal a consecutive operating story on scroll, but information is complete without animation and does not depend on a mouse.

### Animation

Hero product states use staggered opacity and transform entrances of 35–60ms per element, an 180–240ms `cubic-bezier(0.23, 1, 0.32, 1)` arrival, and no layout-thrashing animation. The Meridian line may draw once on first view; it must not loop. Drawers, menus, and dialogs use origin-aware 180–220ms entrances. Buttons use a 120–160ms active scale response. Charts and decorative particles do not animate under `prefers-reduced-motion`; keyboard-triggered interactions are immediate.

### Typography System

**Sora** carries display headlines: broad but not theatrical, with decisive sentence-case statements and tight tracking. **Manrope** carries interface, body, and control copy for compact legibility. **IBM Plex Mono** is reserved for timestamps, compact operational labels, and product metadata. Headline hierarchy uses a 1.12 line-height and no all-caps paragraphs; utility labels may use mono uppercase with generous tracking. Inter is not used.

### Brand Essence

**QUE is the operating system that turns every booking into coordinated momentum for service teams.** Personality: **assured, clear, alive**.

### Brand Voice

Headlines are decisive and operational; CTAs name the actual next step; microcopy tells people what will happen, not what they should feel. Generic filler such as “Welcome to our website” and “Get started today” is excluded.

> “Every booking should move the day forward.”

> “See the next decision, not another empty calendar.”

### Wordmark & Logo

The mark is a **forward-folded Q**: three ascending route strokes join into a compact circular turn, suggesting a queued signal becoming a completed loop. It is an icon-first graphic with no generated typography; the QUE wordmark is typeset separately in the display family. The mark is rendered in Meridian Blue on porcelain and porcelain on ink, at a visible size in the public header and workspace chrome.

### Reference Translation

Calendly’s product-led sequence informs the choice to explain a booking lifecycle as a visual story. Cal.com’s direct customization proof informs honest product surfaces over generic abstractions. HubSpot Canvas’s principles of clarity, humanity, integration, and collaboration inform the system-level behavior. QUE will use these as product-design lessons, not visual templates. [Calendly](https://calendly.com/) · [Cal.com](https://cal.com/) · [HubSpot Canvas](https://canvas.hubspot.com/)

## Implementation guardrails

- Every public and workspace surface must identify its explicit background, foreground, muted, border, and interactive-state tokens; no page may inherit a light utility token into a dark surface or vice versa.
- Product visuals are original generated assets or truthful UI demonstrations. Do not use competitor screenshots, placeholder stock photos, or generated page screenshots as a substitute for hero and feature imagery.
- Icons use one outlined geometric family with normalized 1.8–2px stroke weight, 20px default product size, 24px feature size, visible labels where an icon alone would be ambiguous, and a single animated variant only for meaningful status feedback.
- High-frequency dashboard controls remain under 200ms, all keyboard and touch targets are at least 44px, contrast meets WCAG AA, and all decorative motion has a reduced-motion alternative.

## Dashboard operating-system blueprint

### Product stance

The workspace is **not** a dark marketing page and not a generic admin template. It is a calm, decision-first operating surface where the person responsible for a day can immediately see what needs attention, what is moving, and where capacity requires a choice. The visual language is denser than marketing, but never visually noisy.

### Information hierarchy

1. **Task horizon**: a compact topbar carries current workspace context, date scope, search, and one context-aware primary action.
2. **Decision deck**: the overview opens with the most consequential next action and a small number of status signals, instead of a wall of equal KPI cards.
3. **Operational field**: booking tables, schedules, lists, and forms share one high-legibility data density and status vocabulary.
4. **System layer**: settings, integrations, billing, and team management sit behind persistent grouped navigation and use explanatory state cards, not product promotional patterns.

### Dashboard color model

| Dashboard role | Token | Use |
| --- | --- | --- |
| Canvas | Mineral deep — `#0A1B30` | Page field and side navigation. |
| Raised operational surface | Navy slate — `#102B49` | Decision cards, table wells, and contained panels. |
| Quiet surface | Blue charcoal — `#0D233D` | Secondary sections and overlays. |
| Primary action / focus | Meridian Blue — `#356DFF` | One intended action, selected navigation, keyboard focus, and active tabs. |
| Attention / momentum | Signal Coral — `#FF6B4A` | Escalations, follow-ups, deadlines, and progress moments—not generic buttons. |
| Healthy state | Evergreen — `#00A77B` | Confirmed bookings and healthy workspace signals. |
| Operational ink | Porcelain — `#F4F7FB` | Readable primary type on mineral surfaces. |
| Supporting type | Sky gray — `#A9BCD3` | Metadata, timestamps, and low-priority labels. |

### Icon and motion rules

The dashboard uses normalized outlined icons with a 1.9px stroke, a 20px default size, and a meaningful label unless the control has an accessible name. Active navigation uses blue as a field and icon signal, while status icons retain semantic colors. No unrelated 3D, gradient, or animated icon pack may appear beside these controls. Load and state transitions use a 160–220ms opacity/transform curve; schedule changes, errors, and confirmation retain clear non-animated states under reduced motion.

### Original dashboard asset policy

Original visual assets can appear in onboarding, informed empty states, and a primary overview horizon when they clarify the next operational step. They must never decorate dense tables, hide controls, or compete with real booking data. Dashboard product imagery remains illustrative and abstract—no synthetic screenshots masquerading as live data.
