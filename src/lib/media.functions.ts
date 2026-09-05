import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireCapability, CapabilityDeniedError } from "@/lib/require-capability.server";
import { rateLimit, CONTENT_RATE_LIMITS } from "@/lib/rate-limit.server";
import { recordContentAudit, AuditUnavailableError } from "@/lib/audit.server";

// -----------------------------------------------------------------------------
// Media library (Phase 8). Files live in private 'media' bucket under
// {company_id}/{uuid}-{name}. Uploads happen client-side via the browser
// supabase client (storage RLS enforces company membership); these server fns
// own listing, registration, and deletion of the DB row + storage object.
//
// Public rendering uses the /api/public/m/$ proxy route which streams bytes
// via supabaseAdmin with long Cache-Control — works regardless of bucket
// privacy and stays edge-cacheable for the 10k-user path.
// -----------------------------------------------------------------------------

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertMember(context: any, companyId: string) {
  const { data: ok, error } = await context.supabase.rpc("is_company_member", {
    _company: companyId,
    _user: context.userId,
  });
  if (error) throw error;
  if (!ok) throw new Error("Forbidden");
}

// Phase B (TODO.md step 15): membership alone no longer authorizes media
// work — the content capability matrix decides. Callers may catch
// CapabilityDeniedError to render the role-aware denied state.
async function assertMediaCapability(
  // TanStack Start middleware provides this context at runtime.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  companyId: string,
  capability: "media.read" | "media.upload" | "media.delete",
) {
  await assertMember(context, companyId);
  await requireCapability({
    supabase: context.supabase,
    userId: context.userId,
    companyId,
    capability,
  }).catch((error) => {
    if (error instanceof CapabilityDeniedError) {
      throw new Error("Forbidden");
    }
    throw error;
  });
}

export const listMedia = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.read");
    const { data: rows, error } = await context.supabase
      .from("media_assets")
      .select("id, storage_path, mime_type, size_bytes, width, height, alt, created_at")
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) throw error;
    return rows ?? [];
  });

export const registerMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        storagePath: z.string().min(3).max(500),
        mimeType: z.string().max(120).optional(),
        sizeBytes: z.number().int().nonnegative().optional(),
        width: z.number().int().nonnegative().optional(),
        height: z.number().int().nonnegative().optional(),
        alt: z.string().max(200).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const uploadRl = await rateLimit({
      bucket: CONTENT_RATE_LIMITS["media.upload"].bucket,
      key: context.userId,
      tier: CONTENT_RATE_LIMITS["media.upload"].tier,
      limit: CONTENT_RATE_LIMITS["media.upload"].limit,
      windowSec: CONTENT_RATE_LIMITS["media.upload"].windowSec,
      tenantId: data.companyId,
    });
    if (!uploadRl.ok) {
      throw new Error("Too many uploads. Please wait a moment and try again.");
    }
    await assertMediaCapability(context, data.companyId, "media.upload");
    // Path MUST start with the company id — storage RLS enforces this too, but
    // we double-check so the proxy route's auth scoping stays sound.
    if (!data.storagePath.startsWith(`${data.companyId}/`)) {
      throw new Error("storagePath must live under the company folder");
    }
    const { data: row, error } = await context.supabase
      .from("media_assets")
      .insert({
        company_id: data.companyId,
        storage_path: data.storagePath,
        mime_type: data.mimeType ?? null,
        size_bytes: data.sizeBytes ?? null,
        width: data.width ?? null,
        height: data.height ?? null,
        alt: data.alt ?? null,
        created_by: context.userId,
      })
      .select("id, storage_path, mime_type, size_bytes, width, height, alt, created_at")
      .single();
    if (error) throw error;

    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: "content.media_register",
      targetType: "media_asset",
      targetId: row.id,
      companyId: data.companyId,
      after: { storage_path: row.storage_path, mime_type: row.mime_type },
    }).catch((err) => {
      if (err instanceof AuditUnavailableError) {
        throw new Response(err.message, { status: 503 });
      }
      throw err;
    });

    return row;
  });

export const deleteMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ assetId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: asset, error } = await context.supabase
      .from("media_assets")
      .select("id, company_id, storage_path")
      .eq("id", data.assetId)
      .single();
    if (error) throw error;
    await assertMediaCapability(context, asset.company_id, "media.delete");

    // Remove the storage object first so we don't leak bytes if the DB delete succeeds
    // but storage removal later fails. RLS already gates this remove.
    const { error: sErr } = await context.supabase.storage
      .from("media")
      .remove([asset.storage_path]);
    if (sErr && !sErr.message.toLowerCase().includes("not found")) throw sErr;

    const { error: dErr } = await context.supabase.from("media_assets").delete().eq("id", asset.id);
    if (dErr) throw dErr;

    // Phase B (TODO.md step 26): media deletion is a sensitive write — audited
    // fail-closed with the asset identity as `before`.
    await recordContentAudit({
      supabase: context.supabase,
      actorId: context.userId,
      action: "content.media_delete",
      targetType: "media_asset",
      targetId: asset.id,
      companyId: asset.company_id,
      before: { storage_path: asset.storage_path },
      after: null,
    }).catch((err) => {
      if (err instanceof AuditUnavailableError) {
        throw new Response(err.message, { status: 503 });
      }
      throw err;
    });

    return { ok: true };
  });
