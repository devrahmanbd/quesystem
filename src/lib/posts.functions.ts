import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import { requireCapability, CapabilityDeniedError } from "@/lib/require-capability.server";
import { rateLimit, CONTENT_RATE_LIMITS } from "@/lib/rate-limit.server";
import { recordContentAudit, AuditUnavailableError } from "@/lib/audit.server";
import { ObjectSeoSchema } from "@/lib/content-seo-schema";
import {
  suggestSlug,
  slugify,
  RESERVED_SLUGS,
  redirectForSlugChange,
  ReservedSlugError,
} from "@/lib/slug";
import {
  validatePostTransition,
  commandForStatusChange,
  PostStatusSchema,
  type PostStatus,
} from "@/lib/post-transitions";
import {
  mapPostSummary,
  mapCategory,
  type PostSummary,
  type CategoryNode,
  type PostTaxonomyItem,
} from "@/lib/content-row-mappers";

/**
 * Canonical tenant-post server functions (TODO.md steps 40 & 42, 2026-09-04).
 *
 * The single authoritative write boundary for tenant posts: every mutation
 * composes capability guard (Phase B matrix) → status-transition contract
 * (post-transitions.ts) → slug service (slug.ts) → idempotency ledger
 * (post_operation_events) → audit hook. RLS re-checks at the table layer.
 */

async function assertPostsCapability(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  companyId: string,
  capability: string | readonly string[],
  mode: "any" | "all" = "any",
) {
  await requireCapability({
    supabase: context.supabase,
    userId: context.userId,
    companyId,
    capability,
    mode,
  }).catch((error) => {
    if (error instanceof CapabilityDeniedError) throw new Error("Forbidden");
    throw error;
  });
}

async function rateLimitOrThrow(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  bucket: keyof typeof CONTENT_RATE_LIMITS,
  key: string,
  tenantId: string,
  message: string,
) {
  const spec = CONTENT_RATE_LIMITS[bucket];
  const rl = await rateLimit({
    bucket: spec.bucket,
    key,
    tier: spec.tier,
    limit: spec.limit,
    windowSec: spec.windowSec,
    tenantId,
  });
  if (!rl.ok) throw new Error(message);
}

async function auditOrThrow(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  action: Parameters<typeof recordContentAudit>[0]["action"],
  companyId: string,
  targetType: string,
  targetId: string | null,
  extra: {
    reason?: string | null;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  } = {},
) {
  await recordContentAudit({
    supabase: context.supabase,
    actorId: context.userId,
    action,
    targetType,
    targetId,
    companyId,
    ...extra,
  }).catch((error) => {
    if (error instanceof AuditUnavailableError) {
      throw new Response(error.message, { status: 503 });
    }
    throw error;
  });
}

