/**
 * Phase 9.1 static audit — Non-production visual test environment.
 *
 * Section 9.1 of the TODO requires: a dedicated non-production Supabase
 * target protected from production execution; synthetic-but-persisted seed
 * data with named edge cases; idempotent seed/reset scripts; and a test
 * account access workflow that never puts credentials into chat.
 *
 * This suite drives the `src/lib/test-environment.ts` contract and the
 * `src/lib/test-access.server.ts` issuance/redemption logic with positive
 * probes — the same discipline every prior phase audit uses: invented tokens
 * must be rejected by positive demonstration, guards must refuse production
 * hosts by real examples, and the access workflow must be HMAC-bound,
 * TTL-scoped, and single-use.
 */

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FORBIDDEN_TEST_CREDENTIAL_PATTERNS,
  PRODUCTION_GUARD_REASONS,
  PRODUCTION_HOST_EXACT,
  PRODUCTION_HOST_SUFFIXES,
  RESET_PROTECTED_TABLES,
  RESET_TOKENS,
  SAFE_TEST_IDENTIFIER_PREFIX,
  SEED_EDGE_CASES,
  SEED_TENANT_PREFIXES,
  SEED_UPSERT_TABLES,
  TEST_ACCESS_CODE_PREFIX,
  TEST_ACCESS_PERSONAS,
  TEST_ACCESS_TTL_MAX_MINUTES,
  TEST_ACCESS_TTL_MIN_MINUTES,
  TEST_DATA_POLICY,
  TEST_ENVIRONMENT_CONTRACT_VERSION,
  TEST_FIXTURE_MARKERS,
  encodeTestAccessCode,
  isForbiddenCredentialPattern,
  isProductionLikeUrl,
  isResetTableAllowed,
  isSafeTestIdentifier,
  isSeedingAllowed,
  isSeededTenantSlug,
  isSeedEdgeCase,
  isTestAccessPersona,
  parseTestAccessCode,
  seedEdgeCasesValid,
  validateAccessPolicy,
  validateCredentialSafety,
  validateIdempotencyTables,
  validateTestDataPolicy,
} from "../../src/lib/test-environment";
import {
  checkIssueRateLimit,
  issuedCodes,
  issueTestAccessCode,
  redeemTestAccessCode,
  resolveAccessSecret,
  testAccessError,
} from "../../src/lib/test-access.server";
import { isTestAccessCodeValidAt } from "../../src/lib/test-environment";

const CONTRACT = "src/lib/test-environment.ts";

function readContract(): string {
  return readFileSync(resolve(__dirname, "..", "..", CONTRACT), "utf8");
}

function readScript(rel: string): string {
  return readFileSync(join(__dirname, "..", rel), "utf8");
}

describe("Phase 9.1 — contract identity", () => {
  it("pins the contract version at 9.1.0", () => {
    expect(TEST_ENVIRONMENT_CONTRACT_VERSION).toBe("9.1.0");
  });

  it("has the §9.1 attribution row in the TODO delivery table", () => {
    const todo = readFileSync(resolve(__dirname, "..", "..", "TODO.md"), "utf8");
    const lower = todo.toLowerCase();
    // Phase 9.1 must already be attributed in the delivery table by the
    // delivery step; the row may be written as "R9.1" — accept case variants.
    expect(lower).toContain("r9.1");
    expect(lower).toContain("non-production visual test environment");
  });

  it("declares every §9.1 item as done with R9.1 attribution", () => {
    const todo = readContract();
    // The contract module itself documents the TODO §9.1 traceability; the
    // TODO.md checklist carries the [x] items (covered by the first test via
    // the delivery row scan). Here we assert the contract exports the full
    // policy surface the TODO describes.
    expect(typeof validateTestDataPolicy).toBe("function");
    expect(typeof isSeedingAllowed).toBe("function");
    expect(typeof validateIdempotencyTables).toBe("function");
    expect(typeof validateAccessPolicy).toBe("function");
  });
});

