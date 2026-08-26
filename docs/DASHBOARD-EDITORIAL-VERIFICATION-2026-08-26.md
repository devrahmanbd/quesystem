# Dashboard Editorial Workspace Verification — 2026-08-26

## Scope

This increment establishes the first **minimal editorial workspace** treatment for the authenticated QUE dashboard. It applies a quiet shell and compact operational hierarchy to the Overview, Bookings, Content, and Recovery surfaces. It does not change booking mutations, tenant resolution, permissions, data models, Recovery task authority, or any durable side-effect process.

The only new customization is a **personal presentation preference**. It is browser-scoped, reversible, schema-bounded, and conservative by default. It cannot create a tenant preference, grant permission, alter a booking, or change an operational workflow.

## Rendered behavior

| Area | Verified behavior |
|---|---|
| Authenticated shell | Paper-like navigation and a low-chrome top bar replace the high-signal shell treatment while retaining route labels, focus states, and active-route indication. |
| Overview | A single visible route title remains. Decorative horizon treatment and duplicate framing are removed; the governed booking decision, summary, quick actions, and schedule remain visible. |
| Bookings | The primary operational list retains its real filters, statuses, actions, empty/error handling, and direct route boundary under a more compact header. |
| Content and Recovery | The previously compact task-first hierarchy remains accessible under the shared editorial shell; the Recovery no-automation and data-unavailable disclosures remain intact. |
| Personal density | The account-menu preference is keyboard-accessible, persisted only as a bounded personal presentation value, and degrades to the readable default when browser storage is absent or invalid. |

## Evidence run

| Check | Result | Notes |
|---|---|---|
| `tests/unit/workspace-editorial-contract.test.ts` | Passed | Covers bounded personal density semantics and non-authority guarantees. |
| `tests/e2e/dashboard-populated-visual.spec.ts` — desktop | Passed | Validated the populated Overview and Bookings view at the fixture’s desktop viewport, including the density control and 44 px navigation target. |
| `tests/e2e/dashboard-populated-visual.spec.ts` — mobile | Passed | Validated the populated Overview and Bookings view at the fixture’s phone viewport without horizontal overflow. |
| Content and Recovery fixture runs | Passed earlier in this candidate cycle | Verified the shared compact hierarchy on desktop and phone before the final CSS was narrowed to the same scoped editorial treatment. |
| `pnpm run build` | Passed | Final clean candidate build completed after the scoped stylesheet restoration. |
| `git diff --check` | Passed | No whitespace errors in the candidate diff. |

> Browser attempts on an additional isolated local server failed first because the sandbox exhausted temporary inodes, then because that server aborted during SSR compilation under memory pressure. These were environment-capacity failures, not promoted as product validation. The final desktop and phone checks passed against the healthy local server serving this exact delivery worktree.

## Known non-blocking repository warnings

The build continues to surface pre-existing warnings that are outside this UI increment: Vite’s `__dirname` config warning, two dashboard files without route exports, bracketed `.svg`/`.xml` route parameter warnings, and deprecated `inputValidator()` server-function calls. This increment neither suppresses nor resolves them.

## Publish boundary

This evidence supports a GitHub candidate only. It does not establish behavior on the Germany host. Deployment and production-account verification remain user-controlled.
