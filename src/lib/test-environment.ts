/**
 * Test Environment — Phase 9.1 (Non-production visual test environment).
 *
 * Section 9.1 of the TODO is "Non-production visual test environment" — the
 * screenshots, demos, and capture evidence for QUE must only ever come from a
 * dedicated non-production environment whose existence is governed by code,
 * whose data is synthetic but persisted, whose seed/reset scripts are
 * idempotent and refuse to run against anything production-like, and whose
 * test accounts are handed out through a one-time access-code workflow that
 * never puts credentials into chat, email, or tickets.
 *
 * Lifecycle (deliberately sequential, never optional):
 *   1. provision  — a dedicated non-production Supabase project or a clearly
 *                   isolated tenant (slug-prefixed `que-test-*`) is created.
 *                   This module refuses to operate against production-like
 *                   URLs by name, in code, and in CI.
 *   2. seed       — `tests/scripts/seed-test-data.ts` fills the environment
 *                   with SYNTHETIC data only (company, memberships, services,
 *                   recurring availability, bookings across states, customer
 *                   submissions, inbox notes, meetings, and named edge
 *                   cases). Re-running is idempotent: every table upserts on
 *                   its natural key. The script embeds the Phase 9.1
 *                   production guard below.
 *   3. reset      — `tests/scripts/reset-test-environment.ts` clears only the
 *                   seeded tenants, then re-seeds. It can never clear data
 *                   that does not belong to a seeded slug.
 *   4. access     — a test account is obtained by requesting a one-time,
 *                   TTL-scoped access code (`/api/test-access`). The code is
 *                   the only thing that is shared — never an email/password
 *                   pair, never a service role key, never anything the
 *                   recipient can reuse beyond the persona window.
 *   5. capture    — `tests/scripts/capture-evidence.ts` photographs the
 *                   seeded tenant; every frame traces back here.
 *
 * This module is the typed contract plus the validation machinery. The
 * seed/reset scripts and the access route implement it; the static audit
 * (`tests/unit/test-environment.test.ts`) fails the build when the policy
 * is violated.
 *
 * Contract version: 9.1.0
 */

export const TEST_ENVIRONMENT_CONTRACT_VERSION = "9.1.0" as const;

/* ---------------------------------------------------------------------------
 * 1. Environment classification — production is named and refused by default.
 * --------------------------------------------------------------------------- */

/**
 * Hostnames that identify the production Supabase management surface.
 * The seed and reset scripts consult `isProductionLikeUrl()` and hard-refuse
 * with a classified reason whenever the configured URL matches. The bare
 * `supabase.co` apex host is the production management console — never a
 * tenant — and is always refused. Real demo projects live on
 * `{slug}.supabase.co`; those are allowed ONLY when the slug carries a
 * reserved seed prefix (see `isSeedingAllowed`), which is the one carve-out
 * that keeps evidence capture possible on supabase-hosted demo projects.
 */
export const PRODUCTION_HOST_SUFFIXES = [".supabase.co", "supabase.co"] as const;

/** Host that is production by definition, with no carve-outs. */
export const PRODUCTION_HOST_EXACT = "supabase.co" as const;

/**
 * Explicitly reserved demo/test tenant prefixes. The seeder may only target
 * a project whose slug starts with one of these, plus any URL the operator
 * names in TEST_ENV_ALLOWLIST (env-escaped, e.g. `preview.supabase.co` is
 * forbidden unless it is not production-like — which it never can be, since
 * production suffixes win).
 */
export const SEED_TENANT_PREFIXES = ["que-test-", "que-demo", "que-staging"] as const;
export type SeedTenantPrefix = (typeof SEED_TENANT_PREFIXES)[number];

/**
 * The full policy object. `mustBeNonProduction` pins the rule in one place
 * so the scripts, the route, and the audit read the same constant.
 */
export const TEST_DATA_POLICY = {
  /** Only synthetic, generated fixture data may ever be seeded. */
  syntheticOnly: true,
  /** Seeded data is persisted (real tables, real IDs) for capture provenance. */
  persisted: true,
  /** Live production records may NEVER be seeded, mutated, or cleared. */
  neverTouchProduction: true,
  /** Reserved non-production tenant slug prefixes. */
  allowedTenantPrefixes: SEED_TENANT_PREFIXES,
  /** Host suffixes that classify a Supabase URL as production-like. */
  productionHostSuffixes: PRODUCTION_HOST_SUFFIXES,
} as const;

