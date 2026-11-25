#!/usr/bin/env node
/**
 * QUE scope guard (Phase 7 proposal P1 / Phase 8 FS-2) — Protect layer.
 *
 * Deterministic scope protection for a declared change. A branch declares
 * its scope in `change-scope.json` at the repo root:
 *
 *   { "type": "backend", "base": "origin/main", "ownerNote": "" }
 *
 * The guard diffs `<base>...HEAD` (plus untracked files) and matches every
 * changed path against `scope.config.json`:
 *
 *   exit 0 — every path is in scope for the declared type
 *   exit 1 — SCOPE VIOLATION: at least one path is forbidden or undeclared;
 *            each offending path is printed with the exact rule it broke
 *   exit 2 — SCOPE REVIEW REQUIRED: no violations, but at least one path
 *            needs a human (CSP/auth/RLS surfaces, edits to already-applied
 *            migrations, CI workflows). Distinct from both pass and fail.
 *
 * There is no warnings mode and no per-file allowlist escape hatch: the
 * escape hatch is declaring type "mixed" with an ownerNote a human reads.
 *
 * What this proves: that a diff, at the moment the check runs, touches only
 * paths its declared scope permits. What it does NOT prove: that in-scope
 * changes are correct, or that a forbidden-path change is wrong (it proves
 * "undeclared", not "incorrect"). It cannot see work done outside git.
 *
 * Usage: bun run check:scope   (or: node scripts/scope-guard/check-scope.mjs)
 * Optional env: SCOPE_BASE overrides the declaration's base ref.
 */
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

// ── Glob matching ──────────────────────────────────────────────────────────
// Semantics: `**` crosses `/`; `*` and `?` do not. A pattern containing no
// `/` also matches against the path's basename (so `.env*` and `*.md` work
// at any depth).

export function globToRegExp(glob) {
  let out = "";
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i];
    if (ch === "*") {
      if (glob[i + 1] === "*") {
        if (glob[i + 2] === "/") {
          out += "(?:.*/)?";
          i += 2;
        } else {
          out += ".*";
          i += 1;
        }
      } else {
        out += "[^/]*";
      }
    } else if (ch === "?") {
      out += "[^/]";
    } else {
      out += ch.replace(/[.+^${}()|[\]\\]/g, "\\$&");
    }
  }
  return new RegExp(`^${out}$`);
}

export function matchGlob(pattern, p) {
  const re = globToRegExp(pattern);
  if (re.test(p)) return true;
  if (!pattern.includes("/")) {
    const base = p.slice(p.lastIndexOf("/") + 1);
    return re.test(base);
  }
  return false;
}

function firstMatch(patterns, p) {
  for (let i = 0; i < patterns.length; i++) {
    if (matchGlob(patterns[i], p)) return i;
  }
  return -1;
}

// ── Evaluation (pure; unit-tested in tests/unit/scope-guard.test.ts) ──────
// entries: [{ status: "A" | "M" | "D" | "R" | "C", path: string }]
// A rename/copy counts as a modification of the destination path.

