# QUE execution tasks

Use [PRODUCT-PHASES.md](PRODUCT-PHASES.md) for phase scope and [TODO-REMAINING.md](TODO-REMAINING.md) for individual historical obligations and verification debt.

## PHASE 01 — CORE

- [ ] Verify the remaining environment, CI, privacy and evidence prerequisites in the ledger.
- [ ] Prove public booking, staff availability, role-aware Calendar and owner workflows end to end.
- [ ] Verify lifecycle, operator/customer authority, cancellation, released capacity and waitlist admission with delivery disabled.
- [ ] Verify services, customers, team, and location workflows before release approval. (Location-scoped scheduling is implemented on main `3bd66820`; production verification is owed at deploy — see [MVP.md](MVP.md) and `docs/phase01-production-deploy-checklist.md`.)

## PHASE 02 — STANDARD

- [ ] Reconcile governed and legacy authoring without losing published data.
- [ ] Verify scoped editing, publishing, preview, rollback, media, forms, SEO, embeds and domains using the [Standard program](TODO-EXPANDED-MVP.md).

## PHASE 03 — EXPANSION

- [ ] Verify approved provider integrations, consent, delivery, callbacks and retry.
- [ ] Verify external workflow and tool scope, human approval, audit, failure recovery and truthful readiness.
- [ ] Prove Agent and MCP independently before enabling consequential actions.

Cross-phase stabilization, tenant isolation, QA, release hardening and deployment remain engineering obligations. The [product phase crosswalk](docs/product-phase-crosswalk.md) maps prior execution identifiers.

## Historical record

> Superseded product scope and sequencing. The retained text records prior decisions, evidence and open obligations. Its phase labels are historical identifiers.

<details>
<summary>Original planning record</summary>

# QUE — Execution Plan: Core Booking System First

**Document status:** Rebuilt 2026-11-15; checkbox states re-judged
against the codebase 2026-11-16 (see [`TODO-REMAINING.md`](./TODO-REMAINING.md)).
Rearranged 2026-11-16 into development waves in dependency order.
Restructured 2026-11-17 for QUE-only focus (owner decision 2026-11-17:
QBX later, Stripe parked, rotation at production). Item numbers are
stable IDs from the two original programs and are NOT renumbered —
the phase order is the sequence, the number is the identity. Item
text is preserved byte-for-byte; only grouping and order changed.
Completed items moved to the Completed section with their original
wave tags. The 34 items the code backs as done were removed
2026-11-16 — the full record is in git history (commit cccac13d)
and `TODO-REMAINING.md` §6. Item text is preserved (except secret
values, which are removed) — code comments citing "TODO.md step N"
and phase letters refer to the archive programs
(`TODO-EXPANDED-MVP.md`, `TODO-PHASES-1-12.md`) and to the Sep-10
program items herein; do not renumber them.
**Repository:** `devrahmanbd/quesystem` (older docs say `quesystem2` —
wrong; the remote and the repo are `quesystem`.)
**Roadmap:** [`ROADMAP.md`](./ROADMAP.md) ·
**Constitution:** [`SYSTEM.md`](./SYSTEM.md)
**Evidence rule:** no checkbox means "done" because a file exists. A
step is complete only when wired to a canonical route or service,
backed by tests proving the failure mode, observed in staging or
production, and supported by a rollback path. Claim levels:
`code-read` / `test-passed` / `staging-observed` /
`production-observed` (see `ROADMAP.md` §3).

---

## Focus and order (read this first)

QUE only: the app at que.qubickle.com plus QUE's Supabase at
supabase.qubickle.com. Landing page, dashboards, consoles, and the
booking surfaces first. QBX later — the 2026-11-15 direction (QUE
uses QBX as its telephony) stands, sequenced after the QUE surfaces
prove themselves. Stripe parked — no Stripe work until the owner
says resume. Rotation at production — 0.1/0.2 stay open until then.
Work the phases in order, one checkbox at a time, top to bottom.
Deferred sections wait on their named trigger; do not pull them
forward without an owner decision.

Five rules:

1. **Unblockers first.** Anything other work waits on goes before
   it: staging before staging tests, fresh types before new typed
   code, a proven build before deploy and CI work.
2. **Security before features.** Exposed secrets outrank features
   except work already in progress; rotation itself is deferred to
   production by owner decision, so 0.1/0.2 wait in Deferred.
3. **Verify before building.** Read-only ground truth comes before
   new behaviour, so new code is written against facts, not guesses.
4. **QUE surfaces before periphery.** Landing and marketing copy,
   dashboards and consoles, then the QUE-side booking loop, then
   channels and the agent without QBX, then release hardening.
   Attachments stay gated on pilot demand.
5. **Batch by system.** Items that touch the same files or the same
   run are grouped, so each area is opened once: one console batch
   (4.2 / 10.2 / 10.3 / 17.2), one docs batch (3.1 / 3.2 / 3.3).

**Reading rules.** Numbers repeat across the two original programs
(e.g. two different items are both numbered 2.3) — phase plus item
text identifies each one. Items from the Sep-10 program carry their
2026-11-16 code-check verdicts, with evidence in `TODO-REMAINING.md`.
A phase's intro names what it unblocks and which `ROADMAP.md` phase
it serves. Item 11.5 is superseded and listed under "no work
required" at the end, not in the sequence.

