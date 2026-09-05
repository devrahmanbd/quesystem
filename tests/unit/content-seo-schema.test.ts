import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ObjectSeoSchema,
  parseObjectSeo,
  OBJECT_SEO_EMPTY,
  OBJECT_SEO_SCHEMA_TYPES,
} from "../../src/lib/content-seo-schema";

const migration = readFileSync(
  join(process.cwd(), "supabase/migrations/20260904091120_phase_c_redirects_menus_settings.sql"),
  "utf8",
);

describe("per-object SEO jsonb schema (TODO.md step 35)", () => {
  it("parses the column's empty default", () => {
    expect(parseObjectSeo({})).toEqual(OBJECT_SEO_EMPTY);
    expect(parseObjectSeo(null)).toEqual(OBJECT_SEO_EMPTY);
    expect(OBJECT_SEO_EMPTY.robots).toEqual({ index: true, follow: true });
  });

  it("accepts a fully populated meta object", () => {
    const parsed = ObjectSeoSchema.parse({
      title: "A title",
      description: "A description",
      focus_keyword: "booking",
      canonical: "/canonical-path",
      robots: { index: false, follow: true },
      og: { title: "og", image: "https://cdn.example.test/og.png" },
      schema_type: "Article",
      breadcrumb_label: "Section",
    });
    expect(parsed.robots.index).toBe(false);
    expect(parsed.schema_type).toBe("Article");
  });

  it("rejects a non-URL, non-path canonical", () => {
    expect(() => ObjectSeoSchema.parse({ canonical: "not a url" })).toThrow(/canonical/);
  });

  it("rejects schema types outside the closed set", () => {
    expect(() => ObjectSeoSchema.parse({ schema_type: "InventedType" })).toThrow();
    expect(OBJECT_SEO_SCHEMA_TYPES).toContain("Article");
    expect(OBJECT_SEO_SCHEMA_TYPES).toContain("WebPage");
  });

  it("accepts every type the public renderer emits (registry parity)", () => {
    const registry = readFileSync(join(process.cwd(), "src/cms/blocks/registry.ts"), "utf8");
    for (const m of registry.matchAll(/defaultSchemaType[=:]\s*"([A-Za-z]+)"/g)) {
      expect(OBJECT_SEO_SCHEMA_TYPES, `registry type ${m[1]}`).toContain(m[1]);
    }
  });
});

describe("redirects/404 monitor/nav menus/settings schema (TODO.md steps 36–38)", () => {
  it("redirects carry the active flag and authorship", () => {
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true");
    expect(migration).toContain("ADD COLUMN IF NOT EXISTS created_by");
    expect(migration).toContain("seo_redirects_active_idx");
  });

  it("redirect manage policy requires seo.manage (step-18 split enforced at the table layer)", () => {
    expect(migration).toContain('DROP POLICY IF EXISTS "seo_redirects tenants manage"');
    expect(migration).toContain("seo_redirects seo manage");
    expect(migration).toContain("'seo.manage'");
  });

  it("404 monitor: hit counter with a service-only upsert helper", () => {
    expect(migration).toContain("UNIQUE (company_id, path)");
    expect(migration).toContain("record_not_found");
    expect(migration).toContain(
      "GRANT EXECUTE ON FUNCTION public.record_not_found(uuid, text) TO service_role",
    );
  });

  it("nav menus: named menus with nestable, typed items and menus.manage authority", () => {
    expect(migration).toContain(
      "target_type text NOT NULL DEFAULT 'custom' CHECK (target_type IN ('page', 'post', 'custom'))",
    );
    expect(migration).toContain("menus.manage");
    expect(migration).toContain("nav_menu_items public read");
  });

  it("content settings: singleton with homepage/blog pointers and a closed permalink registry", () => {
    expect(migration).toContain("company_id uuid NOT NULL UNIQUE REFERENCES public.companies(id)");
    expect(migration).toContain("home_page_id uuid REFERENCES public.pages(id)");
    expect(migration).toContain("blog_index_id uuid REFERENCES public.pages(id)");
    expect(migration).toContain("CHECK (permalink_structure IN ('post_name', 'post_id'))");
    expect(migration).toContain("content_settings owner write");
  });
});