async function recordPostOperation(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  context: any,
  operationId: string,
  command: string,
  postId: string | null,
  companyId: string,
  result: Record<string, unknown>,
) {
  const { error } = await context.supabase.from("post_operation_events").insert({
    operation_id: operationId,
    command,
    post_id: postId,
    company_id: companyId,
    actor_id: context.userId,
    result,
  });
  if (error) {
    console.error("post operation ledger insert failed — failing closed", error.message);
    throw new Response("This action could not be recorded. No success was confirmed.", {
      status: 503,
    });
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function lookupReplay(context: any, operationId: string) {
  const op = await postsRepository.findOperation(context.supabase, operationId);
  return op ? { ...op.result, __replayed: op.command } : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function existingSlugs(context: any, companyId: string): Promise<Set<string>> {
  const { data } = await context.supabase
    .from("posts")
    .select("slug")
    .eq("company_id", companyId)
    .neq("status", "trashed");
  return new Set((data ?? []).map((r: { slug: string }) => r.slug));
}

const CreatePostSchema = z.object({
  companyId: z.string().uuid(),
  title: z.string().min(1).max(200),
  slugInput: z.string().min(1).max(200).optional(),
  operationId: z.string().uuid(),
});

export const createPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => CreatePostSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.create");
    await rateLimitOrThrow(
      context,
      "content.save",
      context.userId,
      data.companyId,
      "Too many saves. Please wait a moment.",
    );

    const replay = await lookupReplay(context, data.operationId);
    if (replay) return replay;

    // Slug service (TODO.md step 41): normalize → reserved check → collision.
    let slug: string;
    try {
      slug = suggestSlug(
        data.slugInput ?? data.title,
        await existingSlugs(context, data.companyId),
      );
    } catch (error) {
      if (error instanceof ReservedSlugError) {
        throw new Error(`"${error.slug}" is reserved for system pages. Choose another.`);
      }
      throw error;
    }

    const { data: row, error } = await context.supabase
      .from("posts")
      .insert({
        company_id: data.companyId,
        slug,
        title: data.title,
        author_id: context.userId,
        created_by: context.userId,
        updated_by: context.userId,
      })
      .select("id, company_id, slug, title, status")
      .single();
    if (error) throw new Response(error.message, { status: 500 });

    await recordPostOperation(context, data.operationId, "create", row.id, data.companyId, {
      id: row.id,
      slug: row.slug,
    });
    await auditOrThrow(context, "content.create", data.companyId, "post", row.id, {
      after: { slug: row.slug, title: row.title },
    });
    return row;
  });

const SaveDraftSchema = z.object({
  postId: z.string().uuid(),
  companyId: z.string().uuid(),
  title: z.string().min(1).max(200),
  slug: z
    .string()
    .max(120)
    .regex(/^[a-z0-9-]+$/),
  excerpt: z.string().max(500).nullable().optional(),
  contentJson: z.unknown().optional(),
  contentText: z.string().optional(),
  seo: ObjectSeoSchema.partial().optional(),
  featuredMediaId: z.string().uuid().nullable().optional(),
  categoryIds: z.array(z.string().uuid()).optional(),
  tagIds: z.array(z.string().uuid()).optional(),
  authorId: z.string().uuid().nullable().optional(),
  isSticky: z.boolean().optional(),
  visibility: z.enum(["public", "unlisted", "private"]).optional(),
  scheduledFor: z.string().datetime().nullable().optional(),
  operationId: z.string().uuid(),
});

export const savePostDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => SaveDraftSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.edit");
    await rateLimitOrThrow(
      context,
      "content.save",
      context.userId,
      data.companyId,
      "Too many saves. Please wait a moment.",
    );

    const replay = await lookupReplay(context, data.operationId);
    if (replay) return replay;

    const { data: prev, error: prevError } = await context.supabase
      .from("posts")
      .select("slug, status")
      .eq("id", data.postId)
      .eq("company_id", data.companyId)
      .single();
    if (prevError) throw new Response(prevError.message, { status: 404 });

    // Slug changes: reserved check, normalization, and 301 redirect synthesis
    // for previously published slugs (TODO.md step 41).
    let slug = prev.slug;
    if (data.slug !== prev.slug) {
      const wasPublished = prev.status === "published";
      const target = slugify(data.slug);
      if (!target || (RESERVED_SLUGS as readonly string[]).includes(target)) {
        throw new Error("That slug is reserved for system pages. Choose another.");
      }
      const taken = await existingSlugs(context, data.companyId);
      taken.delete(prev.slug);
      slug = suggestSlug(target, taken);
      const redirect = redirectForSlugChange(prev.slug, slug, { wasPublished, prefix: "blog" });
      if (redirect) {
        await context.supabase
          .from("seo_redirects")
          .upsert(
            { ...redirect, company_id: data.companyId, created_by: context.userId },
            { onConflict: "company_id,from_path" },
          );
      }
    }

    const patch: Record<string, unknown> = {
      title: data.title,
      slug,
      excerpt: data.excerpt ?? null,
      content_json: data.contentJson ?? undefined,
      content_text: data.contentText ?? undefined,
      seo: data.seo ?? undefined,
      featured_media_id: data.featuredMediaId ?? null,
      updated_by: context.userId,
    };
    if (data.authorId !== undefined) {
      patch.author_id = data.authorId;
    }
    if (data.scheduledFor !== undefined) {
      patch.scheduled_for = data.scheduledFor;
    }

    const { data: row, error } = await context.supabase
      .from("posts")
      .update(patch)
      .eq("id", data.postId)
      .eq("company_id", data.companyId)
      .select("id, slug, title, status, author_id, scheduled_for")
      .single();
    if (error) throw new Response(error.message, { status: 500 });

    // Sync categories if passed
    if (data.categoryIds !== undefined) {
      await context.supabase.from("post_categories").delete().eq("post_id", data.postId);
      if (data.categoryIds.length > 0) {
        await context.supabase.from("post_categories").insert(
          data.categoryIds.map((cid) => ({
            post_id: data.postId,
            category_id: cid,
          })),
        );
      }
    }

    // Sync tags if passed
    if (data.tagIds !== undefined) {
      await context.supabase.from("post_tags").delete().eq("post_id", data.postId);
      if (data.tagIds.length > 0) {
        await context.supabase.from("post_tags").insert(
          data.tagIds.map((tid) => ({
            post_id: data.postId,
            tag_id: tid,
          })),
        );
      }
    }

    await recordPostOperation(context, data.operationId, "save_draft", row.id, data.companyId, {
      id: row.id,
      slug: row.slug,
    });
    await auditOrThrow(context, "content.update", data.companyId, "post", row.id, {
      before: { slug: prev.slug },
      after: { slug: row.slug },
    });
    return row;
  });

