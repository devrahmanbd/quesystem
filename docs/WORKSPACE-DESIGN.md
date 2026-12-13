# QUE Workspace Design

**Scope:** authenticated business workspace only. Public marketing pages and customer booking pages retain their separately scoped design rules.

## Intent

QUE should feel like a premium, calm business product: precise, welcoming and easy to scan. Take the clarity and low-friction interaction quality of Calendly/Cal.com as inspiration; do not copy their brand or interface.

**Minimal means less visual noise, not fewer capabilities.** Keep the product's real depth. Remove redundant labels, decorative chrome, unnecessary surfaces and repeated information—not useful workflows.

## Authority

- Colour: `src/lib/brand.ts` **v2.1.0**.
- Typography: `src/lib/typography.ts` **v2.3.0**.
- These are the only authorities for operational UI. Use their CSS variables and named scale roles.
- Do not introduce a second palette, font family, shadow system or local one-off type scale. If a required role is missing, add it deliberately to the canonical contract and its tests.

## Colour

| Role | Canonical value | Use |
|---|---|---|
| Ink | `#07111F` | Primary text, headings, navigation |
| Canvas | `#F7F9FC` | Quiet workspace background |
| Surface | `#FFFFFF` | Main working surfaces |
| Muted | `#5C6B82` | Secondary text only; never make primary navigation look disabled |
| Hairline | `#DCE5F1` | Necessary separators and control outlines |
| Primary action | `#2F6BFF` | Primary CTA, active navigation cue, keyboard focus |
| Action soft | `#EAF0FF` | Restrained selected/hover surface |
| Energy | `#7C4DFF` | Hover/focus icon accent; Energy-soft (`#F0EBFF`) as the icon-button hover wash only. Resting icons stay ink/muted; active selection stays action blue. Energy is never a second CTA colour or a second selection signal |
| Attention | `#FF4F78` | Human review required |
| Live | `#00BFC6` | Genuine live/synchronizing/capacity state — the Today now-line, "available now" capacity counts, live states; never a button |
| Risk | `#F5A524` | Genuine time or scheduling risk |
| Completion | `#16A36A` | Confirmed/completed state only |
| Failure | `#E5484D` | Errors and destructive actions |

Rules:
- Neutrals carry the interface; blue is an action signal, not decoration.
- Use semantic state colours only when the underlying state is real. Always pair colour with a readable label or icon.
- No coloured icon tiles, tinted shadow halos, glows, gradient buttons or multiple competing accent colours.
- Secondary actions are neutral (surface + hairline + ink); tertiary actions are text links. Do not invent a second CTA palette.

## Typography

| Role | Family | Size / weight | Use |
|---|---|---|---|
| Workspace page title | Sora | 30px / 700 | One page-level H1 |
| Section heading (H2) | Sora | 18px / 700 | Schedule, Workline and major sections |
| Object / item heading (H3) | Manrope | 16px / 600 | Customer, service and task titles |
| Body | Manrope | 14px / 400 | Normal interface copy |
| Supporting copy | Manrope | 13px / 400 | Secondary descriptions only |
| Navigation | Manrope | 14px / 500; active 600 | Sidebar and top navigation |
| Primary / secondary CTA | Manrope | 14px / 600 | Button labels; sentence case |
| Operational data | JetBrains Mono | 14px / 500, tabular | Times, counts, references, currency and measured values |
| Tertiary metadata | Manrope | 12px / 500 | Non-critical metadata only |

The roles above are the target mapping. Bind them to named tokens in `typography.ts`. If a role or size is not represented by v2.3.0, extend the canonical scale and tests as a versioned change; do not add ad-hoc component CSS. Do not use 11–12px text for customer names, appointment state, navigation or any decision-critical information.

Font roles are fixed:
- **Sora:** page and section hierarchy.
- **Manrope:** all reading and interface controls, including navigation, forms and buttons.
- **JetBrains Mono:** data only—not paragraphs, navigation or decorative labels.
- Do not import Cal Sans, Inter or another reference site's proprietary font.

## Navigation, icons and controls

- Sidebar: white surface, one quiet hairline, 14px Manrope labels. Use ink for readable labels and muted text only for genuinely secondary items.
- Active item: subtle action-soft background, one clear blue active cue and 600 weight. No glow, gradient, drop shadow or icon tile.
- Icons: one consistent outline family (Hugeicons Stroke Rounded), 16–18px, constant 1.8 stroke on the 24 viewBox (painted 1.35px at 18px, 1.2px at 16px — the Stitch reference; never a CSS non-scaling-stroke override), optical alignment with the label. Default icons inherit the text colour; active icons use action blue. On hover or keyboard focus, an icon shifts to Energy — the active selection stays action blue. No permanent coloured squares/circles behind every icon. A closed set of icons animates through the `<QueIcon>` adapter (Animate UI Hugeicons, vendored per-icon source): `animateOnHover` on nav items and buttons, `animateOnTap` for touch, state-driven `animate` only for genuine state changes (confirming draws the check). No looping, no ambient animation, no animation on view; reduced motion is respected and animated icons snap to their rest state.
- Controls: 8px radius, clear hover/focus/disabled states. Primary CTA uses action blue and white text; secondary CTA stays neutral.
- Use shadows only for genuinely floating menus, popovers and drawers. Resting page surfaces are flat.

## Layout and content

- Establish hierarchy with alignment, type, spacing and a small number of meaningful surfaces—not a card around every group.
- Use a consistent 4px spacing rhythm: 4 / 8 / 12 / 16 / 24 / 32.
- Preserve useful information density. Do not leave large empty regions while shrinking important content.
- Today: the schedule is the main work surface; Workline is contextual and secondary. Show each booking once. Make capacity understandable without a giant dashed availability box.
- Use plain business language: “In progress”, “Coming up”, “Needs attention”. Avoid internal labels such as “STAGED”, “pipeline”, “artifact” or console-like taxonomies.
- Show the business's configured timezone in a human-readable form; never default to UTC in customer-facing workspace copy unless UTC is the business timezone.
- Minimalism must not remove features, detail drawers, filters, permissions or real workflow actions.

## Quality bar

A screen fails if its typography is tiny or uniformly weighted, navigation looks disabled, icons create repeated visual noise, colour is decorative, status is colour-only, cards compete equally, or real business work is hidden behind technical labels.

Review actual renders at 1440×900, 1280×800, 1024×768, 390×844 and 375×812. Check normal and busy days, available capacity, pending confirmations, released slots, long names, and owner/staff permissions. Visual approval is separate from functional test success.
