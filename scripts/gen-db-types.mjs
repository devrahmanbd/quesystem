#!/usr/bin/env node
// WARNING (2026-11-16, TODO 5.4): DO NOT use this script for full regeneration.
// It crashes on schemas containing aggregates (pg_get_functiondef), maps
// timestamptz/int4/int8/int2/bool/varchar columns to `unknown` (it switches on
// udt_name against data_type spellings), emits no enum mapping, and writes
// `Relationships: []` for every table. Running it would degrade the committed
// types. The committed file was regenerated from the live schema instead; see
// the 5.4 commit message. Repair this script before trusting it again.
//
// Database type generator (TODO.md step 49).
//
// Introspects the disposable local PostgreSQL (booted via
// scripts/dev-local-postgres.sh — the same schema the rehearsal proves) and
// emits the Supabase-style `Database` type to
// src/integrations/supabase/types.ts.
//
// Usage: node scripts/gen-db-types.mjs
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const PORT = process.env.PG_PHASEB_PORT ?? "54329";
const PSQL = `psql -h 127.0.0.1 -p ${PORT} -U postgres -d phaseb -At -c`;

const q = (sql) =>
  execSync(`${PSQL} "${sql.replace(/"/g, '\\"')}"`, {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });

const pgToTs = (dataType, udtName) => {
  if (udtName.startsWith("_")) {
    const inner = pgToTs(dataType, udtName.slice(1));
    return `${inner}[]`;
  }
  switch (udtName) {
    case "uuid":
    case "citext":
      return "string";
    case "text":
    case "character varying":
    case "character":
    case "name":
      return "string";
    case "timestamp with time zone":
    case "timestamp without time zone":
    case "date":
      return "string";
    case "integer":
    case "smallint":
    case "bigint":
    case "numeric":
    case "real":
    case "double precision":
      return "number";
    case "boolean":
      return "boolean";
    case "jsonb":
    case "json":
      return "Json";
    case "bytea":
      return "string";
    default:
      if (udtName.startsWith("user_defined")) return "string";
      return `unknown /* ${udtName} */`;
  }
};

// ── enums ──
const enums = q(
  "SELECT coalesce(string_agg(t.typname || '|' || e.enumlabel, E'\n' ORDER BY t.typname, e.enumsortorder), '') FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public';",
).trim();

const enumBlocks = enums
  ? enums
      .split("\n")
      .map((line) => {
        const [name, label] = line.split("|");
        return { name, label };
      })
      .reduce((acc, { name, label }) => {
        (acc[name] ??= []).push(label);
        return acc;
      }, {})
  : {};

let out = `export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];\n\n`;

for (const [name, labels] of Object.entries(enumBlocks)) {
  const tsName = name
    .split("_")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join("");
  out += `export type ${tsName} = ${labels.map((l) => `"${l}"`).join(" | ")};\n`;
}
if (enums) out += "\n";

out += `export type Database = {\n  __InternalSupabase: { PostgrestVersion: "14.5" };\n  public: {\n    Tables: {\n`;

// ── tables ──
const tables = q(
  `SELECT coalesce(string_agg(c.relname, E'\n' ORDER BY c.relname), '') FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relname NOT IN ('schema_migrations');`,
)
  .trim()
  .split("\n")
  .filter(Boolean);

const tableRow = (t) =>
  q(
    `SELECT coalesce(string_agg(column_name || '¶' || data_type || '¶' || udt_name || '¶' || is_nullable || '¶' || coalesce(column_default,'∅'), E'\n' ORDER BY ordinal_position), '') FROM information_schema.columns WHERE table_schema='public' AND table_name='${t}';`,
  ).trim();

const emitColumns = (t, mode) => {
  const cols = tableRow(t)
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const [name, dataType, udtName, nullable, def] = line.split("¶");
      return { name, dataType, udtName, nullable: nullable === "YES", hasDefault: def !== "∅" };
    });
  return cols
    .filter((c) => mode === "Row" || !(mode === "Insert" ? false : false))
    .map((c) => {
      const ts = pgToTs(c.dataType, c.udtName);
      if (mode === "Row") return `          ${c.name}: ${c.nullable ? `${ts} | null` : ts};`;
      const optional = mode === "Insert" ? c.nullable || c.hasDefault : true;
      return `          ${c.name}${optional ? "?" : ""}: ${ts}${c.nullable ? " | null" : ""};`;
    })
    .join("\n");
};

for (const t of tables) {
  out += `      ${t}: {\n        Row: {\n${emitColumns(t, "Row")}\n        };\n        Insert: {\n${emitColumns(t, "Insert")}\n        };\n        Update: {\n${emitColumns(t, "Update")}\n        };\n        Relationships: [];\n      };\n`;
}

out += `    };\n    Views: {\n`;

// ── views ──
const views = q(
  `SELECT coalesce(string_agg(viewname, E'\n' ORDER BY viewname), '') FROM pg_views WHERE schemaname='public';`,
)
  .trim()
  .split("\n")
  .filter(Boolean);