const GetPostForEditorSchema = z.object({
  companyId: z.string().uuid(),
  postId: z.string().uuid(),
});

export const getPostForEditor = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => GetPostForEditorSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.read");

    const { data: post, error: postErr } = await context.supabase
      .from("posts")
      .select("id, company_id, slug, title, status, excerpt, content_json, content_text, seo, featured_media_id, published_at, updated_at, scheduled_for, author_id")
      .eq("id", data.postId)
      .eq("company_id", data.companyId)
      .single();

    if (postErr || !post) {
      throw new Response("Post not found", { status: 404 });
    }

    const [catsRes, postCatsRes, tagsRes, postTagsRes, revRes] = await Promise.all([
      context.supabase
        .from("categories")
        .select("id, name, slug, parent_id, is_default")
        .eq("company_id", data.companyId)
        .order("name", { ascending: true }),
      context.supabase
        .from("post_categories")
        .select("category_id")
        .eq("post_id", data.postId),
      context.supabase
        .from("tags")
        .select("id, name, slug")
        .eq("company_id", data.companyId)
        .order("name", { ascending: true }),
      context.supabase
        .from("post_tags")
        .select("tag_id")
        .eq("post_id", data.postId),
      context.supabase
        .from("post_revisions")
        .select("id, version_no, snapshot, created_at")
        .eq("post_id", data.postId)
        .eq("is_autosave", true)
        .order("version_no", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    // Fetch revisions count
    const { count: revisionsCount } = await context.supabase
      .from("post_revisions")
      .select("id", { count: "exact", head: true })
      .eq("post_id", data.postId);

    // Fetch company members / authors
    const { data: members } = await context.supabase
      .from("company_members")
      .select("user_id, role")
      .eq("company_id", data.companyId);

    let authors: Array<{ id: string; name: string; role: string }> = [];
    if (members && members.length > 0) {
      const userIds = members.map((m: any) => m.user_id);
      const { data: profs } = await context.supabase
        .from("profiles")
        .select("id, display_name")
        .in("id", userIds);

      const profMap = new Map((profs ?? []).map((p: any) => [p.id, p.display_name]));
      authors = members.map((m: any) => ({
        id: m.user_id,
        name: profMap.get(m.user_id) || "Author",
        role: m.role || "member",
      }));
    }

    let featuredMedia = null;
    if (post.featured_media_id) {
      const { data: media } = await context.supabase
        .from("media_assets")
        .select("id, storage_path, alt, caption, mime_type, width, height")
        .eq("id", post.featured_media_id)
        .maybeSingle();
      if (media) {
        featuredMedia = media;
      }
    }

    return {
      post,
      categories: catsRes.data ?? [],
      assignedCategoryIds: (postCatsRes.data ?? []).map((r: any) => r.category_id as string),
      tags: tagsRes.data ?? [],
      assignedTagIds: (postTagsRes.data ?? []).map((r: any) => r.tag_id as string),
      authors,
      revisionsCount: revisionsCount ?? 0,
      featuredMedia,
      latestAutosave: revRes.data
        ? {
            versionNo: revRes.data.version_no,
            createdAt: revRes.data.created_at,
            snapshot: revRes.data.snapshot as Record<string, unknown>,
          }
        : null,
    };
  });

const CreatePostCategorySchema = z.object({
  companyId: z.string().uuid(),
  name: z.string().min(1).max(100),
  parentId: z.string().uuid().nullable().optional(),
  isDefault: z.boolean().optional(),
});

export const createPostCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => CreatePostCategorySchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.edit");
    const slug = slugify(data.name) || `cat-${Date.now()}`;
    const { data: cat, error } = await context.supabase
      .from("categories")
      .insert({
        company_id: data.companyId,
        name: data.name.trim(),
        slug,
        parent_id: data.parentId ?? null,
        is_default: data.isDefault ?? false,
      })
      .select("id, name, slug, parent_id, is_default")
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    await auditOrThrow(context, "content.create", data.companyId, "category", cat.id, {
      after: { name: cat.name, slug: cat.slug },
    });
    return cat;
  });

