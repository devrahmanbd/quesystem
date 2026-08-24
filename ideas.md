# QUE visual-system redesign

## Three visual directions considered

| Theme Name          | Very Brief Intro                                                                                                                                                                                   | Probability |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------: |
| **Signal Meridian** | A confident editorial operating-system brand: warm light marketing pages, deep mineral workspace surfaces, cobalt movement, and signal-coral moments that make booking feel like forward momentum. |        0.08 |
| **Clinic Ledger**   | A calm, document-inspired system with paper-white surfaces, clinical blue, soft graphite rules, and carefully measured operational visualizations.                                                 |        0.03 |
| **Open Orbit**      | An optimistic, dimensional product world built from translucent scheduling planes, a midnight horizon, and adaptive color fields that respond to the stage of the customer journey.                |        0.06 |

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

| Role                  | Token                         | Intent                                                                               |
| --------------------- | ----------------------------- | ------------------------------------------------------------------------------------ |
| Signature brand color | **Meridian Blue — `#356DFF`** | Clear committed action, active state, keyboard focus, and selected product movement. |
| Brand depth           | Ink — `#071A33`               | Product authority, headings, structured dark surfaces, and visual grounding.         |
| Brand optimism        | Signal Coral — `#FF6B4A`      | Milestones, conversion energy, and editorial emphasis; never a danger replacement.   |
| Marketing foundation  | Porcelain — `#F8F5EF`         | Calm, premium reading surface that avoids sterile pure-white monotony.               |
| Product foundation    | Mineral — `#0C2441`           | Quiet workspace substrate with raised blue-black surfaces, never black-on-black.     |
| Success semantic      | Evergreen — `#008E6C`         | Completed, confirmed, and healthy operating states only.                             |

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

## Dashboard visual-system correction

The original workspace treatment was directionally incompatible with the public light-mineral system and with the need for a calm, high-trust operational product. The **deep mineral workspace guidance above is retired for the authenticated dashboard**. Public brand principles, type, route behavior, and accessible icon rules remain valid; the dashboard instead adopts the light Cloud Ledger system below.

### Three dashboard directions considered

| Theme Name         | Very Brief Intro                                                                                                                                                                       | Probability |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------: |
| **Cloud Ledger**   | A pale mineral workspace with porcelain task surfaces, dark mineral typography, and ink-teal decisions. It feels calm, accountable, and premium throughout a long operational day.     |        0.07 |
| **Studio Current** | A warmer editorial workspace with frequent coral moments and soft sky planes. It makes customer-service work feel personable but risks overusing expressive color in dense operations. |        0.04 |
| **Field Notes**    | A paper-led environment with graphic black rules and sparse citrus annotations. It is memorable, but its sharpness is less aligned with QUE’s service-operations positioning.          |        0.09 |

## Chosen dashboard direction: Cloud Ledger

### Design Movement

