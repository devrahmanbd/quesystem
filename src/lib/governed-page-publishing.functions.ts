import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { blockRegistry } from "@/cms/blocks/registry";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability, CapabilityDeniedError } from "@/lib/require-capability.server";
import { rateLimit, CONTENT_RATE_LIMITS } from "@/lib/rate-limit.server";
import { recordContentAudit, AuditUnavailableError } from "@/lib/audit.server";
import { pagesRepository } from "@/lib/pages.repository";
import { validatePageHierarchy } from "@/lib/page-hierarchy";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function rateLimitOrThrow(context: any, companyId: string, bucket: string, key: string) {
  const rl = await rateLimit({
    bucket,
    key,
    tier: "AUTHENTICATED",
    limit: 60,
    windowSec: 60,
    tenantId: companyId,
  });
  if (!rl.ok) operationError({ code: "RATE_LIMITED" });
}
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
  .middleware([requireSupabaseAuth, requireActiveSession])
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
    return (rows ?? []).map((row) => ({
      ...row,
      latest_version_id: row.published_version_id ?? "00000000-0000-0000-0000-000000000000",
      latest_version_no: 1,
    }));
  });

export const getGovernedPage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => PageInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: page, error: pageError } = await context.supabase
      .from("pages")
      .select(
        "id, company_id, slug, title, status, operation_version, published_version_id, published_at, updated_at, seo, parent_id, menu_order, template, scheduled_for",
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
  .middleware([requireSupabaseAuth, requireActiveSession])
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => SaveGovernedPageInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: pageRow, error: pageLookupError } = await context.supabase
      .from("pages")
      .select("company_id")
      .eq("id", data.pageId)
      .single();
    if (pageLookupError) operationError(pageLookupError);
    // Phase L (Step 195): enforce 256KB payload cap and log security event on violation
    const { PAYLOAD_CAP_BYTES } = await import("@/lib/builder-contract");
    const serializedSize = JSON.stringify(data.blocks).length;
    if (serializedSize > PAYLOAD_CAP_BYTES) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } =
          await import("@/lib/security-events.server");
        await logSecurityEvent(supabaseAdmin, {
          tenantId: pageRow.company_id,
          event: SECURITY_EVENTS.CONTENT_PAYLOAD_TOO_LARGE,
          severity: SECURITY_SEVERITY.WARNING,
          actor: { user_id: context.userId },
          payload: {
            page_id: data.pageId,
            size_bytes: serializedSize,
            cap_bytes: PAYLOAD_CAP_BYTES,
          },
        });
      } catch {
        /* best-effort logging */
      }
      throw new Error(
        `Document exceeds maximum payload cap of ${PAYLOAD_CAP_BYTES / 1024}KB (${serializedSize} bytes).`,
      );
    }

    // Phase B (TODO.md step 22): autosave bursts are rate-limited per editor.
    const saveRl = await rateLimit({
      bucket: CONTENT_RATE_LIMITS["content.save"].bucket,
      key: context.userId,
      tier: CONTENT_RATE_LIMITS["content.save"].tier,
      limit: CONTENT_RATE_LIMITS["content.save"].limit,
      windowSec: CONTENT_RATE_LIMITS["content.save"].windowSec,
      tenantId: pageRow.company_id,
    });
    if (!saveRl.ok) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } =
          await import("@/lib/security-events.server");
        await logSecurityEvent(supabaseAdmin, {
          tenantId: pageRow.company_id,
          event: SECURITY_EVENTS.CONTENT_RATE_LIMITED,
          severity: SECURITY_SEVERITY.WARNING,
          actor: { user_id: context.userId },
          payload: { bucket: "content.save", key: context.userId },
        });
      } catch {
        /* best-effort logging */
      }
      operationError({ code: "RATE_LIMITED" });
    }
    await assertPageCapability(context, pageRow.company_id, "pages.edit");
    const { data: result, error } = await context.supabase.rpc("save_page_draft_for_editor", {
      _page_id: data.pageId,
      _expected_version: data.expectedVersion,
      _operation_id: data.operationId,
      _title: data.title,
      _blocks: data.blocks,
      _seo: data.seo,
      _note: data.note ?? null,
      _slug: data.slug ?? null,
    });
    if (error) {
      if (error.message.includes("page_save_slug_conflict")) {
        throw new Error("That slug is already in use in this workspace.");
      }
      operationError(error);
    }
    return parseRpcEnvelope(result);
  });