const GetPostRevisionSchema = z.object({
  postId: z.string().uuid(),
  revisionId: z.string().uuid(),
  companyId: z.string().uuid(),
});

export const getPostRevision = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => GetPostRevisionSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.read");
    const { data: rev, error } = await context.supabase
      .from("post_revisions")
      .select("id, post_id, version_no, snapshot, reason, is_autosave, created_at, created_by")
      .eq("id", data.revisionId)
      .eq("post_id", data.postId)
      .single();
    if (error || !rev) throw new Response("Revision not found", { status: 404 });
    return rev;
  });

const RevertPostRevisionSchema = z.object({
  postId: z.string().uuid(),
  revisionId: z.string().uuid(),
  companyId: z.string().uuid(),
  operationId: z.string().uuid(),
});

export const revertPostRevision = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => RevertPostRevisionSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.edit");
    await rateLimitOrThrow(
      context,
      "content.save",
      context.userId,
      data.companyId,
      "Too many restore operations. Please wait a moment.",
    );

    const replay = await lookupReplay(context, data.operationId);
    if (replay) return replay;

    // Fetch target revision
    const { data: targetRev, error: revErr } = await context.supabase
      .from("post_revisions")
      .select("id, version_no, snapshot")
      .eq("id", data.revisionId)
      .eq("post_id", data.postId)
      .single();
    if (revErr || !targetRev) throw new Response("Revision not found", { status: 404 });

    const snap = (targetRev.snapshot as Record<string, unknown>) ?? {};
    const title = typeof snap.title === "string" ? snap.title : "Untitled Post";
    const contentJson = snap.content_json ?? null;
    const contentText = typeof snap.content_text === "string" ? snap.content_text : null;
    const seo = snap.seo ?? {};

    // Get current post to record before/after
    const { data: currentPost, error: postErr } = await context.supabase
      .from("posts")
      .select("id, slug, title, status")
      .eq("id", data.postId)
      .eq("company_id", data.companyId)
      .single();
    if (postErr || !currentPost) throw new Response("Post not found", { status: 404 });

    // Update post row
    const { data: updated, error: updErr } = await context.supabase
      .from("posts")
      .update({
        title,
        content_json: contentJson,
        content_text: contentText,
        seo,
        updated_by: context.userId,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.postId)
      .eq("company_id", data.companyId)
      .select("id, slug, title, status, updated_at")
      .single();
    if (updErr) throw new Response(updErr.message, { status: 500 });

    // Find latest version_no
    const { data: latest } = await context.supabase
      .from("post_revisions")
      .select("version_no")
      .eq("post_id", data.postId)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nextVer = (latest?.version_no ?? targetRev.version_no) + 1;

    // Insert new revert revision entry
    await context.supabase.from("post_revisions").insert({
      post_id: data.postId,
      version_no: nextVer,
      snapshot: snap,
      reason: `reverted_to_v${targetRev.version_no}`,
      is_autosave: false,
      created_by: context.userId,
    });

    await recordPostOperation(context, data.operationId, "save_draft", updated.id, data.companyId, {
      id: updated.id,
      reverted_to_version: targetRev.version_no,
    });

    await auditOrThrow(context, "content.restore", data.companyId, "post", updated.id, {
      before: { title: currentPost.title },
      after: { title: updated.title, restored_version: targetRev.version_no },
    });

    return updated;
  });

const CreatePostTagSchema = z.object({
  companyId: z.string().uuid(),
  name: z.string().min(1).max(50),
});

export const createPostTag = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => CreatePostTagSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.edit");
    const slug = slugify(data.name) || `tag-${Date.now()}`;
    const { data: existing } = await context.supabase
      .from("tags")
      .select("id, name, slug")
      .eq("company_id", data.companyId)
      .eq("name", data.name.trim())
      .maybeSingle();
    if (existing) return existing;

    const { data: tag, error } = await context.supabase
      .from("tags")
      .insert({
        company_id: data.companyId,
        name: data.name.trim(),
        slug,
        created_by: context.userId,
      })
      .select("id, name, slug")
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    return tag;
  });