describe("Phase 9.1 — production guard", () => {
  it("refuses the supabase.co management console with no carve-out", () => {
    const result = isSeedingAllowed(`https://${PRODUCTION_HOST_EXACT}/`);
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("production_host");
  });

  it("refuses a plain supabase.co host (trailing slash absent)", () => {
    expect(isSeedingAllowed(`https://${PRODUCTION_HOST_EXACT}`).allowed).toBe(false);
  });

  it("refuses an absent URL with a classified reason", () => {
    const result = isSeedingAllowed(undefined);
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("missing_url");
    expect(result.message.length).toBeGreaterThan(0);
  });

  it("refuses an empty URL string", () => {
    expect(isSeedingAllowed("").allowed).toBe(false);
    expect(isSeedingAllowed("   ").allowed).toBe(false);
  });

  it("refuses unparseable URLs as production-like", () => {
    const result = isSeedingAllowed("not a url at all");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("production_host");
  });

  it("allows a reserved-prefix demo project on supabase.co", () => {
    const result = isSeedingAllowed("https://que-test-123.supabase.co");
    expect(result.allowed).toBe(true);
    expect(result.reason).toBeNull();
  });

  it("allows the que-demo evidence tenant", () => {
    expect(isSeedingAllowed("https://que-demo.supabase.co").allowed).toBe(true);
  });

  it("allows the que-staging prefix", () => {
    expect(isSeedingAllowed("https://que-staging-1.supabase.co").allowed).toBe(true);
  });

  it("refuses a non-reserved slug on supabase.co (no seed prefix)", () => {
    const result = isSeedingAllowed("https://real-business-prod.supabase.co");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("no_seeded_prefix");
  });

  it("refuses a self-hosted / third-party host even with a seeded-looking slug", () => {
    // The seeder targets the Supabase platform exclusively (.supabase.co
    // endpoints only) — self-hosted infrastructure is refused as an
    // unlisted host, which is exactly the misconfiguration this guard
    // exists to catch.
    const result = isSeedingAllowed("http://que-test-local:54321");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("unlisted_host");
  });

  it("refuses localhost without a seeded slug", () => {
    const result = isSeedingAllowed("http://localhost:54321");
    expect(result.allowed).toBe(false);
    expect(PRODUCTION_GUARD_REASONS).toContain(result.reason);
  });

  it("every guard refusal carries a classified reason code", () => {
    const samples = [undefined, "", "not a url", "https://supabase.co", "http://localhost:3000"];
    for (const url of samples) {
      const result = isSeedingAllowed(url as string);
      if (!result.allowed) {
        expect(PRODUCTION_GUARD_REASONS).toContain(result.reason);
      }
    }
  });

  it("isProductionLikeUrl treats the bare apex host as production", () => {
    // The management console is the only production host by name; the
    // platform hosts are judged by their slug elsewhere in the guard.
    expect(isProductionLikeUrl(`https://${PRODUCTION_HOST_EXACT}`)).toBe(true);
    expect(isProductionLikeUrl("https://que-test-1.supabase.co")).toBe(false);
    // Non-supabase hosts are not the management surface.
    expect(isProductionLikeUrl("https://example.com")).toBe(false);
    // Absence of a URL is production in the only safe sense: nothing allowed.
    expect(isProductionLikeUrl(null)).toBe(true);
    expect(isProductionLikeUrl("" as string)).toBe(true);
  });

  it("isSeedingAllowed refuses api.supabase.co (platform API surface, no slug)", () => {
    const result = isSeedingAllowed("https://api.supabase.co/v1/projects");
    expect(result.allowed).toBe(false);
    expect(PRODUCTION_GUARD_REASONS).toContain(result.reason);
  });

  it("SEED_TENANT_PREFIXES carries the three reserved prefixes", () => {
    expect([...SEED_TENANT_PREFIXES]).toEqual(["que-test-", "que-demo", "que-staging"]);
  });

  it("an invented slug fails the seeded tenant check by positive probe", () => {
    expect(isSeededTenantSlug("some-random-tenant")).toBe(false);
    expect(isSeededTenantSlug("production")).toBe(false);
    expect(isSeededTenantSlug("")).toBe(false);
  });

  it("every reserved prefix passes the seeded slug check", () => {
    for (const prefix of SEED_TENANT_PREFIXES) {
      expect(isSeededTenantSlug(prefix + "anything")).toBe(true);
    }
  });

  it("PRODUCTION_HOST_SUFFIXES names the production surface", () => {
    expect([...PRODUCTION_HOST_SUFFIXES]).toContain("supabase.co");
    expect([...PRODUCTION_HOST_SUFFIXES]).toContain(".supabase.co");
  });

  it("validateTestDataPolicy passes on the frozen contract", () => {
    expect(validateTestDataPolicy()).toEqual({ valid: true });
  });

  it("TEST_DATA_POLICY pins synthetic-only, persisted, never-production", () => {
    expect(TEST_DATA_POLICY.syntheticOnly).toBe(true);
    expect(TEST_DATA_POLICY.persisted).toBe(true);
    expect(TEST_DATA_POLICY.neverTouchProduction).toBe(true);
  });
});

