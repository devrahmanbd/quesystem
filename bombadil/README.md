# Bombadil: property-based UI exploration for QUE

[Bombadil](https://github.com/antithesishq/bombadil) (MIT, by Antithesis)
autonomously explores the UI and checks correctness properties — the
complement to the example-based Playwright specs in `tests/e2e`. This
directory holds QUE's specification; it is read-only exploration of the
public marketing surface (see `specification.ts` for the construction).

## Trial status (2026-11-18): BLOCKED — tool cannot drive QUE's pages

Bombadil v0.7.10 + Chrome 155 was verified working against
`https://example.com` (178 trace states, exit 0, same spec file). Against
QUE it fails identically in every configuration tried: staging over
HTTPS, the staging app direct on :3110, a static snapshot of the
homepage without the CSP header, with the QUE spec, and with no spec at
all (pure defaults). Each run captures 3 trace states, renders a blank
page, extracts no DOM, and exits 1 with `Error: no actions available`,
after `failed to instrument requested script` warnings from Bombadil's
Fetch-based JavaScript instrumentation against the 36-chunk module
bundle. Varying `--instrument-javascript` (default, empty, `inline`) did
not restore exploration.

What this rules out: the failure is not in the spec (no-spec fails the
same way) and not a QUE app bug (the same pages serve correctly to curl,
Playwright, and real browsers). The precise mechanism inside Bombadil's
browser layer (CSP interaction with its injected helper vs Fetch
interception failing on the chunk responses) was not isolated. Do NOT
weaken QUE's CSP to accommodate the tool — the CSP is a security
control; the tool must adapt.

The spec is committed ready for a retry: re-run the command below on a
newer Bombadil release (or the Docker image / an Antithesis run) and
update this section with the outcome. Until a run explores, the
form-click filter in the spec is written but unproven — it has never
executed against a live page. Do not claim Bombadil coverage until then.

## Running

Needs the `bombadil` binary (v0.7.10 verified). Download it, do not add
it to the repo:

```sh
curl -L -o /tmp/bombadil https://github.com/antithesishq/bombadil/releases/download/v0.7.10/bombadil-x86_64-linux
chmod +x /tmp/bombadil
```

Run a bounded exploration against **staging** (never production — the
explorer clicks real links and the staging data is synthetic):

```sh
/tmp/bombadil browser test --headless --no-sandbox --time-limit 2m \
  --output-path /tmp/que-bombadil-run --output-path-overwrite \
  --allow-url 'https://staging.qubickle.com/' \
  --allow-url 'https://staging.qubickle.com/about' \
  --allow-url 'https://staging.qubickle.com/pricing' \
  --allow-url 'https://staging.qubickle.com/features' \
  --allow-url 'https://staging.qubickle.com/why-que' \
  --allow-url 'https://staging.qubickle.com/status' \
  --allow-url 'https://staging.qubickle.com/compare/*' \
  --allow-url 'https://staging.qubickle.com/blog/*' \
  --allow-url 'https://staging.qubickle.com/docs/*' \
  https://staging.qubickle.com bombadil/specification.ts
```

Inspect a run (state transitions, violations, timeline):

```sh
/tmp/bombadil browser inspect /tmp/que-bombadil-run
```

Reproduce a run from its trace (best-effort, fails on divergence):

```sh
/tmp/bombadil browser test --reproduce /tmp/que-bombadil-run https://staging.qubickle.com bombadil/specification.ts
```

## Notes

- The `@antithesishq/bombadil` npm package is types-only; the binary
  bundles the spec runtime, so no dependency was added for this spec.
- The `--allow-url` boundary is the safety mechanism: exploration never
  leaves the listed public pages. The spec additionally filters clicks
  inside `<form>` elements and exports no input generator, so no form can
  be filled or submitted.
- Violations of the default properties (HTTP errors, uncaught exceptions,
  console errors) are triaged like any bug report: reproduce from the
  trace first, then fix the app or the spec — never silence the property.
- Longer runs (10m+) belong in a scheduled job against staging, not in
  the unit suite or the launch gate, which must stay fast and hermetic.
