/**
 * Phase 8 containment boundary. Legacy API-v1 key creation, resolution, usage
 * telemetry, and revocation are retired. Use governed-developer-keys.functions
 * for the tenant-authorized lifecycle of persistently disabled credentials.
 */

export const LEGACY_DEVELOPER_PLATFORM_RETIRED =
  "Developer API and legacy API keys are retired pending a separately governed public API release.";

export const API_KEY_SCOPES = [] as const;
export type ApiKeyScope = never;
export const API_KEY_PREFIXES = { LIVE: "que_live_", TEST: "que_test_" } as const;
export const API_KEY_LIFECYCLE_STATES = ["revoked"] as const;
export const API_KEY_RATE_LIMIT = { limit: 0, windowSec: 60 } as const;

export function legacyDeveloperPlatformError(): Error {
  return new Error(LEGACY_DEVELOPER_PLATFORM_RETIRED);
}

export function maskApiKey(key?: string): string {
  if (!key) {
    return "retired";
  }
  if (key.length <= 12) {
    return "***";
  }
  return key.slice(0, 8) + "..." + key.slice(-4);
}

export async function resolveApiKey(): Promise<null> {
  return null;
}

export function keyHasScopes(): false {
  return false;
}

export async function verifyKeyOwnership(): Promise<false> {
  return false;
}

export type CreateKeyInput = {
  companyId: string;
  name: string;
  scopes: string[];
  environment: "live" | "test";
};

export type KeyWithRaw = never;

export async function createApiKey(_input: CreateKeyInput): Promise<KeyWithRaw> {
  throw legacyDeveloperPlatformError();
}

export async function revokeApiKey(): Promise<{ ok: false }> {
  return { ok: false };
}

export async function listApiKeys(): Promise<never[]> {
  return [];
}

export async function getApiKeyUsage(): Promise<{
  total: number;
  active: number;
  revoked: number;
  byEnvironment: { live: number; test: number };
  recentlyUsed: number;
}> {
  return { total: 0, active: 0, revoked: 0, byEnvironment: { live: 0, test: 0 }, recentlyUsed: 0 };
}
