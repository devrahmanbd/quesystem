# QUE Core MVP

The MVP is **PHASE 01 — CORE** under [PRODUCT-PHASES.md](PRODUCT-PHASES.md). Its job is to make the appointment business operational.

The critical loop is service setup → authoritative slots → serialized booking admission → authorized confirmation → completed, cancelled or no-show → release and eligible waitlist recovery. Customer management tokens, staff permissions, and expected versions preserve the same authority. Lifecycle must work with external delivery disabled.

## MVP release checks

- Verify real owner and staff workflows and independently test delegated grants or explicitly report them blocked.
- Prove company-local scheduling, availability, overlap, cancellation, release, waitlist response and admission under concurrency.
- Verify customer visibility, cross-tenant denial, role-specific actions and reproducible browser evidence.
- Apply the cross-phase release gates in the [constitution](SYSTEM.md) and resolve or explicitly accept the [remaining obligations](TODO-REMAINING.md).

Provider messaging, SMS confirmation, voice, Agent and MCP are EXPANSION. CMS, website authoring and embeds are STANDARD. Payments and deposits may support Core only where provider and lifecycle evidence permit them. A payment success claim requires actual verification. See the [product phase crosswalk](docs/product-phase-crosswalk.md) for current scope and evidence.

## Historical record

> Superseded product scope and sequencing. The retained text records prior decisions, evidence and open obligations. Its phase labels are historical identifiers.

<details>
<summary>Original planning record</summary>

# QUE — MVP: complete definition for launch

**Status:** Merged 2026-11-16 from the roadmap, TODO, development plan,
Canada brief, Slice 1 spec, codebase audit, deep read, and markdown
corpus analysis. This is the launch document: what the MVP is, what
is built, what still needs doing, and what gates launch.
**Repository:** `devrahmanbd/quesystem`.
**Product:** QUE — a booking-led operating system for appointment
businesses (clinics, salons, studios first). Booking CMS + page
builder + messaging, self-hosted. Pre-beta rewrite: TanStack Start +
Redis + OpenResty + Caddy + self-hosted Supabase.
**Live deployment:** https://que.qubickle.com/ (not production-ready
for real businesses yet).
**Forward plan:** [`ROADMAP.md`](./ROADMAP.md) ·
**Beyond MVP:** [`Future.md`](./Future.md) ·
**Execution detail:** [`TODO.md`](./TODO.md) Part A ·
**Constitution:** [`SYSTEM.md`](./SYSTEM.md)

---

## 1. What the MVP is

One promise: **a filled calendar.** One loop, and everything else
serves it:

book → confirm (2-step SMS) → remind → attend,
or decline → release the slot → offer it to the waitlist → refill.
Deposits and card-on-file sit on the loop, not beside it.

**Beachhead (proposed, awaiting owner confirmation):** solo/small
salons, spas, lash/nail, and barbers in Ontario/BC hit by Fresha
pricing; then studios fatigued by Mindbody contracts who need
appointment (not class-pack) booking; then RMT/wellness solos priced
out of Jane's capped tier, only if charting needs are minimal.
English only. Quebec and public GP clinics are deferred (see
[`Future.md`](./Future.md)). Do not fight Jane head-on as a clinic
record system.

**Pricing:** flat subscription, no take-rate on core booking, no
commission on a business's own clients, month-to-month, free export,
Fresha/Square CSV import. Tiers in code are $29/$79/$199 per month;
the currency is undecided (CAD decision open). Numbers and traffic
are metered separately: a business buys a number package or pays as
you go. The AI agent is a separate add-on later, never bundled into
core booking pricing.

**Evidence base (summary; full report held with the project record):**
Reddit/forum/review analysis, sources read 2026-11-15. Owners'
evidenced preference is 2-step SMS confirmation, deposits/card-on-file,
and waitlist backfill; almost no owner pull was found for voice IVR
confirm/cancel. Platform no-show data says 1–5%, not 30% — the pitch
is recovered slots + predictable bills. The strongest cross-platform
grievance is marketplace-attribution fees charged on clients the owner
sourced themselves (Fresha/Booksy/Vagaro/Mindbody). Counts are
approximate, not a census; Canada owner voice was thin. Validation is
build-and-measure, not 1-to-1 surveys (owner redirect 2026-11-15).

## 2. What is built

Evidence levels (see [`ROADMAP.md`](./ROADMAP.md) §3): `code-read`
means implementation bodies were read; `test-passed` means the named
suite passes in staging; `staging-observed` / `production-observed`
mean exercised end to end. Anything below `staging-observed` is not
a delivery claim. Scale: 655 source files, ~165,000 lines, 165 route
files, 93 server-function files, 254 test files (pass state unknown).

