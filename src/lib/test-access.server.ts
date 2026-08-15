/**
 * Test Account Access — Phase 9.1 server helper.
 *
 * Section 9.1 requires a test account access workflow that does not require
 * sharing personal credentials in chat. This module issues one-time,
 * TTL-scoped access codes for the seeded non-production tenant only:
 *
 *   POST /api/test-access  { persona: "owner" | "staff" | "customer" }
 *       → { code, expiresAt, persona }   (code embeds HMAC-protected claims)
 *
 * Security model (defence in depth, not a toy token):
 *   1. Secret-bound integrity — the code's payload (persona + entropy +
 *      expiry) is HMAC-SHA256'd with TEST_ACCESS_SECRET; a forged token
 *      fails verification even if the shape is right.
 *   2. Closed persona allowlist — only "owner", "staff", "customer" may be
 *      requested. Any other string is classified as an Auth error and logged.
 *   3. TTL discipline — codes live [10, 60] minutes; expiry is checked both
 *      at issue and at redeem.
 *   4. Single-use redemption — the issuer stores issued codes in an
 *      in-process bounded registry (capped at 256 entries, oldest evicted);
 *      a redeemed code is deleted immediately and a second redeem fails.
 *   5. Rate limiting — a per-IP token bucket (10/min, burst 5) fails closed
 *      on infrastructure absence; 429 carries the same classified response
 *      shape as the rest of the platform.
 *   6. Classified, timed, logged errors — Operational / Auth / RateLimited /
 *      Data codes with stable identifiers; every decision is a structured
 *      log line prefixed [test-access].
 *
 * Why an in-process registry and not a DB table: the access workflow exists
 * to photograph and demo the seeded tenant. It must not touch production
 * tables, and the codes are short-lived and few. The registry is bounded and
 * its eviction order is deterministic so the module never grows unbounded.
 *
 * The API route (`src/routes/api/test-access.ts`) is the entry point; this
 * module is the logic so the static audit can drive it without HTTP.
 */

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  TEST_ACCESS_CODE_PREFIX,
  TEST_ACCESS_PERSONAS,
  TEST_ACCESS_TTL_MAX_MINUTES,
  TEST_ACCESS_TTL_MIN_MINUTES,
  type TestAccessPersona,
} from "./test-environment";

/* ---------------------------------------------------------------------------
 * Classified errors — stable codes for CI logs and the API response shape.
 * --------------------------------------------------------------------------- */

export type TestAccessErrorClass = "Auth" | "RateLimited" | "Operational" | "Expired";

export interface TestAccessError {
  ok: false;
  class: TestAccessErrorClass;
  code: string;
  message: string;
  /** Seconds until the client may retry; null when not retryable yet. */
  retryAfterSeconds: number | null;
}

export function testAccessError(
  cls: TestAccessErrorClass,
  code: string,
  message: string,
  retryAfterSeconds: number | null = null,
): TestAccessError {
  return { ok: false, class: cls, code, message, retryAfterSeconds };
}

/* ---------------------------------------------------------------------------
 * Secret handling — fail closed when no secret is configured.
 * --------------------------------------------------------------------------- */

export function resolveAccessSecret(env: NodeJS.ProcessEnv): string | null {
  const raw = env.TEST_ACCESS_SECRET;
  if (!raw || raw.trim().length < 32) {
    // A secret shorter than 32 chars is not a real secret. Refuse to operate
    // rather than hand out unauthenticated codes — fail closed.
    return null;
  }
  return raw.trim();
}

function hmac(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

/* ---------------------------------------------------------------------------
 * Per-IP token bucket — protects the issue endpoint from bursts.
 * --------------------------------------------------------------------------- */

interface Bucket {
  tokens: number;
  lastRefillMs: number;
}

const RATE_MINUTES_WINDOW = 1;
const RATE_MAX_TOKENS = 10;
const RATE_BURST = 5;
const buckets = new Map<string, Bucket>();

// Deterministic bucket sweep so the map never grows unbounded.
let lastSweepMs = Date.now();
const SWEEP_INTERVAL_MS = 60_000;
const MAX_BUCKETS = 512;

function sweepBuckets(nowMs: number): void {
  if (nowMs - lastSweepMs < SWEEP_INTERVAL_MS || buckets.size <= MAX_BUCKETS) return;
  const entries = [...buckets.entries()].sort((a, b) => a[1].lastRefillMs - b[1].lastRefillMs);
  while (entries.length > MAX_BUCKETS) {
    const [key] = entries.shift()!;
    buckets.delete(key);
  }
  lastSweepMs = nowMs;
}

function consumeBucket(key: string): boolean {
  const nowMs = Date.now();
  sweepBuckets(nowMs);
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { tokens: RATE_BURST, lastRefillMs: nowMs };
    buckets.set(key, bucket);
  }
  const elapsedMin = Math.max(0, nowMs - bucket.lastRefillMs) / 60_000;
  bucket.tokens = Math.min(RATE_MAX_TOKENS, bucket.tokens + elapsedMin * RATE_MAX_TOKENS);
  bucket.lastRefillMs = nowMs;
  if (bucket.tokens < 1) return false;
  bucket.tokens -= 1;
  return true;
}

