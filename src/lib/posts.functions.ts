import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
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
  const { data: replayed } = await context.supabase
    .from("post_operation_events")
    .select("command, result")
    .eq("operation_id", operationId)
    .maybeSingle();
  return replayed
    ? { ...(replayed.result as Record<string, unknown>), __replayed: replayed.command }
    : null;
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
  .middleware([requireSupabaseAuth])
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
  seo: ObjectSeoSchema.partial().optional(),
  featuredMediaId: z.string().uuid().nullable().optional(),
  operationId: z.string().uuid(),
});

export const savePostDraft = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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

    const { data: row, error } = await context.supabase
      .from("posts")
      .update({
        title: data.title,
        slug,
        excerpt: data.excerpt ?? null,
        content_json: data.contentJson ?? undefined,
        seo: data.seo ?? undefined,
        featured_media_id: data.featuredMediaId ?? null,
        updated_by: context.userId,
      })
      .eq("id", data.postId)
      .eq("company_id", data.companyId)
      .select("id, slug, title, status")
      .single();
    if (error) throw new Response(error.message, { status: 500 });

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
  .middleware([requireSupabaseAuth])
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
  .middleware([requireSupabaseAuth])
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
  .middleware([requireSupabaseAuth])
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

// Re-export for UI affordance derivation (single source of truth).
export { commandForStatusChange, PostStatusSchema };
export type { PostStatus };
