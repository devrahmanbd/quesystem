import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import {
  validatePublishPayload,
  PublishBuilderPageInputSchema,
} from "@/lib/builder-publish.server";
import {
  BUILDER_TREE_SCHEMA_VERSION,
  MAX_BUILDER_TREE_BYTES,
  type BuilderTree,
} from "@/cms/blocks/builder-contract";
import type { Block } from "@/cms/blocks/registry";

const root = resolve(__dirname, "../..");
const migrationSql = readFileSync(
  resolve(root, "supabase/migrations/20260908000000_publish_governed_page_builder.sql"),
  "utf8",
);

function makeValidTree(): BuilderTree {
  return {
    schema_version: BUILDER_TREE_SCHEMA_VERSION,
    root: [
      {
        id: "sec-1",
        template: "landing",
        columns: [
          {
            id: "col-1",
            width: 24,
            depth: 1,
            blocks: [
              {
                id: "blk-1",
                type: "hero",
                props: {
                  title: "Welcome to QUE",
                  subtitle: "Enterprise booking system",
                  ctaLabel: "Book Now",
                  ctaHref: "https://que.qubickle.com/book",
                },
                customClasses: ["custom-hero-banner"],
                anchor: "welcome-section",
              },
            ],
          },
        ],
      },
    ],
    seo: {
      title: "Welcome to QUE",
      description: "Enterprise booking system",
    },
  };
}

describe("Step 96: Enterprise publish pipeline validation", () => {
  it("approves valid builder tree and yields flat blocks compatibility projection", () => {
    const tree = makeValidTree();
    const result = validatePublishPayload(tree);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tree.root.length).toBe(1);
      expect(result.flatBlocks.length).toBe(1);
      expect((result.flatBlocks[0] as Block).type).toBe("hero");
      expect((result.flatBlocks[0] as Extract<Block, { type: "hero" }>).props.title).toBe(
        "Welcome to QUE",
      );
    }
  });

  it("rejects oversized payloads (> 256 KB) with PAYLOAD_TOO_LARGE", () => {
    const tree = makeValidTree();
    // Inject large payload exceeding 256 KB
    const giantString = "A".repeat(300 * 1024);
    (tree.root[0].columns[0].blocks[0] as Extract<Block, { type: "hero" }>).props.subtitle =
      giantString;

    const result = validatePublishPayload(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("PAYLOAD_TOO_LARGE");
      expect(result.detail).toContain("exceeds maximum allowable limit");
    }
  });

  it("rejects malformed tree or schema violations with INVALID_SCHEMA", () => {
    const malformed = { schema_version: 0, root: "not-an-array" };
    const result = validatePublishPayload(malformed);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("INVALID_SCHEMA");
    }
  });

  it("rejects depth bombs (> 4 levels) with INVALID_SCHEMA", () => {
    const tree = makeValidTree();
    tree.root[0].columns[0].depth = 5; // exceeds max 4

    const result = validatePublishPayload(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("INVALID_SCHEMA");
      expect(result.detail).toContain("depth");
    }
  });

  it("rejects excessive section count (> 50)", () => {
    const tree = makeValidTree();
    // Populate 51 sections
    const baseSec = tree.root[0];
    tree.root = Array.from({ length: 51 }, (_, i) => ({
      ...baseSec,
      id: `sec-${i + 1}`,
    }));

    const result = validatePublishPayload(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("INVALID_SCHEMA");
      expect(result.detail).toContain("50");
    }
  });

  it("rejects unregistered block types with INVALID_BLOCK", () => {
    const tree = makeValidTree();
    (tree.root[0].columns[0].blocks[0] as unknown as { type: string }).type =
      "unregisteredMaliciousBlock";

    const result = validatePublishPayload(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      // Schema enum validation or closed vocabulary catches it
      expect(["INVALID_SCHEMA", "INVALID_BLOCK"]).toContain(result.code);
    }
  });

  it("rejects invalid block props failing registry schema", () => {
    const tree = makeValidTree();
    // richText requires string body
    tree.root[0].columns[0].blocks = [
      {
        id: "blk-rich",
        type: "richText",
        props: { body: 12345 as unknown as string }, // invalid: body must be string
      },
    ];

    const result = validatePublishPayload(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("INVALID_BLOCK");
      expect(result.detail).toContain("body");
    }
  });

  it("detects and rejects dangerous protocols (javascript:, data:, vbscript:) in block props", () => {
    const tree = makeValidTree();
    tree.root[0].columns[0].blocks[0].props = {
      title: "Harmless Title",
      ctaLabel: "Click Me",
      ctaHref: "javascript:alert(document.cookie)",
    };

    const result = validatePublishPayload(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("XSS_DETECTED");
      expect(result.detail).toContain("dangerous protocol");
    }
  });

  it("rejects data: URLs and vbscript: URLs in props", () => {
    const tree = makeValidTree();
    tree.root[0].columns[0].blocks[0].props = {
      title: "Harmless Title",
      imageUrl: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
    };

    const result = validatePublishPayload(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("XSS_DETECTED");
    }
  });

  it("rejects malicious custom classes with INVALID_SCHEMA or INVALID_BLOCK", () => {
    const tree = makeValidTree();
    tree.root[0].columns[0].blocks[0].customClasses = ["valid-class", "<script>alert(1)</script>"];

    const result = validatePublishPayload(tree);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(["INVALID_SCHEMA", "INVALID_BLOCK"]).toContain(result.code);
    }
  });

  it("validates publish input schema strictly", () => {
    expect(() =>
      PublishBuilderPageInputSchema.parse({
        pageId: "not-a-uuid",
        expectedVersion: -1,
        operationId: "not-a-uuid",
        title: "",
        builderTree: null,
      }),
    ).toThrow();

    const valid = PublishBuilderPageInputSchema.parse({
      pageId: "11111111-1111-4111-8111-111111111111",
      expectedVersion: 2,
      operationId: "22222222-2222-4222-8222-222222222222",
      title: "My Published Page",
      builderTree: makeValidTree(),
      note: "Release v2.0",
    });
    expect(valid.title).toBe("My Published Page");
    expect(valid.expectedVersion).toBe(2);
  });

  it("verifies the atomic database RPC contract in the migration", () => {
    expect(migrationSql).toContain(
      'CREATE OR REPLACE FUNCTION public."publish_governed_page_builder_atomic"',
    );
    expect(migrationSql).toContain("PERFORM pg_advisory_xact_lock");
    expect(migrationSql).toContain("page_publish_version_conflict");
    expect(migrationSql).toContain("page_publish_operation_conflict");
    expect(migrationSql).toContain("page_publish_replay_inconsistent");
    expect(migrationSql).toContain("INSERT INTO public.page_versions");
    expect(migrationSql).toContain("operation_version = p.operation_version + 1");
    expect(migrationSql).toContain("status = 'published'");
    expect(migrationSql).toContain("INSERT INTO public.page_lifecycle_events");
  });
});
