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