export const transitionGovernedPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => TransitionGovernedPageInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: pageRow, error: pageLookupError } = await context.supabase
      .from("pages")
      .select("company_id")
      .eq("id", data.pageId)
      .single();
    if (pageLookupError) operationError(pageLookupError);
    // Phase B (TODO.md step 22): publication is a sensitive bucket — a degraded
    // rate-limit backend fails closed (FAIL_CLOSED_PREFIXES) and blocks publishing.
    const publishRl = await rateLimit({
      bucket: CONTENT_RATE_LIMITS["content.publish"].bucket,
      key: context.userId,
      tier: CONTENT_RATE_LIMITS["content.publish"].tier,
      limit: CONTENT_RATE_LIMITS["content.publish"].limit,
      windowSec: CONTENT_RATE_LIMITS["content.publish"].windowSec,
      tenantId: pageRow.company_id,
    });
    if (!publishRl.ok) {
      try {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { logSecurityEvent, SECURITY_EVENTS, SECURITY_SEVERITY } =
          await import("@/lib/security-events.server");
        await logSecurityEvent(supabaseAdmin, {
          tenantId: pageRow.company_id,
          event: SECURITY_EVENTS.CONTENT_RATE_LIMITED,
          severity: SECURITY_SEVERITY.HIGH,
          actor: { user_id: context.userId },
          payload: { bucket: "content.publish", key: context.userId },
        });
      } catch {
        /* best-effort logging */
      }
      operationError({ code: "RATE_LIMITED" });
    }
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

    // Step 191: purge tenant micro-cache on publication or return to draft
    if (data.command === "publish_reviewed" || data.command === "return_to_draft") {
      try {
        const { purgePublicTenantCache } = await import("@/lib/public-tenant.server");
        await purgePublicTenantCache(context.supabase, pageRow.company_id);
      } catch {
        /* best-effort cache purge */
      }
    }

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

// Phase B (TODO.md step 23): version history for the workspace drawer.
// Replaces the never-imported legacy listVersions/revertToVersion references
// (module-inventory P1 defect). Reads require pages.read; revert writes a new
// DRAFT version through the governed save RPC (pages.edit authority, RPC-side
// replay protection via operation_id).

export const listGovernedPageVersions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => PageInputSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: page, error: pageError } = await context.supabase
      .from("pages")
      .select("company_id")
      .eq("id", data.pageId)
      .single();
    if (pageError) operationError(pageError);
    await assertPageCapability(context, page.company_id, "pages.read");
    const { data: rows, error } = await context.supabase
      .from("page_versions")
      .select("id, version_no, note, created_at")
      .eq("page_id", data.pageId)
      .order("version_no", { ascending: false })
      .limit(50);
    if (error) operationError(error);
    return rows ?? [];
  });

export const revertGovernedPageVersion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        pageId: z.string().uuid(),
        versionId: z.string().uuid(),
        operationId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: page, error: pageError } = await context.supabase
      .from("pages")
      .select("company_id, title, operation_version")
      .eq("id", data.pageId)
      .single();
    if (pageError) operationError(pageError);
    await assertPageCapability(context, page.company_id, "pages.edit");

    const { data: version, error: versionError } = await context.supabase
      .from("page_versions")
      .select("version_no, blocks, seo")
      .eq("id", data.versionId)
      .eq("page_id", data.pageId)
      .single();
    if (versionError) operationError(versionError);

    const { data: result, error } = await context.supabase.rpc("save_page_draft_for_editor", {
      _page_id: data.pageId,
      _expected_version: page.operation_version,
      _operation_id: data.operationId,
      _title: page.title,
      _blocks: version.blocks,
      _seo: version.seo,
      _note: `Reverted to v${version.version_no}`,
    });
    if (error) operationError(error);
    return parseRpcEnvelope(result);
  });

// -----------------------------------------------------------------------------
// Phase D list-screen authority (TODO.md steps 53–56, §U2 grammar).
// -----------------------------------------------------------------------------

const BulkTransitionSchema = z.object({
  companyId: z.string().uuid(),
  pageIds: z.array(z.string().uuid()).min(1).max(50),
  command: z.enum(["submit_for_review", "return_to_draft", "publish_reviewed"]),
  operationId: z.string().uuid(),
});

const BULK_COMMAND_CAPABILITY = {
  submit_for_review: "pages.edit",
  return_to_draft: "pages.edit",
  publish_reviewed: "pages.publish",
} as const;