const TransitionSchema = z.object({
  postId: z.string().uuid(),
  companyId: z.string().uuid(),
  command: z.enum([
    "save_draft",
    "submit_for_review",
    "return_to_draft",
    "publish_reviewed",
    "schedule",
    "publish_scheduled",
    "unpublish",
    "trash",
    "restore",
  ]),
  scheduledFor: z.string().datetime().nullable().optional(),
  operationId: z.string().uuid(),
});

export const transitionPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => TransitionSchema.parse(d))
  .handler(async ({ context, data }) => {
    await rateLimitOrThrow(
      context,
      data.command === "publish_reviewed" ||
        data.command === "publish_scheduled" ||
        data.command === "schedule"
        ? "content.publish"
        : "content.save",
      context.userId,
      data.companyId,
      "Too many operations. Please wait a moment.",
    );

    const replay = await lookupReplay(context, data.operationId);
    if (replay) return replay;

    const { data: post, error } = await context.supabase
      .from("posts")
      .select("id, slug, status, operation_version, scheduled_for")
      .eq("id", data.postId)
      .eq("company_id", data.companyId)
      .single();
    if (error) throw new Response(error.message, { status: 404 });

    // Status-transition contract (TODO.md step 40): the closed map decides.
    const { to, capability } = validatePostTransition(data.command, post.status as PostStatus, {
      scheduledFor: data.scheduledFor ?? post.scheduled_for,
    });
    await assertPostsCapability(context, data.companyId, capability);

    const patch: Record<string, unknown> = {
      status: to,
      updated_by: context.userId,
      trashed_at: to === "trashed" ? new Date().toISOString() : null,
      scheduled_for: data.command === "schedule" ? data.scheduledFor : null,
      published_at: to === "published" ? new Date().toISOString() : undefined,
    };
    const { data: row, error: updateError } = await context.supabase
      .from("posts")
      .update(patch)
      .eq("id", post.id)
      .eq("company_id", data.companyId)
      .select("id, slug, status")
      .single();
    if (updateError) throw new Response(updateError.message, { status: 500 });

    await recordPostOperation(context, data.operationId, data.command, row.id, data.companyId, {
      id: row.id,
      from: post.status,
      to,
    });
    const auditAction =
      to === "published"
        ? "content.publish"
        : data.command === "unpublish"
          ? "content.unpublish"
          : data.command === "trash"
            ? "content.delete"
            : data.command === "restore"
              ? "content.restore"
              : "content.update";
    await auditOrThrow(context, auditAction, data.companyId, "post", row.id, {
      before: { status: post.status },
      after: { status: to },
    });

    // Step 191: bust tenant micro-cache when post transitions to/from published
    if (to === "published" || post.status === "published") {
      try {
        const { purgePublicTenantCache } = await import("@/lib/public-tenant.server");
        await purgePublicTenantCache(context.supabase, data.companyId);
      } catch {
        /* best-effort cache purge */
      }
    }

    return row;
  });

const AutosaveSchema = z.object({
  postId: z.string().uuid(),
  companyId: z.string().uuid(),
  title: z.string().min(1).max(200),
  contentJson: z.unknown(),
  seo: ObjectSeoSchema.partial().optional(),
});

/**
 * Autosave (TODO.md step 42): appends an is_autosave revision. Never
 * overwrites anything — the revision chain is append-only and the UNIQUE
 * (post_id, version_no) constraint makes concurrent writes serialize.
 * A duplicate of the newest autosave is a no-op (returns unchanged).
 */
