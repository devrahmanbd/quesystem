import { z } from "zod";

/**
 * Phase 8 design reminder: developer credentials are tenant-scoped lifecycle
 * records, not API permissions. The only enabled state is issuance_disabled.
 */

export const GovernedDeveloperKeyStatusSchema = z.enum(["issuance_disabled", "revoked"]);
export const GovernedDeveloperKeyReasonCodeSchema = z.enum([
  "public_api_not_enabled",
  "operator_revoked",
]);

export const GovernedDeveloperKeySchema = z.object({
  id: z.string().uuid(),
  company_id: z.string().uuid(),
  label: z.string().min(3).max(80),
  key_prefix: z.literal("que_dev_"),
  environment: z.literal("test"),
  status: GovernedDeveloperKeyStatusSchema,
  reason_code: GovernedDeveloperKeyReasonCodeSchema,
  operation_version: z.number().int().positive(),
  created_at: z.string(),
  revoked_at: z.string().nullable(),
});

export type GovernedDeveloperKey = z.infer<typeof GovernedDeveloperKeySchema>;

export const IssueGovernedDeveloperKeyInputSchema = z.object({
  companyId: z.string().uuid(),
  label: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[A-Za-z0-9][A-Za-z0-9 ._/-]*[A-Za-z0-9]$/),
});

export const RevokeGovernedDeveloperKeyInputSchema = z.object({
  companyId: z.string().uuid(),
  developerKeyId: z.string().uuid(),
  expectedVersion: z.number().int().positive(),
});

export const IssuedGovernedDeveloperKeySchema = GovernedDeveloperKeySchema.extend({
  secret: z.string().regex(/^que_dev_[A-Za-z0-9_-]{40,}$/),
});

export type IssuedGovernedDeveloperKey = z.infer<typeof IssuedGovernedDeveloperKeySchema>;

export const GOVERNED_DEVELOPER_KEY_STATUS_LABELS: Record<
  GovernedDeveloperKey["status"],
  string
> = {
  issuance_disabled: "Issued — API disabled",
  revoked: "Revoked",
};

export const GOVERNED_DEVELOPER_KEY_DISABLED_MESSAGE =
  "This credential is recorded for governed lifecycle evidence only. QUE's public API is not enabled, so it cannot authenticate an endpoint or integration.";

export function classifyGovernedDeveloperKeyError(error: unknown):
  | "unauthenticated"
  | "forbidden"
  | "not_found"
  | "conflict"
  | "invalid"
  | "unavailable" {
  const code =
    typeof error === "object" && error && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";
  if (code === "401" || code === "PGRST301") return "unauthenticated";
  if (code === "42501") return "forbidden";
  if (code === "P0002" || code === "PGRST116") return "not_found";
  if (code === "40001" || code === "23505") return "conflict";
  if (code === "22023" || code === "23514") return "invalid";
  return "unavailable";
}
