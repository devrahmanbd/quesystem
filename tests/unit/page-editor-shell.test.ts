import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { RESERVED_SLUGS, ReservedSlugError, slugify, suggestSlug } from "../../src/lib/slug";

const editor = readFileSync(
  join(process.cwd(), "src/routes/_authenticated/dashboard.pages.tsx"),
  "utf8",
);
const governed = readFileSync(
  join(process.cwd(), "src/lib/governed-page-publishing.functions.ts"),
  "utf8",
);
const migration = readFileSync(
  join(process.cwd(), "supabase/migrations/20260904091150_phase_c_save_slug.sql"),
  "utf8",
);

describe("editor shell + row actions (TODO.md steps 57–61)", () => {
  it("§U2.5 row actions: View for published, Preview for drafts (step 66 unblocked it)", () => {
    expect(editor).toContain("href={`/u/${companySlug}/${p.slug}`}");
    expect(editor).toContain("href={`/dashboard/pages/${p.id}/preview?company=${companyId}`}");
    expect(editor).toMatch(/Draft preview — not indexed, not public/);
    expect(editor).toMatch(/Trash requires owner or admin approval/);
  });

  it("§U3 editor header: status chip + save state + dirty guard", () => {
    expect(editor).toContain("Unsaved changes");
    expect(editor).toContain('window.addEventListener("beforeunload", handler)');
    expect(editor).toMatch(/Leave the editor\? Unsaved changes will be lost/);
  });

  it("§U3 title + slug editor with live permalink preview and reserved check", () => {
    expect(editor).toContain('aria-label="Page slug"');
    expect(editor).toContain("Permalink:");
    expect(editor).toContain("RESERVED_SLUGS");
    expect(editor).toContain("is reserved for system pages");
  });

  it("slug persists through the governed save (schema + rpc + editor)", () => {
    expect(migration).toContain("_slug text DEFAULT NULL");
    expect(migration).toContain("page_save_slug_conflict");
    expect(migration).toContain("AND p2.status <> 'trashed'");
    expect(governed).toContain("_slug: data.slug ?? null");
    expect(governed).toContain("_slug: data.slug,");
    expect(editor).toMatch(/blocks: validated\.data,\n\s+seo,\n\s+title,\n\s+slug,/s);
  });

  it("layout settings: hierarchy with cycle guard, closed template registry", () => {
    expect(editor).toContain("updatePageLayoutSettings");
    const governedFn = readFileSync(
      join(process.cwd(), "src/lib/governed-page-publishing.functions.ts"),
      "utf8",
    );
    expect(governedFn).toContain("A page cannot be its own parent");
    expect(governedFn).toContain("would create a cycle in the page hierarchy");
    expect(governedFn).toContain("Hierarchy is too deep (max 10 levels)");
    expect(governedFn).toContain('z.enum(["blank", "landing", "about", "contact", "blog_index"])');
  });

  it("slug service reserved list protects tenant-public routes", () => {
    for (const reserved of ["book", "login", "account", "blog"]) {
      expect(RESERVED_SLUGS).toContain(reserved);
      expect(() => suggestSlug(reserved)).toThrow(ReservedSlugError);
    }
    expect(slugify(" Héllo World ")).toBe("hello-world");
  });
});