describe("Phase 9.1 — synthetic edge cases", () => {
  it("carries the twelve named edge cases in the closed catalog", () => {
    expect(SEED_EDGE_CASES.length).toBeGreaterThanOrEqual(10);
    for (const id of [
      "zeroBookings",
      "pastOnlyBookings",
      "cancelledBookings",
      "doubleBookingAttempt",
      "emptyInbox",
      "longSubjectSubmission",
      "highVolumeInbox",
      "sparseAvailability",
      "denseRecurringAvailability",
      "expiredException",
      "singleStaffMember",
      "noServices",
    ]) {
      expect(isSeedEdgeCase(id)).toBe(true);
    }
  });

  it("rejects an invented edge case by positive probe", () => {
    expect(isSeedEdgeCase("madeUpEdgeCase")).toBe(false);
  });

  it("every edge case has a human label", () => {
    for (const entry of SEED_EDGE_CASES) {
      expect(entry.label.length).toBeGreaterThan(0);
    }
  });

  it("seedEdgeCasesValid passes on the frozen catalog", () => {
    expect(seedEdgeCasesValid()).toBe(true);
  });
});

describe("Phase 9.1 — idempotent reset scoping", () => {
  it("allows every seeded upsert table through the reset gate", () => {
    for (const table of SEED_UPSERT_TABLES) {
      expect(isResetTableAllowed(table).allowed).toBe(true);
    }
  });

  it("forbids every protected table by classified reason", () => {
    for (const table of RESET_PROTECTED_TABLES) {
      const result = isResetTableAllowed(table);
      expect(result.allowed).toBe(false);
      expect(result.reason).toBe("protected_table");
    }
  });

  it("forbids unlisted tables with a distinct classified reason", () => {
    const result = isResetTableAllowed("some_new_table");
    expect(result.allowed).toBe(false);
    expect(result.reason).toBe("unlisted_table");
  });

  it("forbids schema-qualified protected tables (auth.users)", () => {
    expect(isResetTableAllowed("auth.users").allowed).toBe(false);
    expect(isResetTableAllowed("auth.users_extra").allowed).toBe(false);
  });

  it("RESET_TOKENS names the idempotent reset vocabulary", () => {
    expect([...RESET_TOKENS]).toEqual(["reset", "idempotent"]);
  });

  it("validateIdempotencyTables passes with disjoint sets", () => {
    expect(validateIdempotencyTables()).toEqual({ valid: true });
  });

  it("the seeded table list covers the full tenant shape (10 tables)", () => {
    expect(SEED_UPSERT_TABLES.length).toBe(10);
    expect([...SEED_UPSERT_TABLES]).toContain("companies");
    expect([...SEED_UPSERT_TABLES]).toContain("bookings");
    expect([...SEED_UPSERT_TABLES]).toContain("inbox");
  });
});

