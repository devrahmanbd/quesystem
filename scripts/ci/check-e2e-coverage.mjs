#!/usr/bin/env node
// E2E/security coverage inventory gate (docs/ci-test-coverage.md).
//
// Fails if:
//   - a tests/e2e/*.spec.ts is excluded from the gated chromium
//     project (visual-fixture / standalone-env / editor-fixtures in
//     playwright.config.ts) but not named in docs/ci-test-coverage.md
//     with a reason, or
//   - a tests/security/*.local.sql proof or *.local.py/.mjs harness is
//     not wired into a CI runner (run-core-merge-disposable.sh lists,
//     release-gate.yml) and not named in the coverage doc.
//
// Purpose: no silent skips. New tests must be wired or documented.
import { readdirSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (p) => readFileSync(join(root, p), "utf8");

const config = read("playwright.config.ts");
const doc = read("docs/ci-test-coverage.md");
const gateScript = read("scripts/run-core-merge-disposable.sh");
const workflow = read(".github/workflows/release-gate.yml");

function specList(constName) {
  const m = config.match(new RegExp(`const ${constName} =\\s*/e2e\\\\/\\(([^)]+)\\)`));
  if (!m) throw new Error(`playwright.config.ts: ${constName} not found — update this checker`);
  return m[1].split("|");
}

const excluded = new Set([
  ...specList("VISUAL_FIXTURE_SPECS"),
  ...specList("STANDALONE_ENV_SPECS"),
  ...specList("EDITOR_FIXTURE_SPECS"),
]);

const failures = [];

for (const file of readdirSync(join(root, "tests/e2e")).filter((f) => f.endsWith(".spec.ts"))) {
  const name = file.replace(/\.spec\.ts$/, "");
  if (excluded.has(name) && !doc.includes(name)) {
    failures.push(
      `tests/e2e/${file} is excluded from the gated project but not documented in docs/ci-test-coverage.md`,
    );
  }
}
for (const name of excluded) {
  if (!readdirSync(join(root, "tests/e2e")).includes(`${name}.spec.ts`)) {
    failures.push(`playwright.config.ts excludes ${name}.spec.ts but the file does not exist`);
  }
}

for (const file of readdirSync(join(root, "tests/security"))) {
  const proof = file.match(/^(.+)\.local\.sql$/);
  const harness = file.match(/^(.+)\.local\.(py|mjs)$/);
  if (proof) {
    const name = proof[1];
    if (!gateScript.includes(name) && !doc.includes(name)) {
      failures.push(`tests/security/${file} is not in the disposable gate and not documented`);
    }
  } else if (harness) {
    const name = harness[1];
    if (!gateScript.includes(name) && !workflow.includes(file) && !doc.includes(name)) {
      failures.push(`tests/security/${file} has no CI runner and is not documented`);
    }
  }
}

if (failures.length > 0) {
  console.error("E2E/security coverage inventory FAILED:");
  for (const f of failures) console.error(`  - ${f}`);
  console.error("Wire the test into CI or document why not in docs/ci-test-coverage.md.");
  process.exit(1);
}
console.log(
  `Coverage inventory OK: ${excluded.size} excluded e2e specs documented; all security proofs/harnesses wired or documented.`,
);
