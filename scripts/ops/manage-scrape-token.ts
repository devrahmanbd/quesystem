#!/usr/bin/env tsx
// manage-scrape-token.ts — lifecycle tool for the Prometheus scrape token
// stored in platform_observability.prometheus_scrape_token.
//
// The /api/public/metrics endpoint is bearer-gated on METRICS_TOKEN at runtime,
// but the authoritative secret of record lives in the managed Supabase
// `platform_observability` table so operators can rotate it out-of-band and
// reconcile runtime config against the source of truth. This tool covers the
// full lifecycle:
//
//   seed     — create the row (or upsert) with a strong random token when
//              METRICS_TOKEN is unset, otherwise with the provided token.
//   verify   — read the stored token and report whether the running app
//              (METRICS_TOKEN env) matches it.
//   rotate   — write a new random token, print it, and remind the operator
//              to roll METRICS_TOKEN in the app env (it is not restarted
//              for them — an explicit handover avoids silent drift).
//
// Requires: SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (the table is not
// readable by the anon key by design — metrics config is platform-scoped).
//
// Exit codes: 0 success / 1 usage or env missing / 2 Supabase failure.
import { createClient } from "@supabase/supabase-js";
import { randomBytes } from "node:crypto";
import type { Database } from "../../src/integrations/supabase/types";

const USAGE = `Usage: manage-scrape-token.ts <seed|verify|rotate>

Commands:
  seed    Upsert the stored scrape token. Uses $METRICS_TOKEN if set,
          otherwise generates a cryptographically random 32-byte hex token.
  verify  Print the stored token (masked) and compare it against $METRICS_TOKEN.
  rotate  Generate a new random token, store it, and print it in full.
          The operator must restart/reload the app with the new value.

Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, (seed only) METRICS_TOKEN
`;

function envRequired(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`[manage-scrape-token] required env missing: ${name}`);
    process.exit(1);
  }
  return value;
}

function randomToken(): string {
  return randomBytes(32).toString("hex");
}

function mask(token: string): string {
  if (!token || token.length < 8) return "****";
  return `${token.slice(0, 4)}${"*".repeat(Math.max(token.length - 8, 4))}${token.slice(-4)}`;
}

async function client() {
  const url = envRequired("SUPABASE_URL");
  const key = envRequired("SUPABASE_SERVICE_ROLE_KEY");
  const sb = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Sanity check: the service key must actually authenticate.
  const { error } = await sb.from("platform_observability").select("id").limit(1);
  if (error) {
    console.error("[manage-scrape-token] Supabase call failed:", error.message);
    console.error(
      "[manage-scrape-token] Verify SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY reach this project.",
    );
    process.exit(2);
  }
  return sb;
}

async function seed() {
  const sb = await client();
  const token = process.env.METRICS_TOKEN || randomToken();
  const { data: rows } = await sb.from("platform_observability").select("id").limit(1);
  let result: { action: string; id: unknown } | undefined;
  if (!rows?.length) {
    const { data, error } = await sb
      .from("platform_observability")
      .insert({ prometheus_scrape_token: token })
      .select("id");
    if (error) {
      console.error("[manage-scrape-token] insert failed:", error.message);
      process.exit(2);
    }
    result = { action: "created", id: data?.[0]?.id };
  } else {
    const { error } = await sb
      .from("platform_observability")
      .update({ prometheus_scrape_token: token })
      .eq("id", rows[0].id);
    if (error) {
      console.error("[manage-scrape-token] update failed:", error.message);
      process.exit(2);
    }
    result = { action: "updated", id: rows[0].id };
  }
  console.log(
    JSON.stringify({
      action: result!.action,
      rowId: result!.id,
      token: process.env.METRICS_TOKEN ? mask(token) : token,
      source: process.env.METRICS_TOKEN ? "env METRICS_TOKEN" : "generated",
    }),
  );
  if (!process.env.METRICS_TOKEN) {
    console.warn(
      "[manage-scrape-token] Generated token printed in full — record it in a secret manager now; it cannot be retrieved masked later.",
    );
  }
}

async function verify() {
  const sb = await client();
  const { data } = await sb
    .from("platform_observability")
    .select("prometheus_scrape_token")
    .limit(1);
  const stored =
    (data?.[0] as { prometheus_scrape_token?: string } | undefined)?.prometheus_scrape_token ?? "";
  const runtime = process.env.METRICS_TOKEN ?? "";
  const match = Boolean(stored) && stored === runtime;
  console.log(
    JSON.stringify({
      storedMasked: mask(stored),
      runtimeConfigured: Boolean(runtime),
      match,
    }),
  );
  if (!match) {
    console.warn(
      "[manage-scrape-token] Stored token does not match METRICS_TOKEN — the app will reject scrapes until reconciled.",
    );
    process.exitCode = 1;
  }
}

async function rotate() {
  const sb = await client();
  const token = randomToken();
  const { data: rows } = await sb.from("platform_observability").select("id").limit(1);
  if (!rows?.length) {
    console.error("[manage-scrape-token] no row exists — run `seed` first");
    process.exit(2);
  }
  const { error } = await sb
    .from("platform_observability")
    .update({ prometheus_scrape_token: token })
    .eq("id", rows[0].id);
  if (error) {
    console.error("[manage-scrape-token] rotate failed:", error.message);
    process.exit(2);
  }
  console.log(JSON.stringify({ rotated: true, rowId: rows[0].id, token }));
  console.warn(
    "[manage-scrape-token] REMINDER: roll METRICS_TOKEN in the app environment and restart/reload the app, then rotate the old token in Prometheus scrape configs. Until then scrapes return 401.",
  );
}

const command = process.argv[2];
if (!["seed", "verify", "rotate"].includes(command ?? "")) {
  console.error(USAGE);
  process.exit(1);
}

if (command === "seed") await seed();
else if (command === "verify") await verify();
else await rotate();
