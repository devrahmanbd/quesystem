<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

---

## QUE PROJECT ADDITIONS (Manus, 2026-08-18)

### #1 LESSON — IMAGE GENERATION QUOTA MUST BE CHECKED FIRST (never plan images last)

**The mistake (2026-08-18):**
When the /solutions/clinics-medspas visual storytelling fix was planned, the image plan
(6 art-directed clinic scenes) was fully designed — prompts, placement, CSS slots — but
the image quota was never checked before committing to the plan. The quota (20/20 daily
on the agent's free plan) was already exhausted by earlier work in the same day, so the
integration work was blocked at the end, wasting planning time and delaying delivery.

**The rule (mandatory order of operations for any visual redesign):**

1. **Before** planning or starting any task that requires generated images, verify the
   image quota is sufficient for the full plan (count the planned images and confirm
   remaining quota >= count, with margin).
2. **Generate images FIRST** at the start of the task — images are the bottleneck, not
   code. Generate them before doing CSS/JSX planning work, so failures surface early.
3. If quota is insufficient: state it immediately in the first status message, do not
   spend time on design/plan documents that cannot be completed yet.
4. Never save the visual plan and stop at "pending quota" while other tasks are queued —
   either generate immediately or explicitly inform the owner of the blocked state.

**Why it matters:** code work can be redone cheaply; planning + integration time spent
before knowing images are unavailable is pure waste, and the owner experiences it as a
blocked delivery at the end of a task rather than a decision at the start.

**Context that caused the exhaustion on this page (clinics-medspas):** a prior session
had already planned 13 product-UI visuals for this same page (`docs/clinics-visual-plan.md`,
now superseded by `docs/clinics-visual-story-plan.md`) without checking quota; combined
with the studios/salons page visuals (8 WebP visuals in `public/studios/`), the daily
quota was consumed before the clinics scenes could be produced. Image-hungry pages must
therefore coordinate quota across pages within a day, or batch generations across days.

**Current pending state (2026-08-18):** the 6-image clinics plan is documented at
`/home/ubuntu/clinics-visual-story-state.md`; the .que-clinics-page__asset CSS class
already exists in `src/styles.css`; the 5 reverted img placeholders on the clinics page
await the generated images (resave under the same filenames in `public/clinics/` and
recompose).

### #2 LESSON — JSON-LD must be emitted SSR-only in TanStack Start

Duplicate JSON-LD (Organization, BreadcrumbList, FAQPage) appeared on hydration because
`<script type="application/ld+json">` was emitted in both SSR and client render. Guard:
`typeof window !== "undefined" ? [] : [...]` in `src/routes/__root.tsx` and
`solutions.$slug.tsx`. Verified: exactly 1x each schema per solution page.

### #3 LESSON — root canonical must not override route canonicals

The root layout emitted a base-only canonical that overrode every route's canonical URL.
Removed the root canonical; per-route canonicals live in the route components. Verified
with the schema-check script (`/home/ubuntu/verify_schema.py`).

### #4 LESSON — global shell component order matters (footer example)

The /why-que footer rendered above the hero because the footer was placed before the hero
in the component tree (que-why-page.tsx). Structural fix only: move the single footer to
below the closing CTA. Never "fix" layout order problems with CSS.

### #5 MEMORY — CAL.COM-GRADE HARDENING PROGRAM (2026-08-18)

Owner request: make the QUE system foolproof like cal.com/calend.ly — abuse, spam,
carding, scammer and malicious-activity proof, disaster recovery, real-world-scenario
resilience, plus an integration system with SDK, MCP (future plan), embedding, and
custom domains. Deliverable: `TODO-HARDENING.md` (in-depth, phase-based) built from
a full codebase-vs-SYSTEM.md/ROADMAP.md/TODO.md gap analysis benchmarked against
cal.com and Calendly production patterns.

Verified facts to carry forward (see TODO-HARDENING.md for the full gap table):

- Existing strengths: webhook signing (t=,v1= HMAC, replay + stale-window checks in
  `src/lib/webhooks.server.ts`), tenant-isolation policy in SYSTEM.md, cross-tenant RLS
  suites written but NOT verified live, embed.js route exists embryonically
  (`/api/public/embed/$slug.js` → iframe at `/u/$slug/book?embed=1`), custom-domain
  request/verify/status/recheck plumbing partially built, backup dashboard ops
  (`src/lib/backup.functions.ts`), SCIM 2.0 minimal route (167 lines).
- Missing entirely: org email/domain blocklist + report/review/silent-block abuse flow
  (cal.com blocklist pattern), Requires-Confirmation pending gate, public developer API
  with scoped OAuth keys and SDK, MCP server, outbound customer webhooks, carding
  defense (velocity/CAPTCHA/Radar signals), RPO/RTO + WAL archiving + restore drills,
  full SCIM (Groups, Bulk, Patch, search), incident playbooks.
- Reference research saved at `/home/ubuntu/hardening-analysis-state.md` (sources:
  cal.com/help/security/blocklist, cal.com blog Requires-Confirmation, esecurityplanet
  Cal.com breach post-mortem, docs.stripe.com card-testing checklist,
  calendly.com embed options, cal.com/docs/mcp-server, Postgres DR guide).

### Deployment facts

- Production: que.qubickle.com, deployed by GitHub Actions workflow (blue-green Docker
  via workflow on push to `main`). If workflow runs fail with "recent account payments
  have failed", GitHub Actions billing is the blocker — not the code. Manual fallback on
  production server: `git pull origin main && docker compose --env-file .env up -d --build`.
- Local sandbox preview: nginx :8081 → app :4321 (sandbox gateway intercepts path `/`).
- Build: `rm -rf .output node_modules/.nitro .tanstack && NITRO_PRESET=node-server RUNTIME=node pnpm exec vite build` then `python3 /home/ubuntu/patch_chunks.py` (its "helper-providing chunk not found — abort" message is harmless), then restart `index.mjs` on :4321.
- **NEVER chain build + kill + restart.** Build first, verify, then kill and restart.
- PAT (repo-scoped, user accepts exposure): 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 → devrahmanbd/quesystem2, branch `main`. Push after every completed fix.
- Smoke test: `bash /home/ubuntu/shell-smoke.sh` (expected failure: /help nav=0).

### Design system (Signal Atlas)

Mineral night #07111f (--qf-ink), cool paper #edf2f0 (--qf-paper), electric signal lime
#d2ff3f (--qf-acid). Semantic: aqua #6fd8ff = live/capacity, violet #a78bfa = automation,
coral #ff7a59 = attention/waitlist. Fonts: Sora (display), Manrope (body), JetBrains Mono
(details). QUE is a product of QUBICKLE — all content reflects this.

### Hard rules for public pages

- Visual correction only: do not change copy, section order, animations, nav, footer, or
  the global shell when fixing a page's visuals.
- No faded body text, no grey-on-grey; primary text strong, body copy comfortable.
- Real product-UI visuals are the default proof; human scene imagery (when requested) is
  art-directed, consistent across the page, and pairs the human scene with visible QUE UI.
- Mobile 390px: every visual must remain useful, no horizontal overflow.
- Keep all existing blog post URLs intact.
- JSX rule: no trailing comma after the last attribute in self-closing JSX elements.
- Push to GitHub after every completed fix.

### #6 MEMORY — PHASE 14 RATE LIMITING: SERVER-FN CONTEXT + SECURITY_EVENTS TYPE SERIALIZATION (2026-08-18)

**Mistake 1: context.request does not exist on createServerFn middleware context.**
`attachOptionalSupabaseContext` (in `src/lib/optional-auth-middleware.ts`) passes only
`{ supabase, userId, claims }` into `next({ context })`. Any code trying to read
`context.request` inside a server function handler will fail TypeScript. The correct
pattern (see `src/lib/auth-protection.functions.ts`) is to import `getRequestHeader`
from `@tanstack/react-start/server` and call it directly inside the handler:

```ts
import { getRequestHeader } from "@tanstack/react-start/server";
const ip = getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for")
  ?? getRequestHeader("x-real-ip") ?? "unknown";
```

**Mistake 2: SecurityEventRow payload type must be serializable for TanStack.**
`Record<string, unknown>` fails TanStack's `ValidateSerializableMapped<>` type check.
Use `Record<string, string | number | boolean | null>` and map each value:

```ts
typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v : String(v ?? "")
```

**Mistake 3: admin.security.tsx must live under `src/routes/_authenticated/`**
to inherit the `requireSupabaseAuth` middleware path. Placing it at
`src/routes/admin.security.tsx` causes `TS2345: Argument is not assignable to
parameter of type 'keyof FileRoutesByPath'` because the generated `routeTree.gen.ts`
has no such key until a build regenerates it. Always place admin routes under
`_authenticated/` and let the admin shell (`DashboardShell` + `checkIsAdmin`) gate access.

**Phase 14 rate-limit tier registry (in `src/lib/rate-limit.server.ts`):**
- `ANONYMOUS`: 60/min (public booking links, embed, lead forms, newsletter, track)
- `AUTHENTICATED`: 300/min (dashboard sessions, workspace buckets)
- `API`: 120/min (future public API keys)
- `INTERNAL`: 1000/min (cron, system webhooks)
- Buckets matching `auth|login|signin|signup|password|mfa|otp|magic|booking.create|payment|card`
  default to `failureMode: "closed"` (deny when rate-limit infra is unavailable).
- Redis is primary (via `@/lib/adapters/cache`), Postgres `check_rate_limit` RPC is fallback.
- A 5-failure / 30s circuit breaker prevents cascading RPC calls.
- Degradation events log to `security_events` with `RATE_LIMIT_FAIL_CLOSED` (severity HIGH)
  so the admin dashboard can observe them.


### #7 MEMORY — PHASE 15 BLOCKLIST + ABUSE REPORTING: SEVERITY NAME + ADMIN PAGE PATH (2026-08-18)

**Severity constants are `INFO | WARNING | HIGH | CRITICAL`** (not `MEDIUM`).
`SECURITY_SEVERITY.WARNING` is the correct key for mid-level events like blocklist hits.

**Admin moderation page path:** `src/routes/_authenticated/admin.moderation.tsx`
(route: `/_authenticated/admin/moderation`). Follows the existing admin pattern:
`DashboardShell` + `checkIsAdmin` gate + `listOpenAbuseReports` / `listBlocklistEntries`
/ `reviewAbuseReport` / `adminAddBlocklistEntry` server functions in
`src/lib/admin.moderation.functions.ts`.

**Blocklist engine (cal.com pattern):**
- Tables: `tenant_blocklists` (scope: global/org, entry_type: email/domain) +
  `abuse_reports` (open/reviewed/ignored/blocked). Both RLS: service_role only.
- RPC `is_email_blocklisted(_email, _tenant_id)` checks global + org scope,
  both exact email and domain-suffix match.
- Booking-time check: `checkBlocklist()` in `src/lib/blocklist.server.ts`.
  Fails CLOSED on infra error (treats as blocked + logs degradation event).
- `addBlocklistEntry()` normalises to lowercase, validates format, handles
  unique-constraint (23505) as idempotent success.
- Wired into `createPublicBooking` in `booking.functions.ts` — a hit throws a
  generic "could not be completed" error (silent rejection to the attacker).


### #8 MEMORY — PHASE 16 CARDING VELOCITY: SEVERITY + SECURITY_EVENTS KEYS (2026-08-18)

**Correct SECURITY_EVENTS keys** (verify in `src/lib/security-events.server.ts` before use):
- `CARDING_VELOCITY_ALERT` (not `PAYMENTS_CARDING_VELOCITY_ALERT`)
- `CARD_DECLINE_BURST` (not `PAYMENTS_CARD_DECLINE_BURST`)
- Severity is `INFO | WARNING | HIGH | CRITICAL` (not `MEDIUM`)

**Stripe webhook `Dispute` type:** Stripe SDK's `Dispute` does NOT have
`payment_intent_details`. Use `as any` cast to access nested billing email:
`(dispute as any).charge_details?.billing_details?.email`.

**Carding velocity architecture:**
- `payment_attempts` table: tracks every charge attempt (IP, email, card fingerprint, outcome, amount, is_low_value)
- `payment_disputes` table: tracks Stripe disputes linked to bookings via payment_intent
- `carding_velocity_config` table: per-tenant velocity ceilings (default config at platform level)
- RPCs: `check_carding_velocity(ip)`, `check_small_value_velocity(company_id)`, `check_emails_per_ip(ip)`
- All fail CLOSED on infra failure (treat as blocked + log degradation event)
- CAPTCHA gating: first attempt free, subsequent within 900s window require CAPTCHA
- Dispute webhooks wired into existing `/api/public/webhook/stripe` route
- Fraud metadata for Stripe: `buildStripeFraudMetadata()` emits customer_ip/email/name/billing


## 6. LESSON: Phase 17 — Invite-Safety / ATO Hardening
- **Verified fact:** Supabase `select('id', { count: 'exact', head: true })` returns `{ data, count }` — destructuring must be `const { count }` NOT `const { data: count }`. Using `data: count` aliases the (null) data to count, always returning 0.
- **Verified fact:** `createServerFn` with `.middleware([requireSupabaseAuth])` exposes `{ context, data }` in handler — context has `supabase` and `userId`. Client must use `useServerFn(fn)` wrapper.
- **Verified fact:** Calling a POST server fn with inputValidator requires `{ data: {...} }` shape, not just the object.
- **Verified fact:** Supabase `update()` chain is `from().update().eq().eq()...` — the last `.eq()` returns the promise. Cannot reassign and chain further.
- **Verified fact:** `revoked` count returned by `update()` includes all matched rows; `(data ?? []).length` is the correct count.

## Phase 18 (Disaster Recovery) — 2026-08-18
- `WORKLOAD_TIERS`: tier_0 critical (RPO 900s, RTO 3600s, 12 tables), tier_1 core (RPO 3600s, RTO 14400s), tier_2 operational (RPO 86400s, RTO 86400s)
- `disaster-recovery.server.ts`: getLastBackupAgeSeconds, getWalGapSeconds, checkTierCompliance, startDrill, completeDrill, listDrillResults, isDrCompliant
- `backup_health` table: backup status tracking, WAL gap detection
- `drill_results` table: drill records with RPO/RTO compliance flags
- SECURITY_EVENTS: DRILL_FAILURE, BACKUP_RPO_BREACH, WAL_GAP_ALERT
- Admin page: /_authenticated/admin/dr — DR dashboard with tier compliance, drill history, backup health
- Migration: 20260818000004_phase18_disaster_recovery.sql
- 21 unit tests green
- Fixed: `const { data: drill } = await ...maybeSingle()` — must destructure data from maybeSingle result
- Fixed: remove `max_backup_age_alert_seconds` from tier config (not in type) — use `config.rpo_seconds * 2` directly
