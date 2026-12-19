/**
 * Support-conversation authorization (audit fix 2026-12-19).
 *
 * The merchant support queue — including `conversation_sessions.internal_notes`
 * — was readable/writable by ANY company member (incl. staff) who called the
 * server functions directly, because the handlers only checked membership
 * and never the `support.view` capability the route guard requires.
 *
 * Intended holders of `support.view` today: the company owner and
 * super_admin (role_permissions seed 20261122120000), plus any custom role
 * an owner grants it to. This helper is the single server-side check:
 * owner OR has_permission('support.view', company) (which itself covers
 * super_admin, role grants scoped to membership, and custom roles).
 * Fail-closed: lookup errors deny.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySupabase = any;

export async function hasSupportView(opts: {
  /** Caller-scoped client (has_permission RPC runs as the caller). */
  supabase: AnySupabase;
  userId: string;
  companyId: string;
}): Promise<boolean> {
  const { supabase, userId, companyId } = opts;
  if (!userId || !companyId) return false;
  try {
    const [{ data: company, error: companyError }, { data: permitted, error: permError }] =
      await Promise.all([
        supabase.from("companies").select("owner_id").eq("id", companyId).maybeSingle(),
        supabase.rpc("has_permission", {
          _user_id: userId,
          _permission: "support.view",
          _company_id: companyId,
        }),
      ]);
    if (permError) return false;
    if (permitted === true) return true;
    // Owner short-circuit: owners do not always hold a user_roles row, so
    // has_permission alone can miss them. A company read error only denies
    // this branch, never grants.
    if (!companyError && company?.owner_id === userId) return true;
    return false;
  } catch {
    return false;
  }
}

export async function requireSupportView(opts: {
  supabase: AnySupabase;
  userId: string;
  companyId: string;
}): Promise<void> {
  if (!(await hasSupportView(opts))) {
    throw new Error("Forbidden: support access requires the support.view capability");
  }
}

/**
 * Companies whose support queue the caller may see: owned companies plus
 * memberships, filtered through hasSupportView so a staff membership alone
 * grants nothing.
 */
export async function supportViewCompanyIds(opts: {
  supabase: AnySupabase;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabaseAdmin: any;
  userId: string;
}): Promise<string[]> {
  const { supabase, supabaseAdmin, userId } = opts;
  const [{ data: members }, { data: owned }] = await Promise.all([
    supabaseAdmin.from("company_members").select("company_id").eq("user_id", userId),
    supabaseAdmin.from("companies").select("id").eq("owner_id", userId),
  ]);
  const candidates = [
    ...new Set([
      ...(members ?? []).map((m: { company_id: string }) => m.company_id),
      ...(owned ?? []).map((c: { id: string }) => c.id),
    ]),
  ];
  const allowed = await Promise.all(
    candidates.map(async (companyId) =>
      (await hasSupportView({ supabase, userId, companyId })) ? companyId : null,
    ),
  );
  return allowed.filter((id): id is string => id !== null);
}
