# QUE Accessibility Audit — Public Site and Workspace

**Audit date:** 21 August 2026  
**Scope:** 21 public routes at mobile and desktop breakpoints; workspace design tokens and source-level editor controls.  
**Standard used:** WCAG 2.x contrast thresholds for normal-size text: **AA 4.5:1** and **AAA 7:1**.[1]

## Executive summary

The public site completed a repeatable browser audit across **42 rendered route/breakpoint combinations**: 21 public routes at mobile and desktop dimensions. The audit found **zero release-blocking public keyboard, structural-semantic, accessible-name, focus-indicator, or measured-action-contrast issues** after remediation. The two recorded advisories are expected test-target omissions for the desktop-only navigation call to action at mobile width; the mobile navigation uses a distinct interaction rather than rendering that desktop selector.

The workspace color-token audit evaluated **44 foreground/background combinations** and the primary booking-search placeholder. It found **zero failures for normal-size WCAG AA text**. The lowest measured normal-text pair is `--ws-subtle` on `--ws-surface-muted` at **5.08:1**, which passes AA but not AAA. The booking search placeholder is **6.72:1**, passing AA for normal text.

This is a high-confidence automated accessibility result, not a claim of universal or legal “full WCAG compliance.” A literal assistive-technology test with VoiceOver, NVDA, or Orca and a real authenticated test session remains a required release activity because automated browser semantics cannot reproduce every screen-reader interaction or every data-dependent workspace state.

## Audit coverage and method

| Surface | Coverage | Method | Result |
|---|---|---|---|
| Public routes | `/`, features, Why QUE, pricing, solutions, platform, resources, security, contact, blog, docs, policies, and legal routes | Playwright-backed DOM, keyboard, semantic, and computed-style checks | 42 route/breakpoint renders; 0 blockers |
| Keyboard flow | First focus target, skip-link activation, 16 subsequent Tab stops, focus visibility | Keyboard-driven browser interactions and computed focus-style inspection | 0 focus-loss or invisible-focus blockers |
| Screen-reader compatibility | Page title, one `main`, heading count, landmark presence, names for interactive controls, `aria-controls` target validity, bypass-link target | Browser accessibility-semantic inspection | 0 blockers |
| Public action contrast | Repaired buttons and links at mobile and desktop widths | Computed foreground/background colors and WCAG contrast calculation | 12 measurements; all pass AA |
| Workspace token system | Shared Signal Atlas workspace text, status, action, and placeholder color pairs | Source-level WCAG color calculation from `src/styles.css` | 44 pairs; 0 AA normal-text failures |
| Workspace editor controls | Placeholder-only page-builder fields | Source review and code remediation | Explicit accessible names added |

The repeatable public audit command is:

```bash
BASE_URL=http://127.0.0.1:4173 pnpm run test:qa:public-a11y
```

Final result:

```text
results: 42
contrast measurements: 12
blockers: 0
advisories: 2 (expected desktop-only CTA target absent at mobile width)
```

## Public-action contrast inventory

Each listed measurement was recorded at both mobile and desktop widths with the same computed values. **AAA** below means AAA for normal-size text; all entries also pass AA.

| Route / control | Foreground | Surface | Ratio | WCAG AA | WCAG AAA |
|---|---:|---:|---:|---|---|
| Global “Start with QUE” CTA | `#07111f` | `#d7ff38` | **16.46:1** | Pass | Pass |
| Booking-engine documentation link | `#2d6516` | `#edf2f0` | **6.22:1** | Pass | Not AAA |
| Why QUE self-hosting control link | `#d2ff3f` | `#07111f` | **16.34:1** | Pass | Pass |
| Documentation-card action | `#2d6516` | `#edf2f0` | **6.22:1** | Pass | Not AAA |
| Journal “Read the story” link | `#2d6516` | `#edf2f0` | **6.22:1** | Pass | Not AAA |
| Solutions resource-card link | `#07111f` | `#edf2f0` | **16.74:1** | Pass | Pass |

The original navigation issue was a cascade that changed the intended dark foreground on the lime CTA to white. The navigation action now has contrast-safe foreground and icon inheritance rules that override generic public-link styling, with a visible keyboard-focus treatment.

## Public keyboard and semantic findings

The public audit now verifies the following on every tested route:

