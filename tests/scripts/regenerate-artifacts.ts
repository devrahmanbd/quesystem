/**
 * Regenerates Playwright storageState artifacts for each persona by signing in
 * against the live Supabase instance and writing the session to localStorage.
 *
 * The Supabase JS client persists sessions under
 *   `sb-<project-ref>-auth-token`
 * where <project-ref> is the subdomain of SUPABASE_URL. We derive that key
 * dynamically rather than hardcoding a project-specific value, so the script
 * keeps working when SUPABASE_URL changes (forks, branches, self-hosted).
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_PUBLISHABLE_KEY=... BASE_URL=http://localhost:8080 \
 *     bun run tests/scripts/regenerate-artifacts.ts
 */
import { createClient } from "@supabase/supabase-js";
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";

const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY =
  process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const BASE_URL = process.env.BASE_URL ?? "http://localhost:8080";
const PASSWORD = process.env.TEST_PASSWORD ?? "Test1234!";

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("[regen] missing SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY");
  process.exit(1);
}

/**
 * Derive the Supabase localStorage key from the project URL.
 * Mirrors @supabase/auth-js's `STORAGE_KEY = `sb-${projectRef}-auth-token``.
 */
function deriveStorageKey(supabaseUrl: string): string {
  const host = new URL(supabaseUrl).hostname; // e.g. abcd1234.supabase.co
  const projectRef = host.split(".")[0];
  if (!projectRef) throw new Error(`cannot derive project ref from ${supabaseUrl}`);
  return `sb-${projectRef}-auth-token`;
}

const STORAGE_KEY = deriveStorageKey(SUPABASE_URL);

const PERSONAS = [
  // admin@test.local holds the super_admin role (whitelist-guarded);
  // super@test.lovable.dev can never hold it — mirrors personas.spec.ts.
  { file: "tests/.artifacts/super.json", email: "admin@test.local" },
  { file: "tests/.artifacts/owner.json", email: "owner-a@test.lovable.dev" },
  { file: "tests/.artifacts/staff.json", email: "staff-a@test.lovable.dev" },
  { file: "tests/.artifacts/customer.json", email: "customer-a@test.lovable.dev" },
];

mkdirSync("tests/.artifacts", { recursive: true });

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false },
});

const browser = await chromium.launch();
try {
  for (const p of PERSONAS) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: p.email,
      password: PASSWORD,
    });
    if (error || !data.session) {
      console.warn(`[regen] ${p.email}: ${error?.message ?? "no session"} — skipping`);
      continue;
    }
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    await page.goto(BASE_URL);
    await page.evaluate(([key, value]) => window.localStorage.setItem(key, value), [
      STORAGE_KEY,
      JSON.stringify(data.session),
    ] as const);
    await ctx.storageState({ path: p.file });
    await ctx.close();
    writeFileSync(
      `${p.file}.meta.json`,
      JSON.stringify({ email: p.email, storageKey: STORAGE_KEY }, null, 2),
    );
    console.log(`[regen] wrote ${p.file}`);
  }
} finally {
  await browser.close();
}