export const savePostAutosave = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => AutosaveSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.edit");
    await rateLimitOrThrow(
      context,
      "content.save",
      context.userId,
      data.companyId,
      "Too many autosaves. Please wait a moment.",
    );

    const { data: post } = await context.supabase
      .from("posts")
      .select("id, title, status")
      .eq("id", data.postId)
      .eq("company_id", data.companyId)
      .single();
    if (!post) throw new Response("Post not found", { status: 404 });

    const { data: latest } = await context.supabase
      .from("post_revisions")
      .select("id, version_no, is_autosave, snapshot")
      .eq("post_id", data.postId)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle();

    const snapshot = {
      title: data.title,
      content_json: data.contentJson ?? null,
      seo: data.seo ?? {},
      base_status: post.status,
    };
    // Dedupe: identical successive autosaves don't grow the chain.
    if (
      latest?.is_autosave &&
      JSON.stringify(latest.snapshot as Record<string, unknown>) === JSON.stringify(snapshot)
    ) {
      return { saved: false as const, version_no: latest.version_no };
    }

    const versionNo = (latest?.version_no ?? 0) + 1;
    const { data: rev, error } = await context.supabase
      .from("post_revisions")
      .insert({
        post_id: data.postId,
        version_no: versionNo,
        snapshot,
        reason: "autosaved",
        is_autosave: true,
        created_by: context.userId,
      })
      .select("id, version_no")
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    return { saved: true as const, version_no: rev.version_no, revision_id: rev.id };
  });

const ListRevisionsSchema = z.object({ postId: z.string().uuid(), companyId: z.string().uuid() });

export const listPostRevisions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => ListRevisionsSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.read");
    const { data: rows, error } = await context.supabase
      .from("post_revisions")
      .select("id, version_no, reason, is_autosave, created_at")
      .eq("post_id", data.postId)
      .order("version_no", { ascending: false })
      .limit(50);
    if (error) throw new Response(error.message, { status: 500 });
    return rows ?? [];
  });

// -----------------------------------------------------------------------------
// Step 143: Posts list v2 server functions per §U2 grammar
// -----------------------------------------------------------------------------

const ListPostsV2Schema = z.object({
  companyId: z.string().uuid(),
  status: z.enum(["all", "published", "draft", "scheduled", "in_review", "trashed"]).optional(),
  categoryId: z.string().uuid().optional(),
  search: z.string().max(100).optional(),
  authorId: z.string().uuid().optional(),
});

export const listPostsV2 = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => ListPostsV2Schema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.read");

    // 1. Fetch all categories for this workspace (for filtering & mapping)
    const { data: catRows } = await context.supabase
      .from("categories")
      .select("id, name, slug, parent_id, is_default")
      .eq("company_id", data.companyId)
      .order("name", { ascending: true });

    const categories: CategoryNode[] = (catRows ?? []).map(mapCategory);
    const categoryMap = new Map<string, PostTaxonomyItem>();
    for (const c of categories) {
      categoryMap.set(c.id, { id: c.id, name: c.name, slug: c.slug });
    }

    // 2. Query posts for company
    let query = context.supabase
      .from("posts")
      .select("id, company_id, slug, title, status, excerpt, published_at, updated_at, comment_status, author_id")
      .eq("company_id", data.companyId);

    if (data.status && data.status !== "all") {
      query = query.eq("status", data.status);
    } else {
      // "all" view excludes trashed by default per §U2
      query = query.neq("status", "trashed");
    }

    if (data.authorId) {
      query = query.eq("author_id", data.authorId);
    }

    query = query.order("updated_at", { ascending: false });

    const { data: postRows, error: postErr } = await query;
    if (postErr) throw new Response(postErr.message, { status: 500 });

    const rawPosts = postRows ?? [];
    const postIds = rawPosts.map((p: any) => p.id);

    // 3. Fetch category and tag associations if posts exist
    const postCategoryMap = new Map<string, PostTaxonomyItem[]>();
    const postTagMap = new Map<string, PostTaxonomyItem[]>();

    if (postIds.length > 0) {
      const [pcRes, ptRes] = await Promise.all([
        context.supabase
          .from("post_categories")
          .select("post_id, category_id")
          .in("post_id", postIds),
        context.supabase
          .from("post_tags")
          .select("post_id, tag_id")
          .in("post_id", postIds),
      ]);

      if (pcRes.data) {
        for (const pc of pcRes.data) {
          const cat = categoryMap.get(pc.category_id);
          if (cat) {
            const list = postCategoryMap.get(pc.post_id) ?? [];
            list.push(cat);
            postCategoryMap.set(pc.post_id, list);
          }
        }
      }

      if (ptRes.data && ptRes.data.length > 0) {
        const tagIds = Array.from(new Set(ptRes.data.map((pt: any) => pt.tag_id)));
        const { data: tagRows } = await context.supabase
          .from("tags")
          .select("id, name, slug")
          .in("id", tagIds);

        const tagLookup = new Map<string, PostTaxonomyItem>();
        for (const t of tagRows ?? []) {
          tagLookup.set(t.id, { id: t.id, name: t.name, slug: t.slug });
        }

        for (const pt of ptRes.data) {
          const tag = tagLookup.get(pt.tag_id);
          if (tag) {
            const list = postTagMap.get(pt.post_id) ?? [];
            list.push(tag);
            postTagMap.set(pt.post_id, list);
          }
        }
      }
    }

    // 4. Calculate total status counts for the §U2 switcher
    const { data: allStatuses } = await context.supabase
      .from("posts")
      .select("status")
      .eq("company_id", data.companyId);

    const counts: Record<string, number> = {
      all: 0,
      published: 0,
      draft: 0,
      scheduled: 0,
      in_review: 0,
      trashed: 0,
    };

    for (const r of allStatuses ?? []) {
      const s = r.status || "draft";
      counts[s] = (counts[s] ?? 0) + 1;
      if (s !== "trashed") {
        counts.all++;
      }
    }

    // 5. Map posts through domain mapper
    let posts: PostSummary[] = rawPosts.map((p: any) =>
      mapPostSummary({
        ...p,
        categories: postCategoryMap.get(p.id) ?? [],
        tags: postTagMap.get(p.id) ?? [],
        comment_count: 0,
      }),
    );

    // Filter by category if requested
    if (data.categoryId) {
      posts = posts.filter((p) => (p.categories ?? []).some((c) => c.id === data.categoryId));
    }

    // Search filter if provided
    if (data.search?.trim()) {
      const term = data.search.trim().toLowerCase();
      posts = posts.filter(
        (p) =>
          p.title.toLowerCase().includes(term) ||
          p.slug.toLowerCase().includes(term) ||
          (p.excerpt && p.excerpt.toLowerCase().includes(term)),
      );
    }

    return {
      posts,
      counts,
      categories,
    };
  });

