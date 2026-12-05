import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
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
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        folderId: z.string().uuid().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.read");
    let query = context.supabase
      .from("media_assets")
      .select(
        "id, storage_path, mime_type, size_bytes, width, height, alt, caption, folder_id, focal_point, created_by, created_at",
      )
      .eq("company_id", data.companyId)
      .order("created_at", { ascending: false });

    if (data.folderId !== undefined) {
      if (data.folderId === null) {
        query = query.is("folder_id", null);
      } else {
        query = query.eq("folder_id", data.folderId);
      }
    }

    const { data: rows, error } = await query.limit(300);
    if (error) throw error;

    const mediaList = rows ?? [];
    if (mediaList.length === 0) return [];

    // Fetch author names
    const creatorIds = Array.from(
      new Set(mediaList.map((m) => m.created_by).filter((id): id is string => Boolean(id))),
    );
    const authorMap = new Map<string, string>();
    if (creatorIds.length > 0) {
      const { data: profs } = await context.supabase
        .from("profiles")
        .select("id, display_name")
        .in("id", creatorIds);
      (profs ?? []).forEach((p) => {
        if (p.id && p.display_name) authorMap.set(p.id, p.display_name);
      });
    }

    // Fetch attached posts
    const { data: attachedPosts } = await context.supabase
      .from("posts")
      .select("id, title, slug, featured_media_id")
      .eq("company_id", data.companyId)
      .not("featured_media_id", "is", null);

    const attachedMap = new Map<
      string,
      { type: "post"; id: string; title: string; slug: string }
    >();
    (attachedPosts ?? []).forEach((p) => {
      if (p.featured_media_id) {
        attachedMap.set(p.featured_media_id, {
          type: "post",
          id: p.id,
          title: p.title || "Untitled Post",
          slug: p.slug,
        });
      }
    });

    return mediaList.map((item) => ({
      ...item,
      author_name: item.created_by ? authorMap.get(item.created_by) || "Admin" : "Admin",
      attached_to: attachedMap.get(item.id) ?? null,
    }));
  });

export const registerMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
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
  .middleware([requireSupabaseAuth, requireActiveSession])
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

export const updateMediaMetadata = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        assetId: z.string().uuid(),
        alt: z.string().max(300).optional(),
        caption: z.string().max(1000).optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.upload");
    const { data: updated, error } = await context.supabase
      .from("media_assets")
      .update({
        alt: data.alt ?? null,
        caption: data.caption ?? null,
        updated_by: context.userId,
      })
      .eq("id", data.assetId)
      .eq("company_id", data.companyId)
      .select("id, storage_path, alt, caption, updated_at")
      .single();
    if (error) throw error;
    return updated;
  });

export const attachMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        assetId: z.string().uuid(),
        targetType: z.literal("post"),
        targetId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.upload");

    if (data.targetType === "post") {
      const { data: post, error } = await context.supabase
        .from("posts")
        .update({ featured_media_id: data.assetId })
        .eq("id", data.targetId)
        .eq("company_id", data.companyId)
        .select("id, title, slug")
        .single();
      if (error) throw error;

      await recordContentAudit({
        supabase: context.supabase,
        actorId: context.userId,
        action: "content.media_register",
        targetType: "post",
        targetId: post.id,
        companyId: data.companyId,
        after: { attached_media_id: data.assetId },
      }).catch(() => null);

      return { ok: true, post };
    }

    return { ok: true };
  });

export const detachMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        assetId: z.string().uuid(),
        targetType: z.literal("post"),
        targetId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.upload");

    if (data.targetType === "post") {
      const { error } = await context.supabase
        .from("posts")
        .update({ featured_media_id: null })
        .eq("id", data.targetId)
        .eq("featured_media_id", data.assetId)
        .eq("company_id", data.companyId);
      if (error) throw error;
    }

    return { ok: true };
  });

export const listAttachablePosts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.read");
    const { data: posts, error } = await context.supabase
      .from("posts")
      .select("id, title, slug, status, featured_media_id, updated_at")
      .eq("company_id", data.companyId)
      .order("updated_at", { ascending: false })
      .limit(50);
    if (error) throw error;
    return posts ?? [];
  });

