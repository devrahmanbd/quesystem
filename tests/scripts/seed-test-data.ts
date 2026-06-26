/**
 * Multi-tenant test data seeder.
 *
 * Spins up N companies, each with an owner, a staff member, a customer,
 * one service and one published page. Idempotent: re-running upserts by
 * slug / email so Playwright can rely on stable fixtures.
 *
 * Usage:
 *   SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... bun run tests/scripts/seed-test-data.ts
 *
 * Outputs tests/.artifacts/seed.json with the tenants for tests to read.
 */
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.warn("[seed] missing SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY — skipping");
  process.exit(0);
}

const admin = createClient(url, key, { auth: { persistSession: false } });

const TENANTS = [
  { slug: "qa-coaching", name: "QA Coaching Co", theme: "coaching" },
  { slug: "qa-roofing", name: "QA Roofing Co", theme: "roofing" },
  { slug: "qa-clinic", name: "QA Clinic Co", theme: "hospital" },
];

async function ensureUser(email: string, password: string, fullName: string) {
  const { data: list } = await admin.auth.admin.listUsers();
  const users = (list?.users ?? []) as Array<{ id: string; email?: string | null }>;
  const existing = users.find((u) => u.email === email);
  if (existing) return existing.id;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;
  return data.user!.id;
}

async function ensureRole(userId: string, role: string) {
  await admin
    .from("user_roles")
    .upsert({ user_id: userId, role }, { onConflict: "user_id,role" });
}

async function seed() {
  const out: Array<Record<string, string>> = [];
  for (const t of TENANTS) {
    const ownerEmail = `${t.slug}-owner@test.local`;
    const staffEmail = `${t.slug}-staff@test.local`;
    const customerEmail = `${t.slug}-customer@test.local`;
    const password = "TestPass123!";

    const ownerId = await ensureUser(ownerEmail, password, `${t.name} Owner`);
    const staffId = await ensureUser(staffEmail, password, `${t.name} Staff`);
    const customerId = await ensureUser(customerEmail, password, `${t.name} Customer`);

    await ensureRole(ownerId, "owner");
    await ensureRole(staffId, "staff");
    await ensureRole(customerId, "customer");

    const { data: company } = await admin
      .from("companies")
      .upsert(
        {
          slug: t.slug,
          name: t.name,
          owner_id: ownerId,
          brand_primary: "#0f172a",
          theme: t.theme,
          status: "active",
        },
        { onConflict: "slug" },
      )
      .select("id")
      .single();

    if (!company) continue;

    await admin
      .from("company_members")
      .upsert(
        { company_id: company.id, user_id: staffId, role: "staff" },
        { onConflict: "company_id,user_id" },
      );

    await admin
      .from("services")
      .upsert(
        {
          company_id: company.id,
          slug: "intro-call",
          name: "Intro Call",
          duration_minutes: 30,
          price_cents: 0,
          active: true,
        },
        { onConflict: "company_id,slug" },
      );

    await admin
      .from("pages")
      .upsert(
        {
          company_id: company.id,
          slug: "home",
          title: `${t.name} — Home`,
          status: "published",
          published_at: new Date().toISOString(),
        },
        { onConflict: "company_id,slug" },
      );

    out.push({
      slug: t.slug,
      ownerEmail,
      staffEmail,
      customerEmail,
      password,
    });
    console.log(`[seed] ${t.slug} ✓`);
  }

  const outPath = "tests/.artifacts/seed.json";
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify({ tenants: out }, null, 2));
  console.log(`[seed] wrote ${outPath} (${out.length} tenants)`);
}

seed().catch((e) => {
  console.error("[seed] failed:", e);
  process.exit(1);
});