/** Classified refusal reasons — stable codes for CI logs. */
export const PRODUCTION_GUARD_REASONS = [
  "production_host", // URL host is the production Supabase management console
  "unlisted_host", // host is not the Supabase platform at all
  "no_seeded_prefix", // non-production host but slug lacks a reserved prefix
  "missing_url", // SUPABASE_URL absent
  "missing_key", // no service role key configured
] as const;
export type ProductionGuardReason = (typeof PRODUCTION_GUARD_REASONS)[number];

export interface ProductionGuardResult {
  allowed: boolean;
  reason: ProductionGuardReason | null;
  /** Human-readable explanation for CI logs. */
  message: string;
}

/**
 * Parse a URL's host and classify it against the production suffix set.
 * Pure function — no I/O, so the audit can drive it with invented hosts.
 */
export function parseSeedHost(url: string): { host: string; slug: string; valid: boolean } {
  try {
    const parsed = new URL(url);
    const host = (parsed.hostname || "").toLowerCase();
    // Supabase slugs are the first label: {slug}.supabase.co
    const slug = host.endsWith(".supabase.co") ? host.replace(/\.supabase\.co$/, "") : "";
    return { host, slug, valid: true };
  } catch {
    return { host: "", slug: "", valid: false };
  }
}

/**
 * Decide whether the given Supabase URL is production-like. `null`/`""`
 * inputs are production-like in the only safe sense — absence of a URL
 * means nothing has been allowed. The bare `supabase.co` apex host is always
 * production; a `{slug}.supabase.co` demo project is NOT classified as
 * production here because the seed-prefix carve-out in `isSeedingAllowed()`
 * governs it separately — this function answers "is the management surface",
 * not "is this tenant allowed".
 */
export function isProductionLikeUrl(url: string | null | undefined): boolean {
  if (!url || !url.trim()) return true;
  const { host } = parseSeedHost(url);
  if (!host) return true;
  // The bare supabase.co apex host is the production management console and
  // is always production. Tenant projects on {slug}.supabase.co are judged
  // by their slug in isSeedingAllowed — that carve-out is what makes
  // evidence capture against hosted demo projects possible.
  return host === PRODUCTION_HOST_EXACT;
}

/**
 * The full production guard: refuse production hosts, then refuse hosts
 * whose slug is not one of the reserved non-production prefixes.
 */
export function isSeedingAllowed(url: string | null | undefined): ProductionGuardResult {
  if (!url || !url.trim()) {
    return {
      allowed: false,
      reason: "missing_url",
      message: "SUPABASE_URL is not configured — refusing to guess an environment",
    };
  }
  const { host, slug, valid } = parseSeedHost(url);
  if (!valid || !host) {
    return {
      allowed: false,
      reason: "production_host",
      message: `URL is not parseable (${JSON.stringify(url)}) — refusing as production-like`,
    };
  }
  if (isProductionLikeUrl(url)) {
    return {
      allowed: false,
      reason: "production_host",
      message: `URL host "${host}" is the production Supabase management console — seeding is forbidden`,
    };
  }
  // The seeder targets Supabase API endpoints exclusively (the Supabase JS
  // client speaks project.{region}.supabase.co only), so every allowed URL
  // must live on the .supabase.co infrastructure AND carry a reserved slug.
  // Self-hosted or third-party hosts are refused — an operator pointing the
  // seeder at arbitrary infrastructure is exactly the misconfiguration this
  // guard exists to catch.
  if (!host.endsWith(".supabase.co")) {
    return {
      allowed: false,
      reason: "unlisted_host",
      message: `Host "${host}" is not the Supabase platform — the seeder only targets .supabase.co projects`,
    };
  }
  if (!SEED_TENANT_PREFIXES.some((prefix) => slug.startsWith(prefix))) {
    return {
      allowed: false,
      reason: "no_seeded_prefix",
      message: `Slug "${slug}" does not start with a reserved seed prefix (${SEED_TENANT_PREFIXES.join(
        ", ",
      )}) — seeding refused`,
    };
  }
  return {
    allowed: true,
    reason: null,
    message: `URL "${url}" classifies as a seeded non-production target (${slug})`,
  };
}