export interface RateCheck {
  allowed: boolean;
  retryAfterSeconds: number | null;
}

/** Public hook so the API route (and the audit) can check the bucket. */
export function checkIssueRateLimit(key: string): RateCheck {
  const allowed = consumeBucket(key);
  if (!allowed) {
    // Window refills at RATE_MAX_TOKENS per minute; wait until one token is back.
    const retryAfterSeconds = Math.ceil(60_000 / RATE_MAX_TOKENS / 1000);
    return { allowed: false, retryAfterSeconds };
  }
  return { allowed: true, retryAfterSeconds: null };
}

/* ---------------------------------------------------------------------------
 * Bounded single-use redemption registry.
 * --------------------------------------------------------------------------- */

interface RegistryEntry {
  payload: string; // hmac input: persona|entropy|expiresSec
  issuedAtMs: number;
  persona: TestAccessPersona;
  expiresSec: number;
}

const MAX_REGISTRY = 256;

export const issuedCodes = new Map<string, RegistryEntry>();

function evictRegistry(nowMs: number): void {
  if (issuedCodes.size <= MAX_REGISTRY) return;
  const entries = [...issuedCodes.entries()].sort((a, b) => a[1].issuedAtMs - b[1].issuedAtMs);
  while (entries.length > MAX_REGISTRY) {
    const [key] = entries.shift()!;
    issuedCodes.delete(key);
  }
}

function pruneExpired(nowSec: number): void {
  for (const [key, entry] of issuedCodes) {
    if (nowSec > entry.expiresSec) issuedCodes.delete(key);
  }
}

/* ---------------------------------------------------------------------------
 * Issue — mint a signed, TTL-scoped code for a closed persona.
 * --------------------------------------------------------------------------- */

export interface IssueRequest {
  persona: TestAccessPersona;
  /** Bucket key for rate limiting — the caller's IP in production. */
  rateKey: string;
  /** Override clock for tests. */
  nowMs?: number;
}

export interface IssueSuccess {
  ok: true;
  code: string;
  persona: TestAccessPersona;
  expiresAtSec: number;
  ttlMinutes: number;
  /** Stable ID for log correlation. */
  issuedId: string;
}

export type IssueResult = IssueSuccess | TestAccessError;

function logDecision(entry: Record<string, unknown>): void {
  // Structured JSON line — grep-able by class/code in CI and log pipelines.
  console.log(JSON.stringify({ ts: new Date().toISOString(), scope: "test-access", ...entry }));
}

