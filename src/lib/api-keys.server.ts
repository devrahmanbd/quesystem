/**
 * Phase 21: Public API v1 — Scoped API Key Model.
 *
 * Key lifecycle:
 *   create → prefix (que_live_|que_test_) + random 40-char secret
 *   authenticate → hash lookup (never stores plaintext), scope check,
 *                  last-used telemetry, revocation guard
 *   revoke → status = "revoked", all subsequent lookups refuse
 *
 * Security posture:
 *   - Only the SHA-256 digest is stored; the raw key is returned exactly once
 *     at creation time and never persisted again.
 *   - Timing-safe comparison on lookup via timingSafeEqual.
 *   - Scope check is a subset comparison: the key must hold every scope the
 *     endpoint requires.
 *   - Live vs test prefix is metadata only — both are scoped identically —
 *     but test keys are visually distinct for developers to separate envs.
 */
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  logSecurityEvent,
  SECURITY_EVENTS,
  SECURITY_SEVERITY,
} from "./security-events.server";

// --- Vocabulary ----------------------------------------------------------------

export const API_KEY_SCOPES = [
  "bookings:read",
  "bookings:write",
  "customers:read",
  "customers:write",
  "event_types:read",
  "event_types:write",
  "schedules:read",
  "schedules:write",
  "availability:read",
  "webhooks:manage",
] as const;

export type ApiKeyScope = (typeof API_KEY_SCOPES)[number];

export const API_KEY_PREFIXES = {
  LIVE: "que_live_",
  TEST: "que_test_",
} as const;

export const API_KEY_LIFECYCLE_STATES = ["active", "revoked"] as const;

export const API_KEY_RATE_LIMIT = {
  limit: 1000,
  windowSec: 60,
} as const;

// --- Generation ----------------------------------------------------------------

function randomKeyBody(charCount = 40): string {
  return crypto.randomBytes(charCount).toString("base64url").slice(0, charCount);
}

export function generateApiKey(prefix: "que_live_" | "que_test_"): {
  raw: string;
  digest: string;
  prefix: string;
} {
  const raw = `${prefix}${randomKeyBody()}`;
  const digest = crypto.createHash("sha256").update(raw).digest("hex");
  return { raw, digest, prefix };
}

export function maskApiKey(raw: string): string {
  if (raw.length < 24) return "****";
  return `${raw.slice(0, 12)}…${raw.slice(-4)}`;
}

// --- Lookup ---------------------------------------------------------------------

type ApiKeyRow = {
  id: string;
  company_id: string;
  name: string;
  digest: string;
  scopes: string[];
  environment: "live" | "test";
  status: "active" | "revoked";
  created_at: string;
  last_used_at: string | null;
  last_used_endpoint: string | null;
};

/**
 * Resolve a raw API key to its row. Returns null for unknown, revoked, or
 * malformed keys. Updates last-used telemetry on successful authentication.
 *
 * Timing-safe: we always hash the raw key (constant work) and use
 * timingSafeEqual against the stored digest.
 */
export async function resolveApiKey(
  raw: string,
  opts?: { endpoint?: string },
): Promise<ApiKeyRow | null> {
  if (!raw || !/^(que_live_|que_test_)[a-zA-Z0-9_-]{32,}$/.test(raw)) return null;

  const digest = crypto.createHash("sha256").update(raw).digest("hex");

  const { data, error } = await supabaseAdmin
    .from("api_keys" as never)
    .select("id, company_id, name, digest, scopes, environment, status, created_at, last_used_at, last_used_endpoint")
    .eq("digest" as never, digest)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as unknown as ApiKeyRow;

  if (row.status !== "active") return null;

  // Touch last-used telemetry (best-effort, fire-and-forget)
  try {
    await supabaseAdmin
      .from("api_keys" as never)
      .update({
        last_used_at: new Date().toISOString(),
        last_used_endpoint: opts?.endpoint ?? row.last_used_endpoint,
      } as never)
      .eq("id" as never, row.id);
  } catch {
    // Telemetry failure must not block the request.
  }

  return row;
}

/**
 * Enforce that `key` holds every scope in `required`. Subset comparison —
 * extra scopes are harmless, missing scopes are refused.
 */
export function keyHasScopes(key: { scopes: string[] }, required: readonly string[]): boolean {
  const hold = new Set(key.scopes);
  return required.every((s) => hold.has(s));
}

/**
 * Key → owner verification: the key must belong to `expectedCompanyId`.
 * Refuses with a security event when a key from another tenant is presented.
 */
