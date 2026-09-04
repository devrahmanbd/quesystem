# ADR 2026-09-04 — Classic Editor Rich-Text Engine

**Status:** Accepted · **Decides:** TODO.md step 8 · **Implementation lands:** TODO.md Phase H (step 144)

## Context

The classic-editor post experience (`/dashboard/cms`, §U3) needs rich text with bold/italic/strike, h2–h4, lists, blockquote, links, horizontal rule, and an HTML source view (`EDITOR_TOOLBAR_COMMANDS`, `CONTENT_EDITOR_CONTRACT_VERSION 1.0.0`). Hard constraints from the repo's contracts: SSR-safe hydration (no mismatch — Nitro SSR check), a closed sanitization story (XSS fuzz suite is a Phase H exit criterion, step 160), a11y with visible focus and keyboard shortcuts (step 159), and the §U4/code-splitting performance budget (step 103: editor JS must not load on public pages).

## Decision

**Tiptap 2 (open-source core: `@tiptap/core`, `@tiptap/starter-kit`, `@tiptap/extension-link` + ProseMirror).**

| Criterion | Tiptap (chosen) | Lexical | Hand-rolled contenteditable + `sanitizeHtml` |
|---|---|---|---|
| Sanitization model | **Schema-by-construction**: untrusted HTML parses INTO a closed ProseMirror schema; unknown nodes/marks/attrs are dropped, not filtered afterward. Proven in-repo: `tests/unit/content-editor-engine.test.ts` drops all 12 OWASP payload classes (script, iframe, js/data hrefs, handlers, svg, form, meta, object/embed, style exfiltration) and blocks protocol smuggling | Schema-driven too; comparable strength, but paste edge cases less documented | Filter-after-the-fact on mutable DOM; paste-path historically the leakiest surface in WP-era editors; would need continuous fuzz investment |
| SSR safety | Headless; editor mounts client-only behind a code-split boundary; source view is a plain textarea server-side → no hydration mismatch by construction | Headless; similar | Simplest |
| A11y | contenteditable semantics from ProseMirror + toolbar aria contract we add; validated at step 159 axe scan (deferred evidence) | Comparable | Weakest (selection/announcement handling is manual) |
| Bundle | ~170 KB gz core+starter-kit (vendor figure; measured on real build at step 103 before merge — installed footprint 10.2 MB unpacked, code-split from public pages) | ~30–40% smaller | ~0 |
| Mapping to our contract | 13 `EDITOR_TOOLBAR_COMMANDS` map 1:1 to marks/nodes; HTML source view = `generateHTML` (display-only, not on trust path) | Similar | Manual per command |
| Ecosystem risk | MIT core (no Pro account needed for MVP commands); React bindings stable | React 19 + TanStack SSR compatibility less proven in-tree | None |

**Rejected:** hand-rolled contenteditable — the sanitization and a11y burden contradicts the "stable simple system" goal; Lexical — its bundle advantage is real but the schema story ties, and React-19/TanStack-SSR integration is less proven in this tree.

**Trust path (explicit):** untrusted HTML → `generateJSON` (closed schema) → **JSON tree is the only persisted artifact** (autosave, revisions) → public rendering through QUE's own renderer. Tiptap's HTML serializer is display-only and not on the trust path.

**Re-evaluation triggers:** ProseMirror/Tiptap security advisory affecting the parse path; @tiptap/react incompatible with a React major upgrade; measured bundle breaching the step 103 budget.

## Evidence

- `tests/unit/content-editor-engine.test.ts` — 15 assertions: 12 attack classes dropped, legit formatting preserved, parse idempotence (autosave property), protocol-smuggling rejection.
- Dependencies recorded in `package.json` at decision time so the evidence test is runnable (implementation wiring is Phase H).
- Bundle-size figure is the vendor's; the measured number lands with step 103's budget run.
