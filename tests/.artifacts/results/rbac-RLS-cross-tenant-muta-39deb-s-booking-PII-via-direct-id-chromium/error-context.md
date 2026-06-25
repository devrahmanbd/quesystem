# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: rbac.spec.ts >> RLS: cross-tenant mutations are blocked >> customer cannot read another customer's booking PII via direct id
- Location: tests/e2e/rbac.spec.ts:136:3

# Error details

```
Error: customer can list own bookings

expect(received).toBeNull()

Received: {"code": "42501", "details": null, "hint": null, "message": "permission denied for function is_company_member"}
```

# Test source

```ts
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
  80  |     expect(a.data?.id, "tenant A visible to owner A").toBeTruthy();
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
> 140 |     expect(own.error, "customer can list own bookings").toBeNull();
      |                                                         ^ Error: customer can list own bookings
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
  181 |   test("customer cannot insert a cms_post", async () => {
  182 |     const { client } = await signIn(USERS.customerA);
  183 |     const { error } = await client.from("cms_posts").insert({
  184 |       slug: `rbac-cms-${Date.now()}`,
  185 |       title: "RBAC probe",
  186 |       kind: "blog",
  187 |       body_md: "nope",
  188 |     } as never);
  189 |     expect(error, "customer must not insert cms_posts").not.toBeNull();
  190 |   });
  191 | 
  192 |   test("staff cannot insert a cms_post (CMS gated to owner/super_admin)", async () => {
  193 |     const { client } = await signIn(USERS.staffA);
  194 |     const { error } = await client.from("cms_posts").insert({
  195 |       slug: `rbac-cms-staff-${Date.now()}`,
  196 |       title: "RBAC probe",
  197 |       kind: "blog",
  198 |       body_md: "nope",
  199 |     } as never);
  200 |     expect(error, "staff must not insert cms_posts").not.toBeNull();
  201 |   });
  202 | 
  203 |   test("anon cannot read unpublished cms_posts", async () => {
  204 |     const c = freshClient();
  205 |     const { data } = await c.from("cms_posts").select("id, published").eq("published", false).limit(5);
  206 |     expect((data ?? []).length, "anon must not see drafts").toBe(0);
  207 |   });
  208 | });
  209 | 
  210 | test.describe("RLS: media assets (media_assets)", () => {
  211 |   test("anon cannot insert media_assets", async () => {
  212 |     const c = freshClient();
  213 |     const { error } = await c.from("media_assets").insert({
  214 |       path: `rbac-${Date.now()}.png`,
  215 |       bucket: "media",
  216 |     } as never);
  217 |     expect(error).not.toBeNull();
  218 |   });
  219 | 
  220 |   test("owner B cannot delete owner A's media_assets", async () => {
  221 |     const reader = freshClient();
  222 |     const a = await reader.from("companies").select("id").eq("slug", "acme-studio").maybeSingle();
  223 |     if (!a.data?.id) test.skip(true, "tenant A not seeded");
  224 |     const someAsset = await reader.from("media_assets").select("id").eq("company_id", a.data!.id).limit(1).maybeSingle();
  225 |     if (!someAsset.data?.id) test.skip(true, "no media seeded for tenant A");
  226 |     const { client } = await signIn(USERS.ownerB);
  227 |     const { data, error } = await client.from("media_assets").delete().eq("id", someAsset.data!.id).select();
  228 |     const blocked = !!error || !data || data.length === 0;
  229 |     expect(blocked).toBe(true);
  230 |   });
  231 | });
  232 | 
  233 | test.describe("RLS: observability + admin tables", () => {
  234 |   test("owner cannot read platform_observability", async () => {
  235 |     const { client } = await signIn(USERS.ownerA);
  236 |     const { data, error } = await client.from("platform_observability").select("*").limit(1);
  237 |     const blocked = !!error || !data || data.length === 0;
  238 |     expect(blocked, "platform_observability is super_admin only").toBe(true);
  239 |   });
  240 | 
```