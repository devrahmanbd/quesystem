# QUE Workspace Rebuild System

**Product:** QUE, a QUBICKLE product  
**Scope:** Authenticated operator and staff workspace  
**Status:** Implementation specification

## Product intent

The workspace is an operational surface, not a marketing page and not a dense database viewer. Every authenticated screen must help an operator answer three questions quickly: **what requires attention now, what is scheduled next, and where should I go to complete the work?** The interface should remain calm when there is nothing to do and specific when intervention is needed.

The existing Signal Atlas palette is retained: mineral night establishes focus, electric lime identifies a deliberate primary action, aqua indicates live operational context, and coral or amber communicate exceptions. The redesign uses these signals sparingly so an operator can understand urgency without reading every row.

## Information architecture

| Navigation layer | Purpose | Owner visibility | Staff visibility |
| --- | --- | --- | --- |
| **Today** | Daily operating brief, next appointment, exceptions, and ready actions. | Yes | Yes, personalized to assigned work. |
| **Schedule** | Calendar and bookings, grouped as the core scheduling workspace. | Yes | Yes, within access limits. |
| **Conversations** | Inbox and meeting follow-up. | Yes | Yes, within access limits. |
| **Business** | Services, team, locations, and workspace profile. | Yes | No. |
| **Growth** | Leads, forms, and newsletter. | Yes | No. |
| **System** | Billing and integrations. | Yes | No. |

The rail is intentionally task-oriented. “Today” stays at the top, related schedule work is adjacent, and configuration does not compete with daily operations. Role visibility is enforced by existing server-side workspace access resolution; navigation only reflects already-authorized capability.

## Layout model

Desktop uses a **compact operational rail**, a stable top context bar, and a wide but bounded work canvas. The rail expands on explicit preference or keyboard focus, preserving accessible labels and reducing visual noise when collapsed. The top bar contains only workspace identity, health, persona context, and account actions.

The main canvas follows a simple rhythm: route heading, a narrow decision/summary zone, then primary work. Dense screens retain their own list and detail patterns but inherit shared spacing, panels, actions, state surfaces, and narrow-screen rules. The workline is a compact global status context rather than repeated content inside each route.

## Today page composition

The home route follows an intentional reading order:

1. **Orientation:** date, workspace name, and one sentence defining the current operating posture.
2. **Decision:** the most important action, with one primary path.
3. **Schedule:** the chronological next appointments that support the decision.
4. **Exceptions:** pending or overdue booking work with clear review paths.
5. **Maintenance:** secondary shortcuts for keeping the public booking experience current.

Staff receive the same visual grammar but only their shift, assigned queue, availability, and permissible next actions. Accounts without a workspace receive a truthful setup state; accounts whose access cannot be verified receive a separate retryable error state.

## Responsive interaction model

| Viewport | Navigation | Main canvas | Interaction rule |
| --- | --- | --- | --- |
| Below 640px | Focus-trapped navigation sheet from the menu trigger. | Single column; action groups wrap full-width where needed. | Primary action remains visible; tables become horizontally scrollable only inside labeled regions. |
| 640–1023px | Navigation sheet; workspace top bar remains visible. | One or two columns according to content minimum width. | Dense toolbars wrap rather than compress controls below 44px. |
| 1024px and above | Persistent compact/expandable rail. | Bounded content width with route-specific two-column regions. | Pointer and keyboard users can expand the rail without layout surprise. |

All interactive targets meet the workspace 44px minimum. Focus stays visible against mineral surfaces. Modal navigation traps focus and returns it to its trigger. Nonessential motion uses transforms and opacity, is under 300ms, and is disabled under reduced-motion preferences.

## Visual rules

The dashboard avoids equal-card mosaics. A page has one dominant work surface, a smaller contextual or exception surface, and only a short metric strip when it supports an immediate decision. Rounded panels use modest radii, durable borders, and restrained elevation. Typography separates orientation, action, and operational data rather than relying on oversized headings.

Buttons have one visually dominant primary action in a local decision context. Secondary actions are quiet bordered controls. Links that navigate to a different work area remain text-led and include clear destination language. Loading, empty, degraded, and access states are first-class compositions rather than blank space.

## Implementation boundaries

This rebuild changes presentation and navigation semantics, not authorization. Existing server-side access resolution, tenant filters, query keys, error boundaries, and role capabilities remain authoritative. No customer data is replaced with mock content. Every state must preserve a meaningful loading, error, empty, or recovery path.