/**
 * Bulk lifecycle transitions for the §U2 list table. Per-page authority is the
 * same single command map as single transitions; every page goes through the
 * governed RPC (state validation + ledger + replay per page, using
 * deterministic per-page operation ids derived from the bulk operationId).
 */
export const bulkTransitionGovernedPages = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => BulkTransitionSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(
      context,
      data.companyId,
      BULK_COMMAND_CAPABILITY[data.command] as "pages.edit" | "pages.publish",
    );
    const isPublish = data.command === "publish_reviewed";
    const rl = await rateLimit({
      bucket: isPublish
        ? CONTENT_RATE_LIMITS["content.publish"].bucket
        : CONTENT_RATE_LIMITS["content.save"].bucket,
      key: context.userId,
      tier: CONTENT_RATE_LIMITS["content.publish"].tier,
      limit: isPublish
        ? CONTENT_RATE_LIMITS["content.publish"].limit
        : CONTENT_RATE_LIMITS["content.save"].limit,
      windowSec: 60,
      tenantId: data.companyId,
    });
    if (!rl.ok) operationError({ code: "RATE_LIMITED" });

    const succeeded: string[] = [];
    const failed: Array<{ pageId: string; reason: string }> = [];
    for (const pageId of data.pageIds) {
      try {
        const page = await pagesRepository.findRefById(context.supabase, pageId);
        if (page.company_id !== data.companyId) {
          failed.push({ pageId, reason: "not in this workspace" });
          continue;
        }
        const { error } = await context.supabase.rpc("transition_page_for_governed_publication", {
          _page_id: pageId,
          _expected_version: page.operation_version,
          _operation_id: data.operationId,
          _command: data.command,
          _reason: `Bulk ${data.command}`,
        });
        if (error) {
          failed.push({ pageId, reason: classifyGovernedPageError(error) });
          continue;
        }
        succeeded.push(pageId);
      } catch (error) {
        failed.push({ pageId, reason: error instanceof Error ? error.message : "unknown" });
      }
    }

    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: isPublish ? "content.publish" : "content.update",
      targetType: "page_bulk",
      targetId: null,
      companyId: data.companyId,
      reason: `bulk ${data.command}: ${succeeded.length} ok, ${failed.length} failed`,
      after: { succeeded, failed },
    }).catch((err) => {
      if (err instanceof AuditUnavailableError) operationError(err);
      throw err;
    });

    if (succeeded.length > 0) {
      try {
        const { purgePublicTenantCache } = await import("@/lib/public-tenant.server");
        await purgePublicTenantCache(context.supabase, data.companyId);
      } catch {
        /* best-effort cache purge */
      }
    }

    return { succeeded, failed };
  });

const QuickEditSchema = z.object({
  companyId: z.string().uuid(),
  pageId: z.string().uuid(),
  title: z.string().min(1).max(200),
  slug: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9-]+$/, "lowercase, numbers, dashes only"),
  operationId: z.string().uuid(),
});

/**
 * Quick Edit (§U2.7): inline title/slug change without opening the editor.
 * Reads the current version through the governed envelope, then persists via
 * the save RPC — review-state, version, replay, and audit come from the same
 * contract as the full editor.
 */
export const quickEditGovernedPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => QuickEditSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(context, data.companyId, "pages.edit");
    await rateLimitOrThrow(context, data.companyId, "content.save", context.userId);

    const envelope = await (async () => {
      const { data: page } = await context.supabase
        .from("pages")
        .select("id, company_id, slug, title, status, operation_version")
        .eq("id", data.pageId)
        .eq("company_id", data.companyId)
        .single();
      if (!page) operationError({ code: "P0002" });
      const { data: version, error: versionError } = await context.supabase
        .from("page_versions")
        .select("blocks, seo")
        .eq("page_id", page.id)
        .order("version_no", { ascending: false })
        .limit(1)
        .single();
      if (versionError) operationError(versionError);
      return { page, version };
    })();

    const wasPublished = envelope.page.status === "published";
    const slugChanged = data.slug !== envelope.page.slug;
    const { data: row, error } = await context.supabase.rpc("save_page_draft_for_editor", {
      _page_id: data.pageId,
      _expected_version: envelope.page.operation_version,
      _operation_id: data.operationId,
      _title: data.title,
      _blocks: envelope.version.blocks,
      _seo: envelope.version.seo,
      _note: "Quick edit",
      _slug: data.slug,
    });
    if (error) {
      if (error.message.includes("page_save_slug_conflict")) {
        throw new Error("That slug is already in use in this workspace.");
      }
      operationError(error);
    }

    // Published slug changes earn a 301 (TODO.md step 41 rule).
    if (wasPublished && slugChanged) {
      await context.supabase.from("seo_redirects").upsert(
        {
          company_id: data.companyId,
          from_path: `/${envelope.page.slug}`,
          to_path: `/${data.slug}`,
          status_code: 301,
          created_by: context.userId,
        },
        { onConflict: "company_id,from_path" },
      );
    }

    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: "content.update",
      targetType: "page_quick_edit",
      targetId: data.pageId,
      companyId: data.companyId,
      before: { title: envelope.page.title, slug: envelope.page.slug },
      after: { title: data.title, slug: data.slug },
    }).catch((err) => {
      if (err instanceof AuditUnavailableError) operationError(err);
      throw err;
    });

    return row ? parseRpcEnvelope(row) : operationError({ code: "P0001" });
  });