export const checkMediaReferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        assetIds: z.array(z.string().uuid()),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.read");
    if (data.assetIds.length === 0) return { inUse: [] };

    // 1. Fetch paths of the target assets
    const { data: assets } = await context.supabase
      .from("media_assets")
      .select("id, storage_path")
      .in("id", data.assetIds)
      .eq("company_id", data.companyId);

    const assetMap = new Map((assets ?? []).map((a) => [a.id, a.storage_path]));

    // 2. Check posts featured media
    const { data: featuredPosts } = await context.supabase
      .from("posts")
      .select("id, title, slug, featured_media_id")
      .eq("company_id", data.companyId)
      .in("featured_media_id", data.assetIds);

    const inUseItems: Array<{
      assetId: string;
      storagePath: string;
      referenceType: "post_featured" | "content_reference";
      title: string;
    }> = [];

    (featuredPosts ?? []).forEach((p) => {
      // A post with no featured media is not in use for any asset.
      if (!p.featured_media_id) return;
      inUseItems.push({
        assetId: p.featured_media_id,
        storagePath: assetMap.get(p.featured_media_id) || "unknown",
        referenceType: "post_featured",
        title: `Post: ${p.title || p.slug}`,
      });
    });

    return { inUse: inUseItems };
  });

export const bulkDeleteMediaAssets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        assetIds: z.array(z.string().uuid()).min(1),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.delete");

    const { data: assets, error } = await context.supabase
      .from("media_assets")
      .select("id, company_id, storage_path")
      .in("id", data.assetIds)
      .eq("company_id", data.companyId);
    if (error) throw error;
    if (!assets || assets.length === 0) return { deletedCount: 0 };

    const storagePaths = assets.map((a) => a.storage_path);

    // Remove from storage bucket
    await context.supabase.storage.from("media").remove(storagePaths);

    // Remove DB rows
    const { error: dErr } = await context.supabase
      .from("media_assets")
      .delete()
      .in("id", data.assetIds)
      .eq("company_id", data.companyId);
    if (dErr) throw dErr;

    // Audit each deletion
    for (const a of assets) {
      await recordContentAudit({
        supabase: context.supabase,
        actorId: context.userId,
        action: "content.media_delete",
        targetType: "media_asset",
        targetId: a.id,
        companyId: data.companyId,
        before: { storage_path: a.storage_path },
        after: null,
      }).catch(() => null);
    }

    return { deletedCount: assets.length };
  });

// -----------------------------------------------------------------------------
// Step 167: Folders & Collections
// -----------------------------------------------------------------------------

export const listMediaFolders = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) => z.object({ companyId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.read");

    const { data: folders, error } = await context.supabase
      .from("media_folders")
      .select("id, name, parent_id, created_at")
      .eq("company_id", data.companyId)
      .order("name", { ascending: true });
    if (error) throw error;

    // Fetch counts per folder
    const { data: counts } = await context.supabase
      .from("media_assets")
      .select("folder_id")
      .eq("company_id", data.companyId);

    const countMap = new Map<string, number>();
    let unorganizedCount = 0;
    (counts ?? []).forEach((c) => {
      if (c.folder_id) {
        countMap.set(c.folder_id, (countMap.get(c.folder_id) || 0) + 1);
      } else {
        unorganizedCount++;
      }
    });

    return {
      folders: (folders ?? []).map((f) => ({
        ...f,
        itemCount: countMap.get(f.id) || 0,
      })),
      unorganizedCount,
      totalCount: (counts ?? []).length,
    };
  });

export const createMediaFolder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        name: z.string().min(1).max(100),
        parentId: z.string().uuid().nullable().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.upload");

    const { data: folder, error } = await context.supabase
      .from("media_folders")
      .insert({
        company_id: data.companyId,
        name: data.name.trim(),
        parent_id: data.parentId ?? null,
        created_by: context.userId,
      })
      .select("id, name, parent_id, created_at")
      .single();
    if (error) throw error;

    return folder;
  });