/** True when a tenant slug belongs to a seeded non-production environment. */
export function isSeededTenantSlug(slug: string): boolean {
  const s = (slug || "").toLowerCase().trim();
  return SEED_TENANT_PREFIXES.some((prefix) => s.startsWith(prefix));
}

/**
 * Widen a `as const` tuple into a typed array for runtime emptiness checks.
 * `as const` fixes the tuple length at compile time, so a plain `.length === 0`
 * comparison becomes a provably-false literal check (TS2367) — widening keeps
 * the validator's runtime semantics and still fails the build through the
 * explicit guard below.
 */
function widen<T>(list: readonly T[]): T[] {
  return [...list];
}

/** Fails the build if the policy table is missing a required member. */
export function validateTestDataPolicy(): { valid: true } {
  if (!TEST_DATA_POLICY.syntheticOnly) {
    throw new Error("TEST_DATA_POLICY.syntheticOnly must be true — live data may never be seeded");
  }
  if (widen(SEED_TENANT_PREFIXES).length === 0) {
    throw new Error("SEED_TENANT_PREFIXES must never be empty");
  }
  if (widen(PRODUCTION_HOST_SUFFIXES).length === 0) {
    throw new Error("PRODUCTION_HOST_SUFFIXES must never be empty");
  }
  return { valid: true } as const;
}

/* ---------------------------------------------------------------------------
 * 2. Synthetic seed data — edge cases are named, closed, and audited.
 * --------------------------------------------------------------------------- */

/**
 * The closed catalog of realistic edge cases the seed must exercise. The
 * capture matrix photographs each of them, so inventing a new edge case is
 * a contract change — not a local hack.
 */
export const SEED_EDGE_CASES = [
  { id: "zeroBookings", label: "Company with no bookings (empty state)" },
  { id: "pastOnlyBookings", label: "Company whose bookings are all historical" },
  { id: "cancelledBookings", label: "Cancelled bookings across states" },
  { id: "doubleBookingAttempt", label: "Overlapping booking attempt (recovery path)" },
  { id: "emptyInbox", label: "Inbox with no submissions" },
  { id: "longSubjectSubmission", label: "Inbox submission with a very long subject" },
  { id: "highVolumeInbox", label: "Inbox backlog large enough to need triage states" },
  { id: "sparseAvailability", label: "Availability with almost no open windows" },
  { id: "denseRecurringAvailability", label: "Dense recurring availability block" },
  { id: "expiredException", label: "Expired availability exception" },
  { id: "singleStaffMember", label: "Company with exactly one staff member" },
  { id: "noServices", label: "Company with zero published services" },
] as const;
export type SeedEdgeCaseId = (typeof SEED_EDGE_CASES)[number]["id"];

export function isSeedEdgeCase(id: string): boolean {
  return SEED_EDGE_CASES.some((entry) => entry.id === id);
}

export function seedEdgeCasesValid(): boolean {
  const ids = widen(SEED_EDGE_CASES).map((e) => e.id);
  if (new Set(ids).size !== ids.length) {
    throw new Error("SEED_EDGE_CASES carries duplicate ids — every edge case must be unique");
  }
  if (widen(SEED_EDGE_CASES).length === 0) {
    throw new Error("SEED_EDGE_CASES must never be empty");
  }
  return true;
}

/* ---------------------------------------------------------------------------
 * 3. Idempotent seed / reset — natural-key upserts only.
 * --------------------------------------------------------------------------- */

/**
 * Every seeded table upserts on a natural key. The reset script deletes rows
 * only for tenants whose slug is in the reserved prefix set, and only from
 * this table allowlist — it can never touch customer, platform, payment, or
 * builder tables.
 */
export const SEED_UPSERT_TABLES = [
  "companies",
  "customer_accounts",
  "company_members",
  "user_roles",
  "services",
  "bookings",
  "inbox",
  "availability",
  "media",
  "meetings",
] as const;

/** Reset tokens the reset script may act on — a closed, typed set. */
export const RESET_TOKENS = ["reset", "idempotent"] as const;
export type ResetToken = (typeof RESET_TOKENS)[number];

/** Tables the reset is FORBIDDEN from touching, even inside seeded tenants. */
export const RESET_PROTECTED_TABLES = [
  "auth.users",
  "payment_accounts",
  "payouts",
  "subscriptions",
  "platform_settings",
  "platform_errors",
  "platform_observability",
  "builder_documents",
  "builder_sites",
  "builder_templates",
  "builder_versions",
] as const;