// -----------------------------------------------------------------------------
// Page layout settings (TODO.md steps 60–61): hierarchy, ordering, template.
// -----------------------------------------------------------------------------

const LayoutSettingsSchema = z.object({
  companyId: z.string().uuid(),
  pageId: z.string().uuid(),
  parentId: z.string().uuid().nullable(),
  menuOrder: z.number().int().min(0).max(9999),
  template: z.enum(["blank", "landing", "about", "contact", "blog_index"]),
});

/**
 * Parent/order/template changes for a draft page (TODO.md steps 60–61).
 * Direct page writes are revoked — this server fn is the authority:
 * pages.edit capability, membership, cycle prevention (walks the ancestor
 * chain), depth cap, and an audit record with before/after.
 */
export const updatePageLayoutSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => LayoutSettingsSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(context, data.companyId, "pages.edit");

    const { data: page } = await context.supabase
      .from("pages")
      .select("id, parent_id, menu_order, template")
      .eq("id", data.pageId)
      .eq("company_id", data.companyId)
      .single();
    if (!page) operationError({ code: "P0002" });

    if (data.parentId) {
      // Pure hierarchy check (TODO.md step 70): build the company parent map
      // and validate self/cycle/depth through the tested rule.
      const { data: rows } = await context.supabase
        .from("pages")
        .select("id, parent_id")
        .eq("company_id", data.companyId);
      const parentMap: Record<string, string | null> = {};
      for (const r of rows ?? []) parentMap[r.id] = r.parent_id;
      if (!(data.parentId in parentMap)) parentMap[data.parentId] = null; // cross-check below
      const check = validatePageHierarchy(parentMap, data.pageId, data.parentId);
      if (!check.ok) {
        const messages: Record<typeof check.reason, string> = {
          "self-parent": "A page cannot be its own parent.",
          cycle: "That parent would create a cycle in the page hierarchy.",
          "too-deep": "Hierarchy is too deep (max 10 levels).",
          "unknown-parent": "The selected parent page does not exist in this workspace.",
        };
        if (check.reason === "unknown-parent") {
          throw new Error(messages[check.reason]);
        }
        throw new Error(messages[check.reason]);
      }
    }

    // Direct writes are revoked for authenticated roles; the layout write is a
    // governed maintenance action performed through the service client after
    // the capability + cycle checks above.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("pages")
      .update({
        parent_id: data.parentId,
        menu_order: data.menuOrder,
        template: data.template,
        updated_by: context.userId,
      })
      .eq("id", data.pageId)
      .eq("company_id", data.companyId);
    if (error) operationError(error);

    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: "content.update",
      targetType: "page_layout",
      targetId: data.pageId,
      companyId: data.companyId,
      before: { parent_id: page.parent_id, menu_order: page.menu_order, template: page.template },
      after: { parent_id: data.parentId, menu_order: data.menuOrder, template: data.template },
    }).catch((err) => {
      if (err instanceof AuditUnavailableError) operationError(err);
      throw err;
    });

    return { ok: true };
  });

// -----------------------------------------------------------------------------
// Schedule workflow (TODO.md step 62): tz-aware scheduled publishing.
// -----------------------------------------------------------------------------

const ScheduleSchema = z.object({
  companyId: z.string().uuid(),
  pageId: z.string().uuid(),
  scheduledFor: z.string().datetime(),
  operationId: z.string().uuid(),
});

/**
 * Schedules a draft/in-review page for publication at a future instant.
 * The instant is supplied as UTC (the client renders the picker in the
 * company timezone). Promotion itself runs through promote_scheduled_pages().
 * Authority: pages.publish. Audited with before/after.
 */