export const renameMediaFolder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        folderId: z.string().uuid(),
        name: z.string().min(1).max(100),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.upload");

    const { data: folder, error } = await context.supabase
      .from("media_folders")
      .update({ name: data.name.trim() })
      .eq("id", data.folderId)
      .eq("company_id", data.companyId)
      .select("id, name, parent_id")
      .single();
    if (error) throw error;

    return folder;
  });

export const deleteMediaFolder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        folderId: z.string().uuid(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.upload");

    // Unassign media assets from this folder
    await context.supabase
      .from("media_assets")
      .update({ folder_id: null })
      .eq("folder_id", data.folderId)
      .eq("company_id", data.companyId);

    const { error } = await context.supabase
      .from("media_folders")
      .delete()
      .eq("id", data.folderId)
      .eq("company_id", data.companyId);
    if (error) throw error;

    return { ok: true };
  });

export const moveMediaToFolder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        assetIds: z.array(z.string().uuid()).min(1),
        folderId: z.string().uuid().nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.upload");

    const { error } = await context.supabase
      .from("media_assets")
      .update({ folder_id: data.folderId, updated_by: context.userId })
      .in("id", data.assetIds)
      .eq("company_id", data.companyId);
    if (error) throw error;

    return { ok: true, movedCount: data.assetIds.length };
  });

// -----------------------------------------------------------------------------
// Step 168: Focal Point & Replace File
// -----------------------------------------------------------------------------

export const updateMediaFocalPoint = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        assetId: z.string().uuid(),
        focalPoint: z
          .object({
            x: z.number().min(0).max(1),
            y: z.number().min(0).max(1),
          })
          .nullable(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.upload");

    const { data: updated, error } = await context.supabase
      .from("media_assets")
      .update({
        focal_point: data.focalPoint,
        updated_by: context.userId,
      })
      .eq("id", data.assetId)
      .eq("company_id", data.companyId)
      .select("id, focal_point, updated_at")
      .single();
    if (error) throw error;

    return updated;
  });

export const updateMediaFileAttributes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        assetId: z.string().uuid(),
        sizeBytes: z.number().int().nonnegative().optional(),
        mimeType: z.string().max(120).optional(),
        width: z.number().int().nonnegative().optional(),
        height: z.number().int().nonnegative().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.upload");

    const { data: updated, error } = await context.supabase
      .from("media_assets")
      .update({
        size_bytes: data.sizeBytes,
        mime_type: data.mimeType,
        width: data.width,
        height: data.height,
        updated_by: context.userId,
      })
      .eq("id", data.assetId)
      .eq("company_id", data.companyId)
      .select("id, storage_path, size_bytes, mime_type, width, height, updated_at")
      .single();
    if (error) throw error;

    return updated;
  });

// -----------------------------------------------------------------------------
// Step 169: Storage RLS & Signed URLs (with cross-tenant denial enforcement)
// -----------------------------------------------------------------------------

export const createSignedMediaUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        storagePath: z.string().min(1),
        expiresInSec: z.number().int().positive().max(86400).default(3600),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.read");

    // Enforce tenant boundary: storagePath MUST start with the requesting companyId
    if (!data.storagePath.startsWith(`${data.companyId}/`)) {
      throw new Error("Cross-tenant media access denied");
    }

    const { data: signed, error } = await context.supabase.storage
      .from("media")
      .createSignedUrl(data.storagePath, data.expiresInSec);
    if (error) throw error;

    return { signedUrl: signed?.signedUrl ?? null };
  });

export const signMediaPaths = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((input: unknown) =>
    z
      .object({
        companyId: z.string().uuid(),
        storagePaths: z.array(z.string()).min(1).max(100),
        expiresInSec: z.number().int().positive().max(86400).default(3600),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertMediaCapability(context, data.companyId, "media.read");

    const signedMap: Record<string, string> = {};

    for (const path of data.storagePaths) {
      if (!path.startsWith(`${data.companyId}/`)) {
        continue; // Exclude cross-tenant path attempts
      }
      const { data: signed } = await context.supabase.storage
        .from("media")
        .createSignedUrl(path, data.expiresInSec);
      if (signed?.signedUrl) {
        signedMap[path] = signed.signedUrl;
      }
    }

    return signedMap;
  });