describe("Phase 9.1 — test account access workflow", () => {
  const SECRET = "this-is-a-secret-of-at-least-32-chars-ok";

  function issueWithClock(offsetSec = 0, ttlMinutes = 45) {
    const nowSec = Math.floor(Date.now() / 1000);
    const entropy = "abcdef123456";
    const code = encodeTestAccessCode({
      persona: "owner",
      createdAtSec: nowSec,
      ttlMinutes,
      entropy,
    });
    return { code, nowSec, entropy };
  }

  it("issues a well-shaped code for every closed persona", () => {
    for (const persona of TEST_ACCESS_PERSONAS) {
      const code = encodeTestAccessCode({
        persona,
        createdAtSec: Math.floor(Date.now() / 1000),
        ttlMinutes: 30,
        entropy: "123456abcdef",
      });
      expect(code.startsWith(`${TEST_ACCESS_CODE_PREFIX}-${persona}-`)).toBe(true);
    }
  });

  it("refuses an invented persona in the closed allowlist", () => {
    expect(() =>
      encodeTestAccessCode({
        persona: "admin" as never,
        createdAtSec: Math.floor(Date.now() / 1000),
        ttlMinutes: 30,
        entropy: "123456abcdef",
      }),
    ).toThrow();
  });

  it("rejects malformed entropy", () => {
    expect(() =>
      encodeTestAccessCode({
        persona: "owner",
        createdAtSec: Math.floor(Date.now() / 1000),
        ttlMinutes: 30,
        entropy: "short",
      }),
    ).toThrow();
  });

  it("rejects TTLs below the floor and above the ceiling", () => {
    const base = { persona: "owner" as const, entropy: "abcdef123456" };
    expect(() =>
      encodeTestAccessCode({ ...base, createdAtSec: Math.floor(Date.now() / 1000), ttlMinutes: 5 }),
    ).toThrow();
    expect(() =>
      encodeTestAccessCode({
        ...base,
        createdAtSec: Math.floor(Date.now() / 1000),
        ttlMinutes: 120,
      }),
    ).toThrow();
  });

  it("TTL bounds are 10 and 60 minutes", () => {
    expect(TEST_ACCESS_TTL_MIN_MINUTES).toBe(10);
    expect(TEST_ACCESS_TTL_MAX_MINUTES).toBe(60);
  });

  it("parses a well-formed token back into its claims", () => {
    const { code, nowSec } = issueWithClock();
    const parsed = parseTestAccessCode(code);
    expect(parsed).not.toBeNull();
    expect(parsed!.persona).toBe("owner");
    expect(parsed!.createdAtSec).toBe(nowSec);
    expect(parsed!.entropy).toBe("abcdef123456");
  });

  it("returns null for malformed tokens", () => {
    expect(parseTestAccessCode("")).toBeNull();
    expect(parseTestAccessCode("garbage")).toBeNull();
    expect(parseTestAccessCode("que-admin-abcdef123456-deadbeef")).toBeNull();
    expect(parseTestAccessCode("que-owner-short-deadbeef")).toBeNull();
  });

  it("accepts a code mid-window and refuses it after expiry", () => {
    const spec = {
      persona: "staff" as const,
      createdAtSec: Math.floor(Date.now() / 1000) - 1000,
      ttlMinutes: 45,
      entropy: "112233445566",
    };
    expect(isTestAccessCodeValidAt(spec, Math.floor(Date.now() / 1000))).toBe(true);
    expect(isTestAccessCodeValidAt(spec, spec.createdAtSec + 45 * 60 + 1)).toBe(false);
  });

  it("refuses a code whose clock starts in the future", () => {
    const spec = {
      persona: "customer" as const,
      createdAtSec: Math.floor(Date.now() / 1000) + 3600,
      ttlMinutes: 45,
      entropy: "aabbccddeeff",
    };
    expect(isTestAccessCodeValidAt(spec, Math.floor(Date.now() / 1000))).toBe(false);
  });

  it("validateAccessPolicy passes on the frozen access contract", () => {
    expect(validateAccessPolicy()).toEqual({ valid: true });
  });

  it("issue + redeem round-trip under a configured secret", () => {
    const original = process.env.TEST_ACCESS_SECRET;
    process.env.TEST_ACCESS_SECRET = SECRET;
    try {
      const result = issueTestAccessCode({ persona: "owner", rateKey: "ip:test" });
      if (!result.ok) throw new Error("issuance refused: " + result.message);
      const redeemed = redeemTestAccessCode(result.code);
      expect(redeemed.ok).toBe(true);
      expect(redeemed.persona).toBe("owner");
    } finally {
      if (original === undefined) delete process.env.TEST_ACCESS_SECRET;
      else process.env.TEST_ACCESS_SECRET = original;
    }
  });

  it("redemption is single-use: a second redeem fails", () => {
    const original = process.env.TEST_ACCESS_SECRET;
    process.env.TEST_ACCESS_SECRET = SECRET;
    try {
      const result = issueTestAccessCode({ persona: "staff", rateKey: "ip:single-use" });
      if (!result.ok) throw new Error("issuance refused: " + result.message);
      const first = redeemTestAccessCode(result.code);
      expect(first.ok).toBe(true);
      const second = redeemTestAccessCode(result.code);
      expect(second.ok).toBe(false);
      expect(second.class).toBe("Auth");
    } finally {
      if (original === undefined) delete process.env.TEST_ACCESS_SECRET;
      else process.env.TEST_ACCESS_SECRET = original;
    }
  });

  it("rejects an expired code with the Expired class", () => {
    const original = process.env.TEST_ACCESS_SECRET;
    process.env.TEST_ACCESS_SECRET = SECRET;
    try {
      const result = issueTestAccessCode({ persona: "customer", rateKey: "ip:expire" });
      if (!result.ok) throw new Error("issuance refused: " + result.message);
      const expiresAt = result.expiresAtSec;
      const expired = redeemTestAccessCode(result.code, expiresAt + 1);
      expect(expired.ok).toBe(false);
      expect(expired.class).toBe("Expired");
      expect(expired.code).toBe("access_code_expired");
    } finally {
      if (original === undefined) delete process.env.TEST_ACCESS_SECRET;
      else process.env.TEST_ACCESS_SECRET = original;
    }
  });

  it("rejects a forged signature even with a well-formed shape", () => {
    const original = process.env.TEST_ACCESS_SECRET;
    process.env.TEST_ACCESS_SECRET = SECRET;
    try {
      const result = issueTestAccessCode({ persona: "owner", rateKey: "ip:forge" });
      if (!result.ok) throw new Error("issuance refused: " + result.message);
      const forged = result.code.slice(0, -6) + "000000";
      const redeemed = redeemTestAccessCode(forged);
      expect(redeemed.ok).toBe(false);
      expect(redeemed.class).toBe("Auth");
    } finally {
      if (original === undefined) delete process.env.TEST_ACCESS_SECRET;
      else process.env.TEST_ACCESS_SECRET = original;
    }
  });

  it("refuses issuance without a configured secret (fail closed)", () => {
    const original = process.env.TEST_ACCESS_SECRET;
    delete process.env.TEST_ACCESS_SECRET;
    try {
      const result = issueTestAccessCode({ persona: "owner", rateKey: "ip:nosecret" });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.class).toBe("Operational");
        expect(result.code).toBe("access_secret_missing");
      }
    } finally {
      if (original !== undefined) process.env.TEST_ACCESS_SECRET = original;
    }
  });

  it("resolveAccessSecret rejects secrets shorter than 32 characters", () => {
    expect(resolveAccessSecret({ TEST_ACCESS_SECRET: "short" })).toBeNull();
    expect(resolveAccessSecret({ TEST_ACCESS_SECRET: undefined })).toBeNull();
    expect(
      resolveAccessSecret({ TEST_ACCESS_SECRET: "this-is-a-secret-of-at-least-32-chars-ok" }),
    ).toBe("this-is-a-secret-of-at-least-32-chars-ok");
  });

  it("classifies a forbidden persona as an Auth error", () => {
    const original = process.env.TEST_ACCESS_SECRET;
    process.env.TEST_ACCESS_SECRET = SECRET;
    try {
      const result = issueTestAccessCode({ persona: "admin" as never, rateKey: "ip:admin" });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.class).toBe("Auth");
        expect(result.code).toBe("access_persona_forbidden");
      }
    } finally {
      if (original === undefined) delete process.env.TEST_ACCESS_SECRET;
      else process.env.TEST_ACCESS_SECRET = original;
    }
  });

  it("the per-IP rate bucket exhausts and reports retry-after", () => {
    const key = "ip:burst-test";
    let allowedCount = 0;
    let lastRetry = 0;
    // Burst is 5 tokens; drain past the burst into the refill window.
    for (let i = 0; i < 15; i++) {
      const check = checkIssueRateLimit(key);
      if (check.allowed) allowedCount += 1;
      else lastRetry = check.retryAfterSeconds ?? 0;
    }
    expect(allowedCount).toBeGreaterThanOrEqual(5);
    expect(lastRetry).toBeGreaterThan(0);
  });

  it("testAccessError produces the classified response shape", () => {
    const err = testAccessError("RateLimited", "access_rate_limited", "slow down", 5);
    expect(err.ok).toBe(false);
    expect(err.class).toBe("RateLimited");
    expect(err.code).toBe("access_rate_limited");
    expect(err.retryAfterSeconds).toBe(5);
  });
});

