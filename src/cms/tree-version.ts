import { z } from "zod";
import { BlocksSchema, type Block } from "@/cms/blocks/registry";

/**
 * Builder tree versioning (TODO.md step 9, ADR 2026-09-04-builder-state-model).
 *
 * The single persisted builder format is a typed block tree: `Block[]` per the
 * locked registry schema, wrapped in a versioned envelope. Rules:
 *
 * 1. `schema_version` is monotonic. The current version is always
 *    `BUILDER_TREE_SCHEMA_VERSION`; it only ever increments, in the same commit
 *    as the migration transformer + round-trip tests (TODO.md step 121).
 * 2. Migrations form a pure, ordered transformer chain v(n) → v(n+1). A tree may
 *    only move forward one registered step at a time; chains compose.
 * 3. Fail-safe: an unknown (higher) version, an unregistered (lower/skipped)
 *    version, or a structurally invalid tree is REJECTED with a typed reason —
 *    callers must surface a read-only notice, never guess (step 121).
 * 4. Legacy `{ sections: [...] }` documents are NOT this format; they are
 *    normalized at the public read path by `builder-normalize.ts` and retire at
 *    builder parity (ADR).
 */

export const BUILDER_TREE_SCHEMA_VERSION = 1 as const;

export const VersionedTreeSchema = z.object({
  schema_version: z.number().int().positive(),
  tree: BlocksSchema,
});
export type VersionedTree = z.infer<typeof VersionedTreeSchema>;

export type TreeParseResult =
  | { ok: true; version: number; tree: Block[] }
  | {
      ok: false;
      reason: "invalid-envelope" | "invalid-tree" | "unknown-version" | "unregistered-version";
      detail: string;
    };

/** A pure transformer from one schema version to the next. */
export type TreeMigration = {
  from: number;
  to: number;
  /** Human-readable summary; becomes the revision note when a migration writes. */
  summary: string;
  transform: (tree: Block[]) => Block[];
};

/**
 * Registered migrations, ordered. Empty at schema v1 — entries are appended in
 * the same commit that bumps `BUILDER_TREE_SCHEMA_VERSION`, each covered by
 * round-trip tests in `tests/unit/tree-version.test.ts`.
 */
export const TREE_MIGRATIONS: readonly TreeMigration[] = [];

/** Strict parse of the versioned envelope. Accepts a bare tree as v1 (documented convenience for the current version only). */
export function parseVersionedTree(input: unknown): TreeParseResult {
  const envelope =
    input !== null &&
    typeof input === "object" &&
    "schema_version" in (input as Record<string, unknown>)
      ? input
      : { schema_version: BUILDER_TREE_SCHEMA_VERSION, tree: input };

  const envelopeParsed = VersionedTreeSchema.shape.schema_version.safeParse(
    (envelope as Record<string, unknown>).schema_version,
  );
  if (!envelopeParsed.success) {
    return {
      ok: false,
      reason: "invalid-envelope",
      detail: "schema_version must be a positive integer",
    };
  }
  const version = envelopeParsed.data;

  if (version > BUILDER_TREE_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: "unknown-version",
      detail: `Tree schema v${version} was written by a newer build (current v${BUILDER_TREE_SCHEMA_VERSION}). Open read-only.`,
    };
  }
  if (version < BUILDER_TREE_SCHEMA_VERSION) {
    const migratable = TREE_MIGRATIONS.some((m) => m.from === version);
    if (!migratable) {
      return {
        ok: false,
        reason: "unregistered-version",
        detail: `Tree schema v${version} has no registered migration path to v${BUILDER_TREE_SCHEMA_VERSION}.`,
      };
    }
  }

  const treeParsed = BlocksSchema.safeParse((envelope as Record<string, unknown>).tree);
  if (!treeParsed.success) {
    return {
      ok: false,
      reason: "invalid-tree",
      detail: treeParsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; "),
    };
  }
  return { ok: true, version, tree: treeParsed.data };
}

/** Pure migration application: exactly one registered forward step per call. */
export function applyTreeMigration(tree: Block[], migration: TreeMigration): Block[] {
  if (migration.to !== migration.from + 1) {
    throw new Error(
      `Tree migration ${migration.from}->${migration.to} must be a single forward step`,
    );
  }
  return migration.transform(tree);
}

/** Migrate a parsed tree to the current version through the registered chain. */
export function migrateToCurrent(
  parsed: Extract<TreeParseResult, { ok: true }>,
  migrations: readonly TreeMigration[] = TREE_MIGRATIONS,
): TreeParseResult {
  let tree = parsed.tree;
  let version = parsed.version;
  while (version < BUILDER_TREE_SCHEMA_VERSION) {
    const step = migrations.find((m) => m.from === version);
    if (!step) {
      return {
        ok: false,
        reason: "unregistered-version",
        detail: `No registered migration from v${version} while current is v${BUILDER_TREE_SCHEMA_VERSION}.`,
      };
    }
    tree = applyTreeMigration(tree, step);
    const validated = BlocksSchema.safeParse(tree);
    if (!validated.success) {
      return {
        ok: false,
        reason: "invalid-tree",
        detail: `Migration v${version}->v${step.to} (${step.summary}) produced an invalid tree.`,
      };
    }
    tree = validated.data;
    version = step.to;
  }
  return { ok: true, version, tree };
}

/** Convenience: parse, then migrate forward when possible. */
export function loadTree(input: unknown): TreeParseResult {
  const parsed = parseVersionedTree(input);
  return parsed.ok && parsed.version < BUILDER_TREE_SCHEMA_VERSION
    ? migrateToCurrent(parsed)
    : parsed;
}
