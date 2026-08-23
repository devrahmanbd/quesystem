# Workspace navigation replacement

## Three visual directions considered

| Theme Name | Very Brief Intro | Probability |
| --- | --- | --- |
| **Cobalt Workbench** | A composed application sidebar built from a crisp workspace header, grouped route modules, a compact utility footer, and a restrained cobalt signal. It feels operational, legible, and confidently modern rather than decorative. | 0.07 |
| **Paper Console** | A bright editorial control surface with thin graphite rules, generous white space, and small cobalt anchors. It would make the dashboard feel like a calm operations journal. | 0.04 |
| **Night Transit** | A dense, low-light navigation system with chartreuse route markers and technical wayfinding. It prioritizes an always-on command-center feeling but is not appropriate for the requested calmer primary color. | 0.09 |

## Chosen direction: Cobalt Workbench

### Design Movement

**Cobalt Workbench** is a product-application interpretation of shadcn’s composable sidebar architecture, paired with the directness and responsive decisiveness associated with refined component-library dashboards. It replaces the legacy rail instead of disguising it with another skin.

### Core Principles

1. **One route model, three intentional presentations.** Desktop sidebar, compact icon rail, and touch drawer/dock render the same permission-filtered route hierarchy without duplicating behavior.
2. **Navigation is a tool, not a poster.** Workspace identity and contextual controls appear in a fixed header; route groups scroll independently; person/account utilities remain anchored at the bottom.
3. **Compact mode stays useful.** Icon collapse preserves route labels through tooltips and accessible names, retains the active-route marker, and never hides the expand control.
4. **Responsive modes are designed separately.** Tablet and mobile use a focus-managed drawer with a visible escape action; the mobile dock exposes only high-frequency destinations and a dedicated full-navigation trigger.

### Color Philosophy

Graphite and mineral surfaces recede so tasks, hierarchy, and status can be read without glare. **Cobalt** is the owned decision color: it identifies the active route, keyboard focus, primary utility, and small live movement. Success, warning, and danger retain semantic colors and are never used as navigation decoration.

### Layout Paradigm

Desktop uses an **application frame** rather than a card inside a canvas: a persistent 17.5rem navigation column with a toolbar-shaped workspace header, a scrollable grouped route core, and a footer utility module. Compact desktop contracts to 4.5rem. Below the desktop breakpoint, the frame becomes a full-height side sheet plus a five-item daily dock; neither mode attempts to shrink the desktop column into a narrow mobile panel.

### Signature Elements

1. A cobalt **route beacon**: a small vertical active marker and softened cobalt surface rather than a broad filled pill.
2. A **workspace control plate**: logo, workspace name, role/status, and a command-ready navigation control in the sidebar header.
3. A compact **utility footer**: account/avatar, settings route, and collapse control arranged as a stable bottom instrument panel.

### Interaction Philosophy

The sidebar responds immediately and predictably. Compact and expanded states persist as a user preference; tooltips appear only when labels are unavailable; drawer dismissal is available through Escape, the explicit close button, and a correctly named backdrop. Route activation is native-link behavior, never simulated buttons.

### Animation

The desktop rail changes width only because that spatial transition communicates the compact/expanded state; it uses a 220ms custom ease-out. Route beacons and focus surfaces use opacity and transform under 180ms. The drawer enters with a 220ms translate transition; dock selection uses a 140ms transform/opacity response. Non-essential movement is disabled by `prefers-reduced-motion`.

### Typography System

The existing dashboard type family remains in place. Workspace name uses a compact semibold label; group labels are uppercase, tracked, and muted; route labels are 14px-medium; account metadata is 12px with higher contrast than decorative labels. No route depends on color alone to communicate active state.

### Brand Essence

**QUE’s workspace navigation is a calm operational cockpit for teams turning availability into reliable appointments.** Personality: **precise, composed, capable**.

### Brand Voice

Navigation language is short and concrete. It identifies work, not marketing concepts. Examples: “Run today’s bookings” and “Open workspace settings.” Generic filler such as “Welcome to your dashboard” is not used in the navigation system.

### Wordmark & Logo

The existing QUE contextual mark is retained as the recognizable anchor. The new header gives it a dedicated control plate rather than leaving it as a decorative rail icon.

### Signature Brand Color

**QUE Cobalt — `#6F9BFF`** is the unmistakable workspace action color.

## Implementation reference

The sidebar structure follows the compositional model documented by shadcn/ui: a controlled provider with sticky header and footer, scrollable content, grouped menus, icon collapse, and an inset-compatible main surface. The QUE implementation preserves its own route permissions, workspace identity, and responsive dock rather than importing a third-party template verbatim. [Shadcn Sidebar documentation](https://ui.shadcn.com/docs/components/base/sidebar)

## Reset direction: Command Bridge

The prior Cobalt Workbench rail is superseded. The from-scratch navigation must not read as another persistent left column with a different skin.

**Command Bridge** turns navigation into a horizontal application bridge and an intentional route-browser panel. On desktop, a compact top control strip holds the workspace identity, the current route, immediate account/status utilities, and a single clear “Browse workspace” control. The control opens a wide, anchored navigator beneath the strip. That navigator is a two-column route atlas: “Run the day” gives frequent operational destinations room and directness; “Build the workspace” groups management destinations as small, readable action tiles. The canvas uses its full width while the navigator is closed. There is no always-visible tall left rail and no desktop icon-collapse silhouette.

The navigator has three deliberate escape routes: selecting a route, pressing Escape, and using the clear close control. On mobile it becomes a bottom-anchored full-height sheet; the daily dock remains a narrow five-route accelerator, but it is visually separate from the full route atlas. The active route appears in the top strip as plain text and within the atlas as a cobalt inset-card rather than a vertical beacon or pill list.

The visual character is **editorial operations desk**: a dark, full-width bridge with hairline cobalt illumination; a lifted navigator surface that feels like an app switcher rather than a left navigation rail; generous route tiles, no repetitive thin icon rows, and no permanent 16rem sidebar. Cobalt remains an accent reserved for intent, focus, active routing, and the restrained bridge signal. Motion is limited to opacity and transform under 220ms, with all non-essential movement removed for `prefers-reduced-motion`.
