# Dashboard editorial system — 2026-08-26

## Intent

The authenticated QUE workspace should feel like a modern publishing and operations product: calm, light, and legible. It must prioritize the booking record, list, editor, or recovery queue over decorative chrome, repeated explanations, and visible configuration.

This direction borrows the **editorial restraint** associated with mature CMS products, not their product identity, copy, or visuals. QUE remains a governed booking workspace. Permission, degraded-data, and irreversible-action notices remain visible whenever they affect the next action.

| Design decision         | Product behavior                                                                                                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Light paper canvas      | A warm near-white workspace reduces operational fatigue and lets booking data carry visual weight.                                                                                      |
| Ink and hairlines       | Dark text, quiet gray dividers, and restrained shadows replace large dark panels, glow, and decorative gradients.                                                                       |
| One action color        | Blue is reserved for focus, selection, and primary actions; status colors remain semantic and are not used as decoration.                                                               |
| Editorial type scale    | Route titles are compact, list labels are small and stable, and prose appears only when it changes a user decision.                                                                     |
| Customization on demand | The account menu exposes a personal density choice. It is local to the user’s browser, reversible, schema-bounded, and never changes tenant data, permissions, or operational behavior. |

## Layout contract

The sidebar is a narrow, persistent directory rather than a product tour. The topbar identifies the current route and offers only health, account, and optional preferences. Route pages use a single compact header followed by the primary list, editor, queue, or booking surface. Supporting help belongs in an expandable or contextual location, never above the first work item.

Density has two user-scoped presentation modes:

| Mode        | Intended use                                                          | Default |
| ----------- | --------------------------------------------------------------------- | ------- |
| Comfortable | More breathing room for new or occasional operators.                  | Yes     |
| Compact     | Tighter panel, list, and route spacing for frequent operational work. | No      |

The preference must fail safely to **Comfortable** if browser storage is unavailable or malformed. It cannot be used as a tenant configuration mechanism and cannot affect authorization, queue behavior, booking outcomes, or server reads.

## Acceptance evidence

The increment must preserve keyboard focus, motion/transparency preferences, mobile navigation, permission-denied routes, and unavailable-data states. Browser evidence will cover the overview, bookings, content, and recovery routes at desktop and phone widths, including a compact-density persistence and fallback scenario.
