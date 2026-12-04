/**
 * Isolated fixture-tenant scaffolding for the QA harnesses.
 *
 * Why this exists (fixture-reliability fix, 2026-12-04): the Phase 01
 * acceptance provisioner and the Q1/Q2/security harnesses used to seed
 * their fixtures into the SHARED seeded staging tenant (acme-studio,
 * Free plan, 50 bookings/month). Every run added records to the same
 * tenant until app-driven creations began failing with P0001
 * plan-limit errors that had nothing to do with the behavior under
 * test (the Q1 harness read 26/30 for exactly this reason), and the
 * accumulated history made runs depend on each other's leftovers.
 *
 * ensureIsolatedTenant creates (or reuses) a complete, self-contained
 * tenant for one harness run: its own owner/staff/customer auth users,
 * global roles, memberships, service, staff availability and customer
 * account, on the Premium plan (5,000 bookings/month — an existing
 * plan tier with headroom for realistic fixture volume; quota
 * enforcement itself is untouched). Idempotent per slug: re-running a
 * harness with the same run ID reuses the same tenant.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

/** The e2e fixtures' shared sign-in password (tests/e2e/fixtures/
 * tenants.ts PASSWORD). The browser specs sign in with that constant,
 * so harness-created persona users must use it too. */
export const QA_FIXTURE_PASSWORD = "Test1234!";

/** Plan tier for fixture tenants: an existing tier whose bookings cap
 * fits realistic fixture volume (>100 future bookings plus the specs'
 * own app-driven creations) without touching quota enforcement. */
export const QA_FIXTURE_PLAN_CODE = "premium";

export interface IsolatedTenant {
  companyId: string;
  slug: string;
  timezone: string;
  ownerUserId: string;
  ownerEmail: string;
  staffAUserId: string;
  staffAEmail: string;
  staffAId: string;
  staffBUserId: string;
  staffBEmail: string;
  staffBId: string;
  customerUserId: string;
  customerEmail: string;
  customerAccountId: string;
  serviceId: string;
}

async function must<T>(
  label: string,
  q: PromiseLike<{ data: T | null; error: { message: string } | null }>,
): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(`${label}: ${error.message}`);
  if (data === null || data === undefined) throw new Error(`${label}: no row returned`);
  return data;
}