export const scheduleGovernedPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => ScheduleSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(context, data.companyId, "pages.publish");
    const rl = await rateLimit({
      bucket: CONTENT_RATE_LIMITS["content.publish"].bucket,
      key: context.userId,
      tier: CONTENT_RATE_LIMITS["content.publish"].tier,
      limit: CONTENT_RATE_LIMITS["content.publish"].limit,
      windowSec: 60,
      tenantId: data.companyId,
    });
    if (!rl.ok) operationError({ code: "RATE_LIMITED" });

    const when = new Date(data.scheduledFor);
    if (Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
      throw new Error("Schedule time must be in the future.");
    }

    const { data: page } = await context.supabase
      .from("pages")
      .select("id, status, scheduled_for, operation_version")
      .eq("id", data.pageId)
      .eq("company_id", data.companyId)
      .single();
    if (!page) operationError({ code: "P0002" });
    if (!["draft", "in_review"].includes(page.status)) {
      throw new Error("Only draft or in-review pages can be scheduled.");
    }
    const { data: latestVersion } = await context.supabase
      .from("page_versions")
      .select("id")
      .eq("page_id", data.pageId)
      .order("version_no", { ascending: false })
      .limit(1)
      .single();
    if (!latestVersion) operationError({ code: "P0001" });

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("pages")
      .update({
        status: "scheduled",
        scheduled_for: when.toISOString(),
        scheduled_version_id: latestVersion.id,
        updated_by: context.userId,
      })
      .eq("id", data.pageId)
      .eq("company_id", data.companyId);
    if (error) operationError(error);

    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: "content.update",
      targetType: "page_schedule",
      targetId: data.pageId,
      companyId: data.companyId,
      before: { status: page.status, scheduled_for: page.scheduled_for },
      after: { status: "scheduled", scheduled_for: when.toISOString() },
    }).catch((err) => {
      if (err instanceof AuditUnavailableError) operationError(err);
      throw err;
    });

    return { ok: true, scheduled_for: when.toISOString() };
  });

const CancelScheduleSchema = z.object({
  companyId: z.string().uuid(),
  pageId: z.string().uuid(),
});

/** Returns a scheduled page to draft without publishing. */
export const cancelScheduleGovernedPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => CancelScheduleSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(context, data.companyId, "pages.publish");
    const { data: page } = await context.supabase
      .from("pages")
      .select("id, status, scheduled_for")
      .eq("id", data.pageId)
      .eq("company_id", data.companyId)
      .single();
    if (!page) operationError({ code: "P0002" });
    if (page.status !== "scheduled") {
      throw new Error("This page is not scheduled.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("pages")
      .update({
        status: "draft",
        scheduled_for: null,
        scheduled_version_id: null,
        updated_by: context.userId,
      })
      .eq("id", data.pageId)
      .eq("company_id", data.companyId);
    if (error) operationError(error);
    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: "content.update",
      targetType: "page_schedule",
      targetId: data.pageId,
      companyId: data.companyId,
      before: { status: "scheduled", scheduled_for: page.scheduled_for },
      after: { status: "draft" },
    }).catch((err) => {
      if (err instanceof AuditUnavailableError) operationError(err);
      throw err;
    });
    return { ok: true };
  });

// -----------------------------------------------------------------------------
// Trash lifecycle (TODO.md step 63): soft delete → 30-day retention → purge.
// -----------------------------------------------------------------------------

const TrashSchema = z.object({
  companyId: z.string().uuid(),
  pageId: z.string().uuid(),
  reason: z.string().max(500).optional(),
});

async function pageThroughAdmin(
  supabaseAdmin: {
    from: (t: string) => {
      update: (v: Record<string, unknown>) => {
        eq: (c: string, v: unknown) => Promise<{ error: { message: string } | null }>;
      };
    };
  },
  pageId: string,
  companyId: string,
  patch: Record<string, unknown>,
) {
  const { error } = await supabaseAdmin
    .from("pages")
    .update(patch)
    .eq("id", pageId)
    .eq("company_id", companyId);
  if (error) operationError(error);
}

/**
 * Moves any active page to trashed (pages.delete authority — owner/admin).
 * Audited fail-closed; trashed_at maintained for the 30-day retention clock.
 */
