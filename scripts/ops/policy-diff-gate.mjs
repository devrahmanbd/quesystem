#!/usr/bin/env node
/**
 * policy-diff-gate.mjs — replay-vs-live RLS policy diff gate (Phase B, item 3).
 *
 * Why this exists: the 2026-07-28 re-dump silently re-created RLS policies
 * the June tightenings had dropped (oauth_tokens FOR ALL USING (true),
 * checkout_sessions anon UPDATE, platform_payment_settings "read settings").
 * This gate replays the migration chain in file order, tracking CREATE /
 * DROP POLICY, and compares the resulting policy set against the live
 * staging database (pg_policies). Any divergence not listed in the
 * baseline file fails the gate (exit 1), so a future re-dump revert can
 * never again land silently.
 *
 * Usage (via scripts/ops/policy-diff-gate.sh, which dumps the live set):
 *   node scripts/ops/policy-diff-gate.mjs \
 *     --migrations supabase/migrations --live-tsv /tmp/live-policies.tsv \
 *     [--baseline scripts/ops/policy-diff-baseline.json]
 *
 * Live TSV format (header row, tab-separated, as dumped by the wrapper):
 *   schemaname  tablename  policyname  cmd  roles  qual  with_check
 * where roles is the pg array text, e.g. {anon,authenticated}, and qual /
 * with_check are empty when NULL.
 *
 * Comparison notes (deliberate, documented):
 * - Policies are keyed by table.policyname; cmd, roles, qual and
 *   with_check are compared after normalization (lowercase, no
 *   whitespace, schema qualifiers stripped, `::public.app_role` folded
 *   to `::app_role`). Parentheses are stripped for comparison: Postgres
 *   deparses stored expressions, so grouping parens differ between the
 *   migration text and pg_policies even when the predicate is identical.
 *   A precedence-only change (same tokens, different grouping) is
 *   therefore NOT caught; added/dropped/retargeted policies and
 *   predicate-token changes ARE. The raw texts are printed in the diff
 *   so a reviewer can eyeball grouping.
 * - Postgres also deparses with explicit casts ('super_admin'::app_role),
 *   table-qualified columns (company_members.company_id), IN-lists as
 *   `= ANY (ARRAY[...])`, and single-element IN as plain `=`; the
 *   normalizer folds all four back so only token-level predicate changes
 *   (different literals, operators, functions, tables) report as diffs.
 *   Known limitation: alias-qualified columns (c.id vs s.id) are kept
 *   distinct, but a predicate change that only re-aliases a table would
 *   not be caught.
 * - CREATE POLICY on an already-existing name would fail a real replay
 *   (there is no CREATE OR REPLACE POLICY); the gate records it as a
 *   replay error and fails. DROP of a missing name without IF EXISTS
 *   is likewise a replay error.
 * - Only the public schema is compared (the migration chain is public).
 * - Grants are NOT compared — only the policy set. Grant drift (e.g.
 *   anon CRUD on oauth_tokens) is covered by the migration text itself
 *   and by the PostgREST probes, not by this gate.
 *
 * Pure functions are exported for tests/unit/policy-diff-gate.test.ts.
 */

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Strip `--` line comments. Policy statements in this repo never contain
 *  `--` inside a string literal, so a line-based strip is safe here. */
export function stripLineComments(sql) {
  return sql
    .split("\n")
    .map((line) => {
      const idx = line.indexOf("--");
      return idx === -1 ? line : line.slice(0, idx);
    })
    .join("\n");
}

/** Split SQL into statements on `;` outside dollar-quoted blocks.
 *  DO $$ ... $$ bodies contain `;` too; those fragments simply never
 *  match the policy regexes below, so splitting naively inside them is
 *  harmless. */
export function splitStatements(sql) {
  const out = [];
  let buf = "";
  let i = 0;
  while (i < sql.length) {
    if (sql.startsWith("$$", i)) {
      const end = sql.indexOf("$$", i + 2);
      const close = end === -1 ? sql.length : end + 2;
      buf += sql.slice(i, close);
      i = close;
    } else if (sql[i] === ";") {
      out.push(buf);
      buf = "";
      i += 1;
    } else {
      buf += sql[i];
      i += 1;
    }
  }
  if (buf.trim()) out.push(buf);
  return out;
}