### Built — code-read, needs test/staging proof

- **Booking core design.** Availability and admission through
  Postgres RPCs with transaction-scoped advisory locks, versioned
  cancellation RPCs, lifecycle enforced by RPC + RLS. RPC bodies
  not yet read; tests not yet run. One smell open: `getBookingConfig`
  reads `staff_availability` unfiltered — confirm RLS scopes it per
  tenant, and filter in the query regardless.
- **Reminders.** Scheduled waves, idempotency keys, retry with
  backoff, per-company rate limits, consent-gated adapters.
  Genuinely well built. Unverified: `company_secrets` rows
  populated, cron actually running in production.
- **SMS/WhatsApp senders.** Real Twilio/UltraMsg REST calls from
  the reminder dispatcher; credentials per company in
  `company_secrets` (confirm encryption). Production configuration
  unverified. The MVP telephony path is QBX, not Twilio — the
  Twilio call site must be reconciled so only the QBX path can
  send (see §3.3).
- **Support agent.** Real ReAct loop (5-iteration cap, guardrails,
  human takeover) with six tools: ticket, callback, discovery,
  availability check, knowledge search, handoff. It cannot book.
  The public agent endpoint has no input validation today.
- **Payments surface.** Stripe provider is real (tenant BYO keys +
  platform Connect onboarding, checkout, deposit/full/none).
  Stripe is UNTESTED (owner-confirmed). Platform mode reads
  `STRIPE_SECRET_KEY` from environment only, and the service env
  shows no Stripe key — platform Stripe likely throws in
  production until the runtime source is resolved.
- **CMS/page builder, marketing site, SEO suite, enterprise
  governance.** The most-built areas of the codebase. Surface
  exists; behaviour unverified.
- **Public API v1.** Routes exist (availability, bookings,
  customers, event-types, schedules, webhooks) and the API doc
  matches the routes. Behaviour unverified.
- **MCP server implementation + SDK.** `apps/mcp-server` exists:
  hand-rolled JSON-RPC 2.0, stdio + Streamable HTTP transports,
  19-tool registry, scope enforcement, rate limiting, tests.
  `packages/que-sdk` exists (client, embed, webhook). Status:
  IMPLEMENTED, UNVERIFIED, UNHOSTED. Builds, test passes, handler
  behaviour (do tools reach API v1?), and any deployment are all
  unproven; no built output exists and the docs pages 404. Docs
  and SEO copy present it as shipped and hosted — that must be
  corrected to match the proof before launch (see §3.2). This
  corrects the earlier "MCP absent" verdict, which was wrong: the
  audits never inventoried `apps/` or `packages/`.
- **Ops scripts.** Canary nginx config, deploy/DR/time-machine
  scripts, migration-safety linter, and five failure-simulation
  scripts all exist. None has been run against production.
- **Embeddable booking, calendar sync surface, RBAC/SCIM/SAML
  surface, observability surface.** Existence only; behaviour
  unverified.

### Built — verified live

- Edge serving: HAProxy :443 → OpenResty (primary) / Caddy
  (fallback). QUE homepage returns 200 (September 16 build — the
  checkout is newer than the running build; a rebuild + restart is
  downtime and needs its own decision). Framique up. QBX frontend
  up (Next.js, localhost:3010). QBX itself is tested (owner
  statement).

### Not built — do not claim

- Number inventory, usage metering, package/pay-as-you-go billing:
  no code. Fresh build.
- One shared Supabase client: 33 files create clients directly.
- Voice/QBX runtime in QUE: contract + adapter slot only; no code
  dispatches calls. The QUE-to-QBX integration is thin.
- Telegram (1 mention), Discord (0 mentions), IVR (0), voice SDKs
  (none).
- Native WhatsApp Business API channel with approved templates
  (the UltraMsg sender exists; a native channel does not).

### Broken / undone — launch blockers, see §3

- `/api/public/healthz` returns degraded/db-fail. Cause is in the
  Kong/JWT/PostgREST/plans chain; the database itself answers.
- TLS: grafana/prometheus/demo/supabase.flamelearner expired, shield
  serves the wrong cert. Bitcart PEM expires 2026-11-23.
- Staging fully down; staging routes point at dead backends.
- Secrets exposed: hardcoded OpenRouter key in source and git
  history (doc copies removed by commit 3446270c); GitHub token in
  the git remote URL; plaintext credentials in the deployment map;
  root password shared in chat. All must be rotated with unique
  values. Rotation alone neutralises every copy.