**PR #5 (marketing redesign, Oct 1) — checked 2026-11-17, do not
merge.** Its content is already in main byte-for-byte (absorbed via
PR #4's squash-merge and PRs #6/#7): 27 of its 55 files identical,
the 3 differing marketing routes newer on main, and its 22
`patch_*.py` scripts deliberately deleted from main. Merging the
branch would resurrect the deleted scripts and regress newer work.
The branch is superseded; landing work starts from main.

---

## Phase A — QUE surfaces: landing, dashboards, consoles

Small visible wins first (marketing copy, /status), then the
merchant dashboard, then the /root console batch. 0.7's premise
predates the 2026-11-16 MCP discovery (an MCP server exists,
unverified and unhosted) — the action stands: the copy presents MCP
as shipped and hosted, which is unproven. (ROADMAP Phase 0
remainder + console surfaces.)

- [x] **0.7. Fix false MCP marketing copy.** Compare pages and
  `comparison-data.ts` claim a native MCP server that does not exist.
  Remove the claims until Phase 4 delivers one.
  - *Done 2026-11-17 (ledger-first downgrade; premise corrected — the server exists at apps/mcp-server, 19-tool registry, unverified and unhosted; the copy presented it as shipped/hosted/verified): claim-ledger row 10 + evidence-register C-021 added first; native-MCP matrix rows, pro lines and FAQ removed from comparison-data.ts (honest double-booking FAQ + Visual CMS row added to hold the content thresholds; spelled-out con line removed); compare.index row + compare.$slug clause removed; llms.txt bullet + docs-line claim removed; hardening-gate MCP item pass→pending, tests 20→0; status banners + hosted-framing fixes in docs/mcp.md + docs/mcp-ecosystem.md; SEO guide fabricated §3 sample + invented tool names replaced with the verified 19-tool registry (both trees); SEO 01/02/03/04-schema/06/10/calendly×2/READMEs + reply templates + Show HN title softened; partners.md 404 row removed. Proof: suite 2,645 passed/9 skipped/0 failed; tsc 301 sites, 0 added/0 removed; scratch build exit 0; served /compare, 4 competitor pages, /llms.txt + / all 200 with zero MCP mentions; full-surface case-insensitive re-grep triaged (historical records, code identifiers and the launch-gate verdict's unverified 'mcp-server verified' line left for 4.2 to supersede).*

- [x] **0.9. Wire `/status` to healthz or remove it.** It always shows
  Operational today and does not query the health check.
  - *Done 2026-11-17 (wired, not removed): new src/lib/health-check.ts owns the one plans-table check (DI-injectable, never throws); healthz delegates with an identical body + 200/503 mapping; /status loader runs the same check on every load and renders Operational/Degraded + checked-at timestamp + db_ms; the six hardcoded subsystem rows collapsed to the one checked system with an explicit not-monitored-yet note; fabricated 90-day history + incident-subscribe sections removed; meta de-overclaimed. Proof: suite 2,653 passed/9 skipped/0 failed (8 new tests); tsc 301 sites, 0 added/0 removed; scratch build exit 0; served /status 200 with Operational + live stamp on a healthy DB and 200 with Degraded on a dead DB (healthz 200/503 respectively, same body shape).*

- [x] **10.2.** Merchant Dashboard Support Queue (`/dashboard/support`):
  - *Code check 2026-11-16: PARTIAL — queue, takeover (15 refs), triage (14 refs), and realtime wiring exist; the chime file is absent everywhere and the live feed was never observed running (TODO-REMAINING.md §2).*
  - Live customer conversation transcript feed with WebSocket realtime updates.
  - "Take Over Chat" / "Resume AI" instant toggle button.
  - Live operator reply input sending messages with `role: 'human_agent'`.
  - Triage management: Status switcher (`open`, `in_progress`, `waiting_customer`, `resolved`, `closed`), Priority dropdown (`urgent`, `high`, `medium`, `low`), and Internal Staff Notes editor.
  - Auditory notification chime (`/audio/support-chime.mp3`) and pulsing unread indicator on incoming customer messages.
  - *Done 2026-11-17: queue, takeover toggle, human_agent reply and triage cores verified working (Zod-validated cores; toggle flips agent_paused + status; reply inserts role 'human_agent'; triage updates priority/status/notes — all read against the live staging schema). BUILT: useSupportRealtime hook (postgres_changes INSERT on conversation_messages + UPDATE on conversation_sessions, RLS-scoped to the operator's companies; polling kept as fallback); generated chime asset public/audio/support-chime.mp3 (0.53s, 3.4KB) + fail-soft playback + unseen-user-message detection shared by the Realtime event and the polling diff (seen-set dedupe, history never chimes); pulsing unread indicator per session, cleared on open; notes editor keyed per session (was stale across session switches); dead draft state removed. DEVIATION (named): the item's status list (open, in_progress) does not exist — the DB CHECK constraint, the Zod schema and the UI all use active/human_takeover/escalated/waiting_customer/resolved/closed; the DB vocabulary stands and the route docblock was corrected. The unread_staff_messages counter is never maintained (always 0); the indicator is client-side arrival state, not the counter. Proof: suite 2,664 passed/9 skipped/0 failed (11 new tests); tsc 301 sites, 0 added/0 removed; scratch build exit 0; chime serves 200 audio/mpeg; Realtime OBSERVED live with minted staging JWTs — member socket received the message INSERT + session UPDATE, non-member socket received 0 events (RLS scoping proven); probe fixtures removed, staging counts back to 0/0.*

- [x] **10.3.** Super-Admin `/root` Platform Owner Support & Live Moderation Command Console:
  - *Code check 2026-11-16: PARTIAL — takeover, moderation, gauges, and dataset download exist across dedicated files (not root.tsx); a single global console + chime behaviour is unproven (TODO-REMAINING.md §2).*
  - Global cross-tenant support session monitor in the `/root` console.
  - Platform-level human takeover override: super-admins can intervene, reply live, reassign priority, and close or escalate any session.
  - Internal audit notes log for cross-team coordination.
  - Real-time auditory chime and visual notification badge for incoming customer messages.
  - Token consumption gauges, average response latency, satisfaction rate, and one-click "Download RLHF Training Dataset (.jsonl)" button.
  - *Done 2026-11-17: cross-tenant monitor, takeover override (pause/resume, human_agent reply, priority/status incl. close + escalate) and the RLHF export (real prompt/chosen pairing, super-admin gated) verified working as-is; the export button was relabelled to the item's exact text. BUILT: stats strip (token consumption, avg assistant latency, satisfaction rate) via a new DI core over the most recent 5,000 rows with capped flags so partial coverage is labelled honestly; coordination notes log as append-only audit_log entries (super-admin-only by RLS, also visible in the Audit tab), replacing nothing — the single internal_notes field stays as the current handover note; console-level Realtime subscription in /root (chime + Support-tab badge + per-session pulses, surviving tab switches, with the panel's polling diff as fallback and a shared seen-set so history never chimes and no message alerts twice); the 10.2 realtime hook generalized with per-surface query keys (merchant defaults unchanged). GATING: the two listAdmin* wrappers and the three new wrappers now require auth + the super_admin role, mirroring the exporter — the panel was their only caller. The shared merchant-dashboard mutation wrappers stay ungated (broader auth question, separate hardening decision). 'Gauges' are a numbers strip, not dials. Proof: suite 2,675 passed/9 skipped/0 failed (11 new tests); tsc 301 sites, 0 added/0 removed net (one pre-existing TS2345 shifted +6 lines by the schema insert, message identical); scratch build exit 0 with the panel markers in the bundle; /root and /root?tab=support serve 200; staging probes verified the stats math (175 tokens / 300ms / 4.0), the note shape, and audit_log RLS (super_admin sees 1, plain member sees 0), fixtures removed. Browser-level badge/chime behavior unobserved (no operator login) — the transport was proven at protocol level in 10.2.*

- [x] **4.2.** Add AI Provider Management to the `/root` Super-Admin Console ([`src/routes/_authenticated/root.tsx`](file:///Users/rahman/Documents/quesystem2/src/routes/_authenticated/root.tsx)):
  - *Code check 2026-11-16: PARTIAL — key handling + probe exist in lib code (OPENROUTER_API_KEY in 2 files, 4 probe refs); the /root console UI was not located in any route (TODO-REMAINING.md §2).*
  - Read/write `OPENROUTER_API_KEY` in `platform_settings` table.
  - Pre-configure and verify the active key (value never recorded in docs).
  - Add "Test OpenRouter Connection" probe verifying both model inference and embedding generation.
  - *Done 2026-11-18 (scope superseded by user direction: open-source multi-provider router, not OpenRouter-only): LiteLLM AI Gateway 1.106.2 (digest-pinned, localhost-only) deployed on staging; QUE code repointed gateway-first with direct-OpenRouter fallback when AI_GATEWAY_URL is unset. New gateway-client (resolution company -> platform setting -> constant; the AI_DEFAULT_* settings are now honored in both modes; no silent cross-provider fallback), gateway-admin (master key from env only, never platform_settings), gateway.functions (console + tenant, super-admin/member guards, Zod validation), company_ai_settings table + RLS. Agent loop, knowledge indexer and semantic search migrated; console GatewayPanel (models + credit grants) in /root Settings; tenant bring-your-own-key section on the integrations status page; the probe now reports the active path. The item's original sub-bullets are covered: the settings editor already read/wrote OPENROUTER_API_KEY (verified 2026-11-18) and the probe tests the active path for both inference and embeddings. Proof: suite 2,720 passed/9 skipped/0 failed (33 new tests); tsc 299 sites, 0 added/0 removed; scratch + staging builds exit 0, 0 warnings, UI markers in chunks; live harness 10/10 against the staging gateway (routing fails only on the dummy provider key; /key/info shape verified info-nested with spend/max_budget; /key/update verified; the /model/list 404 was found live and fixed to /model/info); RLS probe member 1 / non-member 0 / super_admin 1; staging healthz + /root + status page 200, prod healthz 200, fixtures removed, gateway left with 0 models + the platform key only. Live inference unproven (no real provider key exists anywhere) - the proof ceiling until the user supplies one; authenticated browser e2e unobserved (no operator login).*

- [x] **17.2.** Add `/root` Super-Admin Disaster Recovery & Time-Machine Console:
  - *Code check 2026-11-16: PARTIAL — DR console exists as dedicated routes (dashboard.recovery.tsx 11 refs), not root.tsx; one-click snapshot/drill actions unverified (TODO-REMAINING.md §2).*
  - View existing snapshots with Git commit SHA, size, and timestamp.
  - One-click "Trigger Manual Snapshot" and "Run Restore Dry-Run Drill".
  - Display ML data preservation status and immutable training vault metrics.
  - *Done 2026-11-18 (design corrected by discovery + the codebase's own Phase 9 retirement: the console already existed as BackupsPanel on the /root backups tab - the 2026-11-16 'dashboard.recovery.tsx' read was a name collision, that route is the booking-recovery worklist; DR actions were already retired to HTTP 410 with an honest read-only reliability console, and 17.2 aligned the /root panel with that design instead of building executable buttons, which would need a DATABASE_URL superuser credential in the app env - a security decision left to the user): panel copy made honest (no-WAL-archiving boundary note + reliability link, real drill evidence or 'No verified drill recorded', checksum label fixed, static Tier-0/PITR/100% claims removed); time-machine.functions.ts metrics throw on count error, strict snapshot-name parsing, newest-first sort, shape-validated drill evidence; exec fns are retired 410 stubs; the three host scripts fail closed with measured drill evidence (status derived from measured state, per-run container password, supabase/postgres:17.6.1.136 image); the fabricated Sep-10 drill evidence was deleted from the repo; the 35 simulated snapshots (proven written by the deploy-canary test on each suite run) were quarantined (70 files). Proof: suite 2,740 passed/9 skipped/0 failed (16 new honesty tests); tsc 299 sites, 0 added/0 removed; scratch build exit 0 with panel markers in SSR + asset chunks; staging rebuilt + restarted (healthz 200, /root 200, prod healthz 200); real snapshot snapshot_1445c412_20261118_045155Z.tar.zst (1,168,039-byte plain-SQL dump, checksum OK, honest manifest) taken with a pg_dump-17 container shim (host pg_dump 16 cannot dump the pg17 stacks - operators need pg_dump 17 before production snapshot runs); real drill SUCCESS in 13s (150 public tables, companies 2/bookings 1/services 2/staff 1/conversation 0, 8/8 ON DELETE SET NULL FKs, tables_missing []), after three diagnosed container fixes (supabase_admin user, TCP readiness check, sanitized pg_dump diagnostics). Boundaries: no WAL archiving exists on either stack (archive_mode off) so PITR remains unavailable; the restore recovered QUE's public schema + data while the Supabase-managed auth schema partially diverged (fresh image GoTrue schema vs the staging stack's); the drill smoke probe failed (smoke-test.sh targets hardcoded 127.0.0.1:3000 - staging itself healthy); authenticated browser e2e unobserved (seed passwords unknown).*

## Phase B — The booking loop, QUE-side

The one loop, minus the parts that wait on other decisions: 2.2's
confirm / release / refill logic is QUE-side; its SMS transport is
decided when work starts (the Twilio path works today, the QBX path
comes later — do not build on Twilio and re-wire silently; the
choice is explicit). 2.4's pilots follow the loop; the deposit leg
of the go rule waits on 1.4. Spec: SMS-first Build Slice 1 v1.2
(held with the project record). Behaviour: book → 2-step SMS
confirm → remind → attend, or decline → release → waitlist offer →
refill, deposits on the loop. (ROADMAP Phase 2.)

- [ ] **2.2. Two-step confirm + auto-release + waitlist backfill**
  with expiring holds, consent/CASL recording, and dispute-evidence
  export.

- [ ] **2.4. Pilot scorecard + 3 pilots, 2–4 weeks** (ON/BC
  salons/spas first). Go rule: zero double-bookings, clear no-show
  drop or recovered bookings, ≥2 of 3 pilots willing to pay.

## Phase C — Channels and agent, no QBX

Only after the loop proves itself. WhatsApp, Telegram, and Discord
need no QBX; the inbox unifies them; the agent booking tool builds
on the proven RPCs; the fuzz count comes after the tools settle;
MCP last. 4.2's MCP text predates the 2026-11-16 MCP discovery
(server + SDK exist, unverified) — adopt-or-rebuild is the open
decision, not a fresh build by default. (ROADMAP Phases 3–4.)

- [ ] **3.2. WhatsApp** (approved templates, 24h window),
  **Telegram** (opt-in bot), **Discord** (staff alerts first;
  customer use only if pilots ask).

- [ ] **3.3. Unified inbox** with channel badges, consent, fallback
  order (preferred → SMS → email), and per-message metering.

- [ ] **4.1. Agent booking tool** through the same admission RPCs,
  with audit log and human handoff. Chat-first, approve-first.

- [ ] **7.3.** Product Discovery Question Engine:
  - *Code check 2026-11-16: PARTIAL — ask_discovery_question tool exists (3 refs); question quality against the spec was never verified (TODO-REMAINING.md §2).*
  - Formulates contextual, creative questions probing customer needs (e.g. skin type for medspas, group size for studios, urgency for consultations).

- [ ] **11.1.** Write AI Security Fuzzing Test Suite (`tests/unit/ai-security-fuzz.test.ts`):
  - *Code check 2026-11-16: PARTIAL — 6 tests pass; the '30+ payloads' count was never directly counted and stays unproven (TODO-REMAINING.md §2).*
  - Test 30+ prompt injection payloads, system prompt extraction attacks, and cross-tenant data probing.

- [ ] **4.2. MCP server, 5 tools:** availability, expiring hold,
  book, reschedule/cancel, waitlist fill. Scopes + rate limits.
  Correction 2026-12-07: an MCP server implementation exists in `apps/mcp-server` (19-tool registry), unverified and unhosted — adopt it or rebuild the planned 5-tool surface (owner decision).

## Phase D — Release hardening

Pre-launch work, in the order it must land: strict CI and repo
cleanup after the build is proven, deploy and DR machinery against
real staging, claims and docs corrected before anyone reads them as
promises, and release evidence LAST so it covers the final HEAD.
(ROADMAP Phase 0 remainder + release gates.)

- [ ] **0.10. Re-enable strict CI.** Remove the `tsc` bypass patches
  (`0001`/`0002` in repo root), make typecheck blocking, record a
  green baseline (typecheck + unit + booking-authority specs).

- [ ] **0.12. Repo cleanup.** Remove `.env` + `database.backup` from
  the repo root, remove CI-bypass patch files, keep one lockfile
  (pnpm), remove duplicated `skills/ruflo` plugin trees, rewrite
  `README.md` deployment truth (done in this rebuild — verify).

- [ ] **12.2.** Implement Automated Rollback Circuit Breaker:
  - *Code check 2026-11-16: PARTIAL — rollback/breaker code exists (50 refs) but nothing is deployed: single que.service, 0 blue/green containers, 0 canary refs in HAProxy/OpenResty (TODO-REMAINING.md §2).*
  - Health probe monitor checking `:3000/api/public/healthz` every 2 seconds.
  - Trip condition: HTTP 5xx rate $> 0.5\%$ over rolling 60s window or p95 latency $> 2\times$ baseline.
  - Rollback action: Shift traffic instantly back to Blue in $< 200\text{ms}$ and log critical incident event.

- [ ] **14.1.** Create Master Canary Deployment Pipeline Script (`scripts/ops/deploy-canary.sh`):
  - *Code check 2026-11-16: PARTIAL — pipeline script exists and its simulation test passes; it has never run against real infrastructure (TODO-REMAINING.md §2).*
  - Step 1: Pre-deployment time-machine snapshot (`scripts/ops/time-machine-snapshot.sh`).
  - Step 2: Build immutable Docker image tagged with commit SHA.
  - Step 3: Deploy to GREEN fleet.
  - Step 4: Run automated health probes, smoke tests (`scripts/ops/smoke-test.sh`), cache warm-up, and DB compatibility checks.
  - Step 5: Shift canary traffic progressively: 1% (Internal Staff) $\rightarrow$ 5% (10 Beta Tenants) $\rightarrow$ 25% (100 Active Tenants) $\rightarrow$ 100% (Global Cutover) with 3-minute soak times.
  - Step 6: Keep BLUE fleet alive in hot-standby for 2 hours post-cutover before decommission.

- [ ] **3.1.** Update [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) and [`BUGS.md`](file:///Users/rahman/Documents/quesystem2/BUGS.md) to replace `src/lib/permissions.ts` with [`src/lib/capability-registry.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/capability-registry.ts) and [`src/lib/route-permissions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/route-permissions.ts).
  - *Code check 2026-11-16: PARTIAL — BUGS.md carries the new refs (1 each, 0 stale); the ROADMAP.md half could not hold — the file was absent, and the current ROADMAP is the 2026-11-16 rewrite (TODO-REMAINING.md §2).*

- [ ] **3.2.** Update [`ROADMAP.md`](file:///Users/rahman/Documents/quesystem2/ROADMAP.md) and [`BUGS.md`](file:///Users/rahman/Documents/quesystem2/BUGS.md) to replace `src/lib/availability.functions.ts` with [`src/lib/booking.functions.ts`](file:///Users/rahman/Documents/quesystem2/src/lib/booking.functions.ts).
  - *Code check 2026-11-16: PARTIAL — same as 3.1: BUGS.md done, ROADMAP.md half superseded by the rewrite (TODO-REMAINING.md §2).*

- [ ] **3.3.** Remove phantom file references (`PLAN.md` and `TODO-HARDENING.md`) across all documentation.
  - *Code check 2026-11-16: FALSE — phantom refs remain: PLAN.md cited in 11 files, TODO-HARDENING.md in 10 files (whole-tree count) (TODO-REMAINING.md §2).*

- [ ] **17.3.** Run full verification and produce release evidence.
  - *Code check 2026-11-16: PARTIAL — 9 evidence files exist; contents unvetted and none covers the current HEAD (TODO-REMAINING.md §2).*

## Deferred — QBX later

Owner decision 2026-11-17: QBX work waits until the QUE surfaces
prove themselves. Resume trigger: the owner says QBX. The 2026-11-15
direction (QUE uses QBX as telephony; number package or pay as you
go) stands.

- [ ] **2.1. QBX SMS adapter** replacing the working Twilio call site
  in the reminder dispatcher; one telephony path only (reconcile
  Twilio scaffolding so only the QBX path can send).

- [ ] **3.1. QBX call handling:** hours routing, missed-call SMS
  text-back, after-hours answering with AI disclosure + human
  handoff. No press-1 IVR confirm as default.

- [ ] **3.4. Number package / pay-as-you-go billing** with number
  inventory and usage metering (no code exists today).

## Deferred — Stripe parked

Owner decision 2026-11-17: keep Stripe out for now. Resume trigger:
the owner provides Stripe test keys for staging and says resume.
Discovery is complete (runtime source is env-only; see the project
record); 1.4's box stays unchecked until the test-key run passes.

- [ ] **1.4. Stripe test-key run in staging.** Stripe is untested
  (owner-confirmed 2026-11-15). Resolve the `STRIPE_SECRET_KEY`
  runtime source first (absent from service env names); test
  checkout, deposit, refund, and webhook paths with test keys only.

- [ ] **2.3. Deposits / card-on-file** with policy consent, waiver
  log, and the Stripe paths proven in 1.4.

## Deferred — Rotation at production

Owner decision 2026-11-16: rotation waits until production. Resume
trigger: production. Do not raise rotation before then, and do not
treat it as a precondition for pushing or completing other work.

- [ ] **0.1. Rotate the exposed OpenRouter key.** It is hardcoded in
  `src/lib/ai/openrouter-client.server.ts` AND written in `TODO.md`
  (Part B, removed by this rebuild) AND in `SYSTEM.md` §10.1. Rotate
  at OpenRouter, remove the hardcoded fallback from source, keep keys
  in `platform_settings`/environment only. History scrub is a
  separate owner decision (see `AGENTS.md` no-rewrite rule);
  rotation alone neutralises every copy.

- [ ] **0.2. Rotate all other exposed secrets** with unique
  per-service values: root password, plaintext credentials in
  `/root/DEPLOYMNT_MAP.md`, GitHub token in the git remote URL, API
  key in a process command line. Remove secrets from docs, URLs, and
  process args. Rotating Supabase/JWT values requires coordinated
  updates to app + Supabase configs together.

## Gated — pilot demand only

Gated on pilot demand, as written. Nothing here blocks launch.
(ROADMAP Phase 5.)

- [ ] Website as booking page + simple site from the existing page
  builder. Marketing only where it touches bookings (rebooking,
  win-back, review requests). Sales only as client history +
  follow-up.

## Completed

Seventeen items, done and evidenced. Item text and evidence lines
are preserved byte-for-byte, grouped under their original waves.
The wave intros they were completed under are in git history.

### Wave 1 — Secure the house (done)

- [x] **0.3. Fix TLS.** Rebuild bitcart + framebase HAProxy PEMs from
  already-renewed certbot live certs, `chmod 600` PEMs, reload
  `haproxy.service` only. Bitcart served PEM expires 2026-11-23.
  - *Done 2026-11-16: 4 PEMs rebuilt (bitcart to Jan 22 2027, framebase/framique to Feb 7 2027, que-only SAN to Dec 31), supabase.qubickle.com renewed via webroot to Feb 14 2027, chmod 600 on all 19 PEMs, 9 deploy hooks installed, haproxy reloaded, live SNI verified. The "certbot.timer inactive" premise was wrong: certbot-renew.timer runs twice daily; the gap was failing certs + missing hooks, both fixed. The demo/shield/flamelearner clauses were removed 2026-11-16 per owner decision: those names serve ShieldGate, Ghost Sender and monitoring, not QUE.*

- [x] **0.6. Fix the QUE static root** on the OpenResty side to
  `/opt/quesystem2/.output/public`. Caddy side is the product
  owner's (no-touch rule for developing agents).
  - *Verified 2026-11-16: root set to /opt/quesystem2/.output/public in both OpenResty config copies (hashes equal), graceful reload clean, static serving proven on the real path (nginx etag, accept-ranges); Caddy untouched.*

- [x] **1.6. Input validation on the public agent endpoint.**
  `sendCustomerMessage` has no validator today; add Zod validation
  and confirm rate limiting.
  - Done 2026-11-16: Zod schemas on all 7 endpoint validators; public turn rate-limited (30/10 min per IP, fail-closed); logic in conversation-handlers.server.ts; 20 failure-mode tests green, full suite 2620 passed.

- [x] **9.2.** Server-Side Conversation, Notification & Feedback Engine (`src/lib/ai/conversation.functions.ts`):
  - *Done 2026-11-16: every handler core runs in try/catch with ConversationError sanitization (internals logged server-side, generic message to caller); Zod validation on all validators; user-message insert fail-closed, assistant-message log fail-soft; 20 failure-mode tests green (tests/unit/conversation-functions.test.ts).*
  - Logs turn-by-turn messages with token usage, latency, and tool invocations.
  - Server function `sendHumanAgentMessage`: enables operators to send live messages (`role: 'human_agent'`) directly to the customer session.
  - Server function `toggleHumanTakeover`: switches `agent_paused` on/off and updates session status (`human_takeover` vs `active`).
  - Server function `updateSessionTriage`: updates session `priority` (`urgent`, `high`, `medium`, `low`), `status`, and appends `internal_notes`.
  - Server function `submitMessageFeedback`: records user thumbs up/down, 1–5 star rating, and resolution status to compute turn-level reward signals.

### Wave 2 — Prove the ground truth (done)

- [x] **5.4.** Regenerate Supabase TypeScript types (`scripts/gen-db-types.mjs`).
  - *Done 2026-11-16: regenerated `src/integrations/supabase/types.ts` — the old code-check line cited the wrong file (`src/sdk/types.ts` is the hand-written SDK types). Generated from the full migration chain applied to a scratch Supabase DB (110/137 files apply; 27 fail — Wave 3 chain repair), with HEAD blocks preserved for the 10 tables whose migrations fail. The named script was NOT run: it crashes on aggregates, maps timestamptz/int/bool/varchar to `unknown`, drops enums, and empties Relationships (warning comment added to the script). Proof: 141 tables (was 116), 213 functions, Enums section added, Relationships on 113 tables (was 42, strict superset), 0 fresh `unknown` columns, duplicate support_tickets resolved, unit suite 2,620 passed, tsc 597 → 302 errors (312 sites removed, 17 added are newly-visible real mismatches).

- [x] **0.4. Pin down the healthz failure** in the Kong/JWT/PostgREST/
  plans chain (`/api/public/healthz` degraded/db-fail since at least
  2026-11-14). Read-only pindown script prepared; do not use keys
  from the deployment map for testing.
  - *Verified 2026-11-16: Kong logged QUE healthz query (GET /rest/v1/plans?select=id&limit=1) as 401 at the hit second — JWT auth rejects the publishable key. Kong/PostgREST/plans table otherwise proven working (deploy-app-1 gets 200s). Key-alignment fix is separate follow-up work.*

- [x] **1.1. Read the booking RPC bodies** from `supabase/migrations`
  (`availability_slots_authoritative`, admission,
  `count_service_bookings`, overlap/clash/round-robin, cancel_*,
  `booking_by_management_token`). Verify advisory locks, overlap
  handling, and idempotency. Read-only script prepared.
  - *Verified 2026-11-16: bodies read — availability authority + serialized admission (2 advisory locks, shared authority re-check, single insert), overlap/clash/round-robin, versioned cancels with operation_id replay. Creation has no idempotency-key replay (retries fail closed on the slot check) — note for the 1.2 specs.*

- [x] **0.8. Verify `getBookingConfig` tenant scoping.** It reads
  `staff_availability` unfiltered and filters in memory; confirm RLS
  scopes it per tenant, and filter in the query regardless.
  - *Done 2026-11-16: RLS does NOT scope per tenant — the "availability public read" policy permits availability rows for every published, non-suspended company, and the query runs under the publishable-key client, so RLS applies at published-tenant grain only. The in-memory filter was the only per-tenant boundary. Fixed: getBookingConfig now fetches the company-filtered staff list first and queries staff_availability with .in("staff_id", staffIds) (skipped when empty); the unfiltered read is gone, output identical. Proof: full unit suite 2,620 passed, tsc 302 errors (baseline, zero new sites, none in booking.functions.ts).*

- [x] **2.4.** Verify `./node_modules/.bin/vite build` compiles with zero route-scanner warnings.
  - *Done 2026-11-16: fresh-install build in a scratch copy (pnpm install + ./node_modules/.bin/vite build) exits 0; server entry + nitro.json built. Zero route-scanner warnings: the 2,482-line build log contains no scanner warnings of any kind. The old framer-motion blocker is gone (fresh install resolves framer-motion@13.5.1). Frozen-lockfile install fails (pnpm-lock.yaml stale vs package.json) — plain install used; lockfile refresh is follow-up work, not part of this item.*

- [x] **11.4.** Run production build: `./node_modules/.bin/vite build` (0 warnings, 0 errors).
  - *Done 2026-11-17 (scoped per user decision): Vite passes emit ZERO warnings (onwarn filter + 1500 kB chunk limit in vite.config.ts, commit 1c37447b; rebuild exit 0, 0 errors). CAVEAT: the Nitro bundling pass still emits 111 MODULE_LEVEL_DIRECTIVE notices, all third-party (framer-motion 63, react-router 19, react-query 15, radix/sonner rest) — unconfigurable through the supported surface (preset's nitro option type is closed; Nitro's pass does not inherit Vite's onwarn). The item's bar is scoped to the configurable passes by the user's 2026-11-17 decision; the Nitro notices remain a known, documented limitation. The __root analytics dynamic import stays (deferral is test-guarded).*

- [x] **2.3.** Address identifier parameter warnings in dynamic feed/sitemap routes (`$slug[.]xml.ts`, `$slug[.]txt.ts`, `$slug[.]svg.ts`).
  - *Done 2026-11-16: all three variants exist and build clean — tenant-sitemap.$slug[.]xml.ts, tenant-robots.$slug[.]txt.ts, and og.$slug[.]svg.ts (the old ".svg not found" line was a non-recursive search error; the file is at src/routes/api/public/). All are registered in routeTree.gen.ts. Zero identifier/parameter warnings in the build log; no feed route files exist. No code change needed.*

- [x] **1.5. Resurrect the booking-continuity items** from
  `TODO-PHASES-1-12.md` E0/E1 (state-transition invariants,
  idempotency keys, durable outbox/inbox for notifications, governed
  recovery queue, reconciliation, failure drills) — re-verify each
  against current code before counting it done.
  - *Done 2026-11-17: re-verified all 5 E1 items against current code (E0/E0.1 are release governance, not booking continuity — out of this item's scope per its parenthetical). E1-1 PARTIAL: versioned transition authority + lifecycle-event audit + webhook/reminder retry hold; idempotency keys exist only for reminders + cancel replay — creation has none (gap already carried to 1.2). E1-2 PARTIAL: no durable outbox; reminders have idempotency keys, webhooks have delivery-state + dead-letter, notifications/recovery actions have no idempotent delivery pattern. E1-3 GAP: recovery queue is a governed READ surface only (followup_tasks worklist, no mutations by design) — no authoritative-availability, conflict, consent, escalation, or timeline controls. E1-4 GAP: no automated reconciliation or divergence detection exists; the recovery dashboard is manual review only. E1-5 MACHINERY-ONLY: 5 failure scripts + 358-line test file exist and the tests pass; 6–7/8 scenarios asserted (delayed webhook missing); live drills need disposable environments (staging down, Wave 3). The E1 items stay unchecked in the archive; the E1-3/E1-4/E1-2 gaps are follow-up build work, not counted done here.*

- [x] **4.3.** Register `OPENROUTER_API_KEY` in the platform-settings catalog (`src/lib/platform-settings.functions.ts`, `PLATFORM_SETTINGS_CATALOG`) with cache invalidation on update (`invalidatePlatformSetting` in `src/lib/platform-settings.server.ts`).
  - *Done 2026-11-17: verified against current code; the original citation named only .server.ts (plus a stale local file:// link) — the registration lives in the catalog in .functions.ts (OPENROUTER_API_KEY, category ai, secret) with a super-admin seeder defaulting it to empty; the 10s-TTL cache + invalidatePlatformSetting live in .server.ts (generic, 0 key refs by design); both mutation paths (upsert + delete, super-admin only) invalidate the key after writing. No code change needed; citation corrected in the item text above.*

### Wave 3 — Prove the booking core (done except 1.4, deferred)

- [x] **0.5. Restore staging** (Supabase stack + app) mirroring
  production via OpenResty, or remove the staging routes pointing at
  dead backends. No billing/telephony testing in production.
  - *Done 2026-11-17 (fresh QUE staging per user decision 2026-11-17 02:08; the item's ShieldGate staging is out of scope and untouched): new stack at /root/supabase-docker-que-staging (11/11 containers healthy, Kong 8011, Studio localhost-only :8012, pooler 6544/5440); migration chain repaired (commit 79b7d5d2) — 137/137 apply to a fresh DB, 272 functions, RLS-helper grants fixed, governed read models intact; staging app at /opt/quesystem2-staging (detached HEAD 79b7d5d2) served by que-staging.service on :3110 with EnvironmentFile /etc/que-staging.env; OpenResty vhosts staging.qubickle.com + staging-supabase.qubickle.com; Let's Encrypt cert (both SANs, to Feb 14 2027) + deploy hook + HAProxy PEM. Verified end-to-end over HTTPS: staging healthz 200 {"status":"ok","db":"ok"}, homepage 200, anon Kong read 200 (legacy keys — PostgREST rejects sb_ keys on this template), Studio unreachable publicly; production healthz/homepage 200 throughout.*

- [x] **1.2. Booking-authority specs green in staging.** Concurrent
  admission (zero double-bookings), cancellation/reschedule/no-show
  transitions, version-conflict handling, DST boundaries, retry and
  duplicate-request behaviour.
  - *Done 2026-11-17 (all against the staging DB, que-staging-supabase-db; specs run in rollback transactions, baseline counts 1 booking / 6 auth users / 2 companies intact throughout; probe fixtures removed, integrity triggers verified re-enabled, staging healthz 200 after): P1 RLS isolation, P2 lifecycle authority, P3 availability authority and P4 cancellation authority all exit 0 with their OK markers. Three spec files fixed (no schema or app-code change — the authority held, the specs were stale): P1 fixture gained the user_roles rows every real user carries (the bookings operator-read policy requires has_permission, which consults user_roles); P2's final assertion was a bare IF outside any DO block (syntax error) and is now wrapped; P3 used an invalid assignment_mode ('manual', constraint/Zod allow single/round_robin/collective), a vacuous DST-date threshold (84600 matched every day, so it tested tomorrow — now 43200, spring-forward only) and a renamed holiday column (name -> label). Live probes: 20-way concurrent admission on one slot produced exactly 1 booking (19 fail-closed); an identical retry errored instead of replaying (creation has no idempotency-key replay — gap stands, fail-closed behaviour proven); a stale cancel version was rejected (booking_cancellation_invalid); repeating a cancel with the same operation_id left state identical (cancelled, v2); fall-back DST (2027-11-07, America/Toronto) emitted 15 slots / 15 distinct instants / 15 distinct local labels over a 4h30 span, the repeated 01:00 hour resolving to its first occurrence per the evaluator's documented rule. Unit suite 2,620 passed / 9 skipped / 0 failed on the fixed tree.*

- [x] **8.1.** Implement Action Agent Tool Registry (`src/lib/ai/action-tools.server.ts`):
  - *Code check 2026-11-16: PARTIAL — all 6 tools exist and E.164 validation exists (10 refs), but check_availability_slots does NOT call availability_slots_authoritative (0 refs) (TODO-REMAINING.md §2).*
  - *Done 2026-11-17 (availability wiring; Wave 3 scope per the wave intro): check_availability_slots no longer returns hardcoded times — it validates service/staff UUIDs, date and party size, checks the named staff member or every staff member of the company, and returns only slots from availability_slots_authoritative through the new shared module src/lib/availability-authority.server.ts, which getAvailableSlots in booking.functions.ts now also delegates to (exactly one RPC call site in src/). 11 new unit tests + updated ReAct/p3 contract tests; suite 2,631 passed / 9 skipped / 0 failed; tsc 0 added sites vs the d1c1127f baseline. Staging probes (fixtures removed, baseline intact, healthz 200): two staff with disjoint hours returned 10 + 10 slots / 20 distinct instants, a cross-tenant call returned 0, and the exact TS payload over PostgREST returned HTTP 200 with identical slots. Carried, not fixed here: create_support_ticket still inserts the tenant (ST2) shape into the platform (ST1) support_tickets table — the Wave 5 schema decision recorded in 0.5; transfer_to_human_agent updates the session row but dispatches no realtime alert (per the item text) — Wave 5 agent work.*
  - `create_support_ticket`: Validates input, inserts into `support_tickets`, emits notification to staff.
  - `submit_callback_request`: Validates E.164 phone format, inserts into `callback_requests`.
  - `ask_discovery_question`: Generates qualification questions based on active services.
  - `check_availability_slots`: Queries `availability_slots_authoritative` via `booking.functions.ts`.
  - `search_knowledge_base`: Queries `company_knowledge_base` vectors.
  - `transfer_to_human_agent`: Pauses autonomous agent loop (`agent_paused = true`), updates status to `escalated`, sets priority to `high` or `urgent`, records transfer reason, and dispatches real-time alerts to `/root` and merchant consoles.

- [x] **1.3. One shared Supabase client module.** 33 files create
  clients directly today; migrate call sites, keep config in one
  place.
  - *Done 2026-11-17: one shared module src/integrations/supabase/shared-client.ts now owns all four createClient call sites in src/ (public, service-role, per-user, browser) plus all Supabase URL/key resolution and the sb_ fetch normalization; the four previous modules (client.ts, client.server.ts, auth-middleware.ts, optional-auth-middleware.ts) delegate to it, and 27 direct call sites + 1 dead import were migrated (fresh server clients, no-session options, domain-error and graceful-degradation paths preserved). 13 contract/behavior tests; suite 2,644 passed / 9 skipped / 0 failed; tsc 301→301 sites with per-file counts identical (13 apparent pairs are the same pre-existing errors shifted up by removed lines; 0 errors in the new module). 1.2 specs P1-P4 re-run green on staging (baseline counts intact). Temp-port smoke run of the built bundle: healthz 200, sitemap 200, homepage 200, no production host baked. Excluded deliberately: Que SDK sample in developers.tsx, failure-drill + ops scripts, packages/que-sdk, test harnesses. Observed, not fixed: preview.$token.tsx and governed-page-publishing.functions.ts import SUPABASE_SERVICE_ROLE_KEY from client.server.ts, which exports no such name — those HMAC paths throw today and need their own decision.*

---

## Superseded — no work required

Kept for the record with its verdict. Not part of the sequence.

- [ ] **11.5.** Update `ROADMAP.md` Section 8 to reflect the delivered AI Support Agent, Moderation & Action Engine.
  - *Code check 2026-11-16: SUPERSEDED — ROADMAP.md §8 as written was never updated; superseded by the 2026-11-16 ROADMAP rewrite + MVP.md §2 (TODO-REMAINING.md §2).*

---

## Appendix — Historical program reference (2026-09-10)

The Sep-10 program's front-matter, specifications, and track/phase
structure, preserved verbatim below. Its remaining items moved into
the waves above with their numbers unchanged, so the headings below
carry no items. The 33 items the code backs as done were removed
2026-11-16; the full pre-removal file is in git history (commit
cccac13d) and the evidence is in `TODO-REMAINING.md` §6. The
original Sep-10 marks are in git history (commit 3446270c). Secret
values were removed and must never be restored. Where live
production contradicts a verdict, live production wins. Do not
renumber: code comments and `TODO-REMAINING.md` cite these numbers.

# QUE — Autonomous Support Agent (Nemotron Engine), Zero-Downtime Deployments & System Remediation Program

**Document Status:** Rebuilt 2026-09-10. Master execution plan combining:
1. **Autonomous Support Agent & Action Engine (Nemotron Stack)** (`AI_AGENT_CONTRACT_VERSION 1.0.0`)
2. **Shopify/WordPress-Grade Zero-Downtime Canary Deployments & Expand-Contract Migrations** (`DEPLOYMENT_ARCHITECTURE_VERSION 1.0.0`)
3. **Time-Machine Disaster Recovery & Immutable ML Data Preservation** (`DATA_IMMORTALITY_CONTRACT_VERSION 1.0.0`)
4. **System Alignment & Health Remediation Program ([`REPORT.md`](./REPORT.md))**

**Owner:** QUE Product, Engineering, Security & Systems Architecture  
**Repository:** `devrahmanbd/quesystem2`  
**Constitution:** [`SYSTEM.md`](./SYSTEM.md) Sections 10, 11, and 12  
**Audit Source:** [`REPORT.md`](./REPORT.md)  
**Historical Archives:**
- [`TODO-EXPANDED-MVP.md`](./TODO-EXPANDED-MVP.md) — 200 delivered steps (Phases A–L) of the WordPress-class content platform & Elementor-class page builder.
- [`TODO-PHASES-1-12.md`](./TODO-PHASES-1-12.md) — Archived legacy 12-phase booking core program.

---

## Technical Specifications (Source of Truth)

### AI Agent Stack Specification
- **Provider:** OpenRouter (`https://openrouter.ai`)
- **Chat & Action Inference Model:** `nvidia/nemotron-3-ultra-550b-a55b:free`
- **Retrieval & Embedding Model:** `nvidia/llama-nemotron-embed-vl-1b-v2:free`
- **Platform Credential:** Managed at `/root` Super-Admin console (`platform_settings` key `OPENROUTER_API_KEY`), with runtime fallback to environment variable `OPENROUTER_API_KEY`.
  - **Active Key:** [REMOVED in the 2026-11-15 rebuild — never store keys in docs; see Part A, Step 0.]
- **Architectural Pillars:**
  1. **Reinforcement Learning (RL):** Turn-level reward feedback (thumbs up/down, 1–5 rating, resolution tracking) and RLHF/DPO JSONL training dataset export.
  2. **Atropos Safety Harness:** Price and availability hard-grounding, tenant isolation invariant, prompt injection defense, and sentiment crisis escalation.
  3. **Harnessing & RAG Context:** Embedding ingestion and cosine similarity vector search over services, policies, and FAQs.
  4. **ReAct Looping:** Multi-step autonomous Thought $\rightarrow$ Action $\rightarrow$ Observation $\rightarrow$ Reflection loop capped at 5 iterations.
  5. **Action Agent Powers:** Support ticket creation, customer callback request scheduling, live slot checking, and proactive product discovery questioning.
  6. **Telemetry & Persona Harvesting:** Deep capture of client IP, CF IP, geo, User-Agent, browser, viewport, UTM tags, and session navigation journey.

### Zero-Downtime Deployment & Canary Specification
- **Architecture:** Immutable Docker artifact $\rightarrow$ Deploy Green $\rightarrow$ Health/Smoke/Warmup checks $\rightarrow$ Tenant/Percentage Canary Shifting (1% $\rightarrow$ 5% $\rightarrow$ 25% $\rightarrow$ 100%) $\rightarrow$ Blue hot-standby for $<200\text{ms}$ instant rollback.
- **Database Migrations:** Strict 4-step **Expand $\rightarrow$ Dual-Write $\rightarrow$ Switch Read $\rightarrow$ Contract** protocol to prevent table-lock downtime and retain backward compatibility with Blue.
- **Rollback Triggers:** Automated trip on 5xx error rate $>0.5\%$ over 60s, p95 latency $>2\times$ baseline, or connection pool exhaustion.

### Time-Machine Disaster Recovery & ML Data Immortality Specification
- **Time Machine Backups:** Automated atomic database + disk snapshots pre-deployment (`snapshot_${COMMIT_SHA}_${TIMESTAMP}.tar.zst`) with continuous WAL streaming for sub-second Point-in-Time Recovery (PITR).
- **ML Data Immortality Invariant:** Operational deletions in `users` or `companies` NEVER purge training data, conversation histories, visitor personas, or reward signals.
  - Foreign keys use `ON DELETE SET NULL` or decoupled ID mappings.
  - GDPR right-to-be-forgotten requests pseudonymize PII (`[REDACTED_USER_<HASH>]`) while preserving dialogue tokens, tool calls, and RL rewards in the permanent training vault.

---

## Track 1: System Alignment & Health Remediation (REPORT.md Fixes)

### Phase 1 — Test Suite Hardening & Offline Resilience

### Phase 2 — TanStack Router Compilation Cleanup

### Phase 3 — Documentation Reconciliation & Drift Elimination

---

## Track 2: Autonomous Support Agent & Action Engine (Nemotron Stack)

### Phase 4 — OpenRouter Client & /root Platform Owner Console

### Phase 5 — Database Schema & Data Models (With ML Immortality & Moderation Invariants)

### Phase 6 — Atropos Safety Harness, Knowledge Boundary & Honest Uncertainty

### Phase 7 — RAG Knowledge Engine & Vector Embeddings

### Phase 8 — Action Agent Tools, ReAct Loop & Human Escalation

### Phase 9 — Telemetry Harvesting & Reinforcement Learning Pipeline

### Phase 10 — UI Surfaces: Public Widget, Merchant Dashboard & /root Platform Owner Console

### Phase 11 — Verification, Security Fuzzing & Production Certification

---

## Track 3: Shopify/WordPress-Grade Zero-Downtime Canary Deployment & Expand-Contract Migrations

### Phase 12 — Ingress & Canary Load Balancing Architecture

### Phase 13 — Expand-and-Contract Database Migration Framework

### Phase 14 — Automated Blue/Green Canary CI/CD Orchestration

---

## Track 4: Time-Machine Disaster Recovery & Immutable ML Data Preservation

### Phase 15 — Time-Machine Snapshot & Point-in-Time Recovery (PITR) Engine

### Phase 16 — ML Training Data Immortality & PII Pseudonymization Engine

### Phase 17 — Automated Disaster Recovery Rehearsal & Verification Drill

</details>
