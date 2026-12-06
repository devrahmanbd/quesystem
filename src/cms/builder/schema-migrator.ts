import {
  BuilderTreeSchema,
  type BuilderTree,
  createDefaultGlobalStyles,
} from "@/cms/blocks/builder-contract";

/**
 * Step 121: Block-Schema Migration Chain.
 *
 * Rules:
 * 1. Monotonic schema versioning (v1 -> v2 -> ...).
 * 2. Transformer chain applies incremental, deterministic migrations.
 * 3. Lossless & idempotent: running migrations on an already migrated tree is a no-op.
 * 4. Unknown future versions fail safe to a read-only state, preserving data without overwriting.
 */

export const CURRENT_BUILDER_SCHEMA_VERSION = 2;

export interface MigrationSuccessResult {
  ok: true;
  readOnly: false;
  upgraded: boolean;
  fromVersion: number;
  toVersion: number;
  tree: BuilderTree;
}

export interface MigrationReadOnlyResult {
  ok: false;
  readOnly: true;
  fromVersion: number;
  toVersion: number;
  tree?: BuilderTree;
  reason: string;
}

export type MigrationResult = MigrationSuccessResult | MigrationReadOnlyResult;

type VersionMigrator = (tree: Record<string, unknown>) => Record<string, unknown>;

/**
 * Migration from v1 to v2:
 * - Upgrades schema_version to 2.
 * - Backfills globalStyles with factory defaults if not already present.
 * - Normalizes section containers and column width/depth defaults.
 */
export const migrateV1ToV2: VersionMigrator = (rawTree) => {
  const root: Record<string, unknown>[] = Array.isArray(rawTree.root) ? rawTree.root : [];

  const upgradedSections = root.map((sec, sIdx: number) => {
    const rawColumns: Record<string, unknown>[] = Array.isArray(sec.columns) ? sec.columns : [];
    const defaultColWidth = Math.max(1, Math.floor(24 / Math.max(1, rawColumns.length)));

    const upgradedColumns = rawColumns.map((col, cIdx: number) => ({
      id: col.id || `col_${sIdx}_${cIdx}`,
      width: typeof col.width === "number" ? col.width : defaultColWidth,
      depth: typeof col.depth === "number" ? col.depth : 1,
      verticalAlign: col.verticalAlign || "top",
      blocks: Array.isArray(col.blocks) ? col.blocks : [],
    }));

    return {
      id: sec.id || `sec_${sIdx}`,
      template: sec.template || "blank",
      containerWidth: sec.containerWidth || "boxed",
      gap: sec.gap || "md",
      verticalAlign: sec.verticalAlign || "top",
      columns: upgradedColumns,
    };
  });

  return {
    ...rawTree,
    schema_version: 2,
    root: upgradedSections,
    globalStyles: rawTree.globalStyles || createDefaultGlobalStyles(),
    seo: rawTree.seo || undefined,
  };
};

export const MIGRATION_CHAIN: Record<number, VersionMigrator> = {
  1: migrateV1ToV2,
};

/**
 * Execute schema migration chain on an incoming raw tree object.
 */
export function migrateBuilderTree(rawInput: unknown): MigrationResult {
  if (!rawInput || typeof rawInput !== "object") {
    return {
      ok: false,
      readOnly: true,
      fromVersion: 0,
      toVersion: CURRENT_BUILDER_SCHEMA_VERSION,
      reason: "Invalid input: payload must be a non-null JSON object.",
    };
  }

  const raw = rawInput as Record<string, unknown>;
  const version = typeof raw.schema_version === "number" ? raw.schema_version : 1;

  // Unknown future version: fail safe to read-only notice to protect against data corruption
  if (version > CURRENT_BUILDER_SCHEMA_VERSION) {
    return {
      ok: false,
      readOnly: true,
      fromVersion: version,
      toVersion: CURRENT_BUILDER_SCHEMA_VERSION,
      reason: `Document schema version (v${version}) is newer than the editor's supported version (v${CURRENT_BUILDER_SCHEMA_VERSION}). Opened in read-only mode to prevent data corruption.`,
    };
  }

  let currentTree = { ...raw };
  let currentVersion = version;
  let upgraded = false;

  // Sequentially apply transformers up to CURRENT_BUILDER_SCHEMA_VERSION
  while (currentVersion < CURRENT_BUILDER_SCHEMA_VERSION) {
    const migrator = MIGRATION_CHAIN[currentVersion];
    if (!migrator) {
      return {
        ok: false,
        readOnly: true,
        fromVersion: version,
        toVersion: CURRENT_BUILDER_SCHEMA_VERSION,
        reason: `Missing migration transformer from v${currentVersion} to v${currentVersion + 1}.`,
      };
    }

    currentTree = migrator(currentTree);
    currentVersion += 1;
    upgraded = true;
  }

  // Parse against BuilderTreeSchema (allowing v1 and v2)
  const parseResult = BuilderTreeSchema.safeParse(currentTree);
  if (!parseResult.success) {
    const firstIssue = parseResult.error.issues[0];
    return {
      ok: false,
      readOnly: true,
      fromVersion: version,
      toVersion: CURRENT_BUILDER_SCHEMA_VERSION,
      reason: `Schema validation failed after migration: ${firstIssue?.path.join(".")} — ${firstIssue?.message}`,
    };
  }

  return {
    ok: true,
    readOnly: false,
    upgraded,
    fromVersion: version,
    toVersion: currentVersion,
    tree: parseResult.data,
  };
}
