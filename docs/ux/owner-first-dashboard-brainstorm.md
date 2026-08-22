# QUE Owner-First Dashboard Brainstorm

**Product:** QUE, a QUBICKLE product
**Scope:** Authenticated workspace creation, dashboard structure, navigation, role-aware controls, and responsive operating flows.
**Decision:** A new account must be able to create an individual workspace immediately. The phrase “ask your account owner” is valid only for an invited, unlinked team member; it must never block a prospective owner from beginning work.

## Three Distinct Directions

| Theme Name                 | Very Brief Intro                                                                                                                                                             | Probability |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------: |
| **The Daily Desk**         | A calm editorial operations desk that puts today’s bookings, exceptions, and next actions ahead of product settings. It emphasizes concentration and accountable progress.   |        0.07 |
| **The Operations Cockpit** | A dense but legible command surface for teams that manage many people, services, locations, and booking volume. It favors live situational awareness and systematic control. |        0.04 |
| **The Workspace Ladder**   | A progressive product model where the interface expands only when the business does: individual work first, collaboration second, multi-location administration third.       |        0.09 |

## Chosen Direction — The Workspace Ladder

### Brand essence

> **QUE is QUBICKLE’s booking workspace for professionals who need an individual operating system today and an expandable team platform tomorrow.**

The personality is **assured, considered, and operational**. QUE should never make a new owner feel that they require permission to run their own business. It should show a capable starting point, then reveal collaboration and multi-location governance when those features are relevant.

### Design movement

The chosen system takes cues from **editorial enterprise software**: the visual calm of a modern command desk combined with the progressive disclosure patterns used in mature workflow platforms. It is deliberately neither a generic “app dashboard” nor a control room full of permanently visible metrics.

### Core principles

The first principle is **ownership before administration**. On first sign-in, users choose whether they are starting a personal booking workspace or joining an existing one. A personal workspace is created by the user, not assigned by an imaginary account owner.

The second is **progressive complexity**. Individual accounts see work and essential setup; team accounts gain people and collaboration; enterprise accounts gain locations, governance, and cross-workspace reporting. The navigation remains familiar as it expands.

The third is **work before configuration**. The default view answers what is happening today, which booking needs attention, and what one action will advance the business. Management controls appear in clear business and system contexts instead of crowding the daily surface.

The fourth is **truthful system state**. Ready, loading, setup-required, invitation-pending, permission-denied, and service-unavailable states are distinct. The product must not use “unlinked” as a catch-all error label.

### Color philosophy

The dashboard retains QUE’s mineral-night foundation as a focused work environment, electric lime only for a decisive current action or active operational state, and quiet aqua for time, information, and secondary system signals. Dark surfaces are layered by material rather than arbitrary card borders. The result should feel like a deliberate workspace, not a black PHP-style admin template.

### Layout paradigm

The layout is a **progressive operating rail**, not a fixed universal sidebar. Desktop uses a compact identity rail with expandable task groups, while mobile uses an intentional bottom task dock for the four most frequent destinations. The main canvas begins with a contextual page header and action cluster, then flows through purpose-built zones rather than uniform card grids.

### Signature elements

The dashboard will use a **workspace switcher**, a **today ribbon** that communicates the immediate operating posture, and a **setup runway** for first-run owners. These motifs recur across individual, team, and enterprise modes without forcing the same screen density on every account.

### Interaction philosophy

Interactions are direct and reversible. Creating a personal workspace is a short, guided flow with sensible defaults and a clear review step. Adding a colleague, creating a service, or opening a booking is a context-preserving side panel or route transition—not a hidden administrative journey. Keyboard focus must remain visible, and mobile controls must remain reachable with one hand.

### Animation guidance

Motion will reinforce hierarchy rather than advertise the interface. Navigation groups expand in 180–220 ms with a decisive ease-out; setup progress advances by opacity and transform only; daily exceptions appear immediately; and the system honors reduced-motion preferences. No route should rely on animation to make essential information comprehensible.

### Typography system

