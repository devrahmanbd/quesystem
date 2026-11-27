/**
 * RBAC + RLS policy smoke tests.
 *
 * Talks directly to Supabase (no UI) using each seeded test user. Verifies:
 *  - `has_role` RPC returns correct booleans per user
 *  - `is_company_member` distinguishes tenant A members from outsiders
 *  - RLS blocks cross-tenant mutations on bookings / pages / services
 *  - anon access is denied for protected tables
 */
import { test, expect } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL!;
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY!;

const PASSWORD = "Test1234!";
const USERS = {
  // admin@test.local is the seeded super_admin (whitelisted by the
  // guard_super_admin_assignment trigger and holding the role row);
  // super@test.lovable.dev can never hold the role — see fixtures/tenants.ts.
  superAdmin: "admin@test.local",
  ownerA: "owner-a@test.lovable.dev",
  ownerB: "owner-b@test.lovable.dev",
  staffA: "staff-a@test.lovable.dev",
  customerA: "customer-a@test.lovable.dev",
} as const;

function freshClient(): SupabaseClient {
  return createClient(URL, KEY, {
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}

async function signIn(email: string) {
  const c = freshClient();
  const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`sign-in ${email}: ${error.message}`);
  return { client: c, userId: data.user!.id };
}

test.describe("RBAC: has_role RPC", () => {
  test("super admin has super_admin role", async () => {
    const { client, userId } = await signIn(USERS.superAdmin);
    const { data, error } = await client.rpc("has_role", {
      _user_id: userId,
      _role: "super_admin",
    });
    expect(error).toBeNull();
    expect(data).toBe(true);
  });

  test("owner A has owner role but NOT super_admin", async () => {
    const { client, userId } = await signIn(USERS.ownerA);
    const owner = await client.rpc("has_role", { _user_id: userId, _role: "owner" });
    const admin = await client.rpc("has_role", { _user_id: userId, _role: "super_admin" });
    expect(owner.data).toBe(true);
    expect(admin.data).toBe(false);
  });

  test("staff A has staff role but NOT owner", async () => {
    const { client, userId } = await signIn(USERS.staffA);
    const staff = await client.rpc("has_role", { _user_id: userId, _role: "staff" });
    const owner = await client.rpc("has_role", { _user_id: userId, _role: "owner" });
    expect(staff.data).toBe(true);
    expect(owner.data).toBe(false);
  });

  test("customer has no elevated roles", async () => {
    const { client, userId } = await signIn(USERS.customerA);
    for (const role of ["owner", "staff", "super_admin"] as const) {
      const r = await client.rpc("has_role", { _user_id: userId, _role: role });
      expect(r.data, `customer should not have ${role}`).toBe(false);
    }
  });
});

test.describe("RBAC: is_company_member", () => {
  test("owner A is a member of tenant A but NOT tenant B", async () => {
    const { client } = await signIn(USERS.ownerA);
    const a = await client
      .from("companies")
      .select("id, slug")
      .eq("slug", "acme-studio")
      .maybeSingle();
    const b = await client.from("companies").select("id, slug").eq("slug", "beam-co").maybeSingle();
    expect(a.data?.id, "tenant A visible to owner A").toBeTruthy();

    const { data: meData } = await client.auth.getUser();
    const uid = meData.user!.id;

    const isA = await client.rpc("is_company_member", { _company: a.data!.id, _user: uid });
    expect(isA.data).toBe(true);

    if (b.data?.id) {
      const isB = await client.rpc("is_company_member", { _company: b.data.id, _user: uid });
      expect(isB.data).toBe(false);
    }
  });
});

test.describe("RLS: cross-tenant mutations are blocked", () => {
  test("owner B cannot update tenant A's services", async () => {
    // Read tenant A's service id with a privileged-enough public read (services are public).
    const reader = freshClient();
    const aCompany = await reader
      .from("companies")
      .select("id")
      .eq("slug", "acme-studio")
      .maybeSingle();
    if (!aCompany.data?.id) test.skip(true, "tenant A not seeded");
    const someService = await reader
      .from("services")
      .select("id")
      .eq("company_id", aCompany.data!.id)
      .limit(1)
      .maybeSingle();
    if (!someService.data?.id) test.skip(true, "no service seeded for tenant A");

    const { client: bClient } = await signIn(USERS.ownerB);
    const { data, error } = await bClient
      .from("services")
      .update({ name: "HACKED BY OWNER B" })
      .eq("id", someService.data!.id)
      .select();

    // Either RLS rejects with an error, or it filters the update to 0 rows.
    const blocked = !!error || !data || data.length === 0;
    expect(blocked, "owner B must not update tenant A's service").toBe(true);
  });

  test("owner B cannot insert a page for tenant A", async () => {
    const reader = freshClient();
    const aCompany = await reader
      .from("companies")
      .select("id")
      .eq("slug", "acme-studio")
      .maybeSingle();
    if (!aCompany.data?.id) test.skip(true, "tenant A not seeded");

    const { client: bClient } = await signIn(USERS.ownerB);
    const { error } = await bClient.from("pages").insert({
      company_id: aCompany.data!.id,
      slug: `rbac-probe-${Date.now()}`,
      title: "RBAC probe",
      status: "draft",
    } as never);
    expect(error, "RLS should block cross-tenant page insert").not.toBeNull();
  });

  test("customer cannot read another customer's booking PII via direct id", async () => {
    const { client } = await signIn(USERS.customerA);
    // List own bookings — should succeed (>=0 rows).
    const own = await client.from("bookings").select("id, customer_email").limit(5);
    expect(own.error, "customer can list own bookings").toBeNull();

    // Try to widen with no filter — RLS must scope to own rows; we can't
    // assert "blocked" since policy returns own rows. Instead verify every
    // returned row belongs to this customer's email.
    const { data: me } = await client.auth.getUser();
    const email = me.user?.email;
    for (const row of own.data ?? []) {
      expect(row.customer_email).toBe(email);
    }
  });
});

test.describe("RLS: anon access to protected tables", () => {
  test("anon cannot read user_roles", async () => {
    const c = freshClient();
    const { data, error } = await c.from("user_roles").select("*").limit(1);
    const blocked = !!error || !data || data.length === 0;
    expect(blocked, "user_roles must not be readable by anon").toBe(true);
  });

  test("anon cannot read audit_log", async () => {
    const c = freshClient();
    const { data, error } = await c.from("audit_log").select("*").limit(1);
    const blocked = !!error || !data || data.length === 0;
    expect(blocked).toBe(true);
  });

  test("anon cannot insert a booking with arbitrary company_id", async () => {
    const c = freshClient();
    const { error } = await c.from("bookings").insert({
      company_id: "00000000-0000-0000-0000-000000000000",
      customer_email: "anon@example.com",
      starts_at: new Date().toISOString(),
    } as never);
    // Either RLS or FK rejects — both are acceptable.
    expect(error).not.toBeNull();
  });
});

test.describe("RLS: CMS posts (cms_posts)", () => {
  test("customer cannot insert a cms_post", async () => {
    const { client } = await signIn(USERS.customerA);
    const { error } = await client.from("cms_posts").insert({
      slug: `rbac-cms-${Date.now()}`,
      title: "RBAC probe",
      kind: "blog",
      body_md: "nope",
    } as never);
    expect(error, "customer must not insert cms_posts").not.toBeNull();
  });

  test("staff cannot insert a cms_post (CMS gated to owner/super_admin)", async () => {
    const { client } = await signIn(USERS.staffA);
    const { error } = await client.from("cms_posts").insert({
      slug: `rbac-cms-staff-${Date.now()}`,
      title: "RBAC probe",
      kind: "blog",
      body_md: "nope",
    } as never);
    expect(error, "staff must not insert cms_posts").not.toBeNull();
  });

  test("anon cannot read unpublished cms_posts", async () => {
    const c = freshClient();
    const { data } = await c
      .from("cms_posts")
      .select("id, published")
      .eq("published", false)
      .limit(5);
    expect((data ?? []).length, "anon must not see drafts").toBe(0);
  });
});

test.describe("RLS: media assets (media_assets)", () => {
  test("anon cannot insert media_assets", async () => {
    const c = freshClient();
    const { error } = await c.from("media_assets").insert({
      path: `rbac-${Date.now()}.png`,
      bucket: "media",
    } as never);
    expect(error).not.toBeNull();
  });

  test("owner B cannot delete owner A's media_assets", async () => {
    const ownerARead = await signIn(USERS.ownerA);
    const a = await ownerARead.client
      .from("companies")
      .select("id")
      .eq("slug", "acme-studio")
      .maybeSingle();
    if (!a.data?.id) test.skip(true, "tenant A not seeded");
    const someAsset = await ownerARead.client
      .from("media_assets")
      .select("id")
      .eq("company_id", a.data!.id)
      .limit(1)
      .maybeSingle();
    if (!someAsset.data?.id) test.skip(true, "no media seeded for tenant A");
    const { client } = await signIn(USERS.ownerB);
    const { data, error } = await client
      .from("media_assets")
      .delete()
      .eq("id", someAsset.data!.id)
      .select();
    const blocked = !!error || !data || data.length === 0;
    expect(blocked).toBe(true);
  });
});

test.describe("RLS: observability + admin tables", () => {
  test("owner cannot read platform_observability", async () => {
    const { client } = await signIn(USERS.ownerA);
    const { data, error } = await client.from("platform_observability").select("*").limit(1);
    const blocked = !!error || !data || data.length === 0;
    expect(blocked, "platform_observability is super_admin only").toBe(true);
  });

  test("owner cannot update platform_observability", async () => {
    const { client } = await signIn(USERS.ownerA);
    const { data, error } = await client
      .from("platform_observability")
      .update({ gtm_container_id: "GTM-HACK" } as never)
      .neq("id", "00000000-0000-0000-0000-000000000000")
      .select();
    const blocked = !!error || !data || data.length === 0;
    expect(blocked).toBe(true);
  });

  test("owner cannot read platform_errors", async () => {
    const { client } = await signIn(USERS.ownerA);
    const { data, error } = await client.from("platform_errors").select("*").limit(1);
    const blocked = !!error || !data || data.length === 0;
    expect(blocked).toBe(true);
  });

  test("owner cannot mutate plans", async () => {
    const { client } = await signIn(USERS.ownerA);
    const { error } = await client.from("plans").insert({
      slug: `rbac-plan-${Date.now()}`,
      name: "RBAC probe",
      price_cents: 0,
    } as never);
    expect(error, "plans table is super_admin only").not.toBeNull();
  });

  test("owner cannot write audit_log directly", async () => {
    const { client } = await signIn(USERS.ownerA);
    const { error } = await client.from("audit_log").insert({
      action: "rbac.probe",
      target_type: "test",
      target_id: "00000000-0000-0000-0000-000000000000",
    } as never);
    expect(error).not.toBeNull();
  });
});
