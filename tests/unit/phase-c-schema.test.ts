import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Phase C schema contract (TODO.md steps 29–30).
 *
 * Source-text pins for the canonical pages migration; behavioral verification
 * executes on the disposable Postgres (tests/security/phase-c-pages-canonical.local.sql).
 */

const migration = readFileSync(
  join(process.cwd(), "supabase/migrations/20260904091000_phase_c_pages_canonical.sql"),
  "utf8",
);

describe("phase C pages-canonical migration (steps 29–30)", () => {
  it("adds the canonical hierarchy, template, trash, and authorship columns", () => {
    for (const col of [
      "parent_id",
      "menu_order",
      "template",
      "trashed_at",
      "slug_history",
      "created_by",
      "updated_by",
    ]) {
      expect(migration).toContain(`ADD COLUMN IF NOT EXISTS ${col}`);
    }
  });

  it("widens the status lifecycle with trashed (soft delete, 30-day retention home)", () => {
    expect(migration).toContain(
      "CHECK (status IN ('draft', 'in_review', 'published', 'scheduled', 'trashed'))",
    );
    expect(migration).toContain("pages_trashed_at_check");
    expect(migration).toContain("(status = 'trashed') = (trashed_at IS NOT NULL)");
  });

  it("slug uniqueness is partial: active statuses unique, trashed releases the slug", () => {
    expect(migration).toContain("DROP CONSTRAINT IF EXISTS pages_company_id_slug_key");
    expect(migration).toContain("pages_company_slug_active_uidx");
    expect(migration).toContain("WHERE status <> 'trashed'");
  });

  it("the template registry is closed at the DB layer", () => {
    expect(migration).toContain(
      "CHECK (template IN ('blank', 'landing', 'about', 'contact', 'blog_index'))",
    );
  });

  it("write authority is unchanged — direct writes stay revoked, RPCs inherit", () => {
    expect(migration).not.toMatch(
      /GRANT (ALL|INSERT|UPDATE|DELETE) ON public\.pages TO authenticated/i,
    );
    expect(migration).not.toMatch(/CREATE POLICY/i); // RLS policy set untouched
  });
});

describe("phase C posts/taxonomies/media migrations (steps 31–34)", () => {
  const posts = readFileSync(
    join(process.cwd(), "supabase/migrations/20260904091100_phase_c_posts_taxonomies.sql"),
    "utf8",
  );
  const media = readFileSync(
    join(process.cwd(), "supabase/migrations/20260904091110_phase_c_media_folders.sql"),
    "utf8",
  );

  it("posts mirror the pages lifecycle incl. trash, with tiptap JSON content", () => {
    for (const fragment of [
      "CHECK (status IN ('draft', 'in_review', 'published', 'scheduled', 'trashed'))",
      "(status = 'trashed') = (trashed_at IS NOT NULL)",
      "content_json jsonb",
      "comment_status text NOT NULL DEFAULT 'closed'",
      "operation_version integer NOT NULL DEFAULT 1",
    ]) {
      expect(posts).toContain(fragment);
    }
  });

  it("posts slug uniqueness is partial (trash releases the slug)", () => {
    expect(posts).toContain("posts_company_slug_active_uidx");
    expect(posts).toContain("WHERE status <> 'trashed'");
  });

  it("public access is view-only: anon gets the view, never the table", () => {
    expect(posts).toContain("CREATE OR REPLACE VIEW public.published_posts");
    expect(posts).toContain("GRANT SELECT ON public.published_posts TO anon, authenticated;");
    expect(posts).toMatch(/GRANT SELECT ON public\.posts TO authenticated;/);
    expect(posts).not.toMatch(/GRANT SELECT ON public\.posts TO anon/);
  });

  it("post writes are capability-gated at the table layer", () => {
    for (const perm of ["posts.create", "posts.edit", "posts.delete", "posts.read"]) {
      expect(posts).toContain(`'${perm}'`);
    }
    expect(posts).toContain("taxonomy.manage"); // categories write policy
  });

  it("revisions are append-only with autosave retention", () => {
    expect(posts).toContain("post_revisions is append-only");
    expect(posts).toContain("is_autosave");
    expect(posts).toContain("purge_stale_autosaves");
    expect(posts).toContain("interval '30 days'");
    // maintenance bypass is scoped: no blanket rule
    expect(posts).toContain("current_user IN ('postgres', 'service_role')");
  });

  it("taxonomies: hierarchical categories, flat tags, per-company slug uniqueness, one default", () => {
    expect(posts).toContain("parent_id uuid REFERENCES public.categories(id) ON DELETE SET NULL");
    expect(posts).toContain("UNIQUE (company_id, slug)");
    expect(posts).toContain("categories_company_default_uidx");
    expect(posts).toContain("ON public.categories (company_id) WHERE is_default");
    expect(posts).toContain("CREATE TABLE IF NOT EXISTS public.post_categories");
    expect(posts).toContain("CREATE TABLE IF NOT EXISTS public.post_tags");
  });

  it("media organization: folders, focal point range, caption, updated_by", () => {
    expect(media).toContain("CREATE TABLE IF NOT EXISTS public.media_folders");
    expect(media).toContain("UNIQUE (company_id, name, parent_id)");
    expect(media).toContain("focal_point");
    expect(media).toContain("BETWEEN 0 AND 1");
    expect(media).toContain("caption text");
    expect(media).toContain("updated_by");
  });
});

describe("phase C search/integrity migration (steps 43–45)", () => {
  const migration = readFileSync(
    join(process.cwd(), "supabase/migrations/20260904091140_phase_c_search_integrity.sql"),
    "utf8",
  );

  it("page_versions is storage-layer append-only (owner/service maintenance bypass)", () => {
    expect(migration).toContain("page_versions is append-only");
    expect(migration).toContain("current_user IN ('postgres', 'service_role')");
  });

  it("full-text search: immutable jsonb extraction feeds generated tsvector + GIN", () => {
    expect(migration).toContain("FUNCTION public.jsonb_text(node jsonb)");
    expect(migration).toContain("IMMUTABLE");
    for (const index of ["posts_search_gin", "page_versions_search_gin", "pages_search_gin"]) {
      expect(migration).toContain(index);
    }
    expect(migration).toContain("GENERATED ALWAYS AS");
  });

  it("posts integrity: published requires a timestamp; scheduled is exact", () => {
    expect(migration).toContain("CHECK (status <> 'published' OR published_at IS NOT NULL)");
    expect(migration).toContain("CHECK ((status = 'scheduled') = (scheduled_for IS NOT NULL))");
  });

  it("updated_at maintenance reaches the previously-missing mutable tables", () => {
    for (const table of [
      "categories",
      "tags",
      "media_folders",
      "nav_menus",
      "nav_menu_items",
      "seo_redirects",
    ]) {
      expect(migration).toContain(`${table}_touch`);
    }
  });

  it("grants follow their DDL (the step-46 rehearsal lesson)", () => {
    const menus = readFileSync(
      join(
        process.cwd(),
        "supabase/migrations/20260904091120_phase_c_redirects_menus_settings.sql",
      ),
      "utf8",
    );
    const createAt = menus.indexOf("CREATE TABLE IF NOT EXISTS public.content_settings");
    const grantAt = menus.lastIndexOf(
      "GRANT INSERT, UPDATE, DELETE ON public.content_settings TO authenticated;",
    );
    expect(grantAt).toBeGreaterThan(createAt);
  });
});
