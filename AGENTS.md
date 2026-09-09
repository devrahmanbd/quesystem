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

## QUE System Master Agent Guidance & Memory

**Maintained by:** QUBICKLE AI Architecture & Agent Collaboration Council  
**Last Updated:** 2026-09-08  
**Scope:** Strict operating rules, hard lessons learned, memory facts, design standards, and technical invariants across all 200 delivered steps of the QUE booking and content platform.

---

## 1. Non-Negotiable Hard Rules

1. **Git History Preservation:** NEVER rewrite published git history (`git push --force`, `git rebase`, `git commit --amend` on pushed commits). Commits sync back to Lovable and show up in the editor. Keep `main` in a continuously deployable, working state.
2. **Push to Remote on Completion:** Always push completed and verified work to GitHub (`devrahmanbd/quesystem2`, branch `main`).
3. **No Blind Image Planning (#1 LESSON):** Image quota must be checked BEFORE committing to or designing image-hungry plans. Always generate images first at task start if quota permits, or immediately report blocked status.
4. **Never Chain Build + Kill + Restart:** Run `vite build` (or `build:production`) first. Verify success (exit code 0). Then kill and restart server processes. Chaining blind one-liners masks build errors and breaks running servers.
5. **JSX Syntax Invariant:** Never leave trailing commas after the last attribute in self-closing JSX elements (`<Component prop="val" />`, NOT `<Component prop="val", />`).
6. **Visual Correction Boundary:** When fixing visuals, do not change existing business copy, section order, animations, nav hierarchy, or global shell structure unless explicitly asked.

---

## 2. Master Lessons Learned & Memory Register

### #1 LESSON — IMAGE GENERATION QUOTA MUST BE CHECKED FIRST
- **The Mistake:** Visual storytelling plans were designed with image slots before checking remaining daily quota. The quota was exhausted, blocking delivery at the end.
- **The Rule:** Check quota first; generate required images at the start before writing CSS/JSX.

### #2 LESSON — JSON-LD MUST BE EMITTED SSR-ONLY IN TANSTACK START
- **The Mistake:** Duplicate schemas (`Organization`, `BreadcrumbList`, `FAQPage`) appeared during hydration because `<script type="application/ld+json">` was rendered in both SSR and client trees.
- **The Rule:** Guard schema tags: `typeof window !== "undefined" ? [] : [...]` in root layout and leaf routes.

### #3 LESSON — ROOT CANONICAL MUST NOT OVERRIDE ROUTE CANONICALS
- **The Mistake:** The root layout emitted a base-only canonical link that overwrote dynamic route canonicals.
- **The Rule:** Route canonicals are emitted exclusively at the route level based on SEO metadata; root layout omits bare canonicals.

### #4 LESSON — GLOBAL SHELL COMPONENT ORDER MATTERS
- **The Mistake:** Placing the footer before the hero in the JSX tree rendered it visually broken.
- **The Rule:** Maintain structural DOM order: Shell Header $\rightarrow$ Hero $\rightarrow$ Content Sections $\rightarrow$ Closing CTA $\rightarrow$ Global Footer. Never use CSS hacks to correct DOM ordering defects.

### #5 MEMORY — CAL.COM-GRADE HARDENING PROGRAM (Phases 13–18)
- Comprehensive hardening benchmarked against Cal.com and Calendly:
  - HMAC-SHA256 signed webhooks (`t=,v1=`) with replay protection and stale-window checks.
  - Multi-tenant RLS isolation across 100% of tables.
  - Sandboxed iframe embeds (`/api/public/embed/$slug.js`).
  - Strict C2 domain lifecycle gating (`DOMAIN_LIFECYCLE_GATE = "C2"`).
  - Disaster recovery drills with automated WAL gap tracking.

### #6 MEMORY — PHASE 14 RATE LIMITING: SERVER-FN CONTEXT & TYPE SERIALIZATION
- **Mistake:** Attempting to read `context.request` inside `createServerFn` handlers fails TypeScript because middleware passes `{ supabase, userId, claims }`.
- **The Rule:** Import `getRequestHeader` from `@tanstack/react-start/server` and call it directly inside the server function:
  ```ts
  import { getRequestHeader } from "@tanstack/react-start/server";
  const ip = getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for") ?? "unknown";
  ```
- **Type Serialization:** `SecurityEventRow` payload must be serializable for TanStack. Map values:
  ```ts
  typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v : String(v ?? "")
  ```
- **Admin Route Placement:** Always place admin routes under `src/routes/_authenticated/` to inherit authentication middleware and generated route tree definitions.

### #7 MEMORY — PHASE 15 BLOCKLIST & ABUSE ENGINE
- **Severity Constants:** Constants are `INFO | WARNING | HIGH | CRITICAL` (never `MEDIUM`).
- **Silent Rejection:** Booking creation blocklist hits return generic "Could not be completed" errors to prevent attacker enumeration.
- **Admin Moderation:** Route at `src/routes/_authenticated/admin.moderation.tsx`.

### #8 MEMORY — PHASE 16 CARDING VELOCITY & STRIPE RADAR
- **Keys:** Use `CARDING_VELOCITY_ALERT` and `CARD_DECLINE_BURST`.
- **Stripe Dispute Casting:** Stripe SDK's `Dispute` lacks `payment_intent_details`. Access billing email via cast:
  ```ts
  (dispute as any).charge_details?.billing_details?.email
  ```
- **Fail-Closed RPCs:** `check_carding_velocity` and `check_small_value_velocity` fail closed on DB error and log to `security_events`.

### #9 MEMORY — PHASE 17 INVITE SAFETY & ATO PROTECTION
- **Supabase Count Destructuring:** `select('id', { count: 'exact', head: true })` returns `{ data, count }`. Destructure `const { count }`, NOT `const { data: count }`.
- **ServerFn Calling Convention:** POST server functions with `inputValidator` require `{ data: { ... } }` payload shape from the client.
- **RLS Update Chaining:** `from().update().eq().eq()` — the terminal `.eq()` returns the execution Promise.

### #10 MEMORY — PHASE 18 DISASTER RECOVERY & TIERS
- **Tiers:** `tier_1` critical (900s RPO, 3600s RTO), `tier_2` operational (3600s RPO, 14400s RTO), `tier_3` content/builder (86400s RPO, 86400s RTO). Cluster-level Time-Machine snapshots and continuous WAL streaming guarantee sub-second PITR.
- **Destructuring `maybeSingle()`:** Must destructure `data` from result: `const { data: drill } = await ...maybeSingle()`.

### #11 MEMORY — PHASES D–L CONTENT PLATFORM & BUILDER INVARIANTS
- **Payload Cap:** Hard 256KB ceiling (`PAYLOAD_CAP_BYTES = 262144`) on builder documents enforced via Zod `.refine()` in `src/lib/builder-contract.ts` and `GovernedBlocksSchema`.
- **Builder Code-Splitting:** Public renderer `src/cms/renderer-v2.tsx` must have ZERO imports from builder editor components or mutable state hooks (`useBuilderHistory`, `useBuilderSelection`). Builder bundle gzipped size must remain $< 300\text{ KB}$.
- **SVG DOMPurify Sanitization:** All SVG uploads pass through `src/lib/media/svg-sanitizer.ts`, stripping scripts, foreign objects, inline handlers, and XML entity bombs.
- **Route-Class Cache Policies:**
  - `content`: `public, s-maxage=60, stale-while-revalidate=600`
  - `feed`: `public, s-maxage=300, stale-while-revalidate=1800`
  - `robots`: `public, s-maxage=86400`
  - `private`: `private, no-store, no-cache, must-revalidate`
- **Social Image Fallback Hierarchy:** 5-tier fallback: (1) `seo_meta.og_image`, (2) post/page featured media, (3) tenant default OG, (4) company hero image, (5) platform vector SVG (`/api/public/og/:slug.svg`). Dynamic rasterization is explicitly deferred (ADR).
- **Hierarchical Permalinks:** Parent-nested permalinks (`/u/$slug/*`) support multi-segment paths with honest 404 responses (`setResponseStatus(404)`) and editable 404 document fallback.

### #12 MEMORY — ZERO EXTERNAL PAID SERVICES INVARIANT & NATIVE CACHING
- **No Paid CDN/Cloudflare Dependence:** Microcaching runs 100% in-memory via `NativeTagCache` (`src/lib/native-cache.server.ts`) with deterministic SHA-1 ETags and HTTP 304 validation. Never introduce paid CDN/Cloudflare enterprise dependencies.
- **Direct Carrier Telephony:** SMS uses carrier slots (`src/lib/sms-gateway.ts`) resolving directly to Twilio or local SMS HTTP endpoints without third-party aggregators.
- **Client SDK:** Self-contained in `src/sdk/client.ts` with zero external dependencies.
- **Plugin Sandboxing:** Validated via `src/lib/plugin-manifest.ts` ensuring reverse-DNS IDs, SemVer, and strict permission bounds without remote code execution.

---

## 3. Design System Standards (Signal Atlas)

- **Palette:** Mineral night `#07111F` (`--que-ink`), cool paper `#EDF2F0` (`--que-surface`), electric signal lime `#D2FF3F` (`--qf-acid`). Semantic accents: aqua `#00BFC6` (live/capacity), violet `#7C4DFF` (automation), coral `#FF4F78` (human decision), amber `#F5A524` (risk).
- **Typography:** Display uses **Sora**, reading uses **Manrope**, data facts use **JetBrains Mono**.
- **No Faded Text:** Always maintain high-contrast legibility. Never use washed-out grey-on-grey. Normal text must satisfy WCAG AA $\ge 4.5:1$.
- **Mobile Responsive Floor:** Every screen must be usable down to 375px and 390px mobile widths without horizontal clipping or broken controls.

---

## 4. Build, Deployment & Smoke Commands

- **Production Build:**
  ```bash
  ./node_modules/.bin/vite build
  ```
- **Unit & Contract Tests:**
  ```bash
  ./node_modules/.bin/vitest run tests/unit
  ```
- **Release Smoke Test:**
  ```bash
  bash scripts/ops/smoke-test.sh
  ```
- **Production Server:** Deployed via GitHub Actions on push to `main` (blue-green Docker).
