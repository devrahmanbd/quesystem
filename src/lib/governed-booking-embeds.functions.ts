import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { attachOptionalSupabaseContext } from "@/lib/optional-auth-middleware";
import {
  BookingEmbedPublicationEnvelopeSchema,
  ChangeBookingEmbedOriginInputSchema,
  CreateBookingEmbedPublicationInputSchema,
  RevokeBookingEmbedPublicationInputSchema,
  classifyGovernedBookingEmbedError,
} from "@/lib/governed-booking-embeds";

/**
 * Phase 6 server boundary. The published snippet and local UI can aid discovery,
 * but only the database RPCs authorize tenant capability, origin policy, and state.
 */

const CompanyInputSchema = z.object({ companyId: z.string().uuid() });
const PublicPolicyInputSchema = z.object({
  bookingSlug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]{1,64}$/),
  publicationId: z.string().uuid().optional(),
});

function operationError(error: unknown): never {
  const code = classifyGovernedBookingEmbedError(error);
  const message: Record<typeof code, string> = {
    unauthenticated: "Your session has ended. Sign in again and retry.",
    forbidden: "You do not have authority to manage booking embeds for this workspace.",
    not_found: "This booking embed publication is no longer available.",
    conflict: "This embed changed elsewhere. Refresh before retrying.",
    invalid: "This embed action or origin is not valid in its current state.",
    unavailable:
      "The embed action could not be verified. No success was assumed; retry after refreshing.",
  };
  throw new Error(message[code]);
}

async function assertEmbedManager(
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
    _permission: "embeds.manage",
    _company_id: companyId,
  });
  if (permissionError) operationError(permissionError);
  if (!permitted) operationError({ code: "42501" });
}

function parseEnvelope(data: unknown) {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) operationError({ code: "P0001" });
  return BookingEmbedPublicationEnvelopeSchema.parse(row);
}

export const listGovernedBookingEmbeds = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => CompanyInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertEmbedManager(context, data.companyId);
    const { data: publications, error } = await context.supabase
      .from("booking_embed_publications")
      .select("id, company_id, booking_slug, status, operation_version, created_at, revoked_at")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });
    if (error) operationError(error);

    const ids = (publications ?? []).map((publication: { id: string }) => publication.id);
    const { data: origins, error: originsError } = ids.length
      ? await context.supabase
          .from("booking_embed_publication_origins")
          .select("publication_id, origin, retired_at")
          .in("publication_id", ids)
          .order("created_at", { ascending: true })
      : { data: [], error: null };
    if (originsError) operationError(originsError);

    return (publications ?? []).map((publication: Record<string, unknown>) => ({
      ...publication,
      origins: (origins ?? []).filter(
        (origin: { publication_id: string }) => origin.publication_id === publication.id,
      ),
    }));
  });

export const createGovernedBookingEmbedPublication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => CreateBookingEmbedPublicationInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertEmbedManager(context, data.companyId);
    const { data: result, error } = await context.supabase.rpc("create_booking_embed_publication", {
      _company_id: data.companyId,
      _booking_slug: data.bookingSlug,
      _origin: data.origin,
      _operation_id: data.operationId,
    });
    if (error) operationError(error);
    return parseEnvelope(result);
  });

export const changeGovernedBookingEmbedOrigin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => ChangeBookingEmbedOriginInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: publication, error: lookupError } = await context.supabase
      .from("booking_embed_publications")
      .select("company_id")
      .eq("id", data.publicationId)
      .single();
    if (lookupError) operationError(lookupError);
    await assertEmbedManager(context, publication.company_id);
    const { data: result, error } = await context.supabase.rpc("change_booking_embed_origin", {
      _publication_id: data.publicationId,
      _expected_version: data.expectedVersion,
      _operation_id: data.operationId,
      _command: data.command,
      _origin: data.origin,
    });
    if (error) operationError(error);
    return parseEnvelope(result);
  });

export const revokeGovernedBookingEmbedPublication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => RevokeBookingEmbedPublicationInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: publication, error: lookupError } = await context.supabase
      .from("booking_embed_publications")
      .select("company_id")
      .eq("id", data.publicationId)
      .single();
    if (lookupError) operationError(lookupError);
    await assertEmbedManager(context, publication.company_id);
    const { data: result, error } = await context.supabase.rpc("revoke_booking_embed_publication", {
      _publication_id: data.publicationId,
      _expected_version: data.expectedVersion,
      _operation_id: data.operationId,
      _reason: data.reason,
    });
    if (error) operationError(error);
    return parseEnvelope(result);
  });

/**
 * The frame loader calls this public resolver to obtain a CSP value. The resolver
 * returns `frame-ancestors 'none'` on every invalid, absent, or unavailable state.
 */
export const resolveGovernedBookingEmbedFramePolicy = createServerFn({ method: "GET" })
  .middleware([attachOptionalSupabaseContext])
  .inputValidator((input: unknown) => PublicPolicyInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    if (!data.publicationId) return { frameAncestors: "frame-ancestors 'none'", isActive: false };
    const { data: result, error } = await context.supabase.rpc(
      "resolve_booking_embed_frame_policy",
      {
        _booking_slug: data.bookingSlug,
        _publication_id: data.publicationId,
      },
    );
    if (error) return { frameAncestors: "frame-ancestors 'none'", isActive: false };
    const row = Array.isArray(result) ? result[0] : result;
    const frameAncestors = typeof row?.frame_ancestors === "string" ? row.frame_ancestors : null;
    if (!frameAncestors?.startsWith("frame-ancestors https://")) {
      return { frameAncestors: "frame-ancestors 'none'", isActive: false };
    }
    return { frameAncestors, isActive: true };
  });