- `/status` page always shows Operational; it does not query healthz.
- OpenResty/Caddy QUE static root points at a deleted path.
- CI allows type errors (bypass patches in repo root); no green
  baseline recorded.
- Repo pollution: `.env` + 1.2 MB `database.backup` in the repo
  root, three lockfiles, duplicated plugin trees.

## 3. What needs to be done before launch

### 3.1 Step 0 — stabilise (blocking everything else)

- [ ] **Rotate the exposed OpenRouter key** at OpenRouter; remove
  the hardcoded fallback from source. History scrub is a separate
  owner decision (see `AGENTS.md` no-rewrite rule).
- [ ] **Rotate all other exposed secrets** with unique per-service
  values; remove secrets from docs, URLs, and process args.
  Rotating Supabase/JWT values needs coordinated app + Supabase
  config updates together.
- [ ] **Fix TLS.** Renew supabase.flamelearner + demo, issue shield
  fresh, rebuild bitcart + framebase HAProxy PEMs from
  already-renewed certbot live certs, `chmod 600` PEMs, reload
  `haproxy.service` only. Restore renewal automation
  (`certbot.timer` inactive).
- [ ] **Pin down the healthz failure** in the Kong/JWT/PostgREST/
  plans chain. Read-only pindown prepared; never use keys from the
  deployment map for testing.
- [ ] **Restore staging** (Supabase stack + app) mirroring
  production via OpenResty, or remove the staging routes pointing
  at dead backends. No billing/telephony testing in production.
- [ ] **Fix the QUE static root** on the OpenResty side to
  `/opt/quesystem2/.output/public`. Caddy side is the product
  owner's (no-touch rule for developing agents).
- [ ] **Verify backups actually run.** The DR runbook describes
  daily snapshots + WAL archiving; no execution evidence has been
  checked. Verify backup records and run one restore drill.
- [ ] **Fix copy to match proof** (ledger-first: update
  [`docs/claim-ledger.md`](./docs/claim-ledger.md) before any page,
  per its own rules). MCP: implementation exists, unverified,
  unhosted — downgrade shipped/hosted claims in docs, SEO, compare
  pages, and the developers dashboard. Voice, WhatsApp, and
  compliance claims likewise. Triage the 34 MCP-mentioning docs
  and 16 SEO files; most governance docs are fine as written.
- [ ] **Verify `getBookingConfig` tenant scoping** (see §2).
- [ ] **Wire `/status` to healthz or remove it.**
- [ ] **Re-enable strict CI.** Remove the `tsc` bypass patches,
  make typecheck blocking, record a green baseline (typecheck +
  unit + booking-authority specs).
- [ ] **Repo cleanup.** Remove `.env` + `database.backup`, remove
  CI-bypass patch files, keep one lockfile (pnpm), remove
  duplicated `skills/ruflo` plugin trees, mark the stale deployment
  guides superseded (PRODUCTION-DEPLOYMENT-GUIDE, GUIDE.md,
  PERMANENT-HOSTING-RUNBOOK — they describe Docker/nginx/PM2, not
  production), clean the 8 phantom PLAN.md/TODO-HARDENING.md
  references outside TODO.md.
- [x] **Full codebase audit + decisive deep read.** DONE 2026-11-15
  (read-only). Firm verdicts recorded in §2 and in
  [`ROADMAP.md`](./ROADMAP.md). The MCP verdict from that audit
  was corrected 2026-11-16 (see §2).

### 3.2 Phase 1 — prove the booking core

- [ ] **Read the booking RPC bodies** from `supabase/migrations`
  (availability, admission, count/limits, overlap/clash/round-robin,
  cancel_*, management-token lookup). Verify advisory locks, overlap
  handling, and idempotency. Read-only script prepared.
- [ ] **Booking-authority specs green in staging.** Concurrent
  admission (zero double-bookings), cancellation/reschedule/no-show
  transitions, version-conflict handling, DST boundaries, retry and
  duplicate-request behaviour. Reuse the existing failure-matrix
  drills (`docs/failure-matrices.md` + `scripts/failure-*.ts`).
- [ ] **One shared Supabase client module.** Migrate the 33 direct
  call sites; keep config in one place.
- [ ] **Stripe test-key run in staging.** Resolve the
  `STRIPE_SECRET_KEY` runtime source first; test checkout, deposit,
  refund, and webhook paths with test keys only.
