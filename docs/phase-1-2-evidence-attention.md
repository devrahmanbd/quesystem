# Phase 1.2 — Evidence-led use of color and attention

**Contract version:** `EVIDENCE_ATTENTION_CONTRACT_VERSION 1.2.0`

## Purpose

Phase 1.2 extends the Prism Control foundation into an enforceable attention system for the authenticated workspace. It does not add visual noise or create a second palette. Instead, it makes color, animation, grouping, and degraded states carry stable operational meaning across routes.

> Saturated color is scarce. A signal is never allowed to depend on color alone, and degraded data never becomes an excuse to invent content.

The contract lives in `src/lib/evidence-attention.ts`. It is pure and browser-independent so SSR code, tests, audits, and components can share the same rules.

## Stable signal vocabulary

| Signal | Meaning | Typical zones | Priority ceiling |
|---|---|---|---|
| `action` | Primary commit, creation, selected navigation, or visible focus | Navigation, action stack, feedback | Selected/decision |
| `energy` | Selected state or reserved brand atmosphere | Navigation, content, feedback | Selected |
| `attention` | Human follow-up or review is required | Workline, time rail, action stack, feedback | Decision/deadline |
| `live` | Sync, availability, or current Workline state | Workline, time rail, feedback | Quiet/selected |
| `risk` | Due-soon commitment, capacity conflict, or scheduling risk | Workline, time rail, action stack, feedback | Deadline/decision |
| `completion` | Confirmed successful operation | Feedback, content | Quiet/selected |
| `failure` | Error, failed operation, or destructive condition | Feedback, action stack, content | Critical/decision |
| `neutral` | Supporting information with no immediate decision | Navigation, content, time rail, feedback | Quiet/selected |

Every saturated signal requires a visible text label and a non-color cue such as an icon, marker, border, or shape. Components should emit `data-prism-signal`, `data-prism-priority`, and `data-prism-zone` through `emitAttentionDataAttributes()`.

## Salience and motion budgets

A surface may contain at most three saturated signals and two decision/deadline/critical signals. One operation may produce at most one animated feedback response. Feedback settles within 120–420ms, does not loop, does not pulse repeatedly, and never uses confetti. These limits protect operational scanning and keep feedback attached to the action that caused it.

The six grouping zones are `workline`, `navigation`, `action-stack`, `time-rail`, `feedback`, and `content`. Each zone has a bounded purpose and a local saturated-signal budget. New components must select one of these zones instead of introducing ad-hoc attention regions.

## Degraded states

The contract defines `loading`, `partial`, `stale`, `unavailable`, and `empty`. All states preserve layout, never invent data, and announce their condition. `partial`, `stale`, and `unavailable` permit retry; loading and empty do not. Data older than 60 seconds may resolve to `stale`, except an active loading request remains loading.

This complements the existing server-side resilience in `workspace-signals.server.ts` and `workspace-pulse.functions.ts`, which already classify failures, rate-limit workspace buckets, retry transient requests, and expose partial payloads. The UI contract gives those server outcomes a stable visual and accessible presentation.

## Aura restrictions and fallbacks

Aura is reserved for shell atmosphere and selected high-level focus. It is explicitly disallowed on `.workspace-form`, `.workspace-table`, `.workspace-destructive-dialog`, `.workspace-data-grid`, and `.workspace-empty-state`. Reduced transparency removes background imagery and glass effects; reduced motion removes feedback animation; forced-colors mode restores system-readable borders and markers.

The stylesheet implementation is appended to `src/styles.css` under the `Prism Control — Evidence-led attention contract 1.2.0` governance block. It consumes existing `--ws-*` semantic variables and introduces no new raw workspace palette.

## Verification

`tests/unit/evidence-attention.test.ts` verifies the closed vocabulary, signal placement, label and non-color requirements, salience budgets, calm feedback, grouping zones, aura restrictions, degraded-state behavior, emitted attributes, and live stylesheet hooks. Phase 1.1 Prism Control and brand contracts are rerun alongside it to prevent semantic drift.
