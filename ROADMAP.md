# QUE — Rebuild Roadmap (Canonical Planning Document)

**Status:** Rebuilt 2026-11-15. This file restores the canonical roadmap.
The previous `ROADMAP.md` left the tree in commit `86a486e0`; the
lowercase `roadmap.md` that remained held an unrelated completed
database-backup task note and is retired by this rebuild (its report
lives at `docs/DATABASE-BACKUP-ANALYSIS.md`).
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
**Execution plan:** [`TODO.md`](./TODO.md) ·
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
unavailable. (This thesis was in the deleted roadmap and is restated
here deliberately.)

QUE reduces the mental work around availability, customers, staff,
resources, payment, reminders, follow-up, and recovery. One promise:
**a filled calendar.** Flat subscription, no take-rate on core
booking, no commission on a business's own clients.

## 2. Priority order (owner decisions, 2026-11-15)

1. **Step 0 — stabilise.** Certs, health check, secrets, staging.
   Nothing else starts until the database answers and staging exists.
2. **Booking core — prove it.** The booking write path, availability
   authority, cancellation, and reminders must be proven correct
   (database functions read, tests passing, zero double-bookings)
   before any new surface is built on top.
3. **Slice 1 — the SMS-first loop.** Online booking + SMS 2-step
   confirm + auto-release + waitlist backfill + deposits/card-on-file,
   on the QBX SMS path. Canada pilot (Ontario/BC salons/spas first).
4. **Channels.** QBX call handling, WhatsApp, Telegram, Discord
   (staff alerts first) — one comms layer, per-channel adapters.
5. **Agent booking.** The support agent exists; giving it a booking
   tool comes after the loop is proven, chat-first, approve-first.
6. **MCP.** Five tools (availability, expiring hold, book,
   reschedule/cancel, waitlist fill). Fresh build — no MCP server
   exists today, and marketing copy claiming one must be fixed.
7. **Attachments.** Website, marketing, and sales only where they
   touch bookings, and only if pilots ask. The all-in-one
   website→marketing→sales suite is a vision and roadmap, not MVP.

**Explicitly non-core** (owner decision 2026-11-15): voice, Telegram,
Discord, and MCP are unique and creative, but they are not the core
of the booking system. They sit behind booking-core correctness.

**Out of MVP:** voice IVR confirm as default, native apps,
EMR/charting, insurance billing, marketplace, memberships depth,
multi-location enterprise, AI scribe, Quebec/French (later).

## 3. Evidence rule (inherited from the archive programs)

No checkbox means "done" because a file, registry, route, or mock
exists. A step is complete only when it is wired to a canonical route
or service, backed by tests that prove the failure mode is handled,
observed at required viewports, and supported by a rollback path.
Claim levels used in this roadmap and in `TODO.md`:

- `code-read` — implementation bodies read, behaviour inferred.
- `test-passed` — the named suite passes in staging.
- `staging-observed` — exercised end-to-end in staging.
- `production-observed` — exercised in production.

Anything below `staging-observed` is not a delivery claim. The
Sep 2026 programs marked phases complete on local evidence; where
live production contradicts those marks, live production wins and
the item reopens here.

## 4. Current state (audited 2026-11-15, read-only)

Scale: 654 source files, ~165,000 lines, 164 routes, 93 server-function
files, 254 test files (pass state unknown — CI allows type errors).

**Real (code-read, needs test/staging proof):**

- Booking core design is database-authoritative: availability and
  admission through Postgres RPCs with transaction-scoped advisory
  locks, versioned cancellation RPCs, lifecycle enforced by RPC + RLS.
  RPC bodies not yet read; tests not yet run.
- Reminders: scheduled waves, idempotency keys, retry, per-company
  rate limits, consent-gated adapters. Genuinely well built.
- SMS/WhatsApp senders: real Twilio/UltraMsg REST calls from the
  reminder dispatcher; credentials per company in `company_secrets`.
  Production configuration unverified.
- Support agent: real ReAct loop (5-iteration cap, guardrails, human
  takeover) with six tools — ticket, callback, discovery, availability
  check, knowledge search, handoff. It cannot book.
