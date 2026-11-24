# QUE execution roadmap

[PRODUCT-PHASES.md](PRODUCT-PHASES.md) defines the phase names, boundaries and approval criteria. This roadmap orders implementation within each phase.

## PHASE 01 — CORE

1. Establish a trustworthy baseline for health, credentials, staging, CI and recovery. See [outstanding obligations](TODO-REMAINING.md).
2. Prove serialized admission, authoritative availability, versioned lifecycle, cancellation and waitlist recovery in isolated staging. Keep provider messaging optional to the core loop.
3. Complete the owner and staff workflows, then prove customer and role scopes, range-complete Calendar and responsive behavior. See [MVP](MVP.md).

## PHASE 02 — STANDARD

Reconcile the governed and legacy authoring paths. Verify drafts, previews, publishing, version rollback, forms and media before opening their respective workflows. Prove public routes, domains and embeds separately. See [Standard execution](TODO-EXPANDED-MVP.md).

## PHASE 03 — EXPANSION

Prove channel and provider prerequisites before enabling SMS confirmation, calls or automated delivery. Validate external integrations and workflows independently. Keep owner Agent and MCP in readiness until scoped actions and audit are proven. See [Future](Future.md).

Cross-phase engineering and the original execution IDs are mapped in the [product phase crosswalk](docs/product-phase-crosswalk.md). The release owner approves each phase based on evidence.

## Historical record

> Superseded product scope and sequencing. The retained text records prior decisions, evidence and open obligations. Its phase labels are historical identifiers.

<details>
<summary>Original planning record</summary>

# QUE — Roadmap: what needs to be done

**Status:** Rebuilt 2026-11-16. This file supersedes the 2026-11-15
rebuild (commit 3446270c). It is the forward plan: the work ahead,
in order, with exit criteria. What the MVP is and what is already
built lives in [`MVP.md`](./MVP.md); everything beyond the MVP lives
in [`Future.md`](./Future.md).
**Repository:** `devrahmanbd/quesystem` (note: older docs say
`quesystem2` — that name is wrong; the remote and the repo are
`quesystem`.)
**Product:** QUE — a booking-led operating system for appointment
businesses (clinics, salons, studios first). Booking CMS + page
builder + messaging, self-hosted.
**Live deployment:** https://que.qubickle.com/ (pre-beta rewrite:
TanStack Start + Redis + OpenResty + Caddy + self-hosted Supabase.
Not production-ready for real businesses yet.)
**Constitution:** [`SYSTEM.md`](./SYSTEM.md) ·
**Execution detail:** [`TODO.md`](./TODO.md) Part A (detailed
checklist; if it conflicts with this roadmap, this roadmap wins and
TODO.md is updated in the same commit) ·
**Archives:** [`TODO-PHASES-1-12.md`](./TODO-PHASES-1-12.md) (Aug 2026
12-phase program, incl. the booking-continuity reset) ·
[`TODO-EXPANDED-MVP.md`](./TODO-EXPANDED-MVP.md) (Sep 2026 content-platform
program) · [`REPORT.md`](./REPORT.md) (Sep 11 storefront audit).

---

## 1. Thesis (unchanged since August 2026)

QUE's immediate MVP is a **booking-operations product**, not a generic
CMS, a broad automation suite, a public API platform, or an
autonomous-calling product. The dashboard must reveal usable
capabilities — not a menu of planned modules or dormant routes — and
unready capabilities must be absent, read-only, or expressly
unavailable. (This thesis was in the deleted roadmap; the wording is
verified verbatim from
`docs/roadmap-content-operations-reconciliation-2026-08-27.md`. The
same document records Tracks C/D/E — embed, content, and SEO
expansion — as first-class work in the original promise; they return
gated, as Phase 5 attachments, in [`Future.md`](./Future.md).)

QUE reduces the mental work around availability, customers, staff,
resources, payment, reminders, follow-up, and recovery. One promise:
**a filled calendar.** Flat subscription, no take-rate on core
booking, no commission on a business's own clients.

## 2. Priority order (owner decisions, 2026-11-15)

1. **Step 0 — stabilise.** Certs, health check, secrets, staging,
   backups, copy-to-proof, CI. Nothing else starts until the
   database answers and staging exists.
2. **Phase 1 — prove the booking core.** The booking write path,
   availability authority, cancellation, and reminders must be
   proven correct (database functions read, tests passing, zero
   double-bookings) before any new surface is built on top.
3. **Phase 2 — Slice 1, the SMS-first loop.** Online booking + SMS
   2-step confirm + auto-release + waitlist backfill +
   deposits/card-on-file, on the QBX SMS path. Canada pilot
   (Ontario/BC salons/spas first).