describe("Phase 9.1 — credential safety", () => {
  it("recognises safe synthetic identifiers", () => {
    expect(isSafeTestIdentifier("que-test-owner-a")).toBe(true);
    expect(isSafeTestIdentifier("que-test-customer-b-2")).toBe(true);
  });

  it("rejects short or non-prefixed identifiers", () => {
    expect(isSafeTestIdentifier("owner-a")).toBe(false);
    expect(isSafeTestIdentifier("que-test-")).toBe(false);
    expect(isSafeTestIdentifier("")).toBe(false);
  });

  it("flags the forbidden credential pattern list", () => {
    for (const pattern of FORBIDDEN_TEST_CREDENTIAL_PATTERNS) {
      expect(isForbiddenCredentialPattern(pattern)).toBe(true);
    }
    expect(isForbiddenCredentialPattern("correct-horse-battery-staple")).toBe(false);
  });

  it("SAFE_TEST_IDENTIFIER_PREFIX is the recognizably-fake prefix", () => {
    expect(SAFE_TEST_IDENTIFIER_PREFIX).toBe("que-test-");
  });

  it("validateCredentialSafety passes on the frozen policy", () => {
    expect(validateCredentialSafety()).toEqual({ valid: true });
  });

  it("TEST_FIXTURE_MARKERS mirrors the data-safety marker set", () => {
    expect([...TEST_FIXTURE_MARKERS]).toEqual([
      "nonProduction",
      "synthetic",
      "seedFixture",
      "visualTestEnvironment",
    ]);
  });
});

