/**
 * Phase 21: Public API v1 — Authentication & Authorization Middleware.
 *
 * Every /api/v1/* endpoint goes through this middleware:
 *   1. Extract Bearer token from Authorization header
 *   2. Resolve key by SHA-256 digest (timing-safe)
 *   3. Check key is active (not revoked)
 *   4. Rate limit per key (1000 req/min default)
 *   5. Record usage telemetry
 *   6. Return authenticated context: companyId, key scopes, key id
 *
 * Failure posture: fail-closed on infra failure (Redis down → refuse).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { rateLimit } from "./rate-limit.server";
import {
  resolveApiKey,
  keyHasScopes,
  API_KEY_RATE_LIMIT,
  type ApiKeyScope,
} from "./api-keys.server";
import {
  logSecurityEvent,
  SECURITY_EVENTS,
  SECURITY_SEVERITY,
} from "./security-events.server";

export type ApiV1Context = {
  companyId: string;
  keyId: string;
  keyName: string;
  scopes: string[];
  environment: "live" | "test";
  endpoint: string;
  method: string;
};

export type ApiV1AuthResult =
  | { ok: true; context: ApiV1Context }
  | { ok: false; status: number; error: string };

/**
 * Authenticate a request against the API key system.
 * Returns an authenticated context or a refusal with status code.
 */
export async function authenticateApiV1(
  request: Request,
  opts: {
    endpoint: string;
    method: string;
    requiredScopes: readonly string[];
  },
): Promise<ApiV1AuthResult> {
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!token) {
    return { ok: false, status: 401, error: "Missing Authorization header" };
  }

  // Step 1: Resolve key
  const key = await resolveApiKey(token, { endpoint: opts.endpoint });
  if (!key) {
    return { ok: false, status: 401, error: "Invalid API key" };
  }

  // Step 2: Scope check
  if (!keyHasScopes(key, opts.requiredScopes)) {
    await logSecurityEvent(supabaseAdmin, {
      tenantId: key.company_id,
      event: SECURITY_EVENTS.APIV1_KEY_SCOPE_DENIED,
      severity: SECURITY_SEVERITY.WARNING,
      payload: {
        keyName: key.name,
        endpoint: opts.endpoint,
        requiredScopes: opts.requiredScopes,
        heldScopes: key.scopes,
      },
      ip: request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip") ?? null,
      userAgent: request.headers.get("user-agent") ?? null,
    });
    return {
      ok: false,
      status: 403,
      error: `Key lacks required scope(s): ${opts.requiredScopes.join(", ")}`,
    };
  }

  // Step 3: Rate limit (fail-closed: API tier)
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for") ?? "unknown";
  const rl = await rateLimit({
    bucket: "api.v1",
    key: key.id,
    limit: API_KEY_RATE_LIMIT.limit,
    windowSec: API_KEY_RATE_LIMIT.windowSec,
    tier: "API",
    tenantId: key.company_id,
    failureMode: "closed",
  });
  if (!rl.ok) {
    await logSecurityEvent(supabaseAdmin, {
      tenantId: key.company_id,
      event: SECURITY_EVENTS.APIV1_KEY_RATE_LIMITED,
      severity: SECURITY_SEVERITY.WARNING,
      payload: { keyId: key.id, keyName: key.name, endpoint: opts.endpoint, ip },
    });
    return { ok: false, status: 429, error: "Rate limit exceeded. Retry after 60 seconds." };
  }

  // Step 4: Record usage telemetry (fire-and-forget)
  try {
    await supabaseAdmin
      .from("api_key_usage" as never)
      .insert({
        api_key_id: key.id,
        company_id: key.company_id,
        endpoint: opts.endpoint,
        method: opts.method,
        status_code: 200,
      } as never);
  } catch {
    // Telemetry failure must not block the request
  }

  return {
    ok: true,
    context: {
      companyId: key.company_id,
      keyId: key.id,
      keyName: key.name,
      scopes: key.scopes,
      environment: key.environment,
      endpoint: opts.endpoint,
      method: opts.method,
    },
  };
}

/**
 * Standard JSON error response for API v1.
 */
export function apiError(status: number, error: string, code?: string): Response {
  return new Response(
    JSON.stringify({ error: { code: code ?? "ERROR", message: error } }),
    {
      status,
      headers: { "content-type": "application/json" },
    },
  );
}

/**
 * Standard JSON success response for API v1.
 */
export function apiSuccess(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}