/** Extract a balanced parenthesised group starting at `openIdx` (the index
 *  of the opening paren). Returns the inner text, or null. */
function balancedInner(text, openIdx) {
  let depth = 0;
  for (let j = openIdx; j < text.length; j += 1) {
    if (text[j] === "(") depth += 1;
    else if (text[j] === ")") {
      depth -= 1;
      if (depth === 0) return text.slice(openIdx + 1, j);
    }
  }
  return null;
}

/** Parse one statement into a policy op, or null if it is not a policy op.
 *  Returns { op: 'create'|'drop', table, policyname, cmd?, roles?,
 *  qual?, withCheck?, ifExists? }. */
export function parsePolicyStatement(stmt) {
  const s = stmt.replace(/\s+/g, " ").trim();
  const drop = s.match(/^DROP POLICY (IF EXISTS )?("([^"]+)"|(\S+)) ON (?:public\.)?"?([\w]+)"?$/i);
  if (drop) {
    return {
      op: "drop",
      policyname: drop[3] ?? drop[4],
      table: drop[5],
      ifExists: Boolean(drop[1]),
    };
  }
  const head = s.match(
    /^CREATE POLICY ("([^"]+)"|(\S+)) ON (?:public\.)?"?([\w]+)"?(?: AS (PERMISSIVE|RESTRICTIVE))? FOR (ALL|SELECT|INSERT|UPDATE|DELETE)(?: TO ([\w",\s]+?))?(?: USING | WITH CHECK |$)/i,
  );
  if (!head) return null;
  const policyname = head[2] ?? head[3];
  const table = head[4];
  const cmd = head[6].toUpperCase();
  let roles = null;
  if (head[7]) {
    roles = head[7]
      .split(",")
      .map((r) => r.trim().replace(/^"|"$/g, "").toLowerCase())
      .filter(Boolean)
      .sort();
  }
  // No TO clause => policy applies to PUBLIC.
  if (!roles) roles = ["public"];
  let qual = null;
  let withCheck = null;
  const usingIdx = s.search(/\bUSING\s*\(/i);
  if (usingIdx !== -1) {
    const open = s.indexOf("(", usingIdx);
    qual = balancedInner(s, open);
  }
  const checkIdx = s.search(/\bWITH CHECK\s*\(/i);
  if (checkIdx !== -1) {
    const open = s.indexOf("(", checkIdx);
    withCheck = balancedInner(s, open);
  }
  return { op: "create", policyname, table, cmd, roles, qual, withCheck };
}

/** Parse all policy ops in one migration file's text, in order. */
export function parseMigrationPolicies(sqlText) {
  const ops = [];
  for (const stmt of splitStatements(stripLineComments(sqlText))) {
    const op = parsePolicyStatement(stmt);
    if (op) ops.push(op);
  }
  return ops;
}

/** Normalize a qual/with_check expression for comparison.
 *  `tableNames` is the set of known table names (lowercase): Postgres
 *  deparses stored predicates with columns qualified by their table
 *  (company_id -> company_members.company_id; user_id ->
 *  user_roles.user_id in a subquery), which the migration text omits.
 *  Aliases (c, s, b, cm, ...) are NOT table names, so stripping only
 *  known tables keeps `c.id` distinct from `s.id`. */
export function normalizeExpr(expr, tableNames = []) {
  if (expr === null || expr === undefined) return "";
  // Table-qualification stripping must run BEFORE whitespace removal:
  // after spaces are gone, `select user_roles.user_id` becomes one word
  // and \b no longer matches before user_roles.
  let s = expr.toLowerCase();
  // Postgres deparses stored predicates with explicit casts the
  // migration text omits ('super_admin' -> 'super_admin'::app_role);
  // casts never distinguish two predicates in this chain, so drop them.
  s = s.replace(/::[a-z_][a-z0-9_.]*/g, "").replace(/public\./g, "");
  // Postgres deparses a bare scalar subquery with an output alias
  // ((SELECT has_role(...)) -> (SELECT has_role(...) AS has_role));
  // drop `AS <alias>` — it never changes the predicate.
  s = s.replace(/\s+as\s+[a-z_][a-z0-9_]*/g, "");
  // Accept an array or a Set (diffPolicies passes a Set; a Set has no
  // .length, which previously skipped this block entirely).
  const names = Array.isArray(tableNames) ? tableNames : [...tableNames];
  if (names.length) {
    const pattern = new RegExp(`\\b(${names.join("|")})\\.`, "g");
    s = s.replace(pattern, "");
  }
  s = s.replace(/\s+/g, "").replace(/\(|\)/g, "");
  // IN (...) deparses to = ANY (ARRAY[...]); fold it back to IN, and a
  // single-element IN deparses to plain =; fold that back too.
  s = s.replace(/\[|\]/g, "").replace(/=anyarray/g, "in");
  s = s.replace(/in'([^',]+)'(?!,)/g, "='$1'");
  return s;
}

