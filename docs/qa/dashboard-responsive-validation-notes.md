# Dashboard responsive validation notes

## Local authentication fixture

On 2026-08-21, the isolated dashboard fixture remained on the sign-in screen
when the local production server used a placeholder Supabase browser key. The
fixture account must be tested only with the browser-safe public Supabase
configuration shipped by the deployed application. No workspace or customer
data was accessed while confirming this requirement.

## Live public page inspection

The public QUE home page exposes no Supabase configuration in rendered text.
The next validation step is limited to recovering the already-public browser
configuration from shipped client assets, then rerunning the local responsive
suite against the isolated fixture.

## Direct browser inspection

The rebuilt authenticated shell mounted with the compact work rail, topbar, and
route skeleton before workspace data completed. This is the expected loading
boundary and is intentionally distinct from the explicit unavailable and
unlinked account states. The browser suite separately waits for one of the
resolved, unavailable, or unlinked workspace states at each tested viewport.

## Authenticated live observation — 2026-08-22

With an authenticated production session, `/dashboard` renders the desktop
workspace rail and all route links, but its main canvas resolves to the explicit
unlinked-workspace state. The route links are intentionally present in the
shared shell but cannot provide usable workspace data until the authenticated
account resolves to an authorized company ownership, membership, or staff link.
No account identifiers or tenant data were recorded.

The authenticated dashboard made several hashed same-origin server-function
requests and the normal public telemetry request. The browser console reported
no client-side exceptions. The next investigation step therefore focuses on the
server-side relationship resolution rather than a JavaScript navigation crash.

## Owner-first local validation — 2026-08-22

The owner-first redesign now resolves access into four presentation states:
`ready`, `first_run`, `unlinked`, and `unavailable`. A true self-service account
with no persisted role or workspace relationship receives the explicit workspace
creation runway. A persisted `owner` or `staff` role without a company,
membership, or staff relationship remains unlinked and does not receive an
unsafe authority escalation. The workspace owner relationship remains the
authoritative fallback if the secondary role or membership bootstrap has not yet
completed.

Focused contract validation passed with six cases in
`tests/unit/workspace-access-contract.test.ts`. The guarded SSR production build
also passed with non-routable placeholder public build values, producing and
verifying the Nitro server output without reading or exposing local configuration
values. The browser suite passed five non-destructive checks against the isolated
owner fixture at 375, 768, 1280, and 1536 pixel viewports. It verified the
authenticated resolved state, overflow guard, navigation treatment, and absence
of uncaught page errors.

The fixture is an existing ready owner, so it cannot truthfully execute the
first-run creation submit path without creating data. The browser test therefore
keeps its runway interaction non-destructive and conditionally exercises its
fields whenever an isolated first-run fixture is supplied. A production
deployment and a disposable first-run account remain required to validate the
complete submitted onboarding flow end-to-end.
