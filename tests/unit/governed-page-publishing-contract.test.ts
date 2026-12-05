import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  CreateGovernedPageInputSchema,
  GovernedBlocksSchema,
  SaveGovernedPageInputSchema,
  TransitionGovernedPageInputSchema,
  nextGovernedPageActions,
} from "@/lib/governed-page-publishing";

const root = resolve(__dirname, "../..");
const migration = readFileSync(
  resolve(root, "supabase/migrations/20260827120000_governed_page_publishing.sql"),
  "utf8",
);
const serverFn = readFileSync(
  resolve(root, "src/lib/governed-page-publishing.functions.ts"),
  "utf8",
);
const publicReader = readFileSync(resolve(root, "src/lib/pages.public.functions.ts"), "utf8");
const pagesRoute = readFileSync(
  resolve(root, "src/routes/_authenticated/dashboard.pages.tsx"),
  "utf8",
);
const authorityFixture = readFileSync(
  resolve(root, "tests/security/governed-page-publishing-authority.local.sql"),
  "utf8",
);
const authorityRunner = readFileSync(
  resolve(root, "scripts/run-p5-governed-page-publishing-authority-local.sh"),
  "utf8",
);
const packageJson = readFileSync(resolve(root, "package.json"), "utf8");
const capabilityRegistry = readFileSync(resolve(root, "src/lib/capability-registry.ts"), "utf8");
const permissionsServer = readFileSync(resolve(root, "src/lib/permissions.functions.ts"), "utf8");

const heroBlocks = [
  { id: "11111111-1111-4111-8111-111111111111", type: "hero", props: { title: "A page" } },
];
const baseCreateInput = {
  companyId: "22222222-2222-4222-8222-222222222222",
  slug: "landing",
  title: "Landing",
  blocks: heroBlocks,
  seo: {},
  operationId: "33333333-3333-4333-8333-333333333333",
};

