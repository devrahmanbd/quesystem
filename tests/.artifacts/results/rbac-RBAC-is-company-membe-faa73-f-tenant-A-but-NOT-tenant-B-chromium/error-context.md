# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: rbac.spec.ts >> RBAC: is_company_member >> owner A is a member of tenant A but NOT tenant B
- Location: tests/e2e/rbac.spec.ts:76:3

# Error details

```
Error: tenant A visible to owner A

expect(received).toBeTruthy()

Received: undefined
```

# Test source

```ts
  1   | /**
  2   |  * RBAC + RLS policy smoke tests.
  3   |  *
  4   |  * Talks directly to Supabase (no UI) using each seeded test user. Verifies:
  5   |  *  - `has_role` RPC returns correct booleans per user
  6   |  *  - `is_company_member` distinguishes tenant A members from outsiders
  7   |  *  - RLS blocks cross-tenant mutations on bookings / pages / services
  8   |  *  - anon access is denied for protected tables
  9   |  */
  10  | import { test, expect } from "@playwright/test";
  11  | import { createClient, type SupabaseClient } from "@supabase/supabase-js";
  12  | 
  13  | const URL = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL!;
  14  | const KEY =
  15  |   process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.SUPABASE_PUBLISHABLE_KEY!;
  16  | 
  17  | const PASSWORD = "Test1234!";
  18  | const USERS = {
  19  |   superAdmin: "super@test.lovable.dev",
  20  |   ownerA: "owner-a@test.lovable.dev",
  21  |   ownerB: "owner-b@test.lovable.dev",
  22  |   staffA: "staff-a@test.lovable.dev",
  23  |   customerA: "customer-a@test.lovable.dev",
  24  | } as const;
  25  | 
  26  | function freshClient(): SupabaseClient {
  27  |   return createClient(URL, KEY, {
  28  |     auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  29  |   });
  30  | }
  31  | 
  32  | async function signIn(email: string) {
  33  |   const c = freshClient();
  34  |   const { data, error } = await c.auth.signInWithPassword({ email, password: PASSWORD });
  35  |   if (error) throw new Error(`sign-in ${email}: ${error.message}`);
  36  |   return { client: c, userId: data.user!.id };
  37  | }
  38  | 
  39  | test.describe("RBAC: has_role RPC", () => {
  40  |   test("super admin has super_admin role", async () => {
  41  |     const { client, userId } = await signIn(USERS.superAdmin);
  42  |     const { data, error } = await client.rpc("has_role", {
  43  |       _user_id: userId,
  44  |       _role: "super_admin",
  45  |     });
  46  |     expect(error).toBeNull();
  47  |     expect(data).toBe(true);
  48  |   });
  49  | 
  50  |   test("owner A has owner role but NOT super_admin", async () => {
  51  |     const { client, userId } = await signIn(USERS.ownerA);
  52  |     const owner = await client.rpc("has_role", { _user_id: userId, _role: "owner" });
  53  |     const admin = await client.rpc("has_role", { _user_id: userId, _role: "super_admin" });
  54  |     expect(owner.data).toBe(true);
  55  |     expect(admin.data).toBe(false);
  56  |   });
  57  | 
  58  |   test("staff A has staff role but NOT owner", async () => {
  59  |     const { client, userId } = await signIn(USERS.staffA);
  60  |     const staff = await client.rpc("has_role", { _user_id: userId, _role: "staff" });
  61  |     const owner = await client.rpc("has_role", { _user_id: userId, _role: "owner" });
  62  |     expect(staff.data).toBe(true);
  63  |     expect(owner.data).toBe(false);
  64  |   });
  65  | 
  66  |   test("customer has no elevated roles", async () => {
  67  |     const { client, userId } = await signIn(USERS.customerA);
  68  |     for (const role of ["owner", "staff", "super_admin"] as const) {
  69  |       const r = await client.rpc("has_role", { _user_id: userId, _role: role });
  70  |       expect(r.data, `customer should not have ${role}`).toBe(false);
  71  |     }
  72  |   });
  73  | });
  74  | 
  75  | test.describe("RBAC: is_company_member", () => {
  76  |   test("owner A is a member of tenant A but NOT tenant B", async () => {
  77  |     const { client } = await signIn(USERS.ownerA);
  78  |     const a = await client.from("companies").select("id, slug").eq("slug", "acme-studio").maybeSingle();
  79  |     const b = await client.from("companies").select("id, slug").eq("slug", "beam-co").maybeSingle();
> 80  |     expect(a.data?.id, "tenant A visible to owner A").toBeTruthy();
      |                                                       ^ Error: tenant A visible to owner A
  81  | 
  82  |     const { data: meData } = await client.auth.getUser();
  83  |     const uid = meData.user!.id;
  84  | 
  85  |     const isA = await client.rpc("is_company_member", { _company: a.data!.id, _user: uid });
  86  |     expect(isA.data).toBe(true);
  87  | 
  88  |     if (b.data?.id) {
  89  |       const isB = await client.rpc("is_company_member", { _company: b.data.id, _user: uid });
  90  |       expect(isB.data).toBe(false);
  91  |     }
  92  |   });
  93  | });
  94  | 
  95  | test.describe("RLS: cross-tenant mutations are blocked", () => {
  96  |   test("owner B cannot update tenant A's services", async () => {
  97  |     // Read tenant A's service id with a privileged-enough public read (services are public).
  98  |     const reader = freshClient();
  99  |     const aCompany = await reader.from("companies").select("id").eq("slug", "acme-studio").maybeSingle();
  100 |     if (!aCompany.data?.id) test.skip(true, "tenant A not seeded");
  101 |     const someService = await reader
  102 |       .from("services")
  103 |       .select("id")
  104 |       .eq("company_id", aCompany.data!.id)
  105 |       .limit(1)
  106 |       .maybeSingle();
  107 |     if (!someService.data?.id) test.skip(true, "no service seeded for tenant A");
  108 | 
  109 |     const { client: bClient } = await signIn(USERS.ownerB);
  110 |     const { data, error } = await bClient
  111 |       .from("services")
  112 |       .update({ name: "HACKED BY OWNER B" })
  113 |       .eq("id", someService.data!.id)
  114 |       .select();
  115 | 
  116 |     // Either RLS rejects with an error, or it filters the update to 0 rows.
  117 |     const blocked = !!error || !data || data.length === 0;
  118 |     expect(blocked, "owner B must not update tenant A's service").toBe(true);
  119 |   });
  120 | 
  121 |   test("owner B cannot insert a page for tenant A", async () => {
  122 |     const reader = freshClient();
  123 |     const aCompany = await reader.from("companies").select("id").eq("slug", "acme-studio").maybeSingle();
  124 |     if (!aCompany.data?.id) test.skip(true, "tenant A not seeded");
  125 | 
  126 |     const { client: bClient } = await signIn(USERS.ownerB);
  127 |     const { error } = await bClient.from("pages").insert({
  128 |       company_id: aCompany.data!.id,
  129 |       slug: `rbac-probe-${Date.now()}`,
  130 |       title: "RBAC probe",
  131 |       status: "draft",
  132 |     } as never);
  133 |     expect(error, "RLS should block cross-tenant page insert").not.toBeNull();
  134 |   });
  135 | 
  136 |   test("customer cannot read another customer's booking PII via direct id", async () => {
  137 |     const { client } = await signIn(USERS.customerA);
  138 |     // List own bookings — should succeed (>=0 rows).
  139 |     const own = await client.from("bookings").select("id, customer_email").limit(5);
  140 |     expect(own.error, "customer can list own bookings").toBeNull();
  141 | 
  142 |     // Try to widen with no filter — RLS must scope to own rows; we can't
  143 |     // assert "blocked" since policy returns own rows. Instead verify every
  144 |     // returned row belongs to this customer's email.
  145 |     const { data: me } = await client.auth.getUser();
  146 |     const email = me.user?.email;
  147 |     for (const row of own.data ?? []) {
  148 |       expect(row.customer_email).toBe(email);
  149 |     }
  150 |   });
  151 | });
  152 | 
  153 | test.describe("RLS: anon access to protected tables", () => {
  154 |   test("anon cannot read user_roles", async () => {
  155 |     const c = freshClient();
  156 |     const { data, error } = await c.from("user_roles").select("*").limit(1);
  157 |     const blocked = !!error || !data || data.length === 0;
  158 |     expect(blocked, "user_roles must not be readable by anon").toBe(true);
  159 |   });
  160 | 
  161 |   test("anon cannot read audit_log", async () => {
  162 |     const c = freshClient();
  163 |     const { data, error } = await c.from("audit_log").select("*").limit(1);
  164 |     const blocked = !!error || !data || data.length === 0;
  165 |     expect(blocked).toBe(true);
  166 |   });
  167 | 
  168 |   test("anon cannot insert a booking with arbitrary company_id", async () => {
  169 |     const c = freshClient();
  170 |     const { error } = await c.from("bookings").insert({
  171 |       company_id: "00000000-0000-0000-0000-000000000000",
  172 |       customer_email: "anon@example.com",
  173 |       starts_at: new Date().toISOString(),
  174 |     } as never);
  175 |     // Either RLS or FK rejects — both are acceptable.
  176 |     expect(error).not.toBeNull();
  177 |   });
  178 | });
  179 | 
  180 | test.describe("RLS: CMS posts (cms_posts)", () => {
```