**Cloud Ledger** combines Swiss-influenced editorial information design with the composure of modern operational software. It takes the task-first thinking of scheduling products and the role-specific organization of reporting workspaces as product lessons, not visual templates. Calendly’s connected meeting lifecycle, Cal.com’s direct availability controls, and HubSpot’s role-aware dashboards support that task-first emphasis. [Calendly](https://calendly.com/) · [Cal.com](https://cal.com/) · [HubSpot](https://www.hubspot.com/products/reporting-dashboards)

### Core Principles

1. **Work outranks decoration.** The next booking, current state, and action must be visible before a visual effect.
2. **Material and space create hierarchy.** Mineral, porcelain, and paper surfaces separate levels; borders and shadows support rather than dictate hierarchy.
3. **Color carries semantic weight.** Ink-teal means action or selection, sky means information, coral means attention, and outcome colors retain their conventional operational roles.
4. **One quiet icon language.** The existing approved outline family is normalized through distinct route metaphors, not by adding multiple libraries, emoji, or decorative icon effects.

### Color Philosophy

The dashboard begins with a **light mineral foundation** to make booking operations comfortable for long sessions. Porcelain task surfaces give one clear place to read and act. Dark mineral typography protects reading contrast. **Ledger Teal** is a measured owned action color—more distinctive than generic SaaS blue but calmer than lime. Sky-blue supports information context. Coral appears only where a booking or decision needs a human response.

| Dashboard role            | Token                  | Use                                                              |
| ------------------------- | ---------------------- | ---------------------------------------------------------------- |
| Canvas                    | Mineral `#F4F2EC`      | Calm, low-glare page field.                                      |
| Primary surface           | Porcelain `#FFFDF8`    | Navigation, task cards, tables, and menus.                       |
| Raised supporting surface | Drift `#EDF4F5`        | Grouped supporting actions and information panels.               |
| Primary text              | Dark mineral `#263D4B` | Titles, controls, table content, and durable labels.             |
| Supporting text           | Slate `#59717D`        | Metadata and explanatory copy.                                   |
| Action / selection        | Ledger Teal `#215F80`  | Primary actions, current route, focus treatment, and tabs.       |
| Information               | Sky `#74B7D5`          | Neutral schedule and system context.                             |
| Attention                 | Coral `#C9675C`        | Pending decisions and time-sensitive review—not default buttons. |
| Success                   | Evergreen `#178460`    | Confirmed and completed states.                                  |

### Layout Paradigm

The workspace is a **ledger with a fixed instrument rail**. The rail is a quiet, porcelain index of destinations, not a branded billboard. The top bar holds only page context, workspace health, and account access. The content column begins with the day’s decision, then moves vertically through action queue, schedule, and supporting information. On mobile, the rail remains a full sheet and the daily routes retain an intentional dock; dense panels lose ornamental framing and gain edge breathing room.

### Signature Elements

1. **Ledger rail:** porcelain navigation with a hairline mineral divider, grouped by work intent and anchored by a compact embossed QUE mark.
2. **Decision seam:** a short ink-teal rule or a tinted left edge beside the one active decision; it replaces broad cyan lines and glow fields.
3. **Schedule paper:** large operational planes use a flat porcelain field, measured ruled spacing, and light data separators rather than card wallpaper.

### Interaction Philosophy

Interactions confirm a result rather than perform for attention. Links gain a quiet surface tint and icon emphasis. Primary actions gain a solid teal fill, visible focus, and a brief press response. Selected navigation uses a pale sky wash plus an ink-teal label and mark, never a glowing blue outline alone. Warning, destructive, and pending states always include a text label in addition to color.

### Animation

Use transform, opacity, and color only. Route and panel entrances may settle upward 6–10 px over 180–220 ms with a 35–60 ms item cascade. Buttons use a 120–160 ms press scale of `0.98`; hover and active state shifts are 160–200 ms. Sheets and account menus enter from their invocation edge. There are no looping auroras, scanning lines, particles, animated counters, or layout-size animations. All nonessential animation is gated by `prefers-reduced-motion: no-preference`; focus and keyboard activation stay immediate.

### Typography System

**Sora** remains for page titles and important numerals; **Manrope** carries labels, tables, controls, and body text; **IBM Plex Mono** appears only in timestamps, booking identifiers, and compact metadata. Hierarchy relies on sentence-case labels, weight, and spacing. Tracked small caps are reserved for compact group labels. Mono text is never a decorative default.

### Brand Essence

**QUE is the booking workspace that turns a service team’s live calendar into clear, confident decisions.** Its dashboard personality is **composed, capable, and humane**.

### Brand Voice

Headlines name the decision; CTAs state the operational move; microcopy explains present state and practical consequence without filler.

> “Three bookings need a decision before noon.”

> “Confirm the time, then the customer receives the update.”

### Wordmark & Logo

The existing forward-folded Q remains the core mark. In the workspace it becomes a compact embossed tile—dark mineral on porcelain in the rail and mobile trigger—rather than a glowing application badge. The workspace name appears only where it resolves context.

### Signature Brand Color

**Ledger Teal — `#215F80`** is the dashboard’s ownable action color. It appears at decisive moments, never as a page-wide atmospheric field.

### Implementation guardrails

- Dashboard visuals must not change routes, permissions, booking data, query behavior, forms, or account/session handling.
- Every modified dashboard component and style block begins with a short Cloud Ledger design reminder.
- Existing inline Hugeicons remain the only product icon family. Route metaphors must be distinct: dashboard, calendar, bookings, inbox, meetings, services, team, locations, profile, leads, forms, newsletter, billing, and integrations cannot reuse an icon unless the semantic meaning is genuinely identical.
- All interactive text and selected states must maintain WCAG AA contrast; keyboard focus is always visible; touch targets remain at least 44 px; reduced-motion fallbacks remain functional.
- Original imagery may appear only in onboarding or intentional empty states. Dense operational views use data, icons, and material hierarchy—not marketing images, video, or decorative animation.

## Dashboard composition supersession: Ledger Atlas

The accessible **Cloud Ledger** colors remain valid, but its card-first composition is superseded by **Ledger Atlas**. This direction brings a more recognizable, editorial operating rhythm to the dashboard: a narrow navigation index, an active work canvas, a clear “now” signal, and supporting evidence arranged as an operational map rather than a collection of equal boxes.

### Design Movement

**Ledger Atlas** combines editorial financial-product clarity with a collaborative work-canvas sensibility. It does not copy Ramp or Miro. Instead, it borrows two relevant product lessons: make the immediate business outcome readable without training, and place working context visibly around the decision.[Ramp](https://ramp.com/) · [Miro](https://miro.com/)

### Core Principles

1. **A decision gets the first viewport.** The first content field is a composed briefing with one highest-value action, not a generic page title followed by card wallpaper.
2. **Planes, not boxes.** Supporting information varies between anchored paper, thin ruled data, and unframed mineral context so a user can feel where work begins and ends.
3. **The schedule is spatial.** Time, capacity, ownership, and state form a compact visual atlas with lines, intervals, and relational markers rather than decorative dashboards.
4. **Color is a signal, not an atmosphere.** Teal identifies intended movement; coral calls for attention; sky provides proximity and context. Porcelain and mineral remain the long-session field.

### Color Philosophy

The palette retains its light mineral foundation but becomes more editorial: **Raven Ink `#263D4B`** and porcelain carry reading; **Ledger Teal `#215F80`** is a firm decision stroke; **Sky Paper `#E8F4F5`** gives contextual grouping; **Attention Coral `#A54D45`** is a compact review marker; and a muted brass/amber is reserved for scheduled review. Gradients are restricted to subtle paper depth in the rail or an atlas field, never sprayed across cards and buttons.

### Layout Paradigm

The desktop dashboard becomes a **three-field work ledger**. A slim left index holds destinations; a central editorial canvas holds the daily decision and schedule paper; a narrow right-side evidence field holds live capacity, ownership, or a short work queue. At smaller widths, the evidence field moves below the decision surface, while mobile retains a single strong daily action above a scannable atlas and dock.

### Signature Elements

1. **Atlas line:** a thin teal route running through a small time/capacity visualization, ending in an explicit next-action marker.
2. **Decision flag:** a compact coral or teal tab that labels why a work item is in focus; it is information-bearing, never decorative.
3. **Ruled paper:** a low-contrast horizontal rhythm in agenda and table planes that makes schedules feel composed rather than card-stacked.

### Interaction Philosophy

The dashboard feels responsive through short surfaces shifts rather than chrome. Hovering a work item exposes exactly one contextual action; primary actions use a firm teal fill and small active compression; an atlas node can gain color and a small positional cue only when the corresponding work surface is focused. Keyboard focus remains immediate, visible, and independent of animation.

### Animation

Atlas elements may enter once with opacity and 6 px transforms over 180–220 ms, staggering by 35–50 ms. No background loops, count-up animation, bouncing icons, or layout animation is permitted. The experience is static and complete under reduced-motion settings.

### Typography System

**Sora** is used more decisively for a daily decision title and important time/volume numbers; **Manrope** keeps tables and controls compact; **IBM Plex Mono** only marks schedule intervals, booking IDs, and rule labels. Large type is reserved for the briefing so dense operational data can stay small but legible.

### Brand Essence and Voice

**QUE turns today’s live booking work into a visible route to resolution.** The dashboard is **editorial, decisive, and humane**. Headlines name the operational moment; CTAs name the move; microcopy provides the consequence.

> “One decision will clear the next three hours.”

> “Confirm this change and the customer receives the new time.”

### Implementation Guardrails

- The refined composition must use actual workspace state and existing operational data only; it must not invent bookings, staff, customer reviews, or metrics.
- The shared dashboard route, rail, dock, and authorization behavior remain unchanged. New structure is presentation-only unless a verified defect requires a narrowly scoped repair.
- Every new text-on-surface pair must meet WCAG AA; semantic emphasis remains textual as well as colored.
- The design must feel substantially different in the first viewport at desktop and mobile sizes, not merely use different CSS variables.

## Cross-surface supersession: Daylight Relay

The prior public and dashboard directions remain useful historical evidence, but their darker mineral and ledger-first expressions are **superseded** by this cross-surface system. **Daylight Relay** is QUE’s light, optimistic product world: it treats booking as visible forward motion across a bright, capable canvas. It takes only compatible principles from Hallmark’s macrostructure-led method and Tally’s direct, document-like lightness; it does not copy either product’s assets, layout, or language.

### Three directions considered

| Theme Name           | Very Brief Intro                                                                                                                                                | Probability |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------: |
| **Daylight Relay**   | A bright product landscape of porcelain, cloud blue, warm paper, and one decisive cobalt signal. It feels forward-looking without becoming a floating gradient. |        0.06 |
| **Studio Concourse** | A creative pale-rose and graphite workspace with oversized typographic wayfinding. It is expressive but not as enduring for dense appointment operations.       |        0.02 |
| **Open Blueprint**   | A white-and-ultramarine technical system with diagrammatic planning surfaces. It is crisp but risks feeling too engineering-led for service teams.              |        0.09 |

### Chosen direction: Daylight Relay

#### Design Movement

**Daylight Relay** combines the clarity of a high-trust financial product with the openness of a creative work canvas. The public site leads through a luminous, asymmetric narrative with a real product frame; the dashboard becomes a bright working surface with just enough color to identify movement, priority, and status. The system must feel like a startup with a point of view, not a dark operations console or a pastel template.

#### Core Principles

1. **Light is the default confidence.** White, porcelain, cloud, and warm-paper planes do the structural work. Dark backgrounds are reserved for rare, bounded contrast moments—not page canvases.
2. **One vivid move at a time.** Cobalt identifies the committed action; sun paper frames a possibility; coral draws attention; every other control remains materially quiet.
3. **The product is the illustration.** Product states, schedule routes, and true operational diagrams tell the story. Decorative imagery is peripheral, not the substance of a working interface.
4. **Macrostructure earns distinction.** Public pages use large editorial columns and proof stages; authenticated work uses a clear decision plane, an evidence plane, and a schedule plane. No route becomes a wallpaper of equal cards.

#### Color Philosophy

Daylight Relay uses a near-white foundation with discernible material shifts instead of deep-blue atmospheres. **Relay Blue** is a clean technological commitment color, never a full-page wash. **Sun Paper** supplies human optimism without lime or eye strain. **Cloud** creates spatial depth; **Signal Coral** remains a small, legible attention cue. Every foreground is paired to its actual opaque surface and verified before adoption.

| Role                  | Token                      | Intent                                                               |
| --------------------- | -------------------------- | -------------------------------------------------------------------- |
| Signature brand color | **Relay Blue — `#2459F3`** | Committed actions, focus, active product movement, and key links.    |
| Canvas                | Daylight — `#F7F7F3`       | Low-glare, spacious site and application foundation.                 |
| Main surface          | Porcelain — `#FFFEFA`      | Reading, navigation, forms, data planes, and product cards.          |
| Context surface       | Cloud — `#E8F1FF`          | Product framing, diagrams, selected context, and secondary emphasis. |
| Optimistic paper      | Sun Paper — `#F7D88B`      | Opportunity, onboarding, and bounded editorial landmarks.            |
| Primary text          | Graphite — `#202C3A`       | Durable reading, headings, form labels, and table content.           |
| Supporting text       | Slate — `#5C6B7A`          | Metadata, explanatory copy, and secondary labels.                    |
| Attention only        | Signal Coral — `#B95245`   | Time-sensitive review and human-response moments; never default CTA. |
| Success semantic      | Evergreen — `#14785D`      | Confirmed and healthy states only.                                   |

#### Layout Paradigm

The public site becomes a **daylight storyboard**: a narrow navigation line, an asymmetric large-copy/proof-frame hero, then a sequence of alternating document-like explanation panels and wide product stages. The dashboard becomes a **relay canvas**: the first action is anchored on a warm-paper or cloud decision plane, schedule work follows on a clean porcelain data plane, and evidence supports at the edge without becoming a third competing dashboard. At mobile width, one clear action leads; supporting context follows in natural document flow.

#### Signature Elements

1. **Relay ribbon:** a thin cobalt route with one soft bend, connecting a real operational state to the next explicit outcome. It appears in product proof and schedule orientation, never as a repeating border.
2. **Daylight tile:** an asymmetrical cloud or sun-paper plane with a plain-language caption and one real control or fact.
3. **Proof frame:** a light product window with purposeful internal hierarchy, subtle edge depth, and a visible source of truth—not a generic glass panel.

#### Interaction Philosophy

Primary actions carry a single firm Relay Blue fill; neutral controls retain porcelain, graphite labels, and a defined edge. Hover reveals one relevant next move through a 160–200 ms surface/color shift. Micro-motion indicates a route becoming active, a panel becoming available, or an action being acknowledged. It must never delay keyboard activation, obscure an action behind hover, or create ambient animation on data-heavy views.

#### Animation

Under `prefers-reduced-motion: no-preference`, relay markers may make one 6–10 px transform/opacity arrival and product proof surfaces may use one 180–240 ms entrance. Button press feedback remains 120–160 ms at `scale(0.98)`. There are no looping shader backgrounds, auto-playing videos, count-up metrics, bouncing icons, or layout-size animation. Reduced-motion users receive the complete static composition.

#### Typography System

**Sora** remains the optimistic display voice, used in sentence case with more generous white space and no oversized all-caps. **Manrope** carries application, body, forms, and navigation. **IBM Plex Mono** remains a strict metadata voice for times, identifiers, and compact schedule markers. The type system creates vision through scale and rhythm first; color is secondary.

#### Brand Essence and Voice

**QUE makes a service business feel ready for its next good decision.** Personality: **optimistic, exacting, clear**. Headlines describe the meaningful operating result; CTAs describe the consequential move; microcopy keeps people oriented.

> “Turn an open hour into a confirmed next step.”

> “See the schedule, then move the work that matters.”

#### Wordmark & Logo

The existing forward-folded Q becomes a **Relay turn**: a cobalt, open-loop direction mark on porcelain, with a tiny sun-paper counterform at larger brand moments. It must be visibly sized in the public header and dashboard rail. No glowing dark badge, generic initial-in-a-circle, or default-font wordmark may replace it.

#### Implementation Guardrails

- The public flagship layer and authenticated workspace layer must own separate scoped token sets. Global defaults may not override either layer after their declared final cascade boundary.
- Existing internal UI primitives and approved outline icons are the only implementation source until a third-party component is reviewed for license, behavior, accessibility, bundle cost, and style compatibility. External libraries are inspiration, not copy-and-paste replacements.
- New public visual assets must be original, correctly licensed, or generated for QUE; no competitor screenshots or scraped assets.
- Every changed shared primitive requires a named list of affected routes, focused visual captures at desktop and mobile sizes, and keyboard/reduced-motion verification before it may be treated as stable.
- The dark/deep-blue dashboard shell and generic equal-card layout are prohibited as primary compositions. Does this choice reinforce or dilute the Daylight Relay direction?

#### Current visual implementation note

The implementation now resolves the workspace as a **near-white relay canvas** with porcelain navigation, cloud/lilac context planes, a warm coral decision note, and a restrained violet primary action. This is intentionally lighter and more dimensional than the retired Cloud Ledger and Ledger Atlas proposals while preserving their useful decision-first information hierarchy. Public flagship work remains a separate luminous storyboard scope; neither surface may fall back to a deep-blue page field or an unstructured pastel card grid.

#### Governing source-of-truth update — 2026-08-24

`DESIGN.md` is now the implementation source of truth for the shared system. It translates the supplied Notion and Cal.com reference documents into QUE-owned decisions: an opaque-first light canvas, a single accessible relay-blue action, compact spacing and hierarchy, limited glass material, original control chrome, and short reduced-motion-safe interaction. The supplied documents remain reference material only; QUE must not reproduce their branded assets, copy, layouts, or product-specific behavior.