| Requirement | Result |
|---|---|
| Document title present | Pass |
| Exactly one primary content landmark | Pass |
| Exactly one page-level `h1` | Pass |
| First keyboard target is the canonical bypass link | Pass |
| Activating “Skip to content” moves **focus** to `main#que-main-content` | Pass |
| Initial keyboard traversal stays on interactive elements | Pass |
| Visible keyboard targets expose a detectable focus indicator | Pass |
| Visible form controls have programmatic names | Pass |
| `aria-controls` references point to mounted targets | Pass |
| Closed mobile documentation drawer does not leave hidden controls tabbable | Pass |

## Remediations completed

| Area | Remediation |
|---|---|
| Bypass navigation | Consolidated public routes on one root-owned skip link and a canonical `main#que-main-content` target; activation explicitly moves focus into main content. |
| Documentation drawer | Closed mobile drawer is inert and removed from the Tab order; open state uses dialog semantics. |
| Multi-location interaction | Removed an invalid `aria-hidden` wrapper from working role-selector buttons. |
| Public focus treatment | Added a resilient public `:focus-visible` safeguard, including the journal route’s separate shell. |
| Public action contrast | Repaired navigation CTA, navigation surface/link states, booking-engine and Why QUE links, docs cards, journal links, Solutions cards, and skip-link treatment. |
| Workspace editor controls | Added explicit `aria-label` values for FAQ, testimonial, review, archive, map, social-link, footer, copyright, custom-CSS, and shortcode fields that previously relied on placeholders alone. |

## Workspace and dashboard contrast assessment

The workspace audit uses the Signal Atlas tokens declared under `.que-workspace` and treats all pairs as normal-size text.

| Token category | Range across workspace surfaces | AA normal text | AAA normal text |
|---|---:|---|---|
| Primary ink `--ws-ink` | 14.33–16.74:1 | Pass | Pass |
| Muted text `--ws-muted` | 6.05–7.07:1 | Pass | Mixed |
| Subtle text `--ws-subtle` | 5.08–5.93:1 | Pass | Not AAA |
| Lime action text `--ws-action` | 13.99–16.34:1 | Pass | Pass |
| Strong lime `--ws-action-strong` | 11.13–12.99:1 | Pass | Pass |
| Aqua live status `--ws-live` | 9.99–11.67:1 | Pass | Pass |
| Coral danger status `--ws-danger` | 5.86–6.85:1 | Pass | Not AAA |
| Booking-search placeholder | 6.72:1 on `--ws-surface` | Pass | Not AAA |

The current source audit reported **no low-contrast normal-text or placeholder failures**. Status colors remain appropriate as text where paired with the approved dark workspace surfaces; they should not be used as the sole non-text signal for a critical state, because color alone is not an accessible status mechanism.

Run the repeatable workspace token audit with:

```bash
pnpm run test:qa:workspace-contrast
```

Final result:

```text
pairs: 44
failingNormalTextPairs: 0
```

## Authenticated runtime limitation

The dashboard semantic harness intentionally did **not** report its early missing-landmark results as product defects. Its available local owner browser state was scoped to a different origin than the audit server, so the client-only authentication guard rendered its loading/permission state rather than a proven signed-in workspace. The intended `TeamShell` source already provides the real workspace `<main>` landmark.

Before production deployment, run the workspace browser audit against an approved disposable owner account whose storage state matches the target origin. Do not use a customer account or real customer data for this test.

```bash
BASE_URL=http://localhost:4321 \
PLAYWRIGHT_STORAGE_STATE=tests/.artifacts/owner.json \
pnpm run test:qa:workspace-a11y
```

## Required manual assistive-technology release check

Automated semantic checks support screen-reader compatibility but are not a substitute for operating a screen reader. Before shipping, execute this manual matrix using disposable test data:

| Platform | Assistive technology | Minimum flows |
|---|---|---|
| macOS + Safari | VoiceOver | Public navigation disclosure, skip link, contact form errors, docs search/drawer, CTA activation. |
| Windows + Firefox or Chrome | NVDA | Same public flows plus owner dashboard navigation, page-builder controls, dialogs, and validation messages. |
| Linux + Firefox | Orca, if part of supported operations | Public navigation, keyboard focus, landmarks, and docs drawer. |

Record announced names, roles, state changes, error messages, and focus location. Any mismatch between the announcements and visible intent should be logged as an accessibility defect and remediated before release.

## Release recommendation

The public interface is ready to proceed through the browser release gate from an automated keyboard, semantics, and measured-action-contrast perspective. The workspace’s token system has no measured AA normal-text or placeholder failures, and confirmed page-builder naming gaps have been repaired. Final release approval remains conditional on a real authenticated browser run with an origin-matched disposable owner session and the manual assistive-technology matrix above.

## References

[1]: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html "W3C WCAG 2.2: Contrast (Minimum)"
