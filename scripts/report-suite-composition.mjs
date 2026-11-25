#!/usr/bin/env node
/**
 * Suite-composition report (FS-8) — implements the Phase 6 classifier v3
 * over tests/unit so the probe/mock/behavioral split is a repeatable
 * number instead of a one-off audit.
 *
 * Precedence: probe > mock > behavioral > other.
 *   probe      — reads repository content as text (readFileSync /
 *                readdirSync with a repo path literal: src/, supabase/,
 *                scripts/, .css, .md, routeTree) and asserts on that
 *                text; files that write their own temp fixtures
 *                (mkdtempSync) are excluded.
 *   mock       — injects a fake data layer (vi.mock, hand-rolled client
 *                literals with from:/rpc: backed by vi.fn,
 *                mockResolvedValue, vi.spyOn) and executes logic
 *                against it.
 *   behavioral — imports product/tooling code (static or dynamic) and
 *                asserts on executed results, with no source-text
 *                reading and no fake data layer.
 *   other      — none of the signals.
 *
 * Recorded baseline (Phase 6, on main @ d5e3cc71, 255 files):
 *   probe 118 · behavioral 110 · mock 18 · other 9
 * This reporter reproduces probe and behavioral exactly on that tree
 * (255 files, including tests/unit/lib/). The residual ±1 in
 * mock/other is sentry-init.test.ts: its only fake is a telemetry
 * module (vi.mock of lovable-error-reporting) — counted mock here by
 * the letter of the signal list; Phase 6's scan evidently read the
 * governing phrase "fake DATA layer" strictly and counted it other.
 *
 * Usage: node scripts/report-suite-composition.mjs [root]
 *   root defaults to the repository root (the parent of scripts/).
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = process.argv[2]
  ? resolve(process.argv[2])
  : resolve(dirname(fileURLToPath(import.meta.url)), "..");
const unitDir = join(root, "tests", "unit");

const PROBE_READ = /readFileSync|readdirSync/;
const PROBE_PATH = /src\/|supabase\/|scripts\/|\.css|\.md|routeTree/;
const SELF_FIXTURE = /mkdtempSync/;
const MOCK_SIGNALS = [
  /vi\.mock\(/,
  /mockResolvedValue/,
  /vi\.spyOn/,
  /from\s*:\s*(?:vi\.fn|\()/, // hand-rolled fake client literal
];
const PRODUCT_IMPORT =
  /(?:from\s+["'](?:@\/|\.\.?\/.+)|import\s*\(\s*["'](?:@\/|\.\.?\/.+))/;
const ASSERTS = /expect\(/;

function classify(source) {
  const isProbe =
    PROBE_READ.test(source) && PROBE_PATH.test(source) && !SELF_FIXTURE.test(source);
  if (isProbe) return "probe";
  const isMock =
    MOCK_SIGNALS.some((re) => re.test(source)) ||
    (/from\s*:/.test(source) && /rpc\s*:/.test(source) && /vi\.fn/.test(source));
  if (isMock) return "mock";
  if (PRODUCT_IMPORT.test(source) && ASSERTS.test(source)) return "behavioral";
  return "other";
}

function collectTestFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectTestFiles(full));
    else if (/\.test\.tsx?$/.test(entry.name)) out.push(full);
  }
  return out;
}

const files = collectTestFiles(unitDir).sort();
const counts = { probe: 0, behavioral: 0, mock: 0, other: 0 };
const byClass = { probe: [], behavioral: [], mock: [], other: [] };
for (const fullPath of files) {
  const cls = classify(readFileSync(fullPath, "utf8"));
  counts[cls]++;
  byClass[cls].push(relative(unitDir, fullPath));
}

console.log(`suite composition over ${files.length} files in ${unitDir}`);
console.log(
  `probe ${counts.probe} · behavioral ${counts.behavioral} · mock ${counts.mock} · other ${counts.other}`,
);
if (process.env.VERBOSE === "1") {
  for (const cls of ["probe", "behavioral", "mock", "other"]) {
    console.log(`\n[${cls}]`);
    for (const f of byClass[cls]) console.log(`  ${f}`);
  }
}
