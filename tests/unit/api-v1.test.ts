/** Phase 8: legacy public API v1 is an explicit, fail-closed retirement boundary. */
import { describe, it, expect } from "vitest";
import {
  API_KEY_LIFECYCLE_STATES,
  API_KEY_RATE_LIMIT,
  API_KEY_SCOPES,
  createApiKey,
  keyHasScopes,
  maskApiKey,
  API_KEY_PREFIXES,
  resolveApiKey,
} from "../../src/lib/api-keys.server";

describe("legacy API-key retirement", () => {
  it("retains historical prefixes only as inert compatibility values", () => {
    expect(API_KEY_PREFIXES.LIVE).toBe("que_live_");
    expect(API_KEY_PREFIXES.TEST).toBe("que_test_");
  });

  it("has no active scopes, live lifecycle state, or API request budget", () => {
    expect(API_KEY_SCOPES).toEqual([]);
    expect(API_KEY_LIFECYCLE_STATES).toEqual(["revoked"]);
    expect(API_KEY_RATE_LIMIT.limit).toBe(0);
    expect(API_KEY_RATE_LIMIT.windowSec).toBe(60);
  });

  it("cannot generate, resolve, scope-authorize, or meaningfully mask a legacy key", async () => {
    await expect(
      createApiKey({
        companyId: "00000000-0000-0000-0000-000000000000",
        name: "Retired behavior proof",
        scopes: [],
        environment: "test",
      }),
    ).rejects.toThrow("retired");
    await expect(resolveApiKey()).resolves.toBeNull();
    expect(keyHasScopes()).toBe(false);
    expect(maskApiKey()).toBe("retired");
  });
});
