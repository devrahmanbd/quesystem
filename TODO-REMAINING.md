# QUE remaining work and verification debt

[PRODUCT-PHASES.md](PRODUCT-PHASES.md) controls prioritization. The ledger below is preserved as recorded, with historical counts and identifiers. Checked entries remain evidence claims to verify where the ledger says so.

| Active classification | How to carry the existing obligations forward |
|---|---|
| PHASE 01 — CORE | Booking authority, calendar and availability, services, customers, team, lifecycle, cancellation, recovery and waitlist admission |
| PHASE 02 — STANDARD | CMS, builder, content, media, SEO, forms, domains and embed authoring and release |
| PHASE 03 — EXPANSION | SMS delivery and confirmation channel, communications, calls, workflows, external integrations, Agent and MCP |
| Cross-phase engineering | Step 0, deployment, security, tenant isolation, credentials, migrations, CI, accessibility, testing, observability and stabilization |

Use the [product phase crosswalk](docs/product-phase-crosswalk.md) to resolve mixed workstreams. Historical SMS delivery work is never a prerequisite for the Core release merely because it was listed under the earlier MVP. Keep any Core obligation in a mixed entry, including confirmation-state correctness.

## Historical record

> Superseded product scope and sequencing. The retained text records prior decisions, evidence and open obligations. Its phase labels are historical identifiers.

<details>
<summary>Original planning record</summary>

# TODO-REMAINING.md — What is left, verified against the code

**Date:** 2026-11-16 (Asia/Dhaka). **HEAD:** `4ca2f46e`, clean, checkout in sync
with GitHub `main`. **Running service:** still the Sep 16 `.output` build —
disk and service are on different versions until a rebuild + restart (downtime,
not authorized).

**Why this file exists:** on 2026-11-16 the owner dismissed the TODO.md created
in chat as evidence — checkboxes may be blindly marked — and ordered every
checkbox in TODO.md (GitHub + codebase) and everything connected to it checked
against the code itself, with partial work marked partial. This file is that
record. It does not trust any checkbox. Every verdict below comes from
read-only SSH verification runs over the repo at HEAD, plus test runs in a
scratch copy (never on the production checkout).

**Method — three read-only runs, 2026-11-16 12:00–12:09 Dhaka:**
1. Code verification of every Part B claim (file existence + content greps +
   live reality). One method defect: several patterns used basic-regex
   alternation and returned false zeros; every affected check was marked
   UNVERIFIED, never FALSE, and re-run corrected.
2. Full verification: checkbox census of all four docs, connected-surface
   inventory (30 files citing TODO.md, ~30 code comments citing TODO steps),
   corrected `grep -E` re-run of every invalid check, E0/E1 continuity greps,
   and a scratch-copy vitest run of 4 test files (40/40 passed).
3. Final pass: cited-file sweep of the archive phases (all 33 named files
   exist), marketing word counts, fuzz payload structure, whole-tree console-UI
   search, CHECKLIST code anchors, scratch-copy runs of the 2 remaining test
   files (10/10 passed), the FULL unit suite, and a `vite build` attempt.

**Scope:** `TODO.md` (Parts A + B), `TODO-PHASES-1-12.md`,
`TODO-EXPANDED-MVP.md`, `CHECKLIST.md`, plus code comments citing TODO steps
and docs citing TODO.md. Whole tree minus `node_modules`, `.output`, `.git`,
`skills/` (vendored plugin trees — separate whole-tree decision).

**Evidence rule (inherited from ROADMAP.md):** a step is done only when wired
to a canonical route or service, backed by tests proving the failure mode,
observed in staging or production, and supported by a rollback path. File
existence alone is never "done". Verdicts used here:

- **OPEN** — not started, or no code/behaviour found.
- **PARTIAL** — part done, part missing. Each PARTIAL entry says what is done
  and what is missing. Do not read PARTIAL as "nearly done" without reading
  the missing half.
- **FALSE** — a checked claim the code contradicts. The work (or the claim)
  must be redone or corrected.
- **UNVERIFIED** — could not be proven either way in these runs; the blocker
  is named, not guessed.
- **SUPERSEDED** — the item as written is obsolete; its substance lives
  elsewhere. Not remaining work.
- **DONE (verified)** — code + behaviour evidence observed. Listed in §6 only.

---

## Summary counts

| Document | Checked | Unchecked | Total |
|---|---|---|---|
| TODO.md (Part A + Part B) | 54 | 28 | 82 |
| TODO-PHASES-1-12.md | 240 | 177 | 417 |
| TODO-EXPANDED-MVP.md | 200 | 0 | 200 |
| CHECKLIST.md | 0 | 25 | 25 |
| **Total** | **494** | **230** | **724** |

**Headline, after checking the code instead of the boxes:**

- Of TODO.md Part B's 53 checked claims: **33 hold, 15 are partial, 2 are
  false, 2 are unproven (the build), 1 is superseded.** The checked boxes
  overstated completion, but the underlying code is far more real than the
  dismissal feared: the full unit suite passes (2,599 passed, 9 skipped,
  0 failed) and the console/DR surfaces the first run marked missing exist
  as dedicated files, not in the named file.
- Of the 177 unchecked PHASES items, most are **proof, not code**: guarded
  security suites and rehearsal evidence that can only be produced on a
  disposable target. The code machinery is largely present; the evidence
  runs were never done.
- EXPANDED-MVP's 200 checked steps have a real implementation surface behind
  them. Remaining work there is proof, not a rebuild.
- All 25 CHECKLIST items are unchecked and were never run as live checks.
  Code anchors exist for most; the health-endpoint item **fails live**.

---

## 1. Remaining from TODO.md Part A — 28 open, 1 done

Part A is the current program (Step 0 + Phases 1–5). Only **0.11** (audit +
deep read) is done. Two items are PARTIAL. Two items carry wording defects
from before the MCP correction — the work remains, the wording must not be
followed literally (see 0.7, 4.2).

### Step 0 — Stabilise

- [ ] **0.1. Rotate the exposed OpenRouter key. OPEN.** Hardcoded fallback
  constant still in `src/lib/ai/openrouter-client.server.ts` (2 refs at the
  12:00 check). Doc copies were removed by commit `3446270c`; the source
  copy and git history remain. Done requires: rotate at OpenRouter, remove
  the fallback from source, keys only in `platform_settings`/environment.
- [ ] **0.2. Rotate all other exposed secrets. OPEN.** Root password,
  plaintext credentials in `/root/DEPLOYMNT_MAP.md`, API key in a process
  command line. The git-remote token was replaced by the owner on 2026-11-16;
  revocation of the old token is unconfirmed. Done requires: unique
  per-service values, secrets out of docs/URLs/process args, coordinated
  Supabase/JWT rotation with app + Supabase configs together.
- [ ] **0.3. Fix TLS. OPEN.** No fix run has happened. Live state unchanged:
  expired certs (grafana/prometheus/demo/supabase.flamelearner), shield
  serving the wrong cert, bitcart served PEM expires **2026-11-23**,
  `certbot.timer` inactive, some PEMs world-readable. Done requires the
  runbook scope: renew supabase.flamelearner + demo, issue shield fresh,
  rebuild bitcart + framebase PEMs from renewed live certs, `chmod 600`,
  reload `haproxy.service` only, restore renewal automation. No Caddy touch.
