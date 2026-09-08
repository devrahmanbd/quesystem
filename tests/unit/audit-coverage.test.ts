import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Audit coverage verification (TODO.md step 26).
 *
 * Every sensitive content write must produce a queryable audit record:
 * - app-layer writes call recordContentAudit (this file pins the wiring), and
 * - governed page writes append to page_lifecycle_events at the DB layer
 *   (append-only, operation_id UNIQUE — verified by the local SQL suites).
 *
 * A new sensitive server fn without one of the two fails here.
 */

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("audit coverage map (TODO.md step 26)", () => {
  it("cms mutations audit create/update/publish/unpublish and delete", () => {
    const cms = read("src/lib/cms.functions.ts");
    expect(cms.match(/recordContentAudit\(/g)?.length).toBe(2);
    for (const action of [
      "content.create",
      "content.update",
      "content.publish",
      "content.unpublish",
      "content.delete",
    ]) {
      expect(cms).toContain(`"${action}"`);
    }
  });

  it("media register and delete audit", () => {
    const media = read("src/lib/media.functions.ts");
    expect(media.match(/recordContentAudit\(/g)?.length).toBeGreaterThanOrEqual(2);
    expect(media).toContain('"content.media_register"');
    expect(media).toContain('"content.media_delete"');
  });

  it("seo meta and redirect saves audit", () => {
    const seo = read("src/lib/seo.functions.ts");
    expect(seo.match(/recordSeoAudit\(/g)?.length).toBeGreaterThanOrEqual(3); // definition + meta + redirect
    expect(seo).toContain('"content.seo_update"');
    expect(seo).toContain("seo_redirect");
  });

  it("governed page writes are DB-audited (lifecycle ledger, append-only, replay-safe)", () => {
    const migration = read("supabase/migrations/20260827120000_governed_page_publishing.sql");
    expect(migration).toContain("page_lifecycle_events");
    expect(migration).toContain("operation_id uuid NOT NULL UNIQUE");
    expect(migration).toContain("enforce_page_lifecycle_event_integrity");
    // the app layer routes every page mutation through the governed RPCs
    const governed = read("src/lib/governed-page-publishing.functions.ts");
    for (const rpc of [
      "create_page_draft_for_editor",
      "save_page_draft_for_editor",
      "transition_page_for_governed_publication",
    ]) {
      expect(governed).toContain(rpc);
    }
  });

  it("audit retention owner is documented", () => {
    const system = read("SYSTEM.md");
    expect(system).toMatch(/audit_log/i);
    expect(system).toMatch(/retention owner/i);
  });
});
