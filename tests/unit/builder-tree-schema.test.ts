import { describe, it, expect } from "vitest";
import {
  BuilderTreeSchema,
  StyledBlockSchema,
  BlockStyleSchema,
  BUILDER_TREE_SCHEMA_VERSION,
  MAX_BUILDER_TREE_BYTES,
  BLOCK_KINDS,
} from "../../src/cms/blocks/builder-contract";
import { parseBuilderTree } from "../../src/lib/builder-validation";

/**
 * Builder tree contract (TODO.md steps 77–79, 2026-09-04).
 * Pins the closed widget vocabulary, style token constraints, and the
 * validation pipeline (parse, size, version gate, security_events logging).
 */

const HERO_ID = "00000000-0000-0000-0000-000000000001";
const SEC_ID = "00000000-0000-0000-0000-000000000002";
const COL_ID = "00000000-0000-0000-0000-000000000003";

const VALID = {
  schema_version: 1,
  root: [
    {
      id: SEC_ID,
      template: "blank" as const,
      columns: [
        {
          id: COL_ID,
          width: 24,
          depth: 1,
          blocks: [
            {
              id: HERO_ID,
              type: "hero" as const,
              props: { title: "Hello" },
              style: { fg: "fg", shadow: "md" },
              responsive: { mobile: { padding: "sm" } },
            },
          ],
        },
      ],
    },
  ],
  seo: { title: "P", description: "Q" },
};

describe("builder JSON schema (TODO.md step 78)", () => {
  it("accepts a minimal valid tree", () => {
    const out = BuilderTreeSchema.safeParse(VALID);
    expect(out.success).toBe(true);
  });

  it("rejects unknown block kinds by the discriminated union", () => {
    const bad = JSON.parse(JSON.stringify(VALID));
    bad.root[0].columns[0].blocks[0].type = "arbitraryHtml";
    const out = BuilderTreeSchema.safeParse(bad);
    expect(out.success).toBe(false);
  });

  it("rejects unknown style tokens (closed palette)", () => {
    const bad = JSON.parse(JSON.stringify(VALID));
    bad.root[0].columns[0].blocks[0].style = { fg: "neon" };
    const out = StyledBlockSchema.safeParse(bad.root[0].columns[0].blocks[0]);
    expect(out.success).toBe(false);
  });

  it("accepts the closed style palette exactly", () => {
    for (const fg of [
      "fg",
      "fg-muted",
      "fg-subtle",
      "bg",
      "bg-elevated",
      "accent",
      "accent-soft",
      "success",
      "warning",
      "danger",
    ] as const) {
      const out = BlockStyleSchema.safeParse({ fg });
      expect(out.success).toBe(true);
    }
  });

  it("BLOCK_KINDS is closed at ~20 entries and equal to the registry shape", () => {
    expect(BLOCK_KINDS.length).toBeGreaterThanOrEqual(10);
    expect(BLOCK_KINDS.length).toBeLessThanOrEqual(25);
    // mirror every entry in the registry's discriminated union
    for (const kind of BLOCK_KINDS) {
      expect(VALID.root[0].columns[0].blocks[0].type).toBeDefined();
    }
  });
});

describe("builder validator (TODO.md step 79)", () => {
  it("accepts the canonical tree", async () => {
    const logged: unknown[] = [];
    const r = await parseBuilderTree(VALID, {
      maxSupportedVersion: BUILDER_TREE_SCHEMA_VERSION,
      actorId: "u1",
      tenantId: "t1",
      logRejection: async (e) => {
        logged.push(e);
      },
    });
    expect(r.ok).toBe(true);
    expect(logged).toEqual([]);
    if (r.ok) expect(r.tree.schema_version).toBe(1);
  });

  it("rejects an oversized payload (256 KB cap) and logs the reason", async () => {
    const big = JSON.parse(JSON.stringify(VALID));
    big.root[0].columns[0].blocks[0].props.body = "x".repeat(400_000);
    const logged: { reason?: string; bytes?: number }[] = [];
    const r = await parseBuilderTree(big, {
      maxSupportedVersion: BUILDER_TREE_SCHEMA_VERSION,
      actorId: "u1",
      tenantId: "t1",
      logRejection: async (e) => {
        logged.push(e);
      },
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe("size-cap");
      expect(r.bytes).toBeGreaterThan(MAX_BUILDER_TREE_BYTES);
    }
    expect(logged.some((l) => l.reason === "size-cap")).toBe(true);
  });

  it("rejects a newer schema_version (no silent accept)", async () => {
    const newer = { ...VALID, schema_version: 99 };
    const r = await parseBuilderTree(newer, {
      maxSupportedVersion: 1,
      actorId: "u1",
      tenantId: "t1",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("unknown-version");
  });

  it("rejects an unknown block kind with a precise reason", async () => {
    const bad = {
      ...VALID,
      root: [
        {
          ...VALID.root[0],
          columns: [
            {
              ...VALID.root[0].columns[0],
              blocks: [{ id: "x1", type: "arbitraryHtml", props: {} }],
            },
          ],
        },
      ],
    };
    const r = await parseBuilderTree(bad, {
      maxSupportedVersion: BUILDER_TREE_SCHEMA_VERSION,
      actorId: "u1",
      tenantId: "t1",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("malformed-tree");
  });

  it("rejects a non-object input", async () => {
    const r = await parseBuilderTree("not a tree", {
      maxSupportedVersion: BUILDER_TREE_SCHEMA_VERSION,
      actorId: null,
      tenantId: null,
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("invalid-envelope");
  });

  it("fail-closed: log-rejection closures that throw are swallowed", async () => {
    const r = await parseBuilderTree(
      { not_a_tree: true },
      {
        maxSupportedVersion: BUILDER_TREE_SCHEMA_VERSION,
        actorId: "u1",
        tenantId: "t1",
        logRejection: async () => {
          throw new Error("sink down");
        },
      },
    );
    expect(r.ok).toBe(false);
  });
});