- [ ] **0.4. Pin down the healthz failure. OPEN.** `/api/public/healthz`
  still returns 503 `degraded/db fail` (db_ms 171 at 12:00, db_ms 41 at
  12:07). The failure is in the Kong/JWT/PostgREST/plans chain; the exact
  link is still unproven. Done requires: the read-only pindown naming the
  failing link, then the fix. Do not test with keys from the deployment map.
- [ ] **0.5. Restore staging. OPEN.** No listeners on 8005/8084, no staging
  containers, at both 12:00 and 12:07 checks. OpenResty still routes
  staging hosts at dead backends. Done requires: staging Supabase + app
  restored mirroring production via OpenResty, or the staging routes
  removed.
- [ ] **0.6. Fix the QUE static root (OpenResty side). OPEN.** OpenResty and
  Caddy still point at `/root/remix-of-que/.output/public`, which does not
  exist. Done requires: OpenResty root fixed to
  `/opt/quesystem2/.output/public`. The Caddy side is the product owner's
  (no-touch rule).
- [ ] **0.7. Fix false MCP marketing copy. OPEN — wording defect.** The item
  as written says the MCP server "does not exist". That is wrong: an MCP
  server implementation exists at `apps/mcp-server` (19-tool registry, both
  transports, auth, rate limit) and an SDK at `packages/que-sdk`. What is
  false is the copy presenting MCP as **shipped/hosted/verified** (docs,
  marketing pages, SEO guide, claim ledgers carry no MCP row). Done
  requires: ledger-first copy fix across the full claim surface, per the
  corrected wording in the TODO sync draft. Do not follow the item's
  "remove until Phase 4 delivers one" wording literally.
- [ ] **0.8. Verify `getBookingConfig` tenant scoping. OPEN.** The unfiltered
  `staff_availability` read is still in `booking.functions.ts` (1 ref).
  RLS scoping per tenant is unverified. Done requires: confirm RLS scopes
  it, and filter in the query regardless.
- [ ] **0.9. Wire `/status` to healthz or remove it. OPEN.** `status.tsx`
  head read in the full run: hardcoded `systems` array, static JSX, emerald
  "Operational" badge, no loader/fetch (1 healthz ref, 4 Operational refs).
  It always shows Operational while healthz fails. Done requires: wire it
  to healthz or remove the page.
- [ ] **0.10. Re-enable strict CI. PARTIAL.** Done part: the `tsc` bypass
  patch files (`0001`/`0002`) were removed by commit `4ca2f46e`. Missing:
  typecheck is still non-blocking (8 non-blocking markers; `tsc` in
  `ci.yml` + `security-pr.yml`), and no green baseline (typecheck + unit +
  booking-authority specs) has been recorded. The unit suite is now proven
  green (see §6); typecheck and the booking-authority specs are not.
- [ ] **0.12. Repo cleanup. PARTIAL.** Done part: patch files removed
  (`4ca2f46e`), README rewritten to production truth (`3446270c`). Missing:
  `.env` + `database.backup` still in the repo root, all 3 lockfiles still
  present (bun/pnpm/npm), duplicated `skills/` plugin trees still present
  (separate whole-tree decision), and the pushed README still carries
  defects (TLS-spec file that does not exist, `tsgo` instruction with no
  tsgo in the repo, unverified `(164+ tests)` and `localhost:8080` claims).
  Also missing and unnamed in the item as written: stale-guide marking
  (`PRODUCTION-DEPLOYMENT-GUIDE.md`, `GUIDE.md`,
  `PERMANENT-HOSTING-RUNBOOK.md`) and phantom-ref cleanup (see §2, item
  3.3). `patch_chunks.py` is deliberately kept: it is wired into
  `build:production`; removing it is a separate build decision.

### Phase 1 — Prove the booking core

- [ ] **1.1. Read the booking RPC bodies. OPEN.** RPC bodies in
  `supabase/migrations` have not been read. The booking core's
  DB-authoritative design (advisory locks, overlap/clash, versioned
  cancellation) is proven at the call-site level only. Done requires:
  reading `availability_slots_authoritative`, admission,
  `count_service_bookings`, overlap/clash/round-robin, `cancel_*`, and
  `booking_by_management_token`, verifying locks, overlap handling, and
  idempotency.
- [ ] **1.2. Booking-authority specs green in staging. OPEN.** Blocked on
  staging (0.5). No concurrent-admission / transition / DST / retry proof
  exists. The unit suite passing does not cover this: these specs need a
  disposable database target.
- [ ] **1.3. One shared Supabase client module. OPEN.** 33 files still call
  `createClient` directly; no shared module migration has happened.
- [ ] **1.4. Stripe test-key run in staging. OPEN.** Stripe is untested
  (owner-confirmed). `STRIPE_SECRET_KEY` is absent from the service env
  names, so the runtime source must be resolved first. Test keys in
  staging only, never production. Checkout, deposit, refund, webhook
  paths all unproven.
- [ ] **1.5. Resurrect the booking-continuity items (E0/E1). OPEN —
  substantial code present, evidence missing.** The E1 machinery is largely
  in the tree (see §3: outbox/inbox 49 refs, recovery queue 70 refs,
  reconciliation 34 refs, advisory locks in 20 migration spots, all 5
  failure scripts exist). What is missing is the re-verification of each
  item against current code and the disposable-target evidence. Do not
  count any E1 item done until that evidence exists. E0 governance
  artifacts (delivery ledger, release checklist) mostly do not exist.
- [ ] **1.6. Input validation on the public agent endpoint. OPEN.**
  `sendCustomerMessage` still has the identity function as its validator
  (0 try/catch in `conversation.functions.ts`, re-confirmed). Done
  requires: Zod validation + confirmed rate limiting.
- [ ] **1.7 (sync draft only, not in the pushed TODO.md). MCP verification
  for claims only. OPEN.** The MCP server's build, tests, and handler
  reachability to API v1 are unproven; it is not deployed on the running
  app (`/docs/mcp` and `/developers/mcp-server` both 404). This item
  exists only in the local TODO sync draft — it was never pushed. Done
  requires: build + test the package, prove or disprove handler
  reachability, and correct the claims to match. Shipping MCP is Phase 4.

### Phase 2 — Slice 1: the SMS-first loop (Canada pilot)

All four items are OPEN. None has started. The Slice 1 spec is at v1.3
draft (local only, awaiting approval); v1.2 must not be handed over (wrong
on MCP). Slice 1 is gated on healthz (0.4): do not start until healthz is
ok or the pindown names the failing link.

- [ ] **2.1. QBX SMS adapter. OPEN.** The Twilio call site works; no QBX
  adapter replaces it, and the Twilio scaffolding has not been reconciled
  to one path.
- [ ] **2.2. Two-step confirm + auto-release + waitlist backfill. OPEN.**
  Reminder waves, idempotency, and retry machinery exist (see audit); the
  confirm/release/backfill loop as one behaviour, with CASL consent
  recording and dispute-evidence export, is unbuilt/unproven.
- [ ] **2.3. Deposits / card-on-file. OPEN.** Blocked in part on 1.4
  (Stripe paths unproven). Policy consent, waiver log, and dispute export
  unbuilt as a loop.
- [ ] **2.4. Pilot scorecard + 3 pilots. OPEN.** No pilots, no scorecard
  runs. Go rule: zero double-bookings, clear no-show drop or recovered
  bookings, ≥2 of 3 pilots willing to pay.

### Phase 3 — Channels + inbox