- [ ] **Resurrect the booking-continuity items** from
  `TODO-PHASES-1-12.md` E0/E1 (state-transition invariants,
  idempotency keys, durable outbox/inbox, governed recovery queue,
  reconciliation, failure drills) — re-verify each against current
  code before counting it done.
- [ ] **Input validation on the public agent endpoint.**
  `sendCustomerMessage` has no validator today; add Zod validation
  and confirm rate limiting.
- [ ] **Verify the existing MCP server (claims only — shipping MCP
  is a Phase 4 decision, see [`ROADMAP.md`](./ROADMAP.md)).**
  Build it, run its tests, read the tool-handler bodies (do tools
  reach API v1?), reconcile the 19-tool registry against the
  planned 5-tool MVP surface (adopt or rebuild — owner decision),
  and record the outcome in the claim ledger. Launch-blocking only
  in the sense that no MCP claim may ship ahead of this proof.

### 3.3 Phase 2 — Slice 1: the SMS-first loop (Canada pilot)

Behaviour spec: SMS-first Build Slice 1 v1.2 (held with the project
record; v1.3 pending the §2 MCP correction). Behaviour: book →
2-step SMS confirm → remind → attend, or decline → release →
waitlist offer → refill, deposits on the loop.

- [ ] **QBX SMS adapter** replacing the working Twilio call site in
  the reminder dispatcher; one telephony path only (reconcile the
  Twilio scaffolding so only the QBX path can send). QBX is the
  telephony system (owner decision 2026-11-15); businesses buy a
  number package or pay as you go.
- [ ] **Two-step confirm + auto-release + waitlist backfill** with
  expiring holds, consent/CASL recording, and dispute-evidence
  export.
- [ ] **Deposits / card-on-file** with policy consent, waiver log,
  and the Stripe paths proven in §3.2.
- [ ] **Pilot scorecard + 3 pilots, 2–4 weeks** (ON/BC salons/spas
  first). See §4 for the go/kill rules.

## 4. Launch gates

All must hold before the MVP is offered to real businesses:

1. Healthz `ok`; all served certs valid with renewal automation;
   exposed secrets rotated; staging mirrors production; CI strict
   with a green baseline recorded.
2. Booking RPC bodies read and reviewed; booking-authority specs
   pass in staging; zero double-bookings under concurrent-admission
   tests; cancellation/reschedule/no-show paths exercised.
3. Copy matches proof: the claim ledger is updated first, and no
   page claims MCP, voice, WhatsApp-native, or compliance
   capabilities ahead of evidence.
4. Stripe test-key run passes in staging.
5. Pilot scorecard (3 businesses, 2–4 weeks): SMS confirm rate,
   reply split, declined slots released + time to refill, no-show
   rate before/after, recovered bookings, double-bookings (= 0),
   reminder delivery actually measured, staff hours saved, human
   handoffs, complaints.
6. **Go rule:** no double-bookings, clear no-show drop or clear
   recovered bookings, and ≥2 of 3 pilots willing to pay for the
   booking loop. **Kill rule:** if the loop does not clearly cut
   no-shows or recover bookings staff would have missed, pause and
   re-scope before adding phone.

## 5. Explicitly out of MVP

Voice IVR confirm as default, full AI front-desk answering, native
apps, EMR/charting, insurance billing, marketplace, memberships
depth, multi-location enterprise, AI scribe, full website/marketing/
sales suite, Quebec/French, Discord customer channel, QBX call
handling (hours routing, after-hours voice), agent booking, MCP as
a shipped product. Each lives in [`Future.md`](./Future.md) with its
trigger. Voice, Telegram, Discord, and MCP are not core of the
booking system (owner decision 2026-11-15) — they sit behind
booking-core correctness.

## 6. Open decisions blocking launch

Beachhead order confirmation; CAD tier numbers; MCP adopt-vs-rebuild
+ which surface the claims describe; Canadian number sourcing + CASL
wording; release deadline and waitlist hold length defaults. The
full open-decisions list, including post-MVP items, is in
[`ROADMAP.md`](./ROADMAP.md) §7.

## 7. Standing rules (summary — full text in ROADMAP.md §6)

Caddy is production-only (never touched by developing agents);
OpenResty is the dev path; the system is case-sensitive; no secrets
in docs, code, prompts, or chat; human review on auth, billing, and
telephone code; no blue-green/canary claims until a second instance
exists; when docs disagree with source code, source code wins and
the doc is updated in the same commit; copy changes update the claim
ledger first.

</details>
