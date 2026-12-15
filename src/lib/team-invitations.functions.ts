import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";

/**
 * Staff team invitations (auth/ingress completion, Item 4a).
 *
 * Manager invitations were wired in PR #48; staff invitations had the
 * acceptance RPC (accept_account_invitation, role=staff incl. the
 * user_roles grant) but no issuance path or acceptance route. These two
 * functions complete the wiring on the same protected boundaries:
 * issuance derives the company from the owner session inside
 * issue_team_invitation (no client-supplied tenant), stores only the
 * SHA-256 hash of a 256-bit token, 72h single-use; acceptance is the
 * existing atomic RPC, which verifies the signed-in verified email
 * matches the invited address. The raw token is returned once, to the
 * owner, for delivery as a link fragment (never a query parameter).
 */
export const issueTeamInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z.object({ email: z.string().trim().email().max(254) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { generateInviteToken, hashInviteToken } = await import("@/lib/invite-hygiene.server");
    const token = generateInviteToken();
    const { data: issued, error } = await context.supabase.rpc(
      "issue_team_invitation" as never,
      {
        _email: data.email,
        _hash: hashInviteToken(token),
      } as never,
    );
    return { token: !error && issued === true ? token : null };
  });

export const acceptTeamInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((data: unknown) =>
    z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { acceptInviteToken } = await import("@/lib/invite-hygiene.server");
    const result = await acceptInviteToken(context.supabase, { rawToken: data.token });
    return { accepted: result.ok };
  });