- CMS/page builder, marketing site, SEO suite, enterprise governance:
  the most-built areas of the codebase.

**Absent (do not claim):**

- MCP server: none exists. Compare/marketing pages claiming a native
  MCP server are wrong and must be fixed.
- Voice/QBX runtime in QUE: contract + adapter slot only; no code
  dispatches calls. QBX itself is tested (owner statement); the
  QUE-to-QBX integration is thin.
- Telegram (1 mention), Discord (0), IVR (0), voice SDKs (none).
- Number inventory, usage metering, package/pay-as-you-go billing:
  no code. Fresh build.
- Shared Supabase client: 33 files create clients directly.

**Broken / undone (Step 0):**

- `/api/public/healthz` returns degraded/db-fail (since at least
  2026-11-14). Cause is in the Kong/JWT/PostgREST/plans chain.
- TLS: grafana/prometheus/demo/supabase.flamelearner expired, shield
  serves the wrong cert. Bitcart PEM expires 2026-11-23.
- Staging fully down; staging routes point at dead backends.
- Secrets exposed: hardcoded OpenRouter key in source AND in
  `TODO.md` AND in `SYSTEM.md`; GitHub token in the git remote URL;
  plaintext credentials in `/root/DEPLOYMNT_MAP.md`; root password
  shared in chat. All must be rotated with unique values.
- `/status` page always shows Operational; it does not query healthz.
- OpenResty/Caddy QUE static root points at a deleted path.
- Repo pollution: `.env` + 1.2 MB `database.backup` in the repo root,
  CI type-error bypass patches, three lockfiles, duplicated plugin
  trees, README describing a Lovable/Cloudflare deployment that is
  not production.

## 5. Phases and exit criteria

### Phase 0 — Stabilise (Step 0)

Exit: healthz `ok`; all served certs valid with renewal automation;
exposed secrets rotated and removed from docs/URLs/source; staging
restored and mirroring production; MCP marketing copy fixed;
`getBookingConfig` tenant scoping verified; CI strict (typecheck
blocking) with a green baseline recorded.

### Phase 1 — Prove the booking core

Exit: booking RPC bodies read and reviewed; booking-authority specs
pass in staging; zero double-bookings under concurrent-admission
tests; cancellation/reschedule/no-show paths exercised; one shared
Supabase client; Stripe test-key run passes in staging (Stripe is
untested as of 2026-11-15).

### Phase 2 — Slice 1: the SMS-first loop (Canada pilot)

Exit: 3 pilot businesses run 2–4 weeks on the loop (book → 2-step
SMS confirm → remind → attend, or decline → release → waitlist
offer → refill, deposits on the loop); confirmation rate, refill
speed, no-show rate, and staff hours measured; zero double-bookings;
at least 2 of 3 pilots willing to pay. QBX is the SMS path;
Twilio scaffolding reconciled to one path only.

### Phase 3 — Channels + inbox

Exit: QBX call handling (hours routing, missed-call SMS text-back,
after-hours answering with AI disclosure + human handoff); WhatsApp
via approved templates; Telegram opt-in; Discord staff alerts;
unified inbox with consent, fallback order, and metering. No
press-1 IVR confirm as default.

### Phase 4 — Agent booking + MCP

Exit: agent books through the same admission RPCs with an audit log
and human handoff; 5 MCP tools live behind scopes/rate limits;
approve-first default for agent actions beyond pilots.

### Phase 5 — Attachments (only where pilots ask)

Website as booking page + simple site from the existing builder;
marketing only where it touches bookings (rebooking, win-back,
review requests); sales only as client history + follow-up.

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
- **Human review** on auth, billing, and telephone code. No
  blue-green/canary claims until a second instance exists.
- **When docs disagree with source code, source code wins** — and the
  doc is updated in the same commit.

## 7. Open decisions (not blocking Phase 0–1)

Beachhead order confirmation; CAD tier numbers ($29/$79/$199 in code,
currency undecided); WhatsApp provider route; QBX full-call start
trigger; agent approve-first default beyond pilots; release deadline
and waitlist hold length; Canadian number sourcing + CASL wording.