All four items are OPEN. No channel code beyond the existing Twilio/UltraMsg
senders and the contract-only telephony provider. Number inventory, usage
metering, and package/PAYG billing code do not exist anywhere in the tree.

- [ ] **3.1. QBX call handling. OPEN.** Hours routing, missed-call SMS
  text-back, after-hours answering with disclosure + handoff. Gated by the
  start trigger (undecided). No press-1 IVR confirm as default.
- [ ] **3.2. WhatsApp / Telegram / Discord. OPEN.** WhatsApp sender exists
  via UltraMsg REST; approved templates + 24h window handling unproven.
  Telegram: 1 mention in code. Discord: 0 mentions. Both are fresh builds;
  Discord is staff alerts first.
- [ ] **3.3. Unified inbox. OPEN.** An inbox route exists
  (`dashboard.inbox.tsx`) and a conversation engine exists; the unified
  cross-channel inbox with badges, consent, fallback order, and metering
  is not built.
- [ ] **3.4. Number package / pay-as-you-go billing. OPEN.** No number
  inventory, metering, or package billing code exists.

### Phase 4 — Agent booking + MCP

- [ ] **4.1. Agent booking tool. OPEN.** The agent is a real ReAct loop with
  exactly 6 tools and **no booking tool**. Done requires: a booking tool
  through the same admission RPCs, with audit log and human handoff.
- [ ] **4.2. MCP server. OPEN — wording defect.** The item as written says
  "Fresh build; no MCP code exists today." Wrong: the server exists (see
  0.7). The corrected work is Phase 4 **adopt-or-rebuild**: verify the
  existing 19-tool registry (see 1.7), then adopt it or rebuild the
  planned 5-tool surface (availability, expiring hold, book,
  reschedule/cancel, waitlist fill) with scopes + rate limits. The
  adopt-vs-rebuild decision is for the owner, after 1.7.

### Phase 5 — Attachments

- [ ] **Website as booking page + simple site. OPEN.** Only where pilots
  ask. The page builder exists; the "website as booking page" packaging,
  rebooking/win-back/review-request marketing, and client-history sales
  follow-up are not packaged as Slice/Phase 5 scope.

---

## 2. Remaining / reopened from TODO.md Part B — 19 of 53 checked claims

Part B's 53 checked claims were re-judged against code. **33 hold** (listed
in §6). The 19 below do not hold as checked. Each states the evidence and
what "done" requires. The remaining item, **11.5, is SUPERSEDED** (see end
of this section) and is not remaining work.

### FALSE — code contradicts the checked claim (2)

- [ ] **3.3. Phantom refs removed. FALSE.** `PLAN.md` is still cited in 11
  files and `TODO-HARDENING.md` in 10 files (whole-tree count, corrected
  run). Done requires: removing or correcting every phantom reference, or
  restoring the referents — then a zero-count re-check.
- [ ] **5.4. Regenerate Supabase types. FALSE.** Generated types
  (`src/sdk/types.ts`) contain 0 `visitor_personas` and 0
  `conversation_sessions` — none of the 6 AI tables from migration
  `20260910000000` is in the generated types. The migration exists and
  holds (5.1/5.2); the type regeneration never landed. Done requires:
  running `scripts/gen-db-types.mjs` and verifying all 6 tables appear.

### PARTIAL — part holds, part fails (15)

- [ ] **2.3. Feed/sitemap route warnings addressed. PARTIAL — first-run
  verdict corrected.** The 12:00 run marked this FALSE on a faulty file
  search ("no such route files"). The final pass proves the route files
  exist: `tenant-sitemap.$slug[.]xml.ts`, `sitemap[.]xml.ts`,
  `news-sitemap[.]xml.ts`, `tenant-robots.$slug.ts`,
  `tenant-robots.$slug[.]txt.ts`. What is done: the routes exist. What is
  missing: proof of zero route-scanner warnings, which needs a successful
  build (see 2.4/11.4 — currently blocked on a stale `node_modules`). The
  `$slug[.]svg.ts` variant was not found; confirm whether it ever existed
  or was renamed.
- [ ] **3.1 / 3.2. Doc renames (permissions + availability). PARTIAL.**
  Done part: `BUGS.md` carries the new references (1 ref each, 0 stale).
  Missing part: the renames also named `ROADMAP.md`, which was absent from
  the tree when the claim was checked; the ROADMAP.md that exists now is
  the 2026-11-16 rewrite, which does not carry the old content. Done
  requires: confirming no stale `permissions.ts` /
  `availability.functions.ts` references remain in current docs (one grep
  over current docs), then closing or superseding both items explicitly.
- [ ] **4.2. AI key console in `/root`. PARTIAL.** Done part: key handling
  exists in lib code — `OPENROUTER_API_KEY` in exactly 2 src files
  (`openrouter-client.server.ts`, `platform-settings.functions.ts`) and
  Test-OpenRouter probe refs in 4 src files; `platform_settings` is a real
  config source. Missing part: the `/root` console UI itself — `root.tsx`
  has 0 `OPENROUTER_API_KEY` refs and 0 `platform_settings` refs, and no
  whole-tree search in these runs located the key-management UI in another
  route. Done requires: locating the console UI (or building it), proving
  read/write + probe behaviour in staging. Note: the live key must never
  go back into docs; the "pre-configured key" sub-claim is satisfied by
  rotation (Part A 0.1), not by documentation.
- [ ] **4.3. Key registration in `platform-settings.server.ts`. PARTIAL.**
  Done part: registration + cache invalidation exist — but in
  `platform-settings.functions.ts`, not the named `.server.ts` file (31
  lines, 0 key refs; cache-invalidation refs in the named file: 1).
  Missing part: nothing behavioural is proven missing; the defect is the
  citation. Done requires: correcting the citation to the real file, or
  moving the registration to the named file — owner's call — plus a
  staging proof that updating the key invalidates the cache.
- [ ] **7.3. Discovery question engine. PARTIAL.** Done part: the
  `ask_discovery_question` tool exists (3 refs) and is wired into the
  action-tools registry. Missing part: question quality — no test or
  review in these runs proves the questions are contextual/creative per
  the spec (skin type, group size, urgency). Done requires: a review pass
  over generated questions against the spec examples, or a test asserting
  them.
- [ ] **8.1. Action tools call the authoritative RPC. PARTIAL.** Done part:
  all 6 tools exist; E.164 validation exists (10 refs); the availability
  tool exists. Missing part: `check_availability_slots` does **not** call
  `availability_slots_authoritative` (0 refs in `action-tools.server.ts`)
  as the spec requires — it queries through another path. Done requires:
  rewiring the tool to the authoritative RPC (or proving the current path
  is equivalent), plus a test proving final-admission parity.
- [ ] **9.2. Conversation engine error handling. PARTIAL.** Done part: all
  5 named functions exist (`sendHumanAgentMessage`, `toggleHumanTakeover`,
  `updateSessionTriage`, `submitMessageFeedback`, logging). Missing part:
  the file has 0 try/catch — no error handling — and the public endpoint
  has no input validation (see Part A 1.6). Done requires: error handling
  + validation, proven by failure-mode tests.
