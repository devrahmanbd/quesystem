#!/usr/bin/env node
/**
 * QUE scope guard (Phase 7 proposal P1 / Phase 8 FS-2) — Protect layer.
 *
 * Deterministic scope protection for a declared change. A branch declares
 * its scope in `change-scope.json` at the repo root:
 *
 *   { "type": "backend", "base": "origin/main", "ownerNote": "" }
 *
 * Per-agent declarations: SCOPE_DECLARATION selects an agent-specific
 * declaration file inside the repo (e.g. `.scope/muse.json`); each agent
 * owns its own file and the caller selects it explicitly — the guard never
 * infers an agent from a branch name. Unset, the guard reads the legacy
 * root `change-scope.json` exactly as before. An explicit selection that
 * is missing, malformed, invalid or outside the repository fails closed
 * (exit 1); it never falls back silently. The selected file is treated as
 * the run's declaration metadata, not as a product change; peer
 * declaration files get no such exemption.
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
 *               SCOPE_DECLARATION selects the declaration file
 *               (default: change-scope.json at the repo root).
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
// options.declarationPath names the declaration file selected for this run
// (default: the root change-scope.json). Exactly that path is declaration
// metadata — exempt from the rules — and declaration-level violations are
// reported against it. No other declaration file is exempted.

export function evaluatePaths(config, declaration, entries, options = {}) {
  const declarationPath = options.declarationPath ?? "change-scope.json";
  const violations = [];
  const reviews = [];
  const inScope = [];
  const type = declaration?.type;
  const typeRules = config.types?.[type];

  if (!typeRules) {
    violations.push({
      path: declarationPath,
      rule: "declaration.type",
      detail: `unknown or missing change type ${JSON.stringify(type ?? null)}`,
    });
    return { violations, reviews, inScope };
  }
  if (type === "mixed" && !(declaration.ownerNote ?? "").trim()) {
    violations.push({
      path: declarationPath,
      rule: "mixed.ownerNote",
      detail: 'type "mixed" requires a non-empty ownerNote explaining why both sides moved',
    });
  }

  const alwaysForbidden = config.alwaysForbidden ?? [];
  const humanReview = config.humanReview ?? [];
  const modifiedPrefixes = config.humanReviewModifiedPaths ?? [];

  for (const entry of entries) {
    const p = entry.path;
    // The owner authorized removing the tracked root environment file.
    // Check both sides of a rename before handling declaration metadata.
    if (entry.status === "D" && p === ".env" && entry.sourcePath === undefined) {
      inScope.push(p);
      continue;
    }
    if (entry.sourcePath && entry.status === "R") {
      const forbiddenSource = firstMatch(alwaysForbidden, entry.sourcePath);
      if (forbiddenSource >= 0) {
        violations.push({
          path: entry.sourcePath,
          rule: `alwaysForbidden[${forbiddenSource}]`,
          detail: "renaming a forbidden source path is forbidden",
        });
        continue;
      }
    }
    if (p === declarationPath) {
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

// ── Declaration selection (per-agent declarations) ─────────────────────────
// SCOPE_DECLARATION selects the declaration file for a run, e.g.
//   SCOPE_DECLARATION=.scope/muse.json bun run check:scope
// Unset, the guard uses the legacy root `change-scope.json` exactly as
// before. An explicitly selected file must live inside the repository and
// satisfy the same declaration contract the evaluator enforces; a missing,
// malformed, invalid or out-of-repo selection FAILS CLOSED — there is
// never a silent fallback to change-scope.json. The caller selects its
// declaration explicitly; nothing is inferred from the branch name.

export const DEFAULT_DECLARATION_PATH = "change-scope.json";

export function resolveDeclarationSelection(root, envValue) {
  if (envValue === undefined) {
    return {
      ok: true,
      explicit: false,
      relPath: DEFAULT_DECLARATION_PATH,
      absPath: path.join(root, DEFAULT_DECLARATION_PATH),
    };
  }
  if (typeof envValue !== "string" || envValue.trim() === "") {
    return {
      ok: false,
      explicit: true,
      error:
        "SCOPE_DECLARATION is set but empty — name a declaration file inside the repository (e.g. .scope/muse.json)",
    };
  }
  const absPath = path.resolve(root, envValue);
  const relPath = path.relative(root, absPath);
  if (relPath === "" || relPath.startsWith(`..${path.sep}`) || path.isAbsolute(relPath)) {
    return {
      ok: false,
      explicit: true,
      error: `SCOPE_DECLARATION=${JSON.stringify(envValue)} resolves outside the repository — refused (no fallback to ${DEFAULT_DECLARATION_PATH})`,
    };
  }
  return { ok: true, explicit: true, relPath: relPath.split(path.sep).join("/"), absPath };
}

// The declaration contract, checked before any diffing so a bad selection
// fails closed with a clear error: a JSON object whose type names a rule
// set in scope.config.json; type "mixed" additionally requires a non-empty
// ownerNote; base, when present, must be a string.
export function validateDeclaration(config, declaration) {
  if (declaration === null || typeof declaration !== "object" || Array.isArray(declaration)) {
    return ["declaration is not a JSON object with type/base/ownerNote"];
  }
  const problems = [];
  const typeRules = config.types?.[declaration.type];
  if (!typeRules) {
    problems.push(`unknown or missing change type ${JSON.stringify(declaration.type ?? null)}`);
  } else if (
    declaration.type === "mixed" &&
    (typeof declaration.ownerNote !== "string" || declaration.ownerNote.trim() === "")
  ) {
    problems.push('type "mixed" requires a non-empty ownerNote explaining why both sides moved');
  }
  if (declaration.base !== undefined && typeof declaration.base !== "string") {
    problems.push("base must be a git ref string when present");
  }
  return problems;
}

export function loadDeclaration(root, config, envValue) {
  const selection = resolveDeclarationSelection(root, envValue);
  if (!selection.ok) return selection;
  const { relPath, absPath, explicit } = selection;
  if (!fs.existsSync(absPath)) {
    return {
      ok: false,
      explicit,
      relPath,
      error: explicit
        ? `selected declaration ${relPath} does not exist — refusing to fall back to ${DEFAULT_DECLARATION_PATH}`
        : "missing scope declaration at the repo root",
    };
  }
  // A symlink inside the repo must not smuggle the declaration outside it.
  let realRoot;
  let realPath;
  try {
    realRoot = fs.realpathSync(root);
    realPath = fs.realpathSync(absPath);
  } catch (err) {
    return {
      ok: false,
      explicit,
      relPath,
      error: `cannot resolve declaration ${relPath}: ${err.message}`,
    };
  }
  const realRel = path.relative(realRoot, realPath);
  if (realRel === "" || realRel.startsWith(`..${path.sep}`) || path.isAbsolute(realRel)) {
    return {
      ok: false,
      explicit,
      relPath,
      error: `declaration ${relPath} resolves outside the repository — refused`,
    };
  }
  let raw;
  try {
    raw = fs.readFileSync(absPath, "utf8");
  } catch (err) {
    return {
      ok: false,
      explicit,
      relPath,
      error: `cannot read declaration ${relPath}: ${err.message}`,
    };
  }
  let declaration;
  try {
    declaration = JSON.parse(raw);
  } catch (err) {
    return {
      ok: false,
      explicit,
      relPath,
      error: `declaration ${relPath} is not valid JSON: ${err.message}`,
    };
  }
  const problems = validateDeclaration(config, declaration);
  if (problems.length > 0) {
    return {
      ok: false,
      explicit,
      relPath,
      error: `declaration ${relPath} is invalid: ${problems.join("; ")}`,
    };
  }
  return { ok: true, explicit, relPath, absPath, declaration };
}

// Base precedence: SCOPE_BASE (environment) beats the declaration's base,
// which beats the historical default. Applies to whichever declaration was
// selected, exactly as it applied to the root declaration before.
export function resolveBase(env, declaration) {
  return env.SCOPE_BASE || declaration.base || "origin/main";
}

// ── CLI ────────────────────────────────────────────────────────────────────

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8" });
}

function collectEntries(root, base) {
  const entries = [];
  const fields = git(
    ["diff", "--name-status", "-z", "--find-renames", `${base}...HEAD`],
    root,
  ).split("\0");
  for (let index = 0; index < fields.length - 1;) {
    const status = fields[index++].charAt(0);
    const firstPath = fields[index++];
    if (status === "R" || status === "C") {
      entries.push({ status, path: fields[index++], sourcePath: firstPath });
    } else {
      entries.push({ status, path: firstPath });
    }
  }
  const untracked = git(["ls-files", "-z", "--others", "--exclude-standard"], root);
  for (const path of untracked.split("\0")) {
    if (path) entries.push({ status: "A", path });
  }
  return entries;
}

function main() {
  const root = path.resolve(HERE, "..", "..");
  const config = JSON.parse(fs.readFileSync(path.join(HERE, "scope.config.json"), "utf8"));
  const loaded = loadDeclaration(root, config, process.env.SCOPE_DECLARATION);
  if (!loaded.ok) {
    console.error("SCOPE VIOLATION");
    console.error(`  ${loaded.relPath ?? "SCOPE_DECLARATION"} — ${loaded.error}`);
    process.exit(1);
  }
  const declaration = loaded.declaration;
  const base = resolveBase(process.env, declaration);
  const entries = collectEntries(root, base);
  const { violations, reviews, inScope } = evaluatePaths(config, declaration, entries, {
    declarationPath: loaded.relPath,
  });

  console.log(
    `scope guard: declaration=${loaded.relPath} type=${declaration.type} base=${base} — ${entries.length} changed path(s): ` +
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
      console.error(
        `  ${v.path} — forbidden for type "${declaration.type}" by rule ${v.rule} (${v.detail})`,
      );
    }
    process.exit(1);
  }
  if (reviews.length > 0) {
    console.error("SCOPE REVIEW REQUIRED");
    console.error(
      "  No violations, but the path(s) above need a human review before this change lands.",
    );
    process.exit(2);
  }
  console.log("scope guard: OK");
  process.exit(0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