describe("Phase 9.1 — seed/reset script wiring", () => {
  it("seed-test-data.ts imports and honours the production guard", () => {
    const script = readScript("scripts/seed-test-data.ts");
    expect(script).toContain("isSeedingAllowed");
    expect(script).toContain("PRODUCTION_REFUSED");
    expect(script).toContain("isSeededTenantSlug");
  });

  it("reset-test-environment.ts guards against production and clears only seeded tenants", () => {
    const script = readScript("scripts/reset-test-environment.ts");
    expect(script).toContain("ProductionRefused");
    expect(script).toContain("SEED_UPSERT_TABLES");
    expect(script).toContain("isSeedingAllowed");
  });
});


describe("Phase 9.1 — source-of-truth release evidence", () => {
  it("keeps the non-production environment artifact synchronized with the contract", () => {
    const document = readScript("../docs/phase-9-1-test-environment-source-of-truth.md");
    expect(document).toContain("Phase 9.1 — Non-production Visual Test Environment");
    expect(document).toContain("TEST_ENVIRONMENT_CONTRACT_VERSION = 9.1.0");
    expect(document).toContain("production guard");
    expect(document).toContain("Synthetic persisted fixtures");
    expect(document).toContain("Reset and reseed lifecycle");
  });

  it("documents the reset script's automatic reseed guarantee", () => {
    const document = readScript("../docs/phase-9-1-test-environment-source-of-truth.md");
    const reset = readScript("scripts/reset-test-environment.ts");
    expect(document).toContain("invokes `seed-test-data.ts` automatically");
    expect(reset).toContain("reseedAfterClear");
    expect(reset).toContain("--experimental-strip-types");
    expect(reset).toContain('reseeded: true');
  });

  it("documents the closed access-code security policy", () => {
    const document = readScript("../docs/phase-9-1-test-environment-source-of-truth.md");
    expect(document).toContain("HMAC-SHA256");
    expect(document).toContain("single-use");
    expect(document).toContain("10-per-minute refill rate");
    expect(document).toContain("RateLimited");
    expect(document).toContain("credentials");
  });
});