- [ ] **10.2. Merchant support queue. PARTIAL — narrowed by the final
  pass.** Done part: the queue pages exist; takeover refs (15) and triage
  refs (14) exist; realtime wiring exists whole-tree (a `use-realtime`
  hook, 3 refs, plus a root ref) — the first run's "no realtime" finding
  was scoped to the wrong file. Missing part: the auditory chime file
  (`/audio/support-chime.mp3`) does not exist anywhere in the tree, and
  the live-feed behaviour (WebSocket updates driving the transcript) was
  never observed running. Done requires: adding the chime (or removing the
  claim) and a staging observation of the live feed + takeover toggle.
- [ ] **10.3. `/root` moderation console. PARTIAL — narrowed by the final
  pass.** Done part: the functionality is distributed across dedicated
  files, not in `root.tsx` — takeover refs in
  `support-moderation-panel.tsx` (9), dataset-download button text present
  in the same panel, moderation refs (4) and gauges (2) in `root.tsx`,
  `exportRlhfDataset` in the panel + exporter. Missing part: a single
  global cross-tenant monitor console as specified, and the realtime
  chime/badge behaviour in that console, were not proven as one surface.
  Done requires: either proving the distributed surfaces satisfy the spec
  as a console (staging walkthrough), or consolidating the citation to the
  real files and closing the gap explicitly.
- [ ] **11.1. Fuzz suite: "30+ payloads". PARTIAL — tests pass, count
  unproven.** Done part: the suite exists and passes (6 tests, final
  pass F1), covering injection payloads, extraction/leakage, benign
  queries, distress escalation, uncertainty, and grounding. Missing part:
  the "30+" payload count was never directly counted — a crude
  payload-string count found 10 lines, which measures line layout, not
  array size. Done requires: counting the `promptInjectionPayloads` array
  directly and either proving 30+ entries or correcting the claim to the
  real number.
- [ ] **12.2. Rollback circuit breaker. PARTIAL — code yes, deployment
  no.** Done part: rollback/breaker code exists (50 refs across scripts +
  ops). Missing part: **nothing is deployed** — single `que.service` on
  :3100, 0 blue/green containers, 0 canary refs in HAProxy/OpenResty
  configs, production deploys via systemd, not the canary pipeline. The
  breaker cannot trip on infrastructure that does not exist. Done
  requires: a deployment-architecture decision (canary on this host, or a
  different zero-downtime design for the systemd setup) and then the
  breaker wired to real probes. Do not count the code refs as deployment.
- [ ] **14.1. Canary pipeline script. PARTIAL.** Done part: the script
  exists with snapshot/docker/percentage steps and GREEN/smoke/soak refs
  (6), and its simulation test passes (14.3). Missing part: the pipeline
  has never run against real infrastructure (see 12.2) — no real canary
  shift has ever happened. Done requires the same deployment decision as
  12.2, then a real (non-simulation) run.
- [ ] **17.2. `/root` DR console. PARTIAL — citation wrong, surface
  exists.** Done part: DR/snapshot console surfaces exist as dedicated
  routes — `dashboard.recovery.tsx` (11 refs), `dashboard.bookings.tsx`
  (15), `admin.system.tsx` (3), `dashboard.reliability.tsx` (3). The
  first run's verdict was scoped to `root.tsx` (0 refs) and missed them.
  Missing part: the one-click snapshot / restore-drill actions and vault
  metrics display were not individually verified as working controls.
  Done requires: a staging walkthrough proving the actions, or an explicit
  citation correction to the real routes.
- [ ] **17.3. Release evidence. PARTIAL.** Done part: 9 evidence files exist
  under `docs/evidence/`, including one Sep-10 DR rehearsal evidence pair.
  Missing part: contents were never vetted in these runs, and no release
  evidence exists for the current HEAD. Done requires: vetting the 9 files
  and producing a release-evidence record for the actual release revision.

### UNVERIFIED — the build (2)

- [ ] **2.4 / 11.4. `vite build` with zero warnings/errors. UNVERIFIED —
  blocked, not failed.** The final-pass build attempt in a scratch copy
  failed on one error: Rolldown could not resolve `framer-motion`,
  imported by `src/routes/features.tsx`. `framer-motion` was added to
  `package.json` by the Oct 1 Jules merges; the scratch copy symlinked
  the production checkout's `node_modules`, which predates that
  dependency (Sep 16 install). This proves the **environment is stale**,
  not that the code fails to build. Done requires: a fresh install
  (`pnpm`/`bun` install per the one-lockfile decision in 0.12) in a
  scratch copy or staging, then a full build with the warning count
  recorded. Never run the build on the production checkout — it would
  rewrite the live `.output`.

### SUPERSEDED (1, not remaining work)

- **11.5. Update ROADMAP.md §8.** FALSE when checked (ROADMAP.md was absent
  from the tree). Now superseded: ROADMAP.md exists (rebuilt 2026-11-16,
  merged in `ac1261ef`) and MVP.md §2 + the merged ROADMAP carry the
  agent/MCP placement in corrected form. The §8 update as written will
  never be done because the document it targeted no longer exists in that
  form. No action required beyond this note.

---

## 3. Remaining from TODO-PHASES-1-12.md — 177 unchecked

Line numbers are the source file's (`TODO-PHASES-1-12.md`, 1,023 lines).
Items are grouped by section; wording is condensed — the source line is
authoritative. **The dominant pattern: most remaining items are evidence
runs on disposable targets, not fresh code.** The guarded security suites
exist as 9 `test:security:*-local` scripts in `package.json`, and the
cited design/scope/test files all exist (33/33 in the final-pass sweep).
What never happened is running them against an approved disposable target
and retaining the output, plus the DevOps rehearsal evidence. Staging
being down (Part A 0.5) blocks the whole pattern.

### Enterprise execution reset (lines 19–194): 65 items

- **E0 — Delivery truth (lines 21–24): 4.** Deployable-repo + revision
  ledger; delivery ledger replacing phase-only claims; SEV-1–4 severity
  classification + owners; production-candidate release checklist. Mostly
  NOT DONE: no delivery-ledger file exists; severity classification
  partially exists in `docs/incident-playbooks.md`; claim ledgers exist
  but are not a delivery ledger. This file (TODO-REMAINING.md) is a step
  toward the ledger; it is not the ledger.
- **E0.1 — PLAN.md governance (lines 28–32): 5.** Reconcile uncompleted
  PLAN.md capabilities into a delivery ledger; consolidate the roadmap
  corpus into one authoritative roadmap; classify PLAN.md work by evidence
  class; small reversible increments only; customer-impacting automation
  disabled/read-only until gated. PARTIAL credit: the 2026-11-16 ROADMAP
  rewrite + MVP/Future merge did the consolidation in substance, but the
  PLAN.md classification and the gating rule were never formalised.
- **E1 — Booking continuity (lines 36–40): 5. PARTIAL — code present,
  proof missing.** Transition invariants + idempotency + reconciliation;
  durable outbox/inbox; governed recovery queue; automated reconciliation;
  failure-scenario exercises. Code signals are strong (outbox/inbox 49
  refs in `src/lib`, recovery queue 70, reconciliation 34, version
  conflicts 26, advisory locks in 20 migration spots, all 5 failure
  simulation scripts exist). Missing: per-item re-verification against
  current code + disposable-target runs. Carried forward as Part A 1.5 —
  work it once, in one place.
- **E2 — Tenant authority, privacy (lines 45–49): 5.** Role/capability
  mapping with denial proofs; deployed-equivalent RLS + cross-tenant
  denial evidence for every surface; retention/export/deletion/legal-hold/
  offboarding workflows; encrypted secret lifecycle controls; backup
  frequency/custody/RTO/RPO + isolated restore rehearsal. Code exists for
  parts (cross-tenant e2e specs exist: 4 files; capability registry 751
  lines); deployed-equivalent evidence does not. The backup item overlaps
  Part A 0.13 in the sync draft (backup verification + restore drill).
