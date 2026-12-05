import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  validatePhase8Page as validatePhase8PageContent,
  type Phase8Page,
  type Phase8ValidationResult,
} from "./phase-8-content-contract";

/**
 * Server-only Phase 8 content entry points: these read the governed
 * markdown files from disk, so they live in a `.server.ts` module with
 * static node imports (never in the client bundle). Behaviour matches
 * the previous lazy-require implementation exactly: the file is read
 * from `<cwd>/docs/marketing-content/<page>.md`, a missing file throws,
 * and the result carries the resolved absolute path.
 */
const PAGES: Phase8Page[] = ["documentation", "resources"];

function fileFor(page: Phase8Page): string {
  return join(process.cwd(), "docs", "marketing-content", `${page}.md`);
}

export function validatePhase8Page(page: Phase8Page, content?: string): Phase8ValidationResult {
  if (content !== undefined) return validatePhase8PageContent(page, content);
  const filePath = fileFor(page);
  const result = validatePhase8PageContent(page, readFileSync(filePath, "utf8"));
  return { ...result, filePath };
}

export function validateAllPhase8Pages(): Phase8ValidationResult[] {
  // Build-gate path: reads each file from disk.
  return PAGES.map((page) => validatePhase8Page(page));
}

export function assertPhase8Content(): void {
  const results = validateAllPhase8Pages();
  const failures = results.flatMap((result) =>
    result.errors.map((error) => `${result.page}: ${error}`),
  );
  if (failures.length > 0)
    throw new Error(`Phase 8 content validation failed:\n${failures.join("\n")}`);
}