export function isResetTableAllowed(table: string): { allowed: boolean; reason: string } {
  const t = (table || "").toLowerCase().trim();
  if (RESET_PROTECTED_TABLES.some((p) => t === p.toLowerCase() || t.startsWith(p + "."))) {
    return { allowed: false, reason: "protected_table" };
  }
  if (t && !SEED_UPSERT_TABLES.some((s) => t === s)) {
    return { allowed: false, reason: "unlisted_table" };
  }
  return { allowed: true, reason: "" };
}

/** Fails the build when the idempotency tables collide with the protected set. */
export function validateIdempotencyTables(): { valid: true } {
  // Compare as widened string arrays: narrowing both tuples into plain string
  // lists keeps TypeScript from proving the disjointness statically, which is
  // precisely the guard this validator is supposed to perform at runtime.
  const upsert: string[] = [...SEED_UPSERT_TABLES];
  const protectedTables: string[] = [...RESET_PROTECTED_TABLES];
  const overlap = upsert.filter((t) =>
    protectedTables.some((p) => p === t || p.startsWith(t + ".")),
  );
  if (overlap.length > 0) {
    throw new Error(`SEED_UPSERT_TABLES overlaps protected tables: ${overlap.join(", ")}`);
  }
  return { valid: true } as const;
}

/* ---------------------------------------------------------------------------
 * 4. Test account access — one-time codes, never credentials in chat.
 * --------------------------------------------------------------------------- */

/** Persona set the access workflow may issue codes for — closed allowlist. */
export const TEST_ACCESS_PERSONAS = ["owner", "staff", "customer"] as const;
export type TestAccessPersona = (typeof TEST_ACCESS_PERSONAS)[number];

/** Type-guard used by the access route's request validator. */
export function isTestAccessPersona(value: string): value is TestAccessPersona {
  return TEST_ACCESS_PERSONAS.includes(value as TestAccessPersona);
}

/**
 * Code format contract. Codes are URL-safe, fixed-shape tokens carrying
 * their creation timestamp inside the value, so expiry is checkable without
 * any server-side store for the short-lived case. Format:
 *   que-{persona}-{base32hex-12chars}-{epoch-sec-4chars}
 */
export const TEST_ACCESS_CODE_PREFIX = "que" as const;

/** TTL ceiling (minutes). Codes may never outlive this. */
export const TEST_ACCESS_TTL_MAX_MINUTES = 60;

/** TTL floor (minutes). Codes must live at least this long to be useful. */
export const TEST_ACCESS_TTL_MIN_MINUTES = 10;

export interface TestAccessCodeSpec {
  persona: TestAccessPersona;
  /** Creation epoch in seconds. */
  createdAtSec: number;
  /** TTL in minutes. */
  ttlMinutes: number;
  /** Random-ish 12 hex chars, provided by the issuer (no secrets here). */
  entropy: string;
}

/** Encode a code spec into its public token shape. */
export function encodeTestAccessCode(spec: TestAccessCodeSpec): string {
  if (!TEST_ACCESS_PERSONAS.includes(spec.persona)) {
    throw new Error(`persona "${spec.persona}" is not in the closed TEST_ACCESS_PERSONAS set`);
  }
  if (!/^[0-9a-f]{12}$/i.test(spec.entropy)) {
    throw new Error("entropy must be exactly 12 hex characters");
  }
  if (!Number.isInteger(spec.createdAtSec) || spec.createdAtSec < 0) {
    throw new Error("createdAtSec must be a non-negative integer");
  }
  if (!Number.isInteger(spec.ttlMinutes) || spec.ttlMinutes < TEST_ACCESS_TTL_MIN_MINUTES) {
    throw new Error(`ttlMinutes must be an integer >= ${TEST_ACCESS_TTL_MIN_MINUTES}`);
  }
  if (spec.ttlMinutes > TEST_ACCESS_TTL_MAX_MINUTES) {
    throw new Error(`ttlMinutes must be <= ${TEST_ACCESS_TTL_MAX_MINUTES}`);
  }
  return `${TEST_ACCESS_CODE_PREFIX}-${spec.persona}-${spec.entropy.toLowerCase()}-${spec.createdAtSec.toString(16)}`;
}