- **E2.1 — Booking-operations slice (lines 55–62): 8.** State contract from
  the schema; tenant-scoped query + command boundaries; boundary preserved
  under duplicates/stale versions/concurrency; `/dashboard/bookings`
  wired to real envelopes; registry-led navigation + capability checks;
  boundary tests + disposable-target + browser evidence; verification
  record; DevOps runbook. 0 of 8 checked. The largest single unchecked
  block in the E-series; it is the booking-core proof programme in
  miniature, and it overlaps Part A Phase 1 — work it there, not twice.
- **E2.2 — Shared availability (lines 71–72): 2.** Keep token rescheduling
  deferred pending review; disposable-only authority rehearsal (isolation,
  DST, time-off, holidays, capacity, final-admission parity). 3 items in
  this section ARE checked (availability reconciliation, strict envelope,
  version-aware UI).
- **E2.3 — Lifecycle operations (lines 83, 86): 2.** Run the cancellation
  DB-authority suite on a disposable target and retain output (the runner
  refuses without its target env — correct behaviour, not a failure);
  obtain DevOps rehearsal + deployment evidence. 6 items checked,
  including a verification record citing SHA `310f1504`.
- **E2.4 — Governed content (lines 96, 99): 2.** Run
  `test:security:governed-page-publishing-local` on a disposable target;
  obtain rehearsal + deployment proof. 6 checked (incl. SHA `29545579`).
- **E2.5 — Booking embed (lines 111–112): 2.** Run
  `test:security:governed-booking-embed-local` on a disposable target;
  obtain migration/CSP/frame/rollback proof. 6 checked.
- **E2.6 — Communications (lines 121–123): 3.** Run
  `test:security:governed-communication-intents-local` on a disposable
  target; obtain migration/RLS/trigger/rollback proof; keep customer
  action links + comms + AI + webhooks withheld until gated. 5 checked.
- **E2.7 — Developer keys (lines 134–136): 3.** Run
  `test:security:governed-developer-keys-local` on a disposable target;
  obtain migration/RLS/secret/410-containment proof; keep API/SDK/MCP/
  webhooks withheld until gated. 5 checked.
- **E2.8 — DR health (lines 145–148): 4.** Run
  `test:security:governed-dr-health-local` on a disposable target; obtain
  migration/redaction/recovery-rehearsal proof; isolated backend target
  or skip policy for the domain-isolation integration suite (times out
  without one); keep backup/restore/drill/WAL operations withheld until
  gated. 3 checked. Note: the domain-isolation unit test itself passes
  in the full suite run (see §6) — the item is about the integration
  variant's target, not the unit file.
- **E3 — Incident/observability/DR (lines 156–160): 5.** Structured
  telemetry with tenant-safe correlation; SLIs + alert thresholds;
  incident console + runbooks; tested operational controls (maintenance
  mode, kill switches, suspension, circuit breaking, queue pausing);
  tabletop + disposable disaster simulations. 0 of 5 checked. Telemetry
  code exists (Part B 9.1 holds); the console, thresholds, controls, and
  simulations do not exist as a proven set.
- **E4 — Product surfaces (lines 164–165): 2.** Deliver CMS/Posts/Pages/
  Newsletter/Forms/embed/QBX Recovery workspaces in the deployable
  dashboard; keep form embeds/newsletter/webhooks/API keys/SDK/MCP/
  domains/agent actions withheld until gated. Dashboard routes exist in
  large numbers (44 dashboard route files); the "deployable dashboard"
  packaging + gating evidence is the missing half.
- **E4.1 — Dashboard density (lines 169–172): 4.** Route audit for
  duplicate labels/decorative copy; task-first titles + actions; density
  contract at desktop + phone widths; publish only after state review.
  0 of 4 checked. UI-polish programme; superseded in part by later
  dashboard redesign sections, several of which ARE checked — reconcile
  before working (see verification-debt note below).
- **E4.2 — Editorial workspace (lines 176–179): 4.** Restrained editorial
  system; user-scoped reversible preferences; apply to Overview/Bookings/
  Content/Recovery; validate hierarchy/keyboard/motion/persistence/
  denial states. 0 of 4 checked. Same reconcile-first caveat as E4.1.
- **E4.3 — Dashboard rebuild (lines 185–189): 5.** Compact navigation;
  rebuilt `/dashboard` home; Daylight Relay visual system; truthful
  states + guards; source + DEV-only browser evidence. 0 of 5 checked.
  Later sections record extensive dashboard rebuild work as checked —
  reconcile before working.

### Release gates, security, QA, dashboard history (lines 195–630): 49 items

- **RG-4 (line 232): 1.** Run the entire unit/contract/browser/a11y/
  authenticated/integration/production-build gate against the exact
  deployment revision. The unit leg is now proven green; browser,
  authenticated, integration, and build legs are not (see §7).
- **RG-5 (lines 236–242): 7.** Reproducible production build in the release
  runner; public-navigation interaction contract at 1440px + 375px;
  stable browser-certification runner (inode-pressure condition);
  re-run build + browser gate after repairs with NO-GO retained;
  classify full-suite static-contract drift; auditable release-suite
  ownership; audit the dashboard from the GitHub-backed repo. 0 of 7
  checked. The build-reproducibility item is directly relevant to the
  `framer-motion` finding (§2, 2.4/11.4).
- **Security assessment (line 274): 1 — HIGH PRIORITY.** Revoke/rotate
  every credential represented by a redacted historical documentation
  value; coordinate any history cleanup separately. Still unchecked and
  still relevant: it is the archive's own statement of Part A 0.1/0.2.
  Work it once, with Part A Step 0.
- **Browser QA gate (lines 284–287): 4.** Playwright at desktop/tablet/
  mobile; fail the gate on uncaught exceptions/hydration/failed requests/
  keyboard/horizontal-overflow; authenticated flows on disposable accounts
  in a non-production tenant; fix + rerun + attach the report. 0 of 4.
  Never run as a gate; 38 e2e spec files exist but were not executed in
  these runs.
- **Contrast remediation (line 294): 1.** Re-run contrast repairs in the
  browser against the production candidate after the operational Supabase
  environment is supplied. Blocked on an environment, like most of this
  group.
- **Accessibility audit (line 303): 1.** Workspace semantic + keyboard
  audit with a disposable owner storage state matching the
  production-candidate origin. The audit script exists
  (`scripts/qa-workspace-a11y-audit.mjs`, 198 lines); the run did not
  happen.
- **Deployment blocker (line 317): 1.** On the Germany host: `docker
  compose build --no-cache`, start the container with real Supabase
  variables, record the first health check. **Stale as written:**
  production deploys via systemd, not Docker, and there is no QUE
  container. Do not execute literally; the live equivalent is the
  rebuild + restart decision (downtime, owner call) plus a first-healthz
  record. Kept here so the staleness is explicit, not silently dropped.
- **Dashboard follow-ups (lines 326–327, 330–331): 4.** Trace + repair the
  unlinked-workspace state; restore sidebar navigation + workflows after
  capturing the production failure; rebuild the role-aware dashboard +
  navigation; capture the owner overview failure with Playwright. These
  describe specific Aug 2026 production defects; whether they still
  reproduce on current HEAD is unverified — reproduce-first, do not
  rebuild blind.
