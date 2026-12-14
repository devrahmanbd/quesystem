/**
 * Single source of truth for "may this caller act on this company?".
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export class ForbiddenError extends Error {
  status = 403;
  code = "forbidden";
  constructor(message = "You do not have access to this workspace.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/** True when the user owns the company, is a member, or is a platform super admin. */
export async function isCompanyMember(
  supabase: SupabaseClient<Database>,
  userId: string,
  companyId: string,
): Promise<boolean> {
  if (!userId || !companyId) return false;

  const { data: viaRpc, error: rpcError } = await supabase.rpc("is_company_member", {
    _company: companyId,
    _user: userId,
  });
  // Only trust a definitive `true`. An error must never be read as "allowed".
  if (!rpcError && viaRpc === true) return true;

  const [{ data: owned }, { data: member }, { data: superAdmin }] = await Promise.all([
    supabase
      .from("companies")
      .select("id")
      .eq("id", companyId)
      .eq("owner_id", userId)
      .maybeSingle(),
    supabase
      .from("company_members")
      .select("user_id, role")
      .eq("company_id", companyId)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" }),
  ]);

  return !!owned || (!!member && String(member.role) !== "manager") || superAdmin === true;
}

/** Throws `ForbiddenError` unless the caller may act on `companyId`. */
export async function requireCompanyAccess(
  supabase: SupabaseClient<Database>,
  userId: string,
  companyId: string,
): Promise<void> {
  if (!(await isCompanyMember(supabase, userId, companyId))) {
    // Keep Node crypto outside the workspace development client module graph.
    const { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } =
      await import("./security-events.server");
    void logSecurityEvent(supabase, {
      tenantId: companyId,
      event: SECURITY_EVENTS.CROSS_TENANT_READ_ATTEMPT,
      severity: SECURITY_SEVERITY.HIGH,
      actor: { user_id: userId },
      payload: { targetCompanyId: companyId },
    });
    throw new ForbiddenError();
  }
}

/**
 * Resolves the company the caller OWNS. Workspace configuration
 * (services, staff, locations) is owner-only; this is the resolver
 * those fns use instead of trusting a client-supplied companyId.
 */
export async function resolveOwnedCompanyId(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<string> {
  const { data, error } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("No company found for this account.");
  return data.id as string;
}

/** Throws `ForbiddenError` unless the caller owns `companyId` (or is super admin). */
export async function requireCompanyOwner(
  supabase: SupabaseClient<Database>,
  userId: string,
  companyId: string,
): Promise<void> {
  const { data: owned } = await supabase
    .from("companies")
    .select("id")
    .eq("id", companyId)
    .eq("owner_id", userId)
    .maybeSingle();
  if (owned?.id) return;
  const { data: isAdmin } = await supabase.rpc("has_role", {
    _user_id: userId,
    _role: "super_admin",
  });
  if (isAdmin === true) return;
  throw new ForbiddenError("Only the workspace owner can do this.");
}

/**
 * Resolves the caller's company for dashboard fns that don't take a companyId.
 * Owner OR member — matching the `is_company_member` convention used by RLS.
 */
export async function resolveCallerCompanyId(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<string> {
  const { data: owned } = await supabase
    .from("companies")
    .select("id")
    .eq("owner_id", userId)
    .maybeSingle();
  if (owned?.id) return owned.id as string;

  const { data: member } = await supabase
    .from("company_members")
    .select("company_id, role")
    .eq("user_id", userId)
    .maybeSingle();
  if (member?.company_id && String(member.role) !== "manager") return member.company_id as string;

  throw new Error("No company found for this account.");
}
