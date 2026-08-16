# Phase 1.3 recovery-plan notes

Source: `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`

## Extracted scope from viewed pages

### §1.3 Brand emotion map

The PDF defines a **brand emotion map** that ties product moments to an intended feeling and a required interface expression.

| Product moment | Intended feeling | Interface expression |
|---|---|---|
| Opening `/dashboard` | “I know what matters.” | Workline, one dominant action cluster, quiet secondary information. |
| Completing a booking action | “That is handled.” | Immediate settled state, brief tactile feedback, updated timeline; no celebration animation. |
| Seeing an exception | “I know what to fix.” | Coral/amber signal, direct label, affected object, one clear path to resolve it. |
| Moving between manager and customer context | “I am in the right role.” | Named destination, identity cue, clean transition, no blended authorities. |
| Visiting the public site | “This will remove friction from my day.” | Product evidence, real workflows, direct copy, and a confident but not aggressive call to action. |

## Nearby governing principles likely relevant to implementation

### §1.2 Evidence-led use of color and attention

The viewed page directly before §1.3 states the governing principles that §1.3 must inherit:

- Salience is scarce.
- Stable color semantics.
- Spatial grouping reduces re-scanning.
- Emotion supports cognition, not manipulation.
- Speed builds trust.

### §2.1 Brand contract foundation already implemented

The viewed pages also show the canonical color meaning table used by §1.3:

- Base: `#07111F` deep mineral ink, `#F7F9FC` quiet working canvas, `#FFFFFF` content panel.
- Primary action: `#2F6BFF` electric signal blue.
- Brand energy: `#7C4DFF` restrained violet.
- Human attention: `#FF4F78` coral.
- Live state: `#00BFC6` aqua.
- Time risk: `#F5A524` amber.
- Completion: `#16A36A` green.
- Destructive/failure: `#E5484D` red.

## Working interpretation for implementation

Phase 1.3 should likely become a **versioned contract for emotional outcomes at key product moments**, not marketing copy. It should enforce:

1. A closed list of product moments.
2. A closed list of intended feelings bound to those moments.
3. A closed list of interface-expression requirements per moment.
4. Anti-pattern rejection for manipulative emotion, celebration animation, blended authority, or ambiguous exception handling.
5. Tests that audit the contract and the stylesheet/component hooks that implement it.

## Open question to resolve during audit

The viewed pages so far define the direction, but the later pages may contain the concrete implementation checklist that maps §1.3 into route/component work. Those pages should be re-read before coding so this phase aligns with the downstream implementation blocks rather than duplicating future shell work.

## Additional findings from later viewed pages

### Phase 2 implementation blocks that §1.3 must not duplicate

The later pages show that typography, logo, and icon repair are implemented as later concrete phases:

- **§2.2 Typography and data rhythm**: Sora display, Manrope reading, JetBrains Mono for time/IDs/counters; remove public Google Fonts; tabular numerals; explicit title/object/data-label scale; direct action-based copy.
- **§2.3 Logo, favicon, and wordmark repair**: canonical `public/que-logo.svg` and `public/favicon.svg`; remove hardcoded logo paths and text-only replacements; maintain alt/brand labels; verify favicon/app-icon/OG consistency; keep contrast; add static checks.
- **§2.4 Replace icon fonts and mixed icon families**: Hugeicons React SVG as the single product icon family; typed adapter; stroke-width scale; no icon-font glyphs.

This means **Phase 1.3 should stay at the emotion-map/behavior-contract layer**, while allowing those later phases to implement the visual assets.

### Later shell implementation blocks that §1.3 must inform

The later pages also show how the emotion map will be consumed by downstream shell work:

- **§4.1 Build the Prism Control shell**: dedicated TeamShell, compact SVG icon rail, explicit expansion, purposeful header cluster, material-like separation, role-filtered navigation, focus-trapped mobile nav, explicit spacing rules.
- **§4.2 Make the Workline the signature**: compact Workline under the shell header, driven only by authorized real data, rendering exactly Now / Next / At risk and omitting unknown data rather than inventing metrics.

These later phases strongly imply that **§1.3 should define the emotional outcome contract for moments like opening `/dashboard`, completing actions, seeing exceptions, changing authority context, and landing on the public site**.

### Public-side evidence principles connected to the final row of the emotion map

The public-site row of the emotion map is reinforced by later public-site requirements:

- Public narrative must be product proof, not editorial booking copy.
- Replace fake dashboard visuals with authenticated real evidence or clearly conceptual imagery.
- Landing architecture must prove hero, Workline, capability story, control/ownership, and conversion with real evidence.
- Public performance and SEO must preserve SSR, preload only critical fonts/assets, and generate metadata from one policy.

This confirms that the **public-site emotion row in §1.3 should be descriptive and contractual**, not a request to rebuild all public pages inside this phase.

## Refined implementation interpretation for Phase 1.3

Phase 1.3 should be implemented as a **versioned product-emotion contract** that:

1. Defines a closed set of product moments.
2. Binds each moment to one intended feeling.
3. Binds each moment to a closed set of required interface-expression cues.
4. Enforces anti-pattern bans such as celebration animation, fake urgency, ambiguous role transitions, and decorative evidence.
5. Provides pure helpers/tests so downstream phases (shell, Workline, public narrative, evidence capture) can consume the same contract without inventing their own emotional rules.

## Acceptance criteria inferred from the plan

A good Phase 1.3 implementation should make it testable that:

- `/dashboard` maps to **clarity and operational priority**, not card sprawl.
- Successful booking/action completion maps to **settled confirmation**, not celebration.
- Exceptions map to **diagnosable resolution**, not generic danger styling.
- Role/context changes map to **authority clarity**, not blended or ambiguous identity.
- Public landing routes map to **friction removal through product proof**, not aggressive hype.
- The contract composes cleanly with Phase 1.1 Prism Control and Phase 1.2 Evidence-led Attention.