for (const v of views) {
  out += `      ${v}: {\n        Row: {\n${emitColumns(v, "Row")}\n        };\n        Relationships: [];\n      };\n`;
}

out += `    };\n    Functions: {\n`;

// ── functions ──
const fns = q(
  `SELECT coalesce(string_agg(p.proname || '¶' || pg_get_function_identity_arguments(p.oid) || '¶' || pg_get_function_result(p.oid) || '¶' || (pg_get_functiondef(p.oid) LIKE '%RETURNS TABLE%'), E'\n' ORDER BY p.proname), '') FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname='public';`,
)
  .trim()
  .split("\n")
  .filter(Boolean);

const argToTs = (type) => {
  const t = type
    .trim()
    .replace(/ DEFAULT.*$/i, "")
    .trim();
  if (/uuid/.test(t)) return "string";
  if (/integer|int|numeric|bigint/.test(t)) return "number";
  if (/boolean/.test(t)) return "boolean";
  if (/jsonb|json/.test(t)) return "Json";
  if (/timestamp|date/.test(t)) return "string";
  if (/text|character|name/.test(t)) return "string";
  return "unknown";
};

for (const line of fns) {
  const [name, idArgs, result, isTable] = line.split("¶");
  if (!name) continue;
  const args = idArgs
    .split(",")
    .map((a) => a.trim())
    .filter(Boolean)
    .map((a) => {
      const m = a.match(/([a-z_]+)\s+([a-z_ ]+)$/);
      if (!m) return null;
      return { argName: m[1], ts: argToTs(m[2]) };
    })
    .filter(Boolean);
  const argsBlock = args.length
    ? args.map((a) => `            ${a.argName}: ${a.ts};`).join("\n")
    : "            never";
  let returns = "undefined";
  if (isTable === "t") {
    // return-table columns via pg_get_functiondef parse would be heavy; expose rows as Record
    returns = "Record<string, unknown>[]";
  } else {
    returns = argToTs(result);
    if (result.startsWith("SETOF")) returns = `${argToTs(result.replace("SETOF ", ""))}[]`;
  }
  out += `      ${name}: { Args: {\n${argsBlock}\n          }; Returns: ${returns} };\n`;
}

out += `    };\n  };\n};\n\nexport type Tables = Database["public"]["Tables"];\nexport type Views = Database["public"]["Views"];\n`;

// ── supplement: merge blocks from the previously committed types file for
// objects whose migrations are not in the local rehearsal chain (production
// services like payments, domains, SCIM). Rehearsed definitions win.
import { execSync as execSync2 } from "node:child_process";
let supplement = "";
try {
  supplement = execSync2("git show HEAD:src/integrations/supabase/types.ts", {
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
  });
} catch {
  // first run after file loss — nothing to supplement
}

function sectionLines(source, marker) {
  const start = source.indexOf(marker);
  if (start === -1) return [];
  const lines = source.slice(start).split("\n");
  const out = [];
  let current = null;
  for (const line of lines.slice(1)) {
    if (/^    \};$/.test(line)) break; // section close (4-space)
    const tableMatch = line.match(/^      ([a-z_0-9]+): \{$/);
    if (tableMatch) {
      if (current) out.push(current);
      current = { name: tableMatch[1], lines: [line] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) out.push(current);
  return out;
}

function mergeMissing(source, supp, marker, insertBeforeMarker) {
  const generated = new Set(sectionLines(source, marker).map((e) => e.name));
  const suppEntries = sectionLines(supp, marker).filter((e) => !generated.has(e.name));
  if (!suppEntries.length) return source;
  const insertAt = source.indexOf(insertBeforeMarker, source.indexOf(marker));
  if (insertAt === -1) return source;
  const block = suppEntries.map((e) => e.lines.join("\n")).join("\n");
  return source.slice(0, insertAt) + block + "\n" + source.slice(insertAt);
}

if (supplement) {
  out = mergeMissing(out, supplement, "    Tables: {", "    };\n    Views: {");
  out = mergeMissing(out, supplement, "    Views: {", "    };\n    Functions: {");
  // Functions: merge after rehearsed ones; supplement covers RPCs whose
  // migrations are not in the local chain (booking ops, blocklist, DR health…).
  const generatedFns = new Set(sectionLines(out, "    Functions: {").map((e) => e.name));
  const suppFns = sectionLines(supplement, "    Functions: {").filter(
    (e) => !generatedFns.has(e.name),
  );
  if (suppFns.length) {
    const fnBlock = suppFns.map((e) => e.lines.join("\n")).join("\n");
    const closeMarker = "    };\n  };\n};";
    const insertAt = out.lastIndexOf(closeMarker);
    out = out.slice(0, insertAt) + fnBlock + "\n" + out.slice(insertAt);
  }
}

writeFileSync("src/integrations/supabase/types.ts", out);
const tableCount = sectionLines(out, "    Tables: {").length;
console.log(
  `generated: ${tableCount} tables, ${views.length} rehearsed views, ${fns.length} functions`,
);