Sora remains the compact display face for page identity and key counts. Manrope remains the high-legibility operational face for scheduling, customer names, and actions. JetBrains Mono is reserved for precise timestamps, identifiers, and operational metadata. A page title should frame the current job; supporting copy should name the next decision, not repeat the title.

### Brand voice

The voice is calm, specific, and action-oriented. Headlines name the operating situation; controls name their outcome. It avoids vague onboarding language such as “Welcome to your dashboard.”

> “Create your booking workspace”

> “Set up your first service, then open time for bookings.”

## Product Model

### Individual workspace

An individual can register, name a workspace, set a booking link, create one service, set availability, and publish. This account is the workspace owner by construction. The navigation prioritizes **Today, Calendar, Bookings, Customers, and Setup**. Team-management and multi-location controls are absent until needed, while invitations remain available as a deliberate growth action.

### Team workspace

A team workspace has one or more owners and operational staff. The owner can invite people, assign access, manage services, and review team booking load. Staff see their schedule, assigned bookings, customer context, and permitted service actions. The navigation expands with **People** and **Workspace settings**, while role-based permissions determine which management actions appear.

### Enterprise workspace

Enterprise extends the team model with multi-location and governance layers. It adds **Locations, policies, roles, audit context, and cross-location reporting**. It does not create a separate “enterprise dashboard”; it expands the same workspace structure so trained users retain their spatial understanding.

| Account state                          | Correct primary experience                                     | Incorrect experience to remove                   |
| -------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------ |
| New self-serve account                 | “Create your workspace” setup runway                           | “Ask your account owner to link you”             |
| Invited user before acceptance/linkage | Invitation-pending explanation and safe sign-out/switch option | Blank dashboard or generic workspace failure     |
| Individual owner                       | Today, bookings, calendar, customers, setup                    | Team administration forced before first booking  |
| Team owner                             | Today, team load, people, services, workspace management       | Unclear generic owner panel                      |
| Staff member                           | Personal schedule, assigned work, permitted booking tools      | Owner-only controls or a misleading setup prompt |
| Enterprise administrator               | Cross-location operations, governance, multi-team context      | A separate, incompatible admin application       |

## First-Run Owner Flow

The first authenticated route resolves workspace access. If the account has a ready workspace role, it enters the ordinary dashboard. If the account has no workspace relationship and no pending invitation, it enters the owner-first **Create your workspace** runway. The user provides a workspace name, booking URL slug, business type, and timezone. The server atomically creates the company, writes the owner role, inserts the owner membership, and creates safe defaults. A successful response lands the user on a “first booking readiness” dashboard with Create service and Set availability actions.

If the account has a pending invitation, the route presents the invitation-specific state instead. If the access resolver fails, the interface presents the existing unavailable/retry state. These states may not be collapsed together.

## Navigation System

| Group    | Individual                          | Team                                      | Enterprise                                           |
| -------- | ----------------------------------- | ----------------------------------------- | ---------------------------------------------------- |
| Work     | Today, Calendar, Bookings, Inbox    | Same                                      | Same, with workspace/location context                |
| Business | Services, Customers, Booking page   | Services, Customers, People, Booking page | Services, Customers, People, Locations, Booking page |
| Growth   | Availability, Reviews, Integrations | Same plus team availability               | Same plus location growth controls                   |
| System   | Workspace settings, Account         | Workspace settings, Roles, Account        | Workspace settings, Roles, Policies, Audit, Account  |

The active task remains visually strongest. Rail labels are explicit; icon-only navigation never becomes the only desktop access path. The mobile dock exposes Today, Calendar, Bookings, and a More panel, while actions such as “New booking” and “Create service” remain in the contextual page header.

## Acceptance Criteria

The implementation is complete only when a self-serve account can create an owned workspace without manual database intervention, an invited account receives an invitation-specific path, and a real ready owner can reach bookings and management tools. The responsive suite must cover individual owner, team staff, unlinked/invited, and recoverable-error states at mobile, tablet, desktop, and wide-desktop breakpoints. Browser checks must confirm no horizontal overflow, no trapped keyboard focus, usable mobile navigation, and no console exceptions.