- **Sidebar redesign (line 340): 1.** Validate navigation/keyboard/Escape/
  role-boundary/hydration before closing. Browser evidence missing.
- **Collapsed rail (lines 351–352): 2.** Test hydration/geometry/links/
  breakpoints/console errors; diagnose + repair nested-shell defects +
  rerun regressions.
- **Compact sidebar defect (lines 379–381): 3.** Identify whether the
  half-open icon column is legacy rail, obsolete styles, or a breakpoint;
  correct compact geometry; verify transitions in the browser.
- **React #520 failure (line 388): 1.** Repair the legacy `workspace-rail`
  compact geometry from deployed DOM evidence, if it remains the
  production path. Conditional as written ("if").
- **Dashboard OS redesign (lines 404–405): 2.** Audit every `/dashboard/*`
  family at 4 breakpoints; one normalized semantic icon system.
- **Light-mineral delivery (lines 452–453): 2.** Create the focused commit;
  push it and verify the remote ref. Process items from Aug 2026; likely
  moot (many later commits landed), but never explicitly closed — verify
  against git log before dropping.
- **Cross-surface system (lines 475–477): 3.** Stable shared visual
  primitives with ownership boundary; apply to public + authenticated
  routes; cross-surface validation before delivery/handoff.
- **Daylight Relay handoff (lines 485–486): 2.** Review validated files
  against the worktree, stage only the scoped change; create + push the
  scoped commit, verify SHA. Same likely-moot caveat as lines 452–453.
- **Capability registry + form embed (lines 510–513): 4.** Typed capability
  registry owning route lifecycle/authority/permission; governed
  authorization decision for `/dashboard/domains` before Connect exposure;
  standalone custom-form publishing/embed lifecycle; keep generic form
  embedding unavailable until gated. PARTIAL credit: the capability
  registry exists (751 lines) and is cited across the codebase — the
  registry item is closer to done than its unchecked box suggests, but
  the domains decision + form lifecycle + gating were not verified.
- **Advanced booking blueprint (lines 529–533, 535): 6.** Replace
  app-layer availability composition with bounded DB functions (PARTIAL
  credit: the authoritative-RPC design exists at call sites — see Part A
  1.1, which is the live form of this item); disposable P3 fixtures
  (timezone/DST/buffers/capacity/recurrence/overrides/busy blocks/
  concurrent admission); reconcile 8 legacy roadmap files into ROADMAP.md
  as provenance-labelled principles; translate principles into delivery
  safeguards; cross-check against P0/P1/P3 evidence, leaving incomplete
  work unchecked; specify manager reschedule/cancel + bulk + conflict
  controls as separate audited contracts. The roadmap-reconciliation
  items are partly satisfied by the 2026-11-16 merge; the fixture +
  contract items are open.
- **Live dashboard audit (lines 572–573): 2.** Replace failing icon/color
  combinations with one accessible system; re-run component/browser/
  contrast/build checks + route-by-route handoff.
- **Dashboard system rebuild (line 587): 1.** Authenticated responsive
  browser validation with a local service-role config or disposable
  production candidate. Environment-blocked, like the other browser
  items.

### Marketing phases 1–12 (lines 632–958): 63 items

Phases 8, 9, 10 carry no checkboxes and contribute nothing to this count.
Word-count evidence (final pass, raw `wc -w` including front matter and
markup — the Phase 3 "meaningful words" checker itself is unchecked, so
treat these as upper bounds): home 4,905 words, features 6,509, why-que
4,951. All three exceed the 4,000-word bar on raw count.

- **Phase 1 — Product truth (lines 640–645): 6.** Audiences; jobs-to-be-done
  per audience; canonical information architecture; canonical slugs/
  redirects/sitemap/breadcrumbs/ownership; content brief per page;
  internal-link graph. 2 checked (ledgers). The IA/slug/brief/graph work
  is documentation + structure, not code — and the live route tree has
  since changed (Oct 1 merges), so any Phase 1 work must be redone
  against the current tree, not the Aug 2026 tree.
- **Phase 2 — Signal Atlas (lines 671–677, 688–689): 9.** Component
  inventory; spacing/radius/elevation/border/focus/motion/density tokens;
  apply the system to every public page; same grammar for dashboard
  states; replace equal-card mosaics with hierarchy; imagery/motion only
  with explanation + reduced-motion path; font/contrast/keyboard/touch/
  low-transparency validation; migrate/scope the legacy palette; browser
  visual review at all breakpoints. 2 checked + 3 evidence items checked.
  Note the known drift: DESIGN.md's palette differs from SYSTEM.md's
  Signal Atlas — the palette item (688) is the live form of that drift.
- **Phase 3 — Content/SEO contracts (lines 705–710, 721–722): 8.** QUE
  voice; forbidden claims; page metadata + schemas; lead taxonomy; review
  workflow; **word-count checker** (the tool that would settle every
  4,000-word claim — itself unbuilt); eleven substantive 4,000+ word
  pages produced + evidenced; evidence/legal/editorial review + deployed
  route verification per page. 3 evidence items checked. The raw counts
  above suggest the pages exist at length; the checker + per-page deployed
  verification do not.
- **Phase 4 — Home (lines 757–758): 2.** Browser visual QA at 4 viewports;
  deployed-build verification (pushed commit served; CTA success/error/
  retry/rate-limit in production-like infra). 3 checked. Blocked on a
  production-like environment + the rebuild decision.
- **Phase 5 — Features/Why (lines 788–789): 2.** Same two QA/verification
  items for the features + why-que routes. 4 checked.
- **Phase 6 — Solutions (lines 816–817): 2.** 4,000+ word review for every
  child solution page (or explicit operating-pattern scoping); browser QA
  + live deployment verification. 5 checked, including the
  phase-6 solutions route lib + test (both exist: 57 + 46 lines).
- **Phase 7 — Pricing/leads (lines 831–836): 6.** Server-validated lead
  schema; lead capture fields; CSRF/honeypot/rate-limit/replay/correlation/
  redacted-log controls; separate routing for sales/support/security;
  visible success/retry/validation/rate-limit/failure states; consent +
  retention language for the deployment jurisdiction. 0 of 6 checked —
  the lead-generation contract is the least-built marketing item. No lead
  schema/capture implementation was verified in these runs.
- **Phase 11 — Technical SEO/analytics (lines 904–908, 912–915): 9.** Per-route
  title/description/canonical/robots/sitemap/RSS/OG/Twitter/favicon/
  manifest/image validation; structured-data validation by page type;
  duplicate-slug/noindex/broken-link/orphan prevention; alt text +
  captions; refresh cadence + change log; event tracking (views, CTA,
  search, engagement, form lifecycle, rate limits); bounded anonymous
  tracking, fail-closed; PII redaction in logs/telemetry; Grafana +
  Sentry/Prometheus/Loki dashboards. 0 of 9 checked. PARTIAL credit:
  sitemap/robots route files exist (final pass §E), SEO analyser exists
  (247 lines), ETag refs exist (8 files) — the validation + dashboard
  work is what is missing.
