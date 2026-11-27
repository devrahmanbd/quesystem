# Agent coordination — handoffs and scope declarations

This directory is the shared coordination surface for the agents working on
QUE (Muse, Codex, and any future explicitly assigned agent). It exists so
that parallel work on separate branches stays legible: who is doing what,
on which branch, with what evidence, and what each agent is asking of the
others and of the owner.

## Structure

```text
docs/handoffs/
├── README.md        # this policy — Muse is the sole writer
├── muse.md          # Muse's living handoff — Muse is the sole writer
├── codex.md         # Codex's living handoff — Codex is the sole writer
└── antigravity.md   # RESERVED — Antigravity's role is unassigned

.scope/
├── muse.json        # Muse's scope declaration — Muse is the sole writer
├── codex.json       # Codex's scope declaration — Codex is the sole writer
└── antigravity.json # RESERVED — unassigned
```

## Sole-writer rule

Every agent may **read** every handoff and scope file, but may **write only
its own** handoff and scope declaration. Muse additionally owns this
README and the repository `AGENTS.md`. Nobody edits another agent's files —
including to record an acknowledgment. Antigravity's files are reserved:
no responsibilities are invented for it until the owner assigns it a role.

## Scope declarations

Each agent declares the scope of its branch in its own `.scope/<agent>.json`
using the scope guard's declaration contract (`type`, `base`, `ownerNote`)
and runs the guard against it explicitly:

```bash
SCOPE_DECLARATION=.scope/muse.json bun run check:scope
```

The guard (`scripts/scope-guard/`) never infers an agent from a branch
name; the caller selects its declaration. An explicit selection that is
missing, malformed, invalid, or outside the repository fails closed. The
root `change-scope.json` is the legacy shared declaration: it is no longer
a shared write target. Scope types and their rule sets live in
`scripts/scope-guard/scope.config.json` — including `backend` (Muse's
surface) and `dashboard-ui` (Codex's authenticated-dashboard surface).

## What every handoff records

Each agent's living handoff (`<agent>.md`) records, for its current work:

- Current task and status.
- Branch, base SHA, and head SHA.
- Completed work, with commit references.
- Actual test commands run and their results (passed / failed / skipped /
  blocked / not run, distinguished).
- Evidence and known limitations — including what the evidence does *not*
  prove.
- Incoming and outgoing handoffs.
- Owner decisions and required authorizations.

## Directed handoffs

A directed handoff (one agent asking another, or the owner, for something)
is an explicit entry in the **sender's** handoff file with:

- Sender and recipient.
- Requested action.
- Reason and relevant evidence/finding.
- Acceptance criteria.
- Constraints and required authorization.
- Status: `PENDING`, `ACKNOWLEDGED`, `IN_PROGRESS`, `BLOCKED`, or
  `COMPLETE`.

The receiving agent acknowledges or answers **only in its own handoff
file**; the sender updates the entry's status when the response is read.

## Reading peer handoffs across branches

Separate branches do not share new commits automatically. Read a peer's
handoff directly from their remote branch — do not merge or cherry-pick
merely to read it:

```bash
git show origin/integration/que-home-reporting:docs/handoffs/codex.md
git show origin/muse-on-backend:.scope/muse.json
```

## A handoff is not authorization

A handoff — in either direction — is **not** permission to apply
migrations, alter staging or production, change live infrastructure,
install alerts or dashboards, merge branches, deploy, or resolve an owner
decision. Those require the owner's explicit authorization for that
operation, recorded as such.
