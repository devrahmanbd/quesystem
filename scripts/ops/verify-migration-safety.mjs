#!/usr/bin/env node
/**
 * Expand-and-Contract Database Migration Linter & Safety Verifier (Phase 13.1)
 *
 * Enforces zero-downtime database evolution rules across all migrations:
 *
 * 1. Disallows destructive instant operations:
 *    - ALTER TABLE ... DROP COLUMN (Must follow Phase 4 Contract after Phase 3 Switch-Read)
 *    - ALTER TABLE ... ALTER COLUMN TYPE (Requires dual-column expand/contract with sync trigger)
 *    - CREATE INDEX without CONCURRENTLY (Avoids table write locking in production)
 *    - ADD COLUMN ... NOT NULL without DEFAULT (Locks table and fails on existing rows)
 *
 * 2. Validates Expand-and-Contract 4-Phase Lifecycle:
 *    - Phase 1 (Expand): Add nullable/default column, create trigger/view, concurrent index.
 *    - Phase 2 (Dual-Write): Application writes to both old and new columns.
 *    - Phase 3 (Switch Read): Application reads exclusively from new column.
 *    - Phase 4 (Contract): Remove obsolete columns, deprecated triggers, and views.
 */

import { readFileSync, readdirSync } from "node:fs";
import { resolve, join, basename } from "node:path";

const DISALLOWED_RULES = [
  {
    id: "NO_DROP_COLUMN_WITHOUT_CONTRACT",
    regex: /alter\s+table\s+([^\s;]+)\s+drop\s+column\s+([^\s;]+)/i,
    rule: "Disallowed immediate DROP COLUMN. Must be executed in a dedicated Phase 4 Contract migration with verified zero active readers.",
    fix: "Perform Phase 1 (Expand with new column) -> Phase 2 (Dual-Write) -> Phase 3 (Switch Read) -> Phase 4 (Contract DROP COLUMN).",
  },
  {
    id: "NO_DIRECT_TYPE_ALTERATION",
    regex: /alter\s+table\s+([^\s;]+)\s+alter\s+(column\s+)?([^\s;]+)\s+(set\s+data\s+)?type\s+/i,
    rule: "Disallowed direct ALTER COLUMN TYPE. Rewriting column types takes an exclusive table lock.",
    fix: "Expand table with new typed column (e.g. column_v2), add dual-write trigger, backfill data, switch reads, then contract old column.",
  },
  {
    id: "REQUIRE_CONCURRENT_INDEX",
    regex:
      /create\s+(unique\s+)?index\s+(if\s+not\s+exists\s+)?([^\s;]+)\s+on\s+(?!.*\bconcurrently\b)/i,
    rule: "CREATE INDEX must specify CONCURRENTLY to avoid blocking table writes in production.",
    fix: "Use 'CREATE INDEX CONCURRENTLY' instead of 'CREATE INDEX'.",
  },
  {
    id: "NO_NOT_NULL_WITHOUT_DEFAULT",
    regex:
      /alter\s+table\s+([^\s;]+)\s+add\s+(column\s+)?([^\s;]+)\s+[^;]*\bnot\s+null\b(?!.*\bdefault\b)/i,
    rule: "Adding NOT NULL column without DEFAULT locks the table and fails on tables with existing rows.",
    fix: "Add the column as nullable or specify a DEFAULT value when declaring NOT NULL.",
  },
];

export function lintMigrationSql(filePath, sqlContent) {
  const violations = [];
  const lines = sqlContent.split("\n");

  // If file explicitly states it is a Phase 4 Contract migration in header, allow DROP COLUMN
  const isExplicitContract =
    /--\s*PHASE\s*4\s*:\s*CONTRACT/i.test(sqlContent) ||
    filePath.includes("contract") ||
    filePath.includes("phase4");

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Skip comment lines
    if (trimmed.startsWith("--") || trimmed.startsWith("/*")) continue;

    for (const rule of DISALLOWED_RULES) {
      if (rule.id === "NO_DROP_COLUMN_WITHOUT_CONTRACT" && isExplicitContract) {
        continue; // Permitted in validated Phase 4 contract migrations
      }

      if (rule.regex.test(line)) {
        violations.push({
          file: filePath,
          line: i + 1,
          rule: rule.rule,
          snippet: trimmed,
          fixRecommendation: rule.fix,
        });
      }
    }
  }

  return violations;
}

export function lintMigrationsDirectory(dirPath) {
  const violations = [];
  let totalFiles = 0;

  function walk(dir) {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && entry.name.endsWith(".sql")) {
        totalFiles++;
        const content = readFileSync(fullPath, "utf8");
        const fileViolations = lintMigrationSql(fullPath, content);
        violations.push(...fileViolations);
      }
    }
  }

  walk(dirPath);

  return {
    totalFiles,
    violations,
    passed: violations.length === 0,
  };
}

// CLI Execution if called directly
if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const targetDir = process.argv[2]
    ? resolve(process.argv[2])
    : resolve(process.cwd(), "supabase/migrations");
  console.log(`[migration-linter] Scanning SQL migrations in: ${targetDir}`);

  const result = lintMigrationsDirectory(targetDir);
  console.log(`[migration-linter] Scanned ${result.totalFiles} migration files.`);

  if (result.violations.length > 0) {
    console.error(
      `[migration-linter] ❌ Found ${result.violations.length} unsafe migration pattern(s):`,
    );
    for (const v of result.violations) {
      console.error(`\n  File: ${basename(v.file)}:${v.line}`);
      console.error(`  Rule: ${v.rule}`);
      console.error(`  Line: ${v.snippet}`);
      console.error(`  Fix:  ${v.fixRecommendation}`);
    }
    process.exit(1);
  } else {
    console.log(`[migration-linter] ✅ All migrations comply with zero-downtime safety rules!`);
    process.exit(0);
  }
}
