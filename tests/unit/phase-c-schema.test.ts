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