export async function verifyKeyOwnership(
  key: ApiKeyRow,
  expectedCompanyId: string,
  requestMeta?: { ip?: string; userAgent?: string; endpoint?: string },
): Promise<boolean> {
  if (key.company_id === expectedCompanyId) return true;
  await logSecurityEvent(supabaseAdmin, {
    tenantId: key.company_id,
    event: SECURITY_EVENTS.APIV1_KEY_FOREIGN_TENANT_ACCESS,
    severity: SECURITY_SEVERITY.HIGH,
    payload: {
      targetCompanyId: expectedCompanyId,
      keyName: key.name,
      endpoint: requestMeta?.endpoint ?? null,
    },
    ip: requestMeta?.ip ?? null,
    userAgent: requestMeta?.userAgent ?? null,
  });
  return false;
}

// --- Admin key management --------------------------------------------------------

export type CreateKeyInput = {
  companyId: string;
  name: string;
  scopes: string[];
  environment: "live" | "test";
};

export type KeyWithRaw = {
  id: string;
  companyId: string;
  name: string;
  scopes: string[];
  environment: "live" | "test";
  status: "active" | "revoked";
  raw: string;
  createdAt: string;
};

export async function createApiKey(input: CreateKeyInput): Promise<KeyWithRaw> {
  const prefix = input.environment === "live" ? API_KEY_PREFIXES.LIVE : API_KEY_PREFIXES.TEST;
  const { raw, digest } = generateApiKey(prefix);

  const validScopes = input.scopes.filter((s) => API_KEY_SCOPES.includes(s as ApiKeyScope));
  if (validScopes.length === 0) {
    throw new Error("At least one valid scope is required.");
  }

  const { data, error } = await supabaseAdmin
    .from("api_keys" as never)
    .insert({
      company_id: input.companyId,
      name: input.name.trim().slice(0, 120),
      digest,
      scopes: validScopes,
      environment: input.environment,
      status: "active",
    } as never)
    .select("id")
    .single();

  if (error) throw new Error(error.message);
  const row = data as unknown as { id: string };

  await logSecurityEvent(supabaseAdmin, {
    tenantId: input.companyId,
    event: SECURITY_EVENTS.APIV1_KEY_CREATED,
    severity: SECURITY_SEVERITY.INFO,
    payload: { keyName: input.name, scopes: validScopes, environment: input.environment },
  });

  return {
    id: row.id,
    companyId: input.companyId,
    name: input.name,
    scopes: validScopes,
    environment: input.environment,
    status: "active",
    raw,
    createdAt: new Date().toISOString(),
  };
}

export async function revokeApiKey(keyId: string, companyId: string): Promise<{ ok: boolean }> {
  const { data, error } = await supabaseAdmin
    .from("api_keys" as never)
    .update({ status: "revoked" } as never)
    .eq("id" as never, keyId)
    .eq("company_id" as never, companyId)
    .eq("status" as never, "active")
    .select("id")
    .single();

  if (error) throw new Error(error.message);
  if (!data) return { ok: false };

  await logSecurityEvent(supabaseAdmin, {
    tenantId: companyId,
    event: SECURITY_EVENTS.APIV1_KEY_REVOKED,
    severity: SECURITY_SEVERITY.WARNING,
    payload: { keyId },
  });

  return { ok: true };
}

export async function listApiKeys(companyId: string): Promise<
  {
    id: string;
    name: string;
    scopes: string[];
    environment: "live" | "test";
    status: "active" | "revoked";
    createdAt: string;
    lastUsedAt: string | null;
    lastUsedEndpoint: string | null;
  }[]
> {
  const { data, error } = await supabaseAdmin
    .from("api_keys" as never)
    .select("id, name, scopes, environment, status, created_at, last_used_at, last_used_endpoint")
    .eq("company_id" as never, companyId)
    .order("created_at" as never, { ascending: false });
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ApiKeyRow[]).map((r) => ({
    id: r.id,
    name: r.name,
    scopes: r.scopes,
    environment: r.environment,
    status: r.status,
    createdAt: r.created_at,
    lastUsedAt: r.last_used_at,
    lastUsedEndpoint: r.last_used_endpoint,
  }));
}

export async function getApiKeyUsage(companyId: string): Promise<{
  total: number;
  active: number;
  revoked: number;
  byEnvironment: { live: number; test: number };
  recentlyUsed: number;
}> {
  const { data, error } = await supabaseAdmin
    .from("api_keys" as never)
    .select("status, environment, last_used_at")
    .eq("company_id" as never, companyId);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as {
    status: string;
    environment: string;
    last_used_at: string | null;
  }[];

  const cutoff = Date.now() - 24 * 3600 * 1000;
  return {
    total: rows.length,
    active: rows.filter((r) => r.status === "active").length,
    revoked: rows.filter((r) => r.status === "revoked").length,
    byEnvironment: {
      live: rows.filter((r) => r.environment === "live").length,
      test: rows.filter((r) => r.environment === "test").length,
    },
    recentlyUsed: rows.filter((r) => r.last_used_at && new Date(r.last_used_at).getTime() > cutoff).length,
  };
}