export const listPostCategories = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: { companyId: string }) => z.object({ companyId: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.read");
    const { data: rows, error } = await context.supabase
      .from("categories")
      .select("id, name, slug, parent_id, is_default")
      .eq("company_id", data.companyId)
      .order("name", { ascending: true });
    if (error) throw new Response(error.message, { status: 500 });
    return (rows ?? []).map(mapCategory);
  });

const QuickEditPostSchema = z.object({
  companyId: z.string().uuid(),
  postId: z.string().uuid(),
  title: z.string().min(1).max(200),
  slug: z
    .string()
    .min(1)
    .max(120)
    .regex(/^[a-z0-9-]+$/, "lowercase, numbers, dashes only"),
  status: PostStatusSchema.optional(),
  categoryIds: z.array(z.string().uuid()).optional(),
  operationId: z.string().uuid(),
});

export const quickEditPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => QuickEditPostSchema.parse(d))
  .handler(async ({ context, data }) => {
    await assertPostsCapability(context, data.companyId, "posts.edit");
    await rateLimitOrThrow(
      context,
      "content.save",
      context.userId,
      data.companyId,
      "Too many edits. Please wait a moment.",
    );

    const { data: prev, error: prevErr } = await context.supabase
      .from("posts")
      .select("slug, status, title")
      .eq("id", data.postId)
      .eq("company_id", data.companyId)
      .single();

    if (prevErr || !prev) throw new Response("Post not found", { status: 404 });

    let slug = prev.slug;
    if (data.slug !== prev.slug) {
      const wasPublished = prev.status === "published";
      const target = slugify(data.slug);
      if (!target || (RESERVED_SLUGS as readonly string[]).includes(target)) {
        throw new Error("That slug is reserved for system pages. Choose another.");
      }
      const taken = await existingSlugs(context, data.companyId);
      taken.delete(prev.slug);
      slug = suggestSlug(target, taken);
      const redirect = redirectForSlugChange(prev.slug, slug, { wasPublished, prefix: "blog" });
      if (redirect) {
        await context.supabase
          .from("seo_redirects")
          .upsert(
            { ...redirect, company_id: data.companyId, created_by: context.userId },
            { onConflict: "company_id,from_path" },
          );
      }
    }

    const patch: Record<string, unknown> = {
      title: data.title,
      slug,
      updated_by: context.userId,
      updated_at: new Date().toISOString(),
    };

    if (data.status) {
      patch.status = data.status;
      if (data.status === "published" && !prev.published_at) {
        patch.published_at = new Date().toISOString();
      }
    }

    const { data: updated, error: updErr } = await context.supabase
      .from("posts")
      .update(patch)
      .eq("id", data.postId)
      .eq("company_id", data.companyId)
      .select("id, company_id, slug, title, status, excerpt, published_at, updated_at")
      .single();

    if (updErr) throw new Response(updErr.message, { status: 500 });

    // Update categories if provided
    if (data.categoryIds !== undefined) {
      await context.supabase.from("post_categories").delete().eq("post_id", data.postId);
      if (data.categoryIds.length > 0) {
        await context.supabase.from("post_categories").insert(
          data.categoryIds.map((cid) => ({
            post_id: data.postId,
            category_id: cid,
          })),
        );
      }
    }

    await auditOrThrow(context, "content.update", data.companyId, "post", data.postId, {
      before: { title: prev.title, slug: prev.slug, status: prev.status },
      after: { title: updated.title, slug: updated.slug, status: updated.status },
    });

    if (updated.status === "published" || prev.status === "published") {
      try {
        const { purgePublicTenantCache } = await import("@/lib/public-tenant.server");
        await purgePublicTenantCache(context.supabase, data.companyId);
      } catch {
        /* best-effort cache purge */
      }
    }

    return mapPostSummary(updated);
  });