/** Normalize a roles array (pg `{anon,authenticated}` or migration list). */
export function normalizeRoles(roles) {
  if (!roles) return [];
  const list = Array.isArray(roles)
    ? roles
    : String(roles)
        .replace(/^\{|\}$/g, "")
        .split(",");
  return [
    ...new Set(
      list.map((r) => String(r).trim().replace(/^"|"$/g, "").toLowerCase()).filter(Boolean),
    ),
  ].sort();
}

export function policyKey(table, policyname) {
  return `${table}.${policyname}`;
}

/**
 * Replay the migration chain. `files` is [{ name, text }] in file order.
 * Returns { policies: Map<key, policy>, replayErrors: string[] }.
 * A policy is { table, policyname, cmd, roles, qual, withCheck }.
 */
export function replayPolicies(files) {
  const policies = new Map();
  const replayErrors = [];
  for (const { name, text } of files) {
    for (const op of parseMigrationPolicies(text)) {
      const key = policyKey(op.table, op.policyname);
      if (op.op === "drop") {
        if (!policies.has(key) && !op.ifExists) {
          replayErrors.push(
            `${name}: DROP POLICY ${op.policyname} on ${op.table} but no such policy exists in the replay`,
          );
        }
        policies.delete(key);
      } else {
        if (policies.has(key)) {
          replayErrors.push(
            `${name}: CREATE POLICY ${op.policyname} on ${op.table} but that policy already exists in the replay (real replay would fail)`,
          );
        }
        policies.set(key, {
          table: op.table,
          policyname: op.policyname,
          cmd: op.cmd,
          roles: op.roles,
          qual: op.qual,
          withCheck: op.withCheck,
        });
      }
    }
  }
  return { policies, replayErrors };
}

/** Unescape COPY TEXT output (\n, \t, \r, \\). Real tabs/newlines inside a
 *  field arrive escaped, so splitting the TSV on real tabs first is safe. */
export function unescapeCopyText(s) {
  let out = "";
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === "\\" && i + 1 < s.length) {
      const n = s[i + 1];
      if (n === "n") out += "\n";
      else if (n === "t") out += "\t";
      else if (n === "r") out += "\r";
      else if (n === "\\") out += "\\";
      else out += s[i] + n;
      i += 1;
    } else {
      out += s[i];
    }
  }
  return out;
}

/** Parse the live TSV dump (header + rows) into a Map<key, policy>. */
export function parseLiveTsv(tsv) {
  const lines = tsv.split("\n").filter((l) => l.trim() !== "");
  const live = new Map();
  for (const line of lines.slice(1)) {
    const [schema, table, policyname, cmd, roles, qual, withCheck] = line
      .split("\t")
      .map(unescapeCopyText);
    if (schema !== "public") continue;
    live.set(policyKey(table, policyname), {
      table,
      policyname,
      cmd: (cmd ?? "").toUpperCase(),
      roles: normalizeRoles(roles),
      qual: qual ?? "",
      withCheck: withCheck ?? "",
    });
  }
  return live;
}

/**
 * Diff expected (replay) vs live. Returns an array of diffs:
 * { key, kind: 'missing-in-live'|'extra-in-live'|'mismatch', field?,
 *   expected?, live? } — one entry per differing field.
 */