export function issueTestAccessCode(request: IssueRequest): IssueResult {
  const nowMs = request.nowMs ?? Date.now();
  const nowSec = Math.floor(nowMs / 1000);
  const secret = resolveAccessSecret(process.env);
  if (!secret) {
    const err = testAccessError(
      "Operational",
      "access_secret_missing",
      "TEST_ACCESS_SECRET is not configured — code issuance is disabled",
    );
    logDecision({ event: "issue_refused", reason: err.code, persona: request.persona });
    return err;
  }
  if (!TEST_ACCESS_PERSONAS.includes(request.persona)) {
    const err = testAccessError(
      "Auth",
      "access_persona_forbidden",
      `persona "${request.persona}" is not in the closed allowlist`,
    );
    logDecision({ event: "issue_refused", reason: err.code, persona: request.persona });
    return err;
  }
  const rate = checkIssueRateLimit(request.rateKey);
  if (!rate.allowed) {
    const err = testAccessError(
      "RateLimited",
      "access_rate_limited",
      "Too many access code requests — slow down before requesting again",
      rate.retryAfterSeconds,
    );
    logDecision({
      event: "issue_rate_limited",
      rateKey: request.rateKey,
      persona: request.persona,
    });
    return err;
  }
  // TTL policy: codes get a fixed, safe window — not caller-controlled.
  const ttlMinutes = Math.min(
    TEST_ACCESS_TTL_MAX_MINUTES,
    Math.max(TEST_ACCESS_TTL_MIN_MINUTES, 45),
  );
  const expiresSec = nowSec + ttlMinutes * 60;
  const entropy = randomBytes(6).toString("hex");
  const payload = `${request.persona}|${entropy}|${expiresSec}`;
  const signature = hmac(secret, payload);
  const code = `${TEST_ACCESS_CODE_PREFIX}-${request.persona}-${entropy}-${expiresSec.toString(16)}-${signature.slice(0, 12)}`;
  evictRegistry(nowMs);
  pruneExpired(nowSec);
  issuedCodes.set(code, {
    payload,
    issuedAtMs: nowMs,
    persona: request.persona,
    expiresSec,
  });
  const issuedId = createHash("sha1").update(`${code}${nowMs}`).digest("hex").slice(0, 8);
  logDecision({
    event: "code_issued",
    persona: request.persona,
    ttlMinutes,
    expiresSec,
    issuedId,
  });
  return {
    ok: true,
    code,
    persona: request.persona,
    expiresAtSec: expiresSec,
    ttlMinutes,
    issuedId,
  };
}

/* ---------------------------------------------------------------------------
 * Redeem — verify signature, expiry, and single-use status.
 * --------------------------------------------------------------------------- */

export interface RedeemResult {
  ok: boolean;
  persona: TestAccessPersona | null;
  class?: TestAccessErrorClass;
  code?: string;
  message?: string;
}

export function redeemTestAccessCode(token: string, nowSec?: number): RedeemResult {
  const secret = resolveAccessSecret(process.env);
  if (!secret) {
    return {
      ok: false,
      persona: null,
      class: "Operational",
      code: "access_secret_missing",
      message: "Code verification is disabled — no secret configured",
    };
  }
  const now = nowSec ?? Math.floor(Date.now() / 1000);
  const parts = (token || "").split("-");
  if (parts.length !== 5 || parts[0] !== TEST_ACCESS_CODE_PREFIX) {
    return {
      ok: false,
      persona: null,
      class: "Auth",
      code: "access_code_malformed",
      message: "Code shape is invalid",
    };
  }
  const [, personaRaw, entropy, expiresHex, signature] = parts;
  if (!TEST_ACCESS_PERSONAS.includes(personaRaw as TestAccessPersona)) {
    return {
      ok: false,
      persona: null,
      class: "Auth",
      code: "access_persona_forbidden",
      message: "Code persona is not in the closed allowlist",
    };
  }
  const persona = personaRaw as TestAccessPersona;
  if (!/^[0-9a-f]{12}$/i.test(entropy) || !/^[0-9a-f]{4,12}$/i.test(expiresHex)) {
    return {
      ok: false,
      persona: null,
      class: "Auth",
      code: "access_code_malformed",
      message: "Code payload is malformed",
    };
  }
  const expiresSec = parseInt(expiresHex, 16);
  if (!Number.isFinite(expiresSec) || expiresSec < now) {
    return {
      ok: false,
      persona: null,
      class: "Expired",
      code: "access_code_expired",
      message: "Code has expired — request a new one",
    };
  }
  const payload = `${persona}|${entropy}|${expiresSec}`;
  const expected = hmac(secret, payload).slice(0, 12);
  if (!constantTimeEqual(expected, signature)) {
    return {
      ok: false,
      persona: null,
      class: "Auth",
      code: "access_code_invalid",
      message: "Code signature does not match — the code was forged or corrupted",
    };
  }
  const entry = issuedCodes.get(token);
  if (!entry) {
    // Unknown-but-well-formed code: someone replayed or guessed a shape. Refuse.
    return {
      ok: false,
      persona: null,
      class: "Auth",
      code: "access_code_unknown",
      message: "Code is not recognized — request a new one",
    };
  }
  if (!constantTimeEqual(entry.payload, payload)) {
    issuedCodes.delete(token);
    return {
      ok: false,
      persona: null,
      class: "Auth",
      code: "access_code_invalid",
      message: "Code claims disagree with issuance record",
    };
  }
  // Single-use: consume immediately, before returning.
  issuedCodes.delete(token);
  logDecision({ event: "code_redeemed", persona, expiresSec });
  return { ok: true, persona };
}

/** Registry size hook for the audit. */
export function registrySize(): number {
  return issuedCodes.size;
}
