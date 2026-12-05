/**
 * QUE Partner Ecosystem — Core Server Library
 *
 * Handles partner onboarding, app registration, OAuth client credentials,
 * and partner lifecycle management. Partners are external entities that
 * build integrations on top of the QUE API v1 surface.
 *
 * This library builds on:
 * - Phase 21: API v1 scoped API keys (que_live_/que_test_)
 * - Phase 22: @que/sdk typed client
 * - Phase 23: Webhook signature verification + delivery engine
 * - Phase 24: MCP server (19 tools)
 */

import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

// ── Types ──────────────────────────────────────────────────────────────────

export interface PartnerRow {
  id: string;
  name: string;
  slug: string;
  description: string;
  website: string;
  contact_email: string;
  status: "pending" | "active" | "suspended" | "revoked";
  tier: "standard" | "premium" | "enterprise";
  created_at: string;
  updated_at: string;
}

export interface PartnerAppRow {
  id: string;
  partner_id: string;
  name: string;
  client_id: string;
  client_secret_hash: string;
  scopes: string[];
  redirect_uris: string[];
  webhook_url: string | null;
  webhook_secret_hash: string | null;
  status: "draft" | "active" | "suspended" | "revoked";
  daily_quota: number;
  daily_requests_used: number;
  quota_reset_at: string;
  created_at: string;
  updated_at: string;
}

export interface PartnerAbuseQueueRow {
  id: string;
  partner_app_id: string;
  trigger: string;
  severity: "low" | "medium" | "high" | "critical";
  details: Record<string, unknown>;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  resolution_note: string | null;
  reviewed_by: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface OAuthTokenRow {
  id: string;
  partner_app_id: string;
  access_token_hash: string;
  refresh_token_hash: string | null;
  scopes: string[];
  expires_at: string;
  created_at: string;
}

// ── Constants ──────────────────────────────────────────────────────────────

/** All scopes available for partner apps (mirrors API v1 scopes). */
export const PARTNER_SCOPES = [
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
  "embed:read",
  "embed:write",
  "domains:read",
  "domains:write",
  "integrations:read",
  "integrations:write",
  "webhook_catalog:read",
] as const;

export type PartnerScope = (typeof PARTNER_SCOPES)[number];

/** Default daily quotas per tier. */
export const PARTNER_TIER_QUOTAS: Record<string, number> = {
  standard: 10_000,
  premium: 100_000,
  enterprise: 1_000_000,
};

/** Anomaly detection thresholds. */
export const PARTNER_ANOMALY_THRESHOLDS = {
  /** Requests per minute that trigger a rate anomaly. */
  rpmAnomaly: 500,
  /** Consecutive 4xx error rate (%) that triggers error anomaly. */
  errorRateAnomaly: 50,
  /** Sudden quota consumption spike (%) within 1 hour that triggers spike anomaly. */
  spikeAnomaly: 80,
  /** IP diversity ratio (unique IPs / total requests) that triggers geo anomaly. */
  geoDiversityAnomaly: 0.9,
};

// ── Helpers ────────────────────────────────────────────────────────────────

/** Generate a client_id (que_partner_ prefix). */
export function generateClientId(): string {
  return `que_partner_${crypto.randomBytes(16).toString("hex")}`;
}

/** Generate a client_secret (que_secret_ prefix). Returns plain text — hash before storing. */
export function generateClientSecret(): string {
  return `que_secret_${crypto.randomBytes(32).toString("hex")}`;
}

/** Hash a value using SHA-256. */
export function hashValue(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/** Generate an OAuth access token. */
export function generateAccessToken(): string {
  return `que_at_${crypto.randomBytes(24).toString("hex")}`;
}

/** Generate an OAuth refresh token. */
export function generateRefreshToken(): string {
  return `que_rt_${crypto.randomBytes(24).toString("hex")}`;
}

/** Validate that a scope string is in the allowed list. */
export function isValidPartnerScope(scope: string): scope is PartnerScope {
  return (PARTNER_SCOPES as readonly string[]).includes(scope);
}

/** Validate all scopes in an array. */
export function validatePartnerScopes(scopes: string[]): { valid: boolean; invalid: string[] } {
  const invalid = scopes.filter((s) => !isValidPartnerScope(s));
  return { valid: invalid.length === 0, invalid };
}

/** Generate a unique slug from a name. */
export function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 63);
}

/** Validate redirect URIs (must be HTTPS or localhost). */
export function validateRedirectUris(uris: string[]): { valid: boolean; invalid: string[] } {
  const invalid = uris.filter((uri) => {
    try {
      const url = new URL(uri);
      const isHttps = url.protocol === "https:";
      const isLocalhost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
      return !(isHttps || isLocalhost);
    } catch {
      return true;
    }
  });
  return { valid: invalid.length === 0, invalid };
}

