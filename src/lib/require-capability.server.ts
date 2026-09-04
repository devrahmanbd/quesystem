import { resolveContentAuthority, type ContentAuthority } from "@/lib/content-authority.server";

/**
 * requireCapability (TODO.md step 15, 2026-09-04).
 *
 * The single guard content server functions call before touching data. Called
 * INSIDE a handler that already ran `requireSupabaseAuth` (session resolved,
 * `context.supabase` / `context.userId` available) — the TanStack middleware
 * owns authentication; this owns authorization.
 *
 * Properties:
 * - Fail-closed: lookup errors deny with an "unavailable" error, never open.
 * - Tenant-scoped: non-owner grants additionally require membership in the
 *   target company (see content-authority.server.ts).
 * - Generic denial message: internal capability names never reach the client,
 *   matching the governed publishing error policy.
 * - Layered, not replacing: Postgres RLS and the security-definer RPCs stay
 *   authoritative; this denies earlier with a clearer contract.
 */

export class CapabilityDeniedError extends Error {
  readonly status = 403;
  constructor(
    message: string,
    readonly detail: { userId: string; companyId: string; capability: string | readonly string[] },
  ) {
    super(message);
    this.name = "CapabilityDeniedError";
  }
}

export class AuthorityUnavailableError extends Error {
  readonly status = 503;
  constructor(
    message: string,
    readonly detail: { userId: string; companyId: string },
  ) {
    super(message);
    this.name = "AuthorityUnavailableError";
  }
}

export type RequireCapabilityOptions = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any;
  userId: string;
  companyId: string;
  capability: string | readonly string[];
  mode?: "any" | "all";
};

export async function requireCapability({
  supabase,
  userId,
  companyId,
  capability,
  mode = "any",
}: RequireCapabilityOptions): Promise<ContentAuthority> {
  const required = Array.isArray(capability) ? capability : [capability];
  if (required.length === 0) {
    throw new Error("requireCapability requires at least one capability");
  }

  const authority = await resolveContentAuthority({ supabase, userId, companyId });
  if (authority.unavailable) {
    throw new AuthorityUnavailableError(
      "This action could not be verified. No success was assumed; retry after refreshing.",
      { userId, companyId },
    );
  }

  const satisfied =
    mode === "all"
      ? required.every((cap) => authority.has(cap))
      : required.some((cap) => authority.has(cap));

  if (!satisfied) {
    throw new CapabilityDeniedError("You do not have access to this action.", {
      userId,
      companyId,
      capability,
    });
  }
  return authority;
}
