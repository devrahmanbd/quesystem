/**
 * Phase 8 containment boundary. No API-v1 request may authenticate a legacy or
 * governed credential until a later endpoint-authority release is approved.
 */
import { retiredDeveloperPlatformResponse } from "@/lib/developer-platform-retirement";

export type ApiV1Context = {
  keyId: string;
  keyName: string;
  companyId: string;
  scopes: string[];
  environment: "live" | "test";
};
export type ApiV1AuthResult =
  | { ok: false; status: 410; error: string }
  | { ok: true; context: ApiV1Context };

export async function authenticateApiV1(
  _request?: Request,
  _requirements?: { endpoint: string; method: string; requiredScopes: string[] },
): Promise<ApiV1AuthResult> {
  return {
    ok: false,
    status: 410,
    error: "Developer API authentication is retired and no credential can authorize this endpoint.",
  };
}

export function apiError(status = 500, message = "Internal Server Error", code?: string): Response {
  return Response.json({ error: { message, code } }, { status });
}

export function apiSuccess(payload: unknown = { ok: true }, status = 200): Response {
  return Response.json(payload, { status });
}