const BulkTransitionPostsSchema = z.object({
  companyId: z.string().uuid(),
  postIds: z.array(z.string().uuid()).min(1).max(50),
  command: z.enum(["move_to_trash", "restore", "delete_permanently", "publish", "draft"]),
  operationId: z.string().uuid(),
});

export const bulkTransitionPosts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => BulkTransitionPostsSchema.parse(d))
  .handler(async ({ context, data }) => {
    const requiredCap =
      data.command === "delete_permanently"
        ? "posts.delete"
        : data.command === "publish"
          ? "posts.publish"
          : "posts.edit";

    await assertPostsCapability(context, data.companyId, requiredCap);
    await rateLimitOrThrow(
      context,
      "content.save",
      context.userId,
      data.companyId,
      "Too many bulk requests. Please wait a moment.",
    );

    const succeeded: string[] = [];
    const failed: Array<{ postId: string; reason: string }> = [];

    for (const postId of data.postIds) {
      try {
        if (data.command === "delete_permanently") {
          const { error } = await context.supabase
            .from("posts")
            .delete()
            .eq("id", postId)
            .eq("company_id", data.companyId);
          if (error) {
            failed.push({ postId, reason: error.message });
          } else {
            succeeded.push(postId);
          }
        } else if (data.command === "move_to_trash") {
          const { error } = await context.supabase
            .from("posts")
            .update({
              status: "trashed",
              trashed_at: new Date().toISOString(),
              updated_by: context.userId,
              updated_at: new Date().toISOString(),
            })
            .eq("id", postId)
            .eq("company_id", data.companyId);
          if (error) {
            failed.push({ postId, reason: error.message });
          } else {
            succeeded.push(postId);
          }
        } else if (data.command === "restore" || data.command === "draft") {
          const { error } = await context.supabase
            .from("posts")
            .update({
              status: "draft",
              trashed_at: null,
              updated_by: context.userId,
              updated_at: new Date().toISOString(),
            })
            .eq("id", postId)
            .eq("company_id", data.companyId);
          if (error) {
            failed.push({ postId, reason: error.message });
          } else {
            succeeded.push(postId);
          }
        } else if (data.command === "publish") {
          const { error } = await context.supabase
            .from("posts")
            .update({
              status: "published",
              published_at: new Date().toISOString(),
              trashed_at: null,
              updated_by: context.userId,
              updated_at: new Date().toISOString(),
            })
            .eq("id", postId)
            .eq("company_id", data.companyId);
          if (error) {
            failed.push({ postId, reason: error.message });
          } else {
            succeeded.push(postId);
          }
        }
      } catch (err: any) {
        failed.push({ postId, reason: err.message ?? "Failed" });
      }
    }

    await auditOrThrow(context, "content.update", data.companyId, "post_bulk", null, {
      reason: `Bulk ${data.command}: ${succeeded.length} succeeded, ${failed.length} failed`,
      after: { succeeded, failed },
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

// Re-export for UI affordance derivation (single source of truth).
export { commandForStatusChange, PostStatusSchema };
export type { PostStatus };
