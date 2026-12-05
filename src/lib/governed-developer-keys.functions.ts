import crypto from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { z as Zod } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  GovernedDeveloperKeySchema,
  IssueGovernedDeveloperKeyInputSchema,
  IssuedGovernedDeveloperKeySchema,
  RevokeGovernedDeveloperKeyInputSchema,
  classifyGovernedDeveloperKeyError,
} from "@/lib/governed-developer-keys";

/**
 * Phase 8 design reminder: these commands govern opaque credential lifecycle
 * facts only. They do not authenticate API traffic, create webhooks, or invoke
 * an external service. Raw material exists only in the issuance response.
 */

const CompanyInputSchema = Zod.object({ companyId: Zod.string().uuid() });

function operationError(error: unknown): never {
  const code = classifyGovernedDeveloperKeyError(error);
  const message: Record<typeof code, string> = {
    unauthenticated: "Your session has ended. Sign in again and retry.",
    forbidden: "You do not have authority to manage developer credentials for this workspace.",
    not_found: "This developer credential is no longer available.",
    conflict: "This credential changed elsewhere. Refresh before retrying.",
    invalid: "This developer credential action is not valid in its current state.",
    unavailable:
      "The developer credential action could not be verified. No success was assumed; refresh and retry.",
  };
  throw new Error(message[code]);
}

async function assertDeveloperKeyManager(
  // TanStack Start middleware supplies this request-bound context at runtime.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  companyId: string,
) {
  const { data: isSuperAdmin, error: superAdminError } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (superAdminError) operationError(superAdminError);
  if (isSuperAdmin) return;

  const { data: company, error: companyError } = await context.supabase
    .from("companies")
    .select("owner_id")
    .eq("id", companyId)
    .single();
  if (companyError) operationError(companyError);
  if (company.owner_id === context.userId) return;

  const { data: member, error: memberError } = await context.supabase.rpc("is_company_member", {
    _company: companyId,
    _user: context.userId,
  });
  if (memberError) operationError(memberError);
  if (!member) operationError({ code: "42501" });

  const { data: permitted, error: permissionError } = await context.supabase.rpc("has_permission", {
    _user_id: context.userId,
    _permission: "developer_keys.manage",
    _company_id: companyId,
  });
  if (permissionError) operationError(permissionError);
  if (!permitted) operationError({ code: "42501" });
}

function parseKey(data: unknown) {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) operationError({ code: "P0002" });
  return GovernedDeveloperKeySchema.parse(row);
}

function createOpaqueCredential() {
  const secret = `que_dev_${crypto.randomBytes(36).toString("base64url")}`;
  const digest = crypto.createHash("sha256").update(secret).digest("hex");
  return { secret, digest };
}

export const listGovernedDeveloperKeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => CompanyInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertDeveloperKeyManager(context, data.companyId);
    const { data: keys, error } = await context.supabase.rpc("list_governed_developer_keys", {
      _company_id: data.companyId,
    });
    if (error) operationError(error);
    return (keys ?? []).map((key: unknown) => GovernedDeveloperKeySchema.parse(key));
  });

export const issueGovernedDeveloperKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => IssueGovernedDeveloperKeyInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertDeveloperKeyManager(context, data.companyId);
    const { secret, digest } = createOpaqueCredential();
    const { data: result, error } = await context.supabase.rpc("issue_governed_developer_key", {
      _company_id: data.companyId,
      _label: data.label,
      _key_digest: digest,
    });
    if (error) operationError(error);
    return IssuedGovernedDeveloperKeySchema.parse({ ...parseKey(result), secret });
  });

export const revokeGovernedDeveloperKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => RevokeGovernedDeveloperKeyInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertDeveloperKeyManager(context, data.companyId);
    const { data: result, error } = await context.supabase.rpc("revoke_governed_developer_key", {
      _company_id: data.companyId,
      _developer_key_id: data.developerKeyId,
      _expected_version: data.expectedVersion,
    });
    if (error) operationError(error);
    return parseKey(result);
  });