- **Phase 12 — Security/E2E/launch (lines 929–935, 939–944, 948–953): 19.**
  Security gates (7): CSRF allowlist via the production proxy; anonymous
  tracking abuse cases; webhook SSRF/DNS/redirect/signature/replay cases;
  SCIM cases; RLS/RBAC cross-tenant suites with ≥2 tenants; public API
  boundary cases; secrets rotated + absent from history/bundles/logs/
  screenshots/process args (overlaps Part A Step 0 — work once). E2E +
  visual gates (6): public smoke suite; authenticated suite; responsive
  suite; keyboard/screen-reader/focus/contrast/motion/offline/state suite;
  visual snapshot review; no screenshot presented as live evidence unless
  from the deployed build and labelled. Self-hosted production gates (6):
  migrations/RLS/backups/restore/limits verified; Redis verified; edge
  observability data flow visible + redacted; reproducible build + pinned
  runtime + health checks + migration order + rollback + env vars;
  RPO/RTO documented + demonstrated; on-call ownership + severity +
  escalation + alert routing tested. 0 of 19 checked. This is the launch
  gate set — it cannot pass until staging exists, the build is proven,
  and the browser suites have run.

### Verification debt — the 240 CHECKED phases items

The 240 checked PHASES items were verified only at pattern/slice level in
these runs (cited files exist, guarded scripts exist, section structure
read), **not item by item**. Their proof depends on the same
staging/disposable-target runs listed above as remaining. In particular:

- Checked items citing "deployed" or "production" evidence from Aug 2026
  describe a deployment (Docker-era, Lovable-era) that no longer matches
  production (systemd, OpenResty/HAProxy/Caddy). Treat Aug 2026 deployment
  evidence as historical, not current.
- Checked dashboard-redesign items overlap the unchecked E4.1/E4.2/E4.3
  items; the file contains multiple redesign generations. Reconcile which
  generation is live before treating any dashboard item as done.
- Checked items citing specific SHAs (`310f1504`, `29545579`) were not
  re-verified against those commits in these runs.

This debt is recorded, not hidden: closing it requires the same disposable-
target + browser evidence programme as the 177 unchecked items, applied to
the checked items' claims. Do not re-open all 240 as work items — verify
them as part of the Phase 1 / launch-gate evidence runs.

---

## 4. EXPANDED-MVP — 200 checked steps: surface present, proof remaining

`TODO-EXPANDED-MVP.md` (327 lines): **200 checked, 0 unchecked.** Phases
A–L: baseline/contracts (1–12), content authority/RBAC (13–28), data
model/repositories (29–52), page management (53–76), builder foundation
(77–104), widgets/styling (105–128), templates/themes/menus (129–142),
classic editor (143–162), media library (163–170), SEO suite (171–188),
public rendering/feeds (189–194), hardening/release gate (195–200), plus
§U0–§U7 UI/UX specifications. Steps carry dated "Done 2026-09-04/08"
evidence notes citing specific files/tests.

**Verification result: the surface is real.** The full codebase audit
(654 files, 165k lines), ~30 code comments citing EXPANDED step numbers
(builder shell/canvas/inspector, media modals, SEO managers, CMS
registry/tree-ops, preview + robots routes), and the final-pass cited-file
sweep (builder functions/normalize/themes, CMS functions, blocks registry
695 lines, tree-ops 811 lines, slug, page/post repositories, builder
golden + Phase-E exit tests, SEO analyser — all exist) corroborate that
the implementations behind the steps exist. The full unit suite passing
(2,599 tests) includes the builder/CMS contract tests.

**Remaining work — proof, not rebuild:**

- [ ] **Staging test runs.** The EXPANDED evidence notes cite local runs.
  No staging-observed evidence exists for the builder/CMS surface (staging
  is down). The hardening/release gate steps (195–200) in particular need
  re-proof on a production-like target.
- [ ] **Item-by-item debt.** As with the PHASES checked items, the 200
  steps were verified at surface level, not one by one. If any single
  step's behaviour is load-bearing for Slice 1 or launch, verify that
  step individually before relying on it. Do not list all 200 as
  remaining — that would misrepresent a built surface as unbuilt.
- [ ] **Known exceptions carried elsewhere, not duplicated here:** the
  phantom-ref cleanup (§2, 3.3), the README defects (§1, 0.12), and the
  build proof (§2, 2.4/11.4) apply to this surface too.

---

## 5. CHECKLIST.md — all 25 unchecked, never run as live checks

`CHECKLIST.md` (128 lines) is a production live-verification checklist.
**0 checked, 25 unchecked.** None of the 25 was ever run and recorded as a
checklist pass. Code anchors were verified in the final pass; live
behaviour was not exercised (except healthz, which fails).

| # | Check (CHECKLIST.md line) | Code anchor | Live status |
|---|---|---|---|
| 1 | Health endpoint 200 (line 9) | Handler exists (39 lines) | **FAILS — 503 degraded/db fail** |
| 2 | Database connectivity (line 10) | DBs accept connections; Kong 401s without key | Unverified as a checklist pass |
| 3 | Environment variables (line 11) | ~60 env names in code; service env shows 17 names, **no Stripe/Redis/messaging keys** | Unverified; key presence unproven |
| 4 | HTTPS / TLS cert (line 16) | — | **Fails on 5 hosts** (see Part A 0.3); ok on que/qbx |
| 5 | Flagship home `/` (line 22) | Homepage returns 200 | Unverified as a checklist pass |
| 6 | SEO & metadata hygiene (line 26) | SEO analyser + metadata code exist | Unverified as a checklist pass |
| 7 | 404 defensive routing (line 31) | **No 404 route file found by filename pattern** | Inconclusive — TanStack may handle not-found without a route file; needs a route-tree check, not assumed missing |
| 8 | Sign-up / sign-in (line 39) | Auth code exists (3,429 auth refs in audit) | Never exercised in these runs |
| 9 | Onboarding wizard (line 42) | Route exists (`dashboard.onboarding.tsx`) | Never exercised |
| 10 | Dashboard core surfaces (line 48) | 44 dashboard route files | Never exercised |
| 11 | Public booking page (line 58) | Booking routes + functions exist | Never exercised end-to-end |
| 12 | Client intake form (line 62) | Intake code exists in booking flow | Never exercised |
| 13 | Slot reservation / anti-collision (line 67) | Advisory-lock admission RPCs at call sites | **RPC bodies unread** (Part A 1.1); behaviour unproven |
| 14 | Confirmation screen (line 70) | Confirmation code exists | Never exercised |
| 15 | Stripe Elements mount (line 78) | Stripe Elements refs in 14 files | Unproven — Stripe untested (Part A 1.4) |
| 16 | Apple/Google Pay (line 79) | Wallet code not separately verified | Unverified |
| 17 | Transaction completion (line 80) | Stripe provider exists | Unproven — Stripe untested |
| 18 | Carding defense (line 84) | Rate-limit code exists | Unproven as a checklist pass |
| 19 | Customer email confirmation (line 91) | Email senders exist (Resend/SMTP) | Never exercised; SMTP config via `platform_settings` unproven in prod |
| 20 | Merchant notification (line 94) | Notification code exists | Never exercised |
| 21 | SMS confirmation (line 97) | Twilio/UltraMsg senders exist | Never exercised; creds in `company_secrets` unproven populated |
| 22 | ETag cache check (line 105) | ETag refs in 8 files; `purgePublicTenantCache` in 3 files | Never exercised |
| 23 | Content publishing invalidation (line 109) | Purge refs exist (see 22) | Never exercised |
| 24 | Mobile responsiveness 390px (line 112) | Responsive code exists | Never run (browser gate never run) |
| 25 | Zero DevTools errors (line 116) | — | Never run (browser gate never run) |