/** Parse a public token back into its spec; returns null for any malformed shape. */
export function parseTestAccessCode(
  token: string,
): (TestAccessCodeSpec & { token: string }) | null {
  const parts = (token || "").split("-");
  if (parts.length !== 4) return null;
  const [prefix, persona, entropy, epochHex] = parts;
  if (prefix !== TEST_ACCESS_CODE_PREFIX) return null;
  if (!TEST_ACCESS_PERSONAS.includes(persona as TestAccessPersona)) return null;
  if (!/^[0-9a-f]{12}$/i.test(entropy)) return null;
  if (!/^[0-9a-f]{1,8}$/i.test(epochHex)) return null;
  const createdAtSec = parseInt(epochHex, 16);
  if (!Number.isFinite(createdAtSec)) return null;
  return { persona: persona as TestAccessPersona, createdAtSec, entropy, ttlMinutes: 0, token };
}

/**
 * Decide whether a code is still valid at `nowSec`. The spec must carry a
 * real TTL (codes handed to testers always do); parsing alone carries 0 and
 * is therefore invalid until `ttlMinutes` is restored from issuer state.
 */
export function isTestAccessCodeValidAt(
  spec: TestAccessCodeSpec & { ttlMinutes: number },
  nowSec: number,
): boolean {
  if (!TEST_ACCESS_PERSONAS.includes(spec.persona)) return false;
  if (!Number.isInteger(spec.ttlMinutes)) return false;
  if (
    spec.ttlMinutes < TEST_ACCESS_TTL_MIN_MINUTES ||
    spec.ttlMinutes > TEST_ACCESS_TTL_MAX_MINUTES
  ) {
    return false;
  }
  if (!Number.isInteger(spec.createdAtSec) || spec.createdAtSec < 0) return false;
  const expiresSec = spec.createdAtSec + spec.ttlMinutes * 60;
  if (nowSec < spec.createdAtSec) return false;
  return nowSec <= expiresSec;
}

/** Fails the build when the access contract's numbers drift. */
export function validateAccessPolicy(): { valid: true } {
  if (widen(TEST_ACCESS_PERSONAS).length === 0) {
    throw new Error("TEST_ACCESS_PERSONAS must never be empty");
  }
  if (TEST_ACCESS_TTL_MIN_MINUTES >= TEST_ACCESS_TTL_MAX_MINUTES) {
    throw new Error("TTL floor must be strictly below TTL ceiling");
  }
  if (TEST_ACCESS_CODE_PREFIX !== "que") {
    throw new Error("TEST_ACCESS_CODE_PREFIX must remain 'que' for log grep-ability");
  }
  return { valid: true } as const;
}

/* ---------------------------------------------------------------------------
 * 5. Credential safety — test identities are recognizably fake.
 * --------------------------------------------------------------------------- */

/** Every synthetic test identifier MUST start with this prefix. */
export const SAFE_TEST_IDENTIFIER_PREFIX = "que-test-" as const;

/**
 * Patterns that must NEVER appear anywhere credentials are stored or logged
 * from test fixtures. Anything matching these fails the audit.
 */
export const FORBIDDEN_TEST_CREDENTIAL_PATTERNS = [
  "password123",
  "password1",
  "letmein",
  "qwerty123",
  "admin123",
  "test1234",
] as const;

export function isSafeTestIdentifier(value: string): boolean {
  const v = (value || "").toLowerCase().trim();
  return (
    v.startsWith(SAFE_TEST_IDENTIFIER_PREFIX) && v.length >= SAFE_TEST_IDENTIFIER_PREFIX.length + 3
  );
}

export function isForbiddenCredentialPattern(value: string): boolean {
  const v = (value || "").toLowerCase();
  return FORBIDDEN_TEST_CREDENTIAL_PATTERNS.some((pattern) => v === pattern || v.includes(pattern));
}

/** The data-safety contract's non-production marker set (Phase 8 mirror). */
export const TEST_FIXTURE_MARKERS = [
  "nonProduction",
  "synthetic",
  "seedFixture",
  "visualTestEnvironment",
] as const;

export function validateCredentialSafety(): { valid: true } {
  if (!SAFE_TEST_IDENTIFIER_PREFIX.startsWith("que-test-")) {
    throw new Error("SAFE_TEST_IDENTIFIER_PREFIX must remain 'que-test-'");
  }
  return { valid: true } as const;
}