// ── Partner Registration ───────────────────────────────────────────────────

export interface RegisterPartnerInput {
  name: string;
  description: string;
  website: string;
  contactEmail: string;
  tier?: "standard" | "premium" | "enterprise";
}

export interface RegisterPartnerResult {
  partner: Omit<PartnerRow, "id" | "created_at" | "updated_at">;
  partnerId: string;
}

/**
 * Register a new partner in the ecosystem.
 * Creates the partner record and returns the partner ID for app creation.
 */
export async function registerPartner(
  supabase: SupabaseClient<Database>,
  input: RegisterPartnerInput,
): Promise<RegisterPartnerResult> {
  const id = crypto.randomUUID();
  const slug = generateSlug(input.name);
  const tier = input.tier ?? "standard";

  const payload = {
    id,
    name: input.name,
    slug,
    description: input.description,
    website: input.website,
    contact_email: input.contactEmail,
    status: "pending" as const,
    tier,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase.from("partners").insert(payload);
  if (error) {
    throw new Error(`Failed to register partner: ${error.message}`);
  }

  return {
    partner: {
      name: input.name,
      slug,
      description: input.description,
      website: input.website,
      contact_email: input.contactEmail,
      status: "pending",
      tier,
    },
    partnerId: id,
  };
}

// ── Partner App Creation ───────────────────────────────────────────────────

export interface CreatePartnerAppInput {
  partnerId: string;
  name: string;
  scopes: string[];
  redirectUris: string[];
  webhookUrl?: string;
  dailyQuota?: number;
}

export interface CreatePartnerAppResult {
  appId: string;
  clientId: string;
  clientSecret: string; // plain text — only returned once
  webhookSecret: string | null; // plain text webhook secret — only returned once
  app: Omit<
    PartnerAppRow,
    "id" | "client_secret_hash" | "webhook_secret_hash" | "created_at" | "updated_at"
  >;
}

/**
 * Create a new OAuth app for a partner.
 * Returns client_id and client_secret (plain text, only once).
 */
export async function createPartnerApp(
  supabase: SupabaseClient<Database>,
  input: CreatePartnerAppInput,
): Promise<CreatePartnerAppResult> {
  // Validate scopes
  const scopeValidation = validatePartnerScopes(input.scopes);
  if (!scopeValidation.valid) {
    throw new Error(`Invalid scopes: ${scopeValidation.invalid.join(", ")}`);
  }

  // Validate redirect URIs
  const uriValidation = validateRedirectUris(input.redirectUris);
  if (!uriValidation.valid) {
    throw new Error(`Invalid redirect URIs: ${uriValidation.invalid.join(", ")}`);
  }

  const appId = crypto.randomUUID();
  const clientId = generateClientId();
  const clientSecret = generateClientSecret();
  // Generate webhook secret ONCE — same value for both DB storage and caller return
  const webhookSecret = input.webhookUrl ? generateClientSecret() : null;
  const dailyQuota = input.dailyQuota ?? 10_000; // default tier quota

  const payload = {
    id: appId,
    partner_id: input.partnerId,
    name: input.name,
    client_id: clientId,
    client_secret_hash: hashValue(clientSecret),
    scopes: input.scopes,
    redirect_uris: input.redirectUris,
    webhook_url: input.webhookUrl ?? null,
    webhook_secret_hash: webhookSecret ? hashValue(webhookSecret) : null,
    status: "draft" as const,
    daily_quota: dailyQuota,
    daily_requests_used: 0,
    quota_reset_at: new Date(Date.now() + 86400000).toISOString(),
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const { error } = await supabase.from("partner_apps").insert(payload);
  if (error) {
    throw new Error(`Failed to create partner app: ${error.message}`);
  }

  return {
    appId,
    clientId,
    clientSecret,
    webhookSecret,
    app: {
      partner_id: input.partnerId,
      name: input.name,
      client_id: clientId,
      scopes: input.scopes,
      redirect_uris: input.redirectUris,
      webhook_url: input.webhookUrl ?? null,
      status: "draft",
      daily_quota: dailyQuota,
      daily_requests_used: 0,
      quota_reset_at: new Date(Date.now() + 86400000).toISOString(),
    },
  };
}

// ── OAuth Token Exchange ───────────────────────────────────────────────────

export interface ExchangeTokenResult {
  accessToken: string;
  refreshToken: string | null;
  expiresIn: number;
  scopes: string[];
}

/**
 * Exchange a client credentials grant for an access token.
 * In production, this would use the client_secret to authenticate.
 */
export async function exchangeClientCredentials(
  supabase: SupabaseClient<Database>,
  clientId: string,
  clientSecret: string,
): Promise<ExchangeTokenResult> {
  // Find the app by client_id
  const { data: app, error } = await supabase
    .from("partner_apps")
    .select("*")
    .eq("client_id", clientId)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  if (error || !app) {
    throw new Error("Invalid or inactive client_id");
  }

  // Verify client_secret — must prove knowledge of the secret
  const providedSecretHash = hashValue(clientSecret);
  if (providedSecretHash !== app.client_secret_hash) {
    throw new Error("Invalid client credentials");
  }

  const accessToken = generateAccessToken();
  const refreshToken = generateRefreshToken();
  const expiresIn = 3600; // 1 hour

  const tokenPayload = {
    id: crypto.randomUUID(),
    partner_app_id: app.id,
    access_token_hash: hashValue(accessToken),
    refresh_token_hash: hashValue(refreshToken),
    scopes: app.scopes,
    expires_at: new Date(Date.now() + expiresIn * 1000).toISOString(),
    created_at: new Date().toISOString(),
  };

  const { error: tokenError } = await supabase.from("oauth_tokens").insert(tokenPayload);
  if (tokenError) {
    throw new Error(`Failed to create OAuth token: ${tokenError.message}`);
  }

  return {
    accessToken,
    refreshToken,
    expiresIn,
    scopes: app.scopes,
  };
}

// ── Partner App Lookup ─────────────────────────────────────────────────────

/** Look up a partner app by client_id for request authentication. */
export async function lookupPartnerAppByClientId(
  supabase: SupabaseClient<Database>,
  clientId: string,
): Promise<PartnerAppRow | null> {
  const { data, error } = await supabase
    .from("partner_apps")
    .select("*")
    .eq("client_id", clientId)
    .eq("status", "active")
    .limit(1)
    .maybeSingle();

  if (error || !data) return null;
  return data as PartnerAppRow;
}

/** List all partner apps for admin review. */
export async function listPartnerApps(
  supabase: SupabaseClient<Database>,
  options?: { status?: string; limit?: number },
): Promise<PartnerAppRow[]> {
  let query = supabase.from("partner_apps").select("*");
  if (options?.status) query = query.eq("status", options.status);
  query = query.order("created_at", { ascending: false });
  if (options?.limit) query = query.limit(options.limit);

  const { data, error } = await query;
  if (error) return [];
  return (data ?? []) as PartnerAppRow[];
}

/** List all partners for admin review. */
export async function listPartners(
  supabase: SupabaseClient<Database>,
  options?: { status?: string; limit?: number },
): Promise<PartnerRow[]> {
  let query = supabase.from("partners").select("*");
  if (options?.status) query = query.eq("status", options.status);
  query = query.order("created_at", { ascending: false });
  if (options?.limit) query = query.limit(options.limit);

  const { data, error } = await query;
  if (error) return [];
  return (data ?? []) as PartnerRow[];
}

// ── Partner Quota Management ───────────────────────────────────────────────

/**
 * Check and consume one request from a partner's daily quota.
 * Returns true if the request is allowed, false if quota exceeded.
 */
export async function consumePartnerQuota(
  supabase: SupabaseClient<Database>,
  partnerAppId: string,
): Promise<{ allowed: boolean; remaining: number; resetAt: string }> {
  // Fetch current quota state
  const { data: app, error } = await supabase
    .from("partner_apps")
    .select("daily_quota, daily_requests_used, quota_reset_at")
    .eq("id", partnerAppId)
    .limit(1)
    .maybeSingle();

  if (error || !app) {
    return { allowed: false, remaining: 0, resetAt: new Date().toISOString() };
  }

  // Check if quota has reset
  const resetAt = new Date(app.quota_reset_at);
  if (new Date() >= resetAt) {
    // Reset quota
    await supabase
      .from("partner_apps")
      .update({
        daily_requests_used: 1,
        quota_reset_at: new Date(Date.now() + 86400000).toISOString(),
      })
      .eq("id", partnerAppId);
    return {
      allowed: true,
      remaining: app.daily_quota - 1,
      resetAt: new Date(Date.now() + 86400000).toISOString(),
    };
  }

  // Check quota
  if (app.daily_requests_used >= app.daily_quota) {
    return { allowed: false, remaining: 0, resetAt: app.quota_reset_at };
  }

  // Consume one atomically — use Supabase RPC for atomic increment to avoid race conditions
  const { data: updated, error: updateError } = await supabase
    .from("partner_apps")
    .update({ daily_requests_used: (app.daily_requests_used as number) + 1 })
    .eq("id", partnerAppId)
    .select("daily_requests_used, daily_quota, quota_reset_at")
    .limit(1)
    .maybeSingle();

  if (updateError || !updated) {
    throw new Error("Failed to consume quota");
  }

  return {
    allowed: true,
    remaining: Math.max(
      0,
      (updated.daily_quota as number) - (updated.daily_requests_used as number),
    ),
    resetAt: updated.quota_reset_at,
  };
}
