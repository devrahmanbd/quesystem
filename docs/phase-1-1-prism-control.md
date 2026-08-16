# QUE §1.1 — Prism Control foundation

## Purpose

Prism Control is the semantic foundation for the subscriber workspace. It gives the product one operational visual language without forcing every surface to depend on raw hue names or ad hoc component CSS. The contract is intentionally scoped to `.que-workspace`; public marketing and tenant theme surfaces retain their existing contracts.

> **Prism Control means:** mineral surfaces, explicit operational signal meaning, a disciplined 4px rhythm, and data typography that remains stable when values change.

The implementation lives in `src/lib/prism-control.ts`. Its version is `PRISM_CONTROL_CONTRACT_VERSION 1.1.0`. The stylesheet implementation is the `QUE Prism Control foundation 1.1.0` block inside `.que-workspace` in `src/styles.css`.

## Semantic surfaces

Components consume `--prism-*` aliases rather than inventing local colors. The aliases inherit the established workspace tokens and include safe opaque fallbacks for environments that do not resolve custom properties correctly.

| Role | Token | Meaning | Fallback |
|---|---|---|---|
| Canvas | `--prism-canvas` | The stable workspace background | `#f7f9fc` |
| Surface | `--prism-surface` | Primary content panel | `#ffffff` |
| Muted surface | `--prism-surface-muted` | Secondary grouping and quiet controls | `#eef3f9` |
| Raised surface | `--prism-surface-raised` | Elevated panel or active layer | `#ffffff` |
| Navigation | `--prism-navigation` | Rail, header, or navigation sheet | `#ffffff` |
| Divider | `--prism-divider` | Hairline separation without heavy chrome | `#dce5f1` |

The aliases do not replace `--ws-*` or `--que-*`. They are a stable component-facing boundary. This prevents a future shell or theme migration from requiring a rewrite of every operational component.

## Operational signals

Signal color is never allowed to carry meaning by itself. Each signal requires visible text or an accessible label, and status meanings are not interactive controls.

| Signal | Operational meaning | Interaction rule | Announcement expectation |
|---|---|---|---|
| `action` | Commit, create, navigation selection, or focus | May be interactive | Button or labelled control |
| `live` | Synchronization, capacity, or live workline state | Status only | Polite status text |
| `attention` | Human review or follow-up required | Status only | Status text |
| `risk` | Due date, time window, or capacity conflict tightening | Status only | Status text |
| `completion` | Requested operation completed successfully | Status only | Status text |
| `failure` | Error, destructive condition, or irreversible action failure | Status only | Alert text |

Use `validatePrismSignalUsage()` in component-level contract tests when a new signal-bearing component is introduced. A finding is a development failure, not a runtime exception; the component should remain renderable while the test prevents the invalid pattern from shipping.

## Typography and data rhythm

Prism Control uses the existing scoped font aliases: Inter Tight for display and headings, Inter for body copy, and JetBrains Mono for labels and operational data. The data role uses tabular numerals so counts, times, currency, percentages, and identifiers do not shift columns as values change.

The spacing system is based on a 4px unit. The foundation pins 16px mobile gutters, 32px desktop gutters, 24px column gaps, 24px panel padding, and 48px section spacing. The mobile media rule reduces panel padding and column gaps without changing semantic meaning.

| Type role | Primary use | Numeral behavior |
|---|---|---|
| Display | Workspace page title or high-level outcome | Proportional |
| Heading | Panel and section hierarchy | Proportional |
| Body | Explanatory and helper copy | Proportional |
| Label | Compact metadata and section labels | Proportional |
| Data | Counts, dates, IDs, currency, percentages | Tabular, mono |

## Accessibility and resilience

The contract pins a 4.5:1 minimum contrast target for normal text and a 3:1 target for large text. Focus indicators require a 2px visible indicator with a 2px offset. The `data-contrast="more"` scope adds a hard outline around signal markers, while `data-transparency="reduced"` removes reliance on transparency and backdrop blur.

The foundation is CSS-variable based but includes opaque fallbacks. It does not require JavaScript, browser APIs, animation, network access, or a third-party theme service. If a signal token fails to resolve, the component remains legible through its text and accessible name; if CSS features such as backdrop blur are unavailable, reduced-transparency styles keep panels opaque.

## Required implementation pattern

A new workspace component should use the following pattern:

```tsx
<div
  className="workspace-panel"
  data-prism-signal="live"
  aria-label="Live capacity status"
>
  <span className="prism-type-label">Capacity</span>
  <strong className="prism-type-data">24 / 40</strong>
</div>
```

The marker must be paired with text or an accessible label. Do not use a signal marker as a standalone colored dot, do not use `live` or `failure` as a button color, and do not add a new raw hex value to a workspace component.

## Verification

`tests/unit/prism-control.test.ts` validates the closed vocabulary, signal misuse behavior, typography/data rhythm, token declaration coverage, operational alias inheritance, contrast hooks, and reduced-transparency hooks. The existing brand and typography suites are also run because Prism Control must extend, not fork, those contracts.