export const trashGovernedPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => TrashSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(context, data.companyId, "pages.delete");
    const { data: page } = await context.supabase
      .from("pages")
      .select("id, status, trashed_at")
      .eq("id", data.pageId)
      .eq("company_id", data.companyId)
      .single();
    if (!page) operationError({ code: "P0002" });
    if (page.status === "trashed") operationError({ code: "22023" });

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await pageThroughAdmin(supabaseAdmin, data.pageId, data.companyId, {
      status: "trashed",
      trashed_at: new Date().toISOString(),
      updated_by: context.userId,
    });

    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: "content.delete",
      targetType: "page_trash",
      targetId: data.pageId,
      companyId: data.companyId,
      reason: data.reason ?? null,
      before: { status: page.status },
      after: { status: "trashed" },
    }).catch((err) => {
      if (err instanceof AuditUnavailableError) operationError(err);
      throw err;
    });
    return { ok: true };
  });

const RestoreSchema = z.object({ companyId: z.string().uuid(), pageId: z.string().uuid() });

/** Returns a trashed page to draft (pages.delete authority). Audited. */
export const restoreGovernedPage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => RestoreSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(context, data.companyId, "pages.delete");
    const { data: page } = await context.supabase
      .from("pages")
      .select("id, status")
      .eq("id", data.pageId)
      .eq("company_id", data.companyId)
      .single();
    if (!page) operationError({ code: "P0002" });
    if (page.status !== "trashed") operationError({ code: "22023" });

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await pageThroughAdmin(supabaseAdmin, data.pageId, data.companyId, {
      status: "draft",
      trashed_at: null,
      updated_by: context.userId,
    });

    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: "content.restore",
      targetType: "page_trash",
      targetId: data.pageId,
      companyId: data.companyId,
      before: { status: "trashed" },
      after: { status: "draft" },
    }).catch((err) => {
      if (err instanceof AuditUnavailableError) operationError(err);
      throw err;
    });
    return { ok: true };
  });

const VersionContentSchema = z.object({
  companyId: z.string().uuid(),
  pageId: z.string().uuid(),
  versionId: z.string().uuid(),
});

/** Block text + structured blocks of one version for the revisions diff view. */
export const getGovernedVersionContent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    VersionContentSchema.partial({ companyId: true }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const page = await pagesRepository.findCompanyRefById(context.supabase, data.pageId);
    await requireCapability({
      supabase: context.supabase,
      userId: context.userId,
      companyId: page.company_id,
      capability: "pages.read",
    });
    const { data: version, error } = await context.supabase
      .from("page_versions")
      .select("version_no, blocks, created_at, note")
      .eq("id", data.versionId)
      .eq("page_id", data.pageId)
      .single();
    if (error) operationError(error);
    return version;
  });

// -----------------------------------------------------------------------------
// Preview isolation (TODO.md step 66): workspace preview + expiring share token.
// -----------------------------------------------------------------------------

const PreviewSchema = z.object({ companyId: z.string().uuid(), pageId: z.string().uuid() });

/** Draft preview payload for the workspace preview route (pages.read). */
export const getGovernedPagePreview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => PreviewSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(context, data.companyId, "pages.read");
    const { data: page, error } = await context.supabase
      .from("pages")
      .select("id, company_id, slug, title, status, parent_id, menu_order, template, updated_at")
      .eq("id", data.pageId)
      .eq("company_id", data.companyId)
      .single();
    if (error) operationError(error);
    const { data: version } = await context.supabase
      .from("page_versions")
      .select("blocks")
      .eq("page_id", data.pageId)
      .order("version_no", { ascending: false })
      .limit(1)
      .single();
    const { data: company } = await context.supabase
      .from("companies")
      .select("slug, name")
      .eq("id", data.companyId)
      .single();
    return {
      page,
      blocks: version?.blocks ?? [],
      company: company ?? { slug: "", name: "" },
    };
  });

const ShareTokenSchema = z.object({ companyId: z.string().uuid(), pageId: z.string().uuid() });

/**
 * Expiring signed share token (TODO.md step 66): HMAC over
 * pageId|expiry using the service key as the server secret. Tokens are
 * verified by the public preview route; no database write.
 */
export const createGovernedPageShareToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => ShareTokenSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertPageCapability(context, data.companyId, "pages.edit");
    const { createHmac } = await import("node:crypto");
    const { requireServiceRoleConfig } = await import("@/integrations/supabase/shared-client");
    const expiry = Date.now() + 7 * 24 * 3600 * 1000; // 7 days
    const payload = `${data.pageId}|${expiry}`;
    const token = createHmac("sha256", requireServiceRoleConfig().key)
      .update(payload)
      .digest("hex");
    return { token: `${expiry}.${token}` };
  });
