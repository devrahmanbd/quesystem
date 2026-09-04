import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { blockRegistry } from "@/cms/blocks/registry";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCapability, CapabilityDeniedError } from "@/lib/require-capability.server";
import {
  CreateGovernedPageInputSchema,
  GovernedPageEnvelopeSchema,
  PageExpectedVersionSchema,
  SaveGovernedPageInputSchema,
  TransitionGovernedPageInputSchema,
  classifyGovernedPageError,
} from "@/lib/governed-page-publishing";

/**
 * Phase 5 server boundary. UI capability discovery is non-authoritative; every
 * mutation below reaches a security-definer RPC that repeats tenant/capability,
 * version, state, replay, audit, and typed-content checks atomically.
 */

const CompanyInputSchema = z.object({ companyId: z.string().uuid() });
const PageInputSchema = z.object({ pageId: z.string().uuid() });

function operationError(error: unknown): never {
  const code = classifyGovernedPageError(error);
  const message: Record<typeof code, string> = {
    unauthenticated: "Your session has ended. Sign in again and retry.",
    forbidden: "You do not have authority for this page action.",
    not_found: "This page is no longer available in your workspace.",
    conflict: "This page changed elsewhere. Refresh it before retrying.",
    invalid: "This page action is not valid in its current state.",
    unavailable:
      "The page action could not be verified. No success was assumed; retry after refreshing.",
  };
  throw new Error(message[code]);
}

async function assertGovernedCompanyAccess(
  // TanStack Start middleware provides this context at runtime.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  companyId: string,
) {
  const { data: isSuperAdmin, error: superAdminError } = await context.supabase.rpc("has_role", {
    _user: context.userId,
    _role: "super_admin",
  });
  if (superAdminError) operationError(superAdminError);
  if (isSuperAdmin) return;

  const { data: member, error: membershipError } = await context.supabase.rpc("is_company_member", {
    _company: companyId,
    _user: context.userId,
  });
  if (membershipError) operationError(membershipError);
  if (!member) operationError({ code: "42501" });
}

// Phase B (TODO.md step 15): membership alone no longer authorizes governed
// page work — the content capability matrix decides. Denials map onto the
// existing typed "forbidden" operation error so UI behavior is unchanged.
async function assertPageCapability(
  // TanStack Start middleware provides this context at runtime.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  companyId: string,
  capability: "pages.read" | "pages.create" | "pages.edit" | "pages.publish",
) {
  await assertGovernedCompanyAccess(context, companyId);
  await requireCapability({
    supabase: context.supabase,
    userId: context.userId,
    companyId,
    capability,
  }).catch((error) => {
    if (error instanceof CapabilityDeniedError) operationError({ code: "42501" });
    throw error;
  });
}

function parseRpcEnvelope(data: unknown) {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) operationError({ code: "P0001" });
  return GovernedPageEnvelopeSchema.parse(row);
}

export const listGovernedPages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CompanyInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(context, data.companyId, "pages.read");
    const { data: rows, error } = await context.supabase
      .from("pages")
      .select(
        "id, slug, title, status, operation_version, published_version_id, published_at, updated_at",
      )
      .eq("company_id", data.companyId)
      .order("updated_at", { ascending: false });
    if (error) operationError(error);
    return (rows ?? []).map((row: Record<string, unknown>) => ({
      ...row,
      latest_version_id: row.published_version_id ?? "00000000-0000-0000-0000-000000000000",
      latest_version_no: 1,
    }));
  });

export const getGovernedPage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => PageInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: page, error: pageError } = await context.supabase
      .from("pages")
      .select(
        "id, company_id, slug, title, status, operation_version, published_version_id, published_at, updated_at, seo",
      )
      .eq("id", data.pageId)
      .single();
    if (pageError) operationError(pageError);
    await assertPageCapability(context, page.company_id, "pages.read");
    const { data: latestVersion, error: versionError } = await context.supabase
      .from("page_versions")
      .select("id, version_no, blocks, seo, note, created_at")
      .eq("page_id", page.id)
      .order("version_no", { ascending: false })
      .limit(1)
      .single();
    if (versionError) operationError(versionError);
    return { page, latestVersion };
  });

export const createGovernedPageDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => CreateGovernedPageInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(context, data.companyId, "pages.create");
    const { data: result, error } = await context.supabase.rpc("create_page_draft_for_editor", {
      _company_id: data.companyId,
      _slug: data.slug,
      _title: data.title,
      _blocks: data.blocks,
      _seo: data.seo,
      _operation_id: data.operationId,
    });
    if (error) operationError(error);
    return parseRpcEnvelope(result);
  });

export const saveGovernedPageDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => SaveGovernedPageInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: pageRow, error: pageLookupError } = await context.supabase
      .from("pages")
      .select("company_id")
      .eq("id", data.pageId)
      .single();
    if (pageLookupError) operationError(pageLookupError);
    await assertPageCapability(context, pageRow.company_id, "pages.edit");
    const { data: result, error } = await context.supabase.rpc("save_page_draft_for_editor", {
      _page_id: data.pageId,
      _expected_version: data.expectedVersion,
      _operation_id: data.operationId,
      _title: data.title,
      _blocks: data.blocks,
      _seo: data.seo,
      _note: data.note ?? null,
    });
    if (error) operationError(error);
    return parseRpcEnvelope(result);
  });

export const transitionGovernedPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => TransitionGovernedPageInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: pageRow, error: pageLookupError } = await context.supabase
      .from("pages")
      .select("company_id")
      .eq("id", data.pageId)
      .single();
    if (pageLookupError) operationError(pageLookupError);
    await assertPageCapability(context, pageRow.company_id, "pages.publish");
    const { data: result, error } = await context.supabase.rpc(
      "transition_page_for_governed_publication",
      {
        _page_id: data.pageId,
        _expected_version: data.expectedVersion,
        _operation_id: data.operationId,
        _command: data.command,
        _reason: data.reason ?? null,
      },
    );
    if (error) operationError(error);
    return parseRpcEnvelope(result);
  });

export function initialGovernedPageBlocks(title: string) {
  return [
    {
      id: crypto.randomUUID(),
      type: "hero" as const,
      props: { ...blockRegistry.hero.default, title },
    },
    {
      id: crypto.randomUUID(),
      type: "servicesList" as const,
      props: blockRegistry.servicesList.default,
    },
    { id: crypto.randomUUID(), type: "cta" as const, props: blockRegistry.cta.default },
  ];
}

export const GovernedPageRefreshInputSchema = z.object({
  pageId: z.string().uuid(),
  expectedVersion: PageExpectedVersionSchema,
});