describe("Phase 5 governed page publishing contract", () => {
  it("permits only the narrow draft-review-publication transition graph", () => {
    expect(nextGovernedPageActions("draft")).toEqual(["submit_for_review"]);
    expect(nextGovernedPageActions("in_review")).toEqual(["return_to_draft", "publish_reviewed"]);
    expect(nextGovernedPageActions("published")).toEqual([]);
    expect(
      TransitionGovernedPageInputSchema.parse({
        pageId: "44444444-4444-4444-8444-444444444444",
        expectedVersion: 1,
        operationId: "55555555-5555-4555-8555-555555555555",
        command: "return_to_draft",
        reason: "Needs a compliance correction.",
      }).command,
    ).toBe("return_to_draft");
    expect(() =>
      TransitionGovernedPageInputSchema.parse({
        pageId: "44444444-4444-4444-8444-444444444444",
        expectedVersion: 1,
        operationId: "55555555-5555-4555-8555-555555555555",
        command: "return_to_draft",
      }),
    ).toThrow("return reason");
  });

  it("accepts typed presentational blocks but fences deferred capture and markup blocks", () => {
    expect(CreateGovernedPageInputSchema.parse(baseCreateInput).blocks).toEqual(heroBlocks);
    expect(
      SaveGovernedPageInputSchema.parse({
        ...baseCreateInput,
        pageId: "44444444-4444-4444-8444-444444444444",
        expectedVersion: 1,
      }).blocks,
    ).toEqual(heroBlocks);
    expect(() =>
      GovernedBlocksSchema.parse([
        { id: "66666666-6666-4666-8666-666666666666", type: "form", props: { fields: [] } },
      ]),
    ).toThrow("not enabled");
    expect(() =>
      GovernedBlocksSchema.parse([
        {
          id: "77777777-7777-4777-8777-777777777777",
          type: "shortcode",
          props: { code: "[booking]" },
        },
      ]),
    ).toThrow("not enabled");
  });

  it("uses repository-correct page capabilities and revokes built-in staff authority", () => {
    expect(migration).toContain("public.permissions (key, category, description)");
    expect(migration).toContain("('pages.edit', 'pages'");
    expect(migration).toContain("('pages.publish', 'pages'");
    expect(migration).toContain("public.role_permissions (role, permission_key)");
    expect(migration).toContain("role = 'staff'::public.app_role");
    expect(migration).toContain("permission_key IN ('pages.edit', 'pages.publish')");
    expect(migration).toContain("public.has_permission(auth.uid(), 'pages.edit'");
    expect(migration).toContain("public.has_permission(auth.uid(), required_permission");
    expect(migration).not.toContain("permission_id");
  });

  it("makes privileged page writes atomic, versioned, replay-safe, and audit-backed", () => {
    expect(migration).toContain(
      "ADD COLUMN IF NOT EXISTS operation_version integer NOT NULL DEFAULT 1",
    );
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.page_lifecycle_events");
    expect(migration).toContain("operation_id uuid NOT NULL UNIQUE");
    expect(migration).toContain("page_create_replay_inconsistent");
    expect(migration).toContain("page_save_replay_inconsistent");
    expect(migration).toContain("page_transition_replay_inconsistent");
    expect(migration).toContain("page_transition_version_conflict");
    expect(migration).toContain("REVOKE INSERT, UPDATE, DELETE ON public.pages FROM authenticated");
    expect(migration).toContain(
      "REVOKE INSERT, UPDATE, DELETE ON public.page_versions FROM authenticated",
    );
    expect(serverFn).toContain('"create_page_draft_for_editor"');
    expect(serverFn).toContain('"save_page_draft_for_editor"');
    expect(serverFn).toContain('"transition_page_for_governed_publication"');
    expect(serverFn).toContain("operationError");
  });

  it("keeps public reads pinned to a published version while review data remains governed", () => {
    expect(migration).toContain("p.published_version_id = page_versions.id");
    expect(migration).toContain("JOIN public.page_versions v ON v.id = p.published_version_id");
    expect(migration).toContain("REVOKE SELECT ON public.pages FROM anon");
    expect(migration).toContain("REVOKE SELECT ON public.page_versions FROM anon");
    expect(migration).toContain("GRANT SELECT ON public.published_pages TO anon, authenticated");
    expect(migration).not.toContain("published_version_id IS NOT NULL\n    OR public.has_role");
    expect(publicReader).toContain('from("published_pages")');
    expect(publicReader).not.toContain('from("page_versions")');
    expect(migration).toContain("public.has_permission(auth.uid(), 'pages.publish', company_id)");
  });

  it("keeps lifecycle audit rows immutable and foreign-row consistent", () => {
    expect(migration).toContain(
      "CREATE OR REPLACE FUNCTION public.enforce_page_lifecycle_event_integrity()",
    );
    expect(migration).toContain("page_lifecycle_event_immutable");
    expect(migration).toContain("page_lifecycle_event_company_mismatch");
    expect(migration).toContain("page_lifecycle_event_version_mismatch");
    expect(migration).toContain(
      "BEFORE INSERT OR UPDATE OR DELETE ON public.page_lifecycle_events",
    );
    expect(migration).toContain(
      "REVOKE ALL ON public.page_lifecycle_events FROM PUBLIC, anon, authenticated, service_role",
    );
    expect(migration).toContain("GRANT SELECT ON public.page_lifecycle_events TO service_role");
    expect(migration).not.toContain("GRANT ALL ON public.page_lifecycle_events TO service_role");
  });

  it("uses a capability-aware canonical UI and ships a guarded disposable authority harness", () => {
    expect(capabilityRegistry).toContain('"pages.edit"');
    expect(capabilityRegistry).toContain('"pages.publish"');
    expect(capabilityRegistry).toContain('prefix: "/dashboard/pages"');
    expect(capabilityRegistry).toContain('requirement: ["pages.edit", "pages.publish"]');
    expect(permissionsServer).toContain(
      'supabaseAdmin.from("companies").select("id").eq("owner_id", context.userId)',
    );
    expect(permissionsServer).toContain('roleSet.add("owner")');
    expect(pagesRoute).toContain('has("pages.edit")');
    expect(pagesRoute).toContain('has("pages.publish")');
    expect(pagesRoute).toContain("hasDeferredBlock");
    expect(pagesRoute).toContain('kind !== "form" && kind !== "shortcode"');
    expect(pagesRoute).toContain("Governed pages");
    expect(authorityFixture).toContain("p5-disposable");
    expect(authorityFixture).toContain("BEGIN;");
    expect(authorityFixture).toContain("ROLLBACK;");
    expect(authorityFixture).toContain("P5_LOCAL_GOVERNED_PAGE_PUBLISHING_AUTHORITY_OK");
    expect(authorityRunner).toContain("SECURITY_TEST_TARGET=p5-local-disposable");
    expect(authorityRunner).toContain("P5_LOCAL_DATABASE_URL");
    expect(authorityRunner).toContain("localhost, 127.0.0.1, or ::1 PostgreSQL host");
    expect(authorityRunner).toContain(
      "transition_page_for_governed_publication(uuid,integer,uuid,text,text)",
    );
    expect(packageJson).toContain('"test:security:governed-page-publishing-local"');
  });
});
