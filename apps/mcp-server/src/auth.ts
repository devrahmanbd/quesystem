/**
 * QUE MCP Server — Authentication
 *
 * Validates QUE API keys by calling the API v1 /me endpoint.
 * If the key is valid, we get the company context and scopes.
 * If invalid, we return an error reason.
 *
 * Key format: que_live_<32 hex chars> or que_test_<32 hex chars>
 */

export interface ApiKeyInfo {
  valid: boolean;
  apiKey: string;
  companySlug?: string;
  companyId?: string;
  scopes: string[];
  reason?: string;
}

/**
 * Validate an API key by calling the API v1 /me endpoint.
 */
export async function validateApiKey(apiKey: string, apiUrl: string): Promise<ApiKeyInfo> {
  if (!apiKey) {
    return { valid: false, apiKey, scopes: [], reason: "No API key provided" };
  }

  if (!apiKey.startsWith("que_live_") && !apiKey.startsWith("que_test_")) {
    return {
      valid: false,
      apiKey,
      scopes: [],
      reason: "Invalid key prefix (expected que_live_ or que_test_)",
    };
  }

  if (apiKey.length < 40) {
    return { valid: false, apiKey, scopes: [], reason: "Key too short" };
  }

  try {
    const response = await fetch(`${apiUrl}/api/v1/me`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
    });

    if (response.status === 401) {
      return { valid: false, apiKey, scopes: [], reason: "Invalid or revoked API key" };
    }

    if (response.status === 403) {
      return { valid: false, apiKey, scopes: [], reason: "Key lacks required scopes" };
    }

    if (response.status >= 200 && response.status < 300) {
      const body = (await response.json()) as {
        data?: {
          company_slug?: string;
          company_id?: string;
          scopes?: string[];
          name?: string;
        };
      };

      return {
        valid: true,
        apiKey,
        companySlug: body.data?.company_slug ?? "unknown",
        companyId: body.data?.company_id ?? "",
        scopes: body.data?.scopes ?? [],
      };
    }

    return { valid: false, apiKey, scopes: [], reason: `Unexpected status: ${response.status}` };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Unknown error";
    return { valid: false, apiKey, scopes: [], reason: `Network error: ${msg}` };
  }
}

/**
 * Check if a key has a specific scope.
 */
export function hasScope(scopes: string[], required: string): boolean {
  // Wildcard scope grants everything
  if (scopes.includes("*") || scopes.includes("all")) return true;
  return scopes.includes(required);
}

/**
 * Check if a key has ALL required scopes.
 */
export function hasAllScopes(scopes: string[], required: string[]): boolean {
  if (scopes.includes("*") || scopes.includes("all")) return true;
  return required.every((r) => scopes.includes(r));
}
