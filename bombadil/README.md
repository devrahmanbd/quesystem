# Bombadil: property-based UI exploration for QUE

[Bombadil](https://github.com/antithesishq/bombadil) (MIT, by Antithesis)
autonomously explores the UI and checks correctness properties — the
complement to the example-based Playwright specs in `tests/e2e`. This
directory holds QUE's specification; it is read-only exploration of the
public marketing surface (see `specification.ts` for the construction).

## Trial status (2026-11-26): WORKS — v0.8.0 drives QUE; runs exit 2 on known hydration defects

The 2026-11-18 verdict ("v0.7.10 cannot drive QUE's pages") is
**superseded**. Re-trial with **v0.8.0** (published 2026-11-19) against
the consolidated build: Bombadil explores QUE — 303 states / 11 URLs
from the home page, 321 / 14 from the sign-in page, 395 / 12 against
staging — with hundreds of executed actions, full DOM extraction, and
screenshot-verified rendered pages. Even the v0.7.10 binary drives the
current build (203 states): what changed is QUE's bundle, not only the
tool. Full evidence: `~/workspace/que-core-first/decisions/od5-bombadil.md`
(OD5) in the workspace records.

Every QUE run currently **exits 2** (violations found) because the
default properties fire on genuine React hydration errors (#422/#520,
kin to the known pre-existing #418/#419 family). Read that honestly:
the check *runs and reports*; it does not yet *pass*. Do NOT cite
Bombadil as coverage until a run exits 0 or the violations are formally
triaged. The form-click filter in the spec is now exercised by real
exploration.

Do NOT weaken QUE's CSP to accommodate the tool — the CSP is a security
control; the tool must adapt.

## Running

Needs the `bombadil` binary (**v0.8.0** pinned — the version the
2026-11-26 re-trial verified). Download it, do not add it to the repo:

```sh
curl -L -o /tmp/bombadil https://github.com/antithesishq/bombadil/releases/download/v0.8.0/bombadil-x86_64-linux
chmod +x /tmp/bombadil
```

Run a bounded exploration against **staging** (never production — the
explorer clicks real links and the staging data is synthetic):

```sh
/tmp/bombadil browser test --headless --no-sandbox --time-limit 2m \
  --output-path /tmp/que-bombadil-run.trace --output-path-overwrite \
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

Note: since v0.8.0, `--output-path` names a trace **file**, not a run
directory (it changed semantics in the 0.8.0 release). Inspect and
reproduce take that trace file:

```sh
/tmp/bombadil browser inspect /tmp/que-bombadil-run.trace
```

(Note: `browser inspect` opens an interactive UI — run it from an
interactive terminal, not over a non-interactive SSH session; the trace
file itself is JSONL and can be read directly.)

Reproduce a run from its trace (best-effort, fails on divergence):

```sh
/tmp/bombadil browser test --reproduce /tmp/que-bombadil-run.trace https://staging.qubickle.com bombadil/specification.ts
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
