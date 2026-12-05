import { z } from "zod";

import { createServerFn } from "@tanstack/react-start";
import { z as Zod } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  GovernedCommunicationIntentListSchema,
  classifyGovernedCommunicationIntentError,
} from "@/lib/governed-communication-intents";

/**
 * Phase 7.1 server boundary. RLS remains the authoritative read control; this
 * narrow contextual gate supplies an early clear denial and never provides a
 * mutation, provider invocation, credential, template, retry, or action-link API.
 */
const CompanyInputSchema = Zod.object({ companyId: Zod.string().uuid() });

function communicationIntentError(error: unknown): never {
  const code = classifyGovernedCommunicationIntentError(error);
  const messages: Record<typeof code, string> = {
    unauthenticated: "Your session has ended. Sign in again and retry.",
    forbidden: "You do not have authority to view communication state for this workspace.",
    unavailable:
      "Communication state could not be verified. No delivery was assumed; refresh and retry.",
  };
  throw new Error(messages[code]);
}

async function assertCommunicationsManager(
  // Request-bound context is populated by requireSupabaseAuth at runtime.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  companyId: string,
) {
  const { data: isSuperAdmin, error: superAdminError } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "super_admin",
  });
  if (superAdminError) communicationIntentError(superAdminError);
  if (isSuperAdmin) return;

  const { data: company, error: companyError } = await context.supabase
    .from("companies")
    .select("owner_id")
    .eq("id", companyId)
    .single();
  if (companyError) communicationIntentError(companyError);
  if (company.owner_id === context.userId) return;

  const { data: member, error: memberError } = await context.supabase.rpc("is_company_member", {
    _company: companyId,
    _user: context.userId,
  });
  if (memberError) communicationIntentError(memberError);
  if (!member) communicationIntentError({ code: "42501" });

  const { data: permitted, error: permissionError } = await context.supabase.rpc("has_permission", {
    _user_id: context.userId,
    _permission: "communications.manage",
    _company_id: companyId,
  });
  if (permissionError) communicationIntentError(permissionError);
  if (!permitted) communicationIntentError({ code: "42501" });
}

export const listGovernedCommunicationIntents = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => CompanyInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertCommunicationsManager(context, data.companyId);
    const { data: intents, error } = await context.supabase
      .from("booking_communication_intents")
      .select(
        "id, company_id, booking_id, lifecycle_kind, booking_operation_version, recipient_class, status, reason_code, provenance, created_at",
      )
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) communicationIntentError(error);
    return GovernedCommunicationIntentListSchema.parse(intents ?? []);
  });