export function evaluatePaths(config, declaration, entries) {
  const violations = [];
  const reviews = [];
  const inScope = [];
  const type = declaration?.type;
  const typeRules = config.types?.[type];

  if (!typeRules) {
    violations.push({
      path: "change-scope.json",
      rule: "declaration.type",
      detail: `unknown or missing change type ${JSON.stringify(type ?? null)}`,
    });
    return { violations, reviews, inScope };
  }
  if (type === "mixed" && !(declaration.ownerNote ?? "").trim()) {
    violations.push({
      path: "change-scope.json",
      rule: "mixed.ownerNote",
      detail: 'type "mixed" requires a non-empty ownerNote explaining why both sides moved',
    });
  }

  const alwaysForbidden = config.alwaysForbidden ?? [];
  const humanReview = config.humanReview ?? [];
  const modifiedPrefixes = config.humanReviewModifiedPaths ?? [];

  for (const entry of entries) {
    const p = entry.path;
    if (p === "change-scope.json") {
      inScope.push(p);
      continue;
    }

    const af = firstMatch(alwaysForbidden, p);
    if (af >= 0) {
      violations.push({
        path: p,
        rule: `alwaysForbidden[${af}]`,
        detail: `matches ${JSON.stringify(alwaysForbidden[af])} — forbidden for every change type`,
      });
      continue;
    }

    let review = null;
    for (let i = 0; i < humanReview.length; i++) {
      if (matchGlob(humanReview[i].pattern, p)) {
        review = {
          path: p,
          rule: `humanReview[${i}]`,
          detail: humanReview[i].reason,
        };
        break;
      }
    }
    if (!review && (entry.status === "M" || entry.status === "R" || entry.status === "C")) {
      for (let i = 0; i < modifiedPrefixes.length; i++) {
        if (p.startsWith(modifiedPrefixes[i].prefix)) {
          review = {
            path: p,
            rule: `humanReviewModifiedPaths[${i}]`,
            detail: modifiedPrefixes[i].reason,
          };
          break;
        }
      }
    }
    if (review) {
      reviews.push(review);
      continue;
    }

    const fb = firstMatch(typeRules.forbid ?? [], p);
    if (fb >= 0) {
      violations.push({
        path: p,
        rule: `${type}.forbid[${fb}]`,
        detail: `matches ${JSON.stringify((typeRules.forbid ?? [])[fb])}`,
      });
      continue;
    }
    const al = firstMatch(typeRules.allow ?? [], p);
    if (al >= 0) {
      inScope.push(p);
      continue;
    }
    violations.push({
      path: p,
      rule: `${type}.allow`,
      detail: `not matched by any allow rule for type "${type}" (default deny)`,
    });
  }

  return { violations, reviews, inScope };
}

// ── CLI ────────────────────────────────────────────────────────────────────

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

function collectEntries(root, base) {
  const entries = [];
  const diff = git(["diff", "--name-status", `${base}...HEAD`], root);
  for (const line of diff.split("\n")) {
    if (!line.trim()) continue;
    const parts = line.split("\t");
    const status = parts[0].charAt(0);
    const p = status === "R" || status === "C" ? parts[2] : parts[1];
    if (p) entries.push({ status, path: p });
  }
  const untracked = git(["ls-files", "--others", "--exclude-standard"], root);
  for (const line of untracked.split("\n")) {
    if (line.trim()) entries.push({ status: "A", path: line.trim() });
  }
  return entries;
}

function main() {
  const root = path.resolve(HERE, "..", "..");
  const config = JSON.parse(fs.readFileSync(path.join(HERE, "scope.config.json"), "utf8"));
  const declPath = path.join(root, "change-scope.json");
  if (!fs.existsSync(declPath)) {
    console.error("SCOPE VIOLATION");
    console.error("  change-scope.json — missing scope declaration at the repo root");
    process.exit(1);
  }
  const declaration = JSON.parse(fs.readFileSync(declPath, "utf8"));
  const base = process.env.SCOPE_BASE || declaration.base || "origin/main";
  const entries = collectEntries(root, base);
  const { violations, reviews, inScope } = evaluatePaths(config, declaration, entries);

  console.log(
    `scope guard: type=${declaration.type} base=${base} — ${entries.length} changed path(s): ` +
      `${inScope.length} in scope, ${reviews.length} human review, ${violations.length} violation(s)`,
  );
  if (declaration.type === "mixed" && declaration.ownerNote) {
    console.log(`ownerNote: ${declaration.ownerNote}`);
  }
  for (const r of reviews) {
    console.log(`  REVIEW  ${r.path} — ${r.rule}: ${r.detail}`);
  }
  if (violations.length > 0) {
    console.error("SCOPE VIOLATION");
    for (const v of violations) {
      console.error(`  ${v.path} — forbidden for type "${declaration.type}" by rule ${v.rule} (${v.detail})`);
    }
    process.exit(1);
  }
  if (reviews.length > 0) {
    console.error("SCOPE REVIEW REQUIRED");
    console.error("  No violations, but the path(s) above need a human review before this change lands.");
    process.exit(2);
  }
  console.log("scope guard: OK");
  process.exit(0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