async function findAuthUserId(sb: SupabaseClient, email: string): Promise<string | null> {
  for (let page = 1; page <= 10; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`listUsers: ${error.message}`);
    const hit = data.users.find((u) => u.email === email);
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function ensureUser(sb: SupabaseClient, email: string, slug: string): Promise<string> {
  const existing = await findAuthUserId(sb, email);
  if (existing) return existing;
  const { data, error } = await sb.auth.admin.createUser({
    email,
    password: QA_FIXTURE_PASSWORD,
    email_confirm: true,
    user_metadata: { qa_fixture_tenant: slug },
  });
  if (error || !data?.user) {
    throw new Error(`create fixture user ${email}: ${error?.message ?? "no user returned"}`);
  }
  return data.user.id;
}

export async function ensureIsolatedTenant(
  sb: SupabaseClient,
  opts: { slug: string; label: string },
): Promise<IsolatedTenant> {
  const { slug, label } = opts;
  const ownerEmail = `${slug}-owner@test.lovable.dev`;
  const staffAEmail = `${slug}-staff@test.lovable.dev`;
  const staffBEmail = `${slug}-staffb@test.lovable.dev`;
  const customerEmail = `${slug}-customer@test.lovable.dev`;

  const ownerUserId = await ensureUser(sb, ownerEmail, slug);
  const staffAUserId = await ensureUser(sb, staffAEmail, slug);
  const staffBUserId = await ensureUser(sb, staffBEmail, slug);
  const customerUserId = await ensureUser(sb, customerEmail, slug);

  // Profiles (an auth trigger normally creates them at user creation;
  // the upsert keeps this idempotent either way).
  for (const [id, email] of [
    [ownerUserId, ownerEmail],
    [staffAUserId, staffAEmail],
    [staffBUserId, staffBEmail],
    [customerUserId, customerEmail],
  ] as const) {
    const { error } = await sb
      .from("profiles")
      .upsert({ id, display_name: email.split("@")[0] }, { onConflict: "id" });
    if (error) throw new Error(`profile for ${email}: ${error.message}`);
  }

  // Global roles: role_permissions maps owner/staff to bookings.view
  // and the rest of the Phase 01 permission set; has_permission
  // additionally requires company membership (inserted below). This is
  // the piece a bare company insert misses — without it the operator
  // RPCs and the queue gate fail closed.
  for (const [userId, role] of [
    [ownerUserId, "owner"],
    [staffAUserId, "staff"],
    [staffBUserId, "staff"],
  ] as const) {
    const { error } = await sb
      .from("user_roles")
      .upsert({ user_id: userId, role }, { onConflict: "user_id,role", ignoreDuplicates: true });
    if (error) throw new Error(`user_role ${role} for ${userId}: ${error.message}`);
  }

  const plan = await must(
    "resolve fixture plan",
    sb.from("plans").select("id").eq("code", QA_FIXTURE_PLAN_CODE).single(),
  );

  let company = (
    await sb.from("companies").select("id, timezone").eq("slug", slug).maybeSingle()
  ).data;
  if (!company) {
    company = await must(
      "create fixture company",
      sb
        .from("companies")
        .insert({
          owner_id: ownerUserId,
          slug,
          name: `${label} Studio`,
          tagline: "QA fixture tenant",
          description: `Isolated acceptance fixture tenant ${slug}.`,
          accent_color: "#2563eb",
          phone: "+15550000000",
          email: `hello@${slug}.test`,
          address: "1 Fixture Way",
          is_published: true,
          timezone: "UTC",
        })
        .select("id, timezone")
        .single(),
    );
  }
  const companyId = company.id as string;
  const timezone = (company.timezone as string) || "UTC";

  const { data: existingSub } = await sb
    .from("subscriptions")
    .select("id")
    .eq("company_id", companyId)
    .maybeSingle();
  if (!existingSub) {
    const { error } = await sb
      .from("subscriptions")
      .insert({ company_id: companyId, plan_id: plan.id as string, status: "active" });
    if (error) throw new Error(`fixture subscription: ${error.message}`);
  }

  // Memberships mirror app company setup (the owner holds a member row
  // as well as owning the company; the operator RPCs authorize via it).
  for (const [userId, role] of [
    [ownerUserId, "owner"],
    [staffAUserId, "staff"],
    [staffBUserId, "staff"],
  ] as const) {
    const { data: member } = await sb
      .from("company_members")
      .select("id")
      .eq("company_id", companyId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!member) {
      const { error } = await sb
        .from("company_members")
        .insert({ company_id: companyId, user_id: userId, role });
      if (error) throw new Error(`fixture membership (${role}): ${error.message}`);
    }
  }

  let service = (
    await sb
      .from("services")
      .select("id")
      .eq("company_id", companyId)
      .eq("name", "Consultation")
      .maybeSingle()
  ).data;
  if (!service) {
    service = await must(
      "create fixture service",
      sb
        .from("services")
        .insert({
          company_id: companyId,
          name: "Consultation",
          description: "Initial 30-min consult",
          duration_minutes: 30,
          price_cents: 5000,
          is_active: true,
          sort_order: 0,
        })
        .select("id")
        .single(),
    );
  }

  const ensureStaff = async (
    userId: string,
    displayName: string,
    title: string,
  ): Promise<string> => {
    const { data: existing } = await sb
      .from("staff_members")
      .select("id")
      .eq("company_id", companyId)
      .eq("user_id", userId)
      .maybeSingle();
    if (existing) return existing.id as string;
    const row = await must(
      `create staff member ${displayName}`,
      sb
        .from("staff_members")
        .insert({ company_id: companyId, user_id: userId, display_name: displayName, title })
        .select("id")
        .single(),
    );
    return row.id as string;
  };
  const staffAId = await ensureStaff(staffAUserId, `${label} Staff A`, "Senior Stylist");
  const staffBId = await ensureStaff(staffBUserId, `${label} Staff B`, "Stylist");

  // Staff A availability: Mon–Fri 09:00–17:00 (the provisioner's
  // customer fixture placement reads these rows to pick a working day).
  const { data: availRows } = await sb
    .from("staff_availability")
    .select("weekday")
    .eq("staff_id", staffAId);
  const haveDays = new Set((availRows ?? []).map((r) => r.weekday as number));
  const missingDays = [1, 2, 3, 4, 5]
    .filter((d) => !haveDays.has(d))
    .map((weekday) => ({ staff_id: staffAId, weekday, start_time: "09:00", end_time: "17:00" }));
  if (missingDays.length > 0) {
    const { error } = await sb.from("staff_availability").insert(missingDays);
    if (error) throw new Error(`fixture availability: ${error.message}`);
  }

  let account = (
    await sb
      .from("customer_accounts")
      .select("id")
      .eq("company_id", companyId)
      .eq("user_id", customerUserId)
      .maybeSingle()
  ).data;
  if (!account) {
    account = await must(
      "create fixture customer account",
      sb
        .from("customer_accounts")
        .insert({
          company_id: companyId,
          user_id: customerUserId,
          email: customerEmail,
          display_name: `${label} Customer`,
        })
        .select("id")
        .single(),
    );
  }

  return {
    companyId,
    slug,
    timezone,
    ownerUserId,
    ownerEmail,
    staffAUserId,
    staffAEmail,
    staffAId,
    staffBUserId,
    staffBEmail,
    staffBId,
    customerUserId,
    customerEmail,
    customerAccountId: account.id as string,
    serviceId: service.id as string,
  };
}
