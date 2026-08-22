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

## Live investigation — 2026-08-22

The first live Playwright collection did not reach the dashboard. The isolated
owner fixture submitted the sign-in form, then remained on `/auth` with the
submit control disabled and labelled “Working…” until the 30-second navigation
timeout. The retained trace confirms a request to the public Supabase token
endpoint, but this initial evidence does not establish whether the pending
condition is network, Supabase, or application-side session handling.

The direct live browser inspection of `/auth` was also incomplete at collection
time: the page title and skip-link rendered while the visual document remained
blank. No production workspace or customer data was accessed. The next step is
to inspect the relevant application authentication and workspace-pulse paths,
then collect targeted request status and console evidence with a non-destructive
Playwright diagnostic test.

The direct browser console contained no client-side exception at the time of
collection. This makes the pending sign-in request or an upstream response path
the more immediate investigation target than a synchronous client render crash.

## Recovery and canonical-path validation — 2026-08-22

The local authenticated browser suite was first rerun after the owner-pulse
removal and exposed a separately pending workspace-access or permissions
server-function request. The application now bounds those requests and turns a
stalled dependency into a retryable recovery state rather than leaving a
dashboard skeleton indefinitely visible. A clean restart of the isolated server
followed by the responsive Playwright suite passed all five checks across 375,
768, 1280, and 1536 pixel viewports.

The local browser also opened a non-existent profile at the canonical root path,
`/<slug>`, and received the tenant route's unavailable state rather than the
marketing-site fallback. This confirms route matching for the new canonical
platform booking path without querying a real tenant or creating any data. The
live sign-in request remains an independent infrastructure observation and was
not treated as proof that the repaired dashboard code has been deployed.

## Shared polish validation — 2026-08-22

The Signal Atlas polish retained the existing dashboard access, recovery, and
canonical-path boundaries. Focused unit coverage passed all 68 assertions across
query timeout, workspace access, canonical owner dashboard, and execution-route
contracts. The guarded production build completed using non-routable placeholder
public values, and SSR output verification passed.

The new public home regression suite passed at 375, 768, 1280, and 1536 pixel
viewports. It verified the readable hero, visible primary commitment action,
rendered product preview, keyboard reachability of the skip link, absence of
horizontal overflow, and absence of uncaught page errors. Public solid-action
contrast passed; the workspace contrast audit checked 44 color pairs with zero
failing normal-text pairs.

The pre-existing authenticated dashboard suite signed in with its isolated
fixture, but on subsequent responsive context reuse the local server logged that
`SUPABASE_SERVICE_ROLE_KEY` was unavailable. The persona rate-limit dependency
then failed closed, leaving the expected shell skeleton before `#workspace-main`
could resolve. This is recorded as a local environment/fixture limitation, not
as a dashboard visual failure or a successful end-to-end dashboard validation.
No production tenant data, customer data, or onboarding creation action was used.

## Expanded authenticated component polish — 2026-08-22

After the rail, topbar, account menu, mobile sheet/dock, booking workbench, and
owner-first form were brought into the shared Signal Atlas component contract,
the local server was restarted cleanly and the established authenticated
`dashboard-responsive` Playwright suite passed **5 of 5** checks. It exercised
the ready owner fixture across 375, 768, 1280, and 1536 pixel viewports without
creating data or invoking a booking status mutation.

The companion unauthenticated boundary suite passed **4 of 4** viewport checks.
It confirmed that the daily workspace dock remains absent before authentication
and that the responsive auth boundary has no horizontal overflow. These results
replace the earlier local-fixture limitation for this clean boot only; the
separate live Supabase token-request observation remains unverified and is not
claimed resolved or deployed.