export function diffPolicies(expected, live) {
  const diffs = [];
  const tableNames = new Set([
    ...[...expected.values()].map((p) => p.table.toLowerCase()),
    ...[...live.values()].map((p) => p.table.toLowerCase()),
  ]);
  for (const [key, exp] of expected) {
    const got = live.get(key);
    if (!got) {
      diffs.push({ key, kind: "missing-in-live" });
      continue;
    }
    if (exp.cmd !== got.cmd) {
      diffs.push({ key, kind: "mismatch", field: "cmd", expected: exp.cmd, live: got.cmd });
    }
    const er = normalizeRoles(exp.roles).join(",");
    const lr = normalizeRoles(got.roles).join(",");
    if (er !== lr) {
      diffs.push({ key, kind: "mismatch", field: "roles", expected: er, live: lr });
    }
    if (normalizeExpr(exp.qual, tableNames) !== normalizeExpr(got.qual, tableNames)) {
      diffs.push({
        key,
        kind: "mismatch",
        field: "qual",
        expected: exp.qual ?? "",
        live: got.qual ?? "",
      });
    }
    if (normalizeExpr(exp.withCheck, tableNames) !== normalizeExpr(got.withCheck, tableNames)) {
      diffs.push({
        key,
        kind: "mismatch",
        field: "with_check",
        expected: exp.withCheck ?? "",
        live: got.withCheck ?? "",
      });
    }
  }
  for (const key of live.keys()) {
    if (!expected.has(key)) diffs.push({ key, kind: "extra-in-live" });
  }
  return diffs;
}

/** A baseline entry { key, kind?, field?, reason } exempts a diff when
 *  key matches and (kind and field, when given) match. */
export function isBaselined(diff, baselineEntries) {
  return baselineEntries.some(
    (e) =>
      e.key === diff.key &&
      (!e.kind || e.kind === diff.kind) &&
      (!e.field || e.field === diff.field),
  );
}

/** Read migration files (*.sql, sorted) from a directory. */
export function readMigrationFiles(dir) {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .map((f) => ({ name: f, text: readFileSync(join(dir, f), "utf8") }));
}

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith("--")) {
      const k = argv[i].slice(2);
      args[k] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : true;
      if (args[k] !== true) i += 1;
    }
  }
  return args;
}

export function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  const migrationsDir = args.migrations;
  const liveTsvPath = args["live-tsv"];
  const baselinePath = args.baseline;
  if (!migrationsDir || !liveTsvPath) {
    console.error(
      "usage: policy-diff-gate.mjs --migrations <dir> --live-tsv <file> [--baseline <file>]",
    );
    return 2;
  }
  const files = readMigrationFiles(migrationsDir);
  const { policies: expected, replayErrors } = replayPolicies(files);
  const live = parseLiveTsv(readFileSync(liveTsvPath, "utf8"));
  const diffs = diffPolicies(expected, live);
  let baselineEntries = [];
  if (baselinePath) {
    try {
      baselineEntries = JSON.parse(readFileSync(baselinePath, "utf8")).entries ?? [];
    } catch (e) {
      console.error(`cannot read baseline ${baselinePath}: ${e.message}`);
      return 2;
    }
  }
  console.log(
    `migrations: ${files.length} files, replay policy set: ${expected.size}, live policy set: ${live.size}`,
  );
  if (replayErrors.length) {
    console.log(`replay errors (${replayErrors.length}):`);
    for (const e of replayErrors) console.log(`  REPLAY-ERROR ${e}`);
  }
  const unbaselined = [];
  for (const d of diffs) {
    const mark = isBaselined(d, baselineEntries) ? "BASELINED" : "DIVERGENCE";
    if (mark === "DIVERGENCE") unbaselined.push(d);
    const detail =
      d.kind === "mismatch"
        ? ` field=${d.field} expected=${JSON.stringify(d.expected)} live=${JSON.stringify(d.live)}`
        : "";
    console.log(`  ${mark} ${d.kind} ${d.key}${detail}`);
  }
  console.log(
    `diffs: ${diffs.length} total, ${diffs.length - unbaselined.length} baselined, ${unbaselined.length} unbaselined`,
  );
  if (replayErrors.length || unbaselined.length) {
    console.log(
      "GATE FAIL: replay-vs-live policy divergence (see above). Add a baseline entry only for pre-existing, reviewed drift — never for a policy this fix protects.",
    );
    return 1;
  }
  console.log("GATE PASS: replay policy set matches live staging (modulo baselined drift).");
  return 0;
}

// Only run as a script, not when imported by the unit test.
import { fileURLToPath } from "node:url";
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  process.exit(main());
}
