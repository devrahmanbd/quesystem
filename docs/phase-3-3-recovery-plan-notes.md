# Phase 3.3 Recovery Plan Notes

Source: `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`

## Observed scope window

Pages 12–15 of the recovery plan capture the end of the home-surface section, the full **5.3 Interaction contract**, the **Execution Routes** matrix, the **6.1 Backend and state integrity rules for every visual rebuild**, and the start of **7.1 Perceived speed**. This establishes the acceptance context for the next shell-quality and route-behavior phases.

## Relevant extracted requirements for Phase 3.3

### Interaction contract

The UI must centralize timing and easing tokens and animate with **transform** and **opacity**, not continuous `top`, `left`, `width`, `height`, or blur animation.

The interaction timing table on the observed page defines these ranges:

| Interaction | Duration | Required behavior |
|---|---:|---|
| Press/tap acknowledgement | 80–100ms | Transform/opacity response, never delayed by a network round trip |
| Button, filter, chip selection | 140–160ms | Clear state change with visible focus and semantic color |
| Route/panel transition | 180–220ms | Preserve orientation and announce destination for assistive technology |
| Queue/status settlement | 240–320ms | Show an object moving to its new state only after mutation success or explicit optimistic policy |
| First Workline orientation | 300–420ms, once | Establish hierarchy; remove under reduced motion |

Additional motion rules captured on the page:

- Do not use animation to conceal authorization, data refresh, destructive actions, or error-state changes.
- Respect `prefers-reduced-motion`, contrast preferences, and touch environments.
- No hover effect may be the only state cue.

### Execution Routes context

The execution-routes matrix identifies the subscriber shell, Workline, and context switcher as a **P0** surface. The required recovery work for that area is:

- Prism Control tokens
- Canonical assets
- SVG icons
- Navigation hierarchy
- Mobile sheet
- Real operational orientation

The product advantage to prove is:

> The user knows where they are and what matters instantly.

The `/dashboard` owner/staff homes remain a separate P0 row focused on Decision Deck and Flow View using actual authorized pulse data. This indicates that shell work must support, not replace, those operational home surfaces.

### Backend and state integrity rules that constrain shell work

Every visual rebuild must preserve the following rules:

- Every list, metric, status, filter count, and detail panel has a defined authorized query source and bounded payload.
- Every mutation exposes row-level busy state, a safe generic failure message, retry/recovery behavior, cache invalidation, and a clear settled state.
- Color, animation, or optimistic UI must not imply mutation success before backend policy allows it.
- Existing `requireCompanyAccess` / `resolveCallerCompanyId` patterns must remain authoritative; tenant lookup logic must not be duplicated in routes.
- Existing serialized booking admission, webhook idempotency, CSRF policy, authorization, rate-limit, CI, and operational verification remediation must remain intact.
- Private metadata (`noindex`, `nofollow`, `noarchive`) and route error boundaries on authenticated routes must be preserved.

### Performance context immediately following this section

The start of the performance section reinforces shell discipline:

- Render the app shell and page structure before optional atmospheric effects, analytics, or noncritical media.
- Keep the logo and first-screen type available early; do not block the first task on loading multiple font families or icon fonts.
- Code-split heavy route modules and optional media features.
- Use intent preloading only for likely next routes.
- Use query stale times, compact home/Workline payloads, cancellation, and deferred search to prevent churn.
- Reserve image/media dimensions, avoid layout-shifting skeletons, and limit blur/filter surfaces to a few composited layers.

## Working interpretation for implementation

Phase 3.3 should be treated as a **responsive and interaction-quality hardening phase** for the Prism Control subscriber shell. The likely acceptance focus is not new feature breadth, but guaranteeing that shell transitions, navigation orientation, mobile sheet behavior, Workline orientation, motion fallbacks, and performance-sensitive rendering obey the interaction contract and state-integrity rules already defined by the recovery plan.

This means the implementation audit should concentrate on:

1. Whether TeamShell, Workline, and the context switcher use centralized timing tokens rather than ad hoc transitions.
2. Whether reduced-motion, high-contrast, and touch states remove nonessential orientation motion without losing clarity.
3. Whether the mobile sheet, compact rail, and route transitions preserve focus, orientation, and explicit state cues.
4. Whether current shell behavior stays truthful around authorization, refresh, retries, and mutation settlement.
5. Whether shell rendering keeps first-task structure available before decorative effects.

## Nearby context from previous section on page 12

The page preceding the interaction contract restates that home surfaces must make onboarding, empty, loading, error, and partial-data states as deliberate as populated states. That instruction still applies to shell-level states when the shell cannot yet prove context, role, or destination.