4. **Phase 3 — channels.** QBX call handling, WhatsApp, Telegram,
   Discord (staff alerts first) — one comms layer, per-channel
   adapters. Unified inbox. Number billing.
5. **Phase 4 — agent booking + MCP as a product.** The support
   agent exists; giving it a booking tool comes after the loop is
   proven, chat-first, approve-first. MCP ships only after the
   existing server is verified (see §5).
6. **Phase 5 — attachments.** Website, marketing, and sales only
   where they touch bookings, and only if pilots ask.

**Explicitly non-core** (owner decision 2026-11-15): voice, Telegram,
Discord, and MCP are unique and creative, but they are not the core
of the booking system. They sit behind booking-core correctness.

**Out of the plan until their triggers fire:** see
[`Future.md`](./Future.md) — native apps, EMR/charting, insurance
billing, marketplace, memberships depth, multi-location enterprise,
AI scribe, Quebec/French, full website/marketing/sales suite, voice
IVR confirm as default, QBX-as-PBX-product.

## 3. Evidence rule (inherited from the archive programs and the ledgers)

No checkbox means "done" because a file, registry, route, or mock
exists. A step is complete only when it is wired to a canonical route
or service, backed by tests that prove the failure mode is handled,
observed at required viewports, and supported by a rollback path.

The repo already governs claims through three ledgers, and this
roadmap inherits them rather than replacing them:
[`docs/claim-ledger.md`](./docs/claim-ledger.md) (marketing claims:
softened / roadmap / kept, with evidence required to upgrade),
[`docs/content/00-content-truth-ledger.md`](./docs/content/00-content-truth-ledger.md)
(capability vocabulary: Verified / Implemented-environment-dependent /
Contracted / Staged / Planned / Prohibited), and
[`docs/content/evidence-and-claim-ledger.md`](./docs/content/evidence-and-claim-ledger.md)
(verified / conditional / contracted / planned / blocked). The
governing rule, from the ledgers: a claim graduates only when the
evidence is satisfied AND the ledger is updated first — never the
page alone.

Claim levels used in this roadmap, [`MVP.md`](./MVP.md), and
[`TODO.md`](./TODO.md), mapped to the ledger vocabulary:

- `code-read` — implementation bodies read, behaviour inferred.
  (Ledger: Contracted at best.)
- `test-passed` — the named suite passes in staging.
- `staging-observed` — exercised end-to-end in staging.
  (Ledger: Verified, environment-dependent.)
- `production-observed` — exercised in production. (Ledger: Verified.)

Anything below `staging-observed` is not a delivery claim. The
Sep 2026 programs marked phases complete on local evidence; where
live production contradicts those marks, live production wins and
the item reopens here. (Fairness note from the 2026-11-16 corpus
analysis: the Sep-10 program's files do exist — the gap is evidence
of behaviour, not missing artifacts.)

## 4. Where we stand (summary — full verified state in MVP.md §2)

Audited 2026-11-15 (read-only), corrected 2026-11-16. Booking-core
design is database-authoritative and reminders are genuinely well
built; SMS/WhatsApp sending is real code; the support agent is real
but cannot book; an MCP server implementation and an SDK exist but
are unverified and unhosted; CMS/builder/marketing/SEO/governance
are the most-built areas. Number billing, metering, a shared
Supabase client, voice runtime, Telegram, Discord, and IVR do not
exist in QUE. Launch blockers still open: healthz degraded, broken
TLS (Bitcart PEM expires 2026-11-23), staging down, secrets
unrotated (doc copies removed by commit 3446270c; source + history
remain), static `/status`, deleted static root, non-strict CI, repo
pollution. The 2026-11-15 rebuild fixed the roadmap/TODO/README/
SYSTEM doc set itself; those items are resolved and are not
re-listed as open work below.

## 5. Phases and exit criteria

### Phase 0 — Stabilise (Step 0)

Work: rotate the exposed OpenRouter key + all other exposed secrets;
fix TLS + renewal automation; pin down the healthz failure; restore
staging; fix the OpenResty static root; verify backups actually run
+ one restore drill; fix copy to match proof (ledger-first, incl.
the MCP row + triage of MCP-mentioning docs/SEO); verify
`getBookingConfig` tenant scoping; wire `/status` to healthz or
remove it; re-enable strict CI; repo cleanup (`.env`,
`database.backup`, bypass patches, one lockfile, plugin trees,
superseded deployment guides, phantom references).
Exit: healthz `ok`; all served certs valid with renewal automation;
exposed secrets rotated and removed from docs/URLs/source; staging
restored and mirroring production; backups verified; copy matches
proof with the ledger updated; `getBookingConfig` tenant scoping
verified; CI strict (typecheck blocking) with a green baseline
recorded.

