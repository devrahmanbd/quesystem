import type { Database } from "@/integrations/supabase/types";
import { mapPostSummary, type PostSummary } from "@/lib/content-row-mappers";

/**
 * Posts repository (TODO.md step 50, 2026-09-04).
 *
 * The single data-access boundary for tenant posts: every `from("posts")`,
 * `from("post_revisions")`, and `from("post_operation_events")` read/write in
 * the app goes through here (posts.functions.ts delegates; nothing else touches
 * these tables directly). Rows are mapped through content-row-mappers so raw
 * shapes never cross into domain code. Postgres RLS + the capability guard
 * remain authoritative — the repository is structure, not authorization.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Supabase = any;

export class PostSlugConflictError extends Error {
  constructor(readonly slug: string) {
    super(`Slug "${slug}" is already in use in this workspace`);
    this.name = "PostSlugConflictError";
  }
}

export class PostNotFoundError extends Error {
  constructor() {
    super("Post not found in this workspace");
    this.name = "PostNotFoundError";
  }
}

export type PostOperationRow = Database["public"]["Tables"]["post_operation_events"]["Insert"];
export type RevisionInsert = Database["public"]["Tables"]["post_revisions"]["Insert"];

export const postsRepository = {
  async findSlugs(
    supabase: Supabase,
    companyId: string,
    excludePostId?: string,
  ): Promise<Set<string>> {
    let q = supabase.from("posts").select("slug").eq("company_id", companyId);
    if (excludePostId) q = q.neq("id", excludePostId);
    const { data, error } = await q;
    if (error) throw new Response(error.message, { status: 500 });
    return new Set((data ?? []).map((r: { slug: string }) => r.slug));
  },

  async findById(
    supabase: Supabase,
    postId: string,
    companyId: string,
  ): Promise<PostSummary | null> {
    const { data, error } = await supabase
      .from("posts")
      .select("id, company_id, slug, title, status, excerpt, published_at, updated_at")
      .eq("id", postId)
      .eq("company_id", companyId)
      .maybeSingle();
    if (error) throw new Response(error.message, { status: 500 });
    return data ? mapPostSummary(data) : null;
  },

  async findRawById(
    supabase: Supabase,
    postId: string,
    companyId: string,
  ): Promise<PostRowFull | null> {
    const { data, error } = await supabase
      .from("posts")
      .select("id, company_id, slug, title, status, operation_version, published_at, scheduled_for")
      .eq("id", postId)
      .eq("company_id", companyId)
      .maybeSingle();
    if (error) throw new Response(error.message, { status: 500 });
    return (data as PostRowFull) ?? null;
  },

  async insertPost(
    supabase: Supabase,
    values: Database["public"]["Tables"]["posts"]["Insert"],
  ): Promise<PostSummary> {
    const { data, error } = await supabase
      .from("posts")
      .insert(values)
      .select("id, company_id, slug, title, status, excerpt, published_at, updated_at")
      .single();
    if (error) {
      if (error.code === "23505") throw new PostSlugConflictError(values.slug ?? "");
      throw new Response(error.message, { status: 500 });
    }
    return mapPostSummary(data);
  },

  async updatePost(
    supabase: Supabase,
    postId: string,
    companyId: string,
    patch: Database["public"]["Tables"]["posts"]["Update"],
  ): Promise<PostSummary> {
    const { data, error } = await supabase
      .from("posts")
      .update(patch)
      .eq("id", postId)
      .eq("company_id", companyId)
      .select("id, company_id, slug, title, status, excerpt, published_at, updated_at")
      .single();
    if (error) {
      if (error.code === "23505") throw new PostSlugConflictError(String(patch.slug ?? ""));
      throw new Response(error.message, { status: 500 });
    }
    return mapPostSummary(data);
  },

  async deletePost(supabase: Supabase, postId: string): Promise<void> {
    const { error } = await supabase.from("posts").delete().eq("id", postId);
    if (error) throw new Response(error.message, { status: 500 });
  },

  async findOperation(
    supabase: Supabase,
    operationId: string,
  ): Promise<{ command: string; result: Record<string, unknown> } | null> {
    const { data } = await supabase
      .from("post_operation_events")
      .select("command, result")
      .eq("operation_id", operationId)
      .maybeSingle();
    return data ? { command: data.command, result: data.result as Record<string, unknown> } : null;
  },

  async recordOperation(supabase: Supabase, values: PostOperationRow): Promise<void> {
    const { error } = await supabase.from("post_operation_events").insert(values);
    if (error) {
      console.error("post operation ledger insert failed — failing closed", error.message);
      throw new Response("This action could not be recorded. No success was confirmed.", {
        status: 503,
      });
    }
  },

  async listRevisions(
    supabase: Supabase,
    postId: string,
    limit = 50,
  ): Promise<
    Array<{
      id: string;
      version_no: number;
      reason: string | null;
      is_autosave: boolean;
      created_at: string;
    }>
  > {
    const { data, error } = await supabase
      .from("post_revisions")
      .select("id, version_no, reason, is_autosave, created_at")
      .eq("post_id", postId)
      .order("version_no", { ascending: false })
      .limit(limit);
    if (error) throw new Response(error.message, { status: 500 });
    return data ?? [];
  },

  async findLatestRevision(
    supabase: Supabase,
    postId: string,
  ): Promise<{ id: string; version_no: number; is_autosave: boolean; snapshot: unknown } | null> {
    const { data } = await supabase
      .from("post_revisions")
      .select("id, version_no, is_autosave, snapshot")
      .eq("post_id", postId)
      .order("version_no", { ascending: false })
      .limit(1)
      .maybeSingle();
    return data ?? null;
  },

  async insertRevision(
    supabase: Supabase,
    values: RevisionInsert,
  ): Promise<{ id: string; version_no: number }> {
    const { data, error } = await supabase
      .from("post_revisions")
      .insert(values)
      .select("id, version_no")
      .single();
    if (error) throw new Response(error.message, { status: 500 });
    return data;
  },
};

export interface PostRowFull {
  id: string;
  company_id: string;
  slug: string;
  title: string;
  status: PostSummary["status"];
  operation_version: number;
  published_at: string | null;
  scheduled_for: string | null;
}