**Remaining work:** run the checklist, in staging first, once staging
exists and healthz passes — and record each line with evidence. Two items
need code/config work before they can pass (healthz, TLS); one needs a
route-tree check (404); the Stripe items need Part A 1.4 first. The rest
need execution, not construction.

---

## 6. Verified DONE — do not rebuild

These items were verified complete against code and, where stated,
behaviour. They are listed so the remaining work above is not mistaken
for "nothing is done", and so no agent rebuilds them.

- **Part A 0.11** — full codebase audit + decisive deep read (2026-11-15,
  read-only runs on record).
- **Part B — 33 claims hold:**
  1.1 (offline/mock handling, 5 refs), 1.2 + 11.3 (full suite — see
  below), 2.1, 2.2 (renames), 3.4 (tier_0), 4.1 (OpenRouter client, 497
  lines), 5.1 (AI migration, all 6 tables), 5.2 (17 RLS policies in the
  migration — applied-to-DB state unverified, see §7), 5.3 (tier_2
  enrollment, 12 refs), 6.1 (Atropos harness, all 5 functions), 6.2
  (15 tests pass), 7.1 (knowledge indexer), 7.2 (semantic search, top-k),
  8.2 (ReAct loop, 5-iteration cap, pause halt), 9.1 (telemetry, 28
  fields), 9.3 (dataset exporter), 10.1 (chat widget, buttons + feedback),
  11.2 (7 loop-contract tests pass), 12.1 (canary ingress config:
  blue/green pools, cookie/header/weight routing), 12.3 (9 canary-routing
  tests pass), 13.1 (migration linter), 13.2 (dual-write adapters, 9
  refs), 13.3 (contract template), 14.2 (workflow invokes the pipeline),
  14.3 (4 orchestration tests pass, simulation mode), 15.1 (snapshot
  script, file-level), 15.2 (restore engine, file-level), 15.3 (tier_0
  enrollment), 16.1 (immortality FKs), 16.2 (pseudonymizer), 16.3 (9
  immortality tests pass), 17.1 (restore-drill script + 1 rehearsal
  evidence pair, file-level).
- **Full unit suite green (current tree, scratch copy, no `.env`):**
  192 files passed, 4 skipped (196 total); **2,599 tests passed, 9
  skipped, 0 failed** (23.75s). Includes the 6 behaviour-proven files
  named above (50 tests across atropos, canary-routing, immortality,
  agent-loop, fuzz, orchestration). Note: the Sep-10 claim said
  "181/181 files" — the tree has grown to 196 unit files; the count
  changed, the green result holds on the current tree.
- **Archive cited files exist (33/33):** phase-2/3/6 design + governance
  libs and their tests, all 5 governed scope docs, the reconciliation
  doc, `mvp-baseline.md`, capability registry, builder/CMS libs and
  repositories, builder golden + exit tests, QA + SSR scripts, the ADR,
  the SEO analyser, and the tenant-robots route. Plus 4 cross-tenant e2e
  spec files and all 9 guarded `test:security:*-local` scripts.
- **EXPANDED-MVP surface present** (see §4) and **marketing pages at
  length** (home 4,905 / features 6,509 / why-que 4,951 raw words).
- **Canary/DR scripts exist as code** (12.1 config, 14.1 pipeline, 15.1/
  15.2 engines, 17.1 drill, all 5 failure simulations). What does not
  exist is the deployment they target — that gap is §2 item 12.2 and
  Part A Step 0, not a code gap.

---

## 7. Verification limits — what these runs did NOT prove

Honest boundaries, so this file is not over-read:

1. **The build is unproven** (§2, 2.4/11.4). One attempt failed on a
   stale `node_modules` (`framer-motion` unresolvable). No conclusion
   about code buildability follows until a fresh-install build runs.
   `build:production` (which runs `patch_chunks.py`) was never attempted.
2. **Typecheck never ran.** `bunx tsc --noEmit` was not executed in any
   run. The non-blocking CI markers mean type errors would not have
   blocked anything; the type state of HEAD is unknown.
3. **Migration applied-state unverified.** Migrations were read as files;
   whether each migration is applied to the live Supabase databases, and
   whether RLS policies are live as written, was not checked. The healthz
   failure is a live reminder that file-level truth and database truth
   can diverge.
4. **RPC bodies unread.** The booking RPCs were verified at call sites
   only (Part A 1.1 open). No verdict on lock/overlap/idempotency
   behaviour inside Postgres is claimed here.
5. **Live behaviour not exercised.** No booking, payment, SMS, email,
   login, or browser flow was executed. CHECKLIST.md (§5) and the e2e
   suite (38 spec files, never run in these passes) remain the
   behaviour-proof programme.
6. **MCP package unrun.** `apps/mcp-server` was inventoried (10 files,
   19-tool registry) but never built, tested, or connected to API v1.
   Its test file's internal inconsistency (labelled "18 tools", asserts
   19) is noted, not resolved. See Part A 1.7.
7. **Fuzz payload count method was weak** (§2, 11.1). The 10-line crude
   count does not measure the payload array. The count claim needs a
   direct array count.
8. **404 handling inconclusive** (§5, item 7). No route file matched the
   filename pattern; TanStack Start not-found handling may live elsewhere.
   Not claimed missing.
9. **Checked PHASES/EXPANDED items verified at surface level only** (see
   §3 verification-debt note and §4). Item-by-item behaviour proof for
   the 440 checked archive items was not attempted and is not claimed.
10. **Counts are HEAD-true only.** All greps, censuses, and test runs
    describe HEAD `4ca2f46e` on 2026-11-16. Later commits invalidate
    specific counts; re-run the census before reusing numbers.

---

## Appendix — runs and evidence pointers

- Run 1 (12:00 Dhaka): `~/workspace/quesystem2-ssh-todo-code-verify.sh`,
  exit 0. Report: `todo-code-verification.md` (goal files) + addendum
  recording the corrected re-runs. Known defect: BRE patterns (see
  `AGENTS.md` convention); all affected checks re-run in Run 2.
- Run 2 (12:07 Dhaka): `~/workspace/quesystem2-ssh-todo-full-verify.sh`,
  exit 0. Census, connected surface, corrected checks, E0/E1 greps,
  4-file vitest (40/40). Raw output: `/tmp/full-verify-output.txt`
  (ephemeral; section map in the run record).
- Run 3 (12:07–12:09 Dhaka): `~/workspace/quesystem2-ssh-todo-final-verify.sh`,
  exit 0 (53.6s). Cited-file sweep, word counts, fuzz structure,
  whole-tree console search, CHECKLIST anchors, F1 (10/10), F2 full suite
  (2,599 passed / 9 skipped / 0 failed), F3 build attempt (blocked on
  `framer-motion` in stale `node_modules`). Scratch copy at
  `/tmp/que-verify` on the server, cleaned up by the script.
- Live reality re-checked in Runs 1–2: single `que.service`, healthz 503,
  staging down, no canary infrastructure. No writes, reloads, restarts,
  or Caddy contact in any run. The running service was never touched.

*Verified against the codebase at HEAD 4ca2f46e (2026-11-16), and the
"done" claims in §6 were re-verified against the codebase immediately
before this commit. Counts and verdicts describe that HEAD; re-run the
census before reusing numbers after later commits.*

</details>