### Phase 1 — Prove the booking core

Work: read the booking RPC bodies; booking-authority specs green in
staging (reuse the failure-matrix drills); one shared Supabase
client; Stripe test-key run in staging; resurrect E0/E1
booking-continuity items and re-verify each; input validation on the
public agent endpoint; verify the existing MCP server (build, tests,
handler bodies, registry-vs-surface decision) for claims purposes
only — shipping MCP is Phase 4.
Exit: booking RPC bodies read and reviewed; booking-authority specs
pass in staging; zero double-bookings under concurrent-admission
tests; cancellation/reschedule/no-show paths exercised; one shared
Supabase client; Stripe test-key run passes in staging (Stripe is
untested as of 2026-11-15); MCP verification recorded in the claim
ledger.

### Phase 2 — Slice 1: the SMS-first loop (Canada pilot)

Work: QBX SMS adapter replacing the working Twilio call site (one
telephony path only); two-step confirm + auto-release + waitlist
backfill; deposits/card-on-file; pilot scorecard + 3 pilots, 2–4
weeks.
Exit: 3 pilot businesses run the loop (book → 2-step SMS confirm →
remind → attend, or decline → release → waitlist offer → refill,
deposits on the loop); confirmation rate, refill speed, no-show
rate, and staff hours measured; zero double-bookings; at least 2 of
3 pilots willing to pay.

### Phase 3 — Channels + inbox

Work: QBX call handling (hours routing, missed-call SMS text-back,
after-hours answering with AI disclosure + human handoff); WhatsApp
via approved templates; Telegram opt-in; Discord staff alerts;
unified inbox with consent, fallback order, and metering; number
package / pay-as-you-go billing.
Exit: one thread per customer across channels; consent enforced;
missed calls always produce a text-back; no message silently
dropped; no press-1 IVR confirm as default.

### Phase 4 — Agent booking + MCP as a product

Work: agent booking tool through the same admission RPCs, with audit
log and human handoff; MCP as a shipped product — adopt the existing
19-tool registry or rebuild the planned 5-tool surface (owner
decision), scopes + rate limits, hosted endpoint with deploy +
monitoring proof.
Exit: agent books through the same admission RPCs with an audit log
and human handoff; MCP tools live behind scopes/rate limits;
approve-first default for agent actions beyond pilots; claim ledger
updated before any shipped claim.

### Phase 5 — Attachments (only where pilots ask)

Work: website as booking page + simple site from the existing
builder; marketing only where it touches bookings (rebooking,
win-back, review requests); sales only as client history +
follow-up.
Exit: each attachment ships only on pilot evidence, as its own
decision.

## 6. Standing rules

- **Caddy is production-only.** Developer/developing agents must not
  touch it. OpenResty is the path for development work, with zero
  downtime for other services.
- **Case-sensitive system.** Filenames, domains, and SNI are
  case-sensitive. This file is `ROADMAP.md` (uppercase); the retired
  lowercase `roadmap.md` must not be recreated.
- **No secrets in docs, code, prompts, or chat.** Keys live in
  `platform_settings` or environment only. Never paste a credential
  into chat or a command — histories retain values.
- **Ledger first for copy.** No marketing, docs, or SEO claim
  changes without updating the claim ledger first, per its own
  rules.
- **Human review** on auth, billing, and telephone code. No
  blue-green/canary claims until a second instance exists.
- **When docs disagree with source code, source code wins** — and the
  doc is updated in the same commit.

## 7. Open decisions

Not blocking Phase 0–1 unless marked: beachhead order confirmation;
CAD tier numbers ($29/$79/$199 in code, currency undecided); MCP
adopt-vs-rebuild + which surface ships (blocks Phase 4 and the MCP
claims in Phase 1); QBX full-call start trigger (proposed: pre-seed
AND ≥2 pilots asking for after-hours answering, OR material
after-hours missed-call volume); WhatsApp provider route; agent
approve-first default beyond pilots; release deadline and waitlist
hold length; Canadian number sourcing + CASL wording. Repo
decisions, not product phases: PR #5 (refactor-public-ui branch,
"complete marketing site redesign") — merge, rebase, or abandon;
removing the `skills/` plugin trees (4,836 files) from the repo;
adding a `docs/` index for the 224 files. Rebuild + restart to serve
the October code (downtime decision) is the owner's call.

</details>
