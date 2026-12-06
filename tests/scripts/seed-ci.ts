import { createClient } from "@supabase/supabase-js";
import { ensureIsolatedTenant, QA_FIXTURE_PASSWORD } from "../../scripts/qa/phase01/tenant";

const api = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const publishableKey = process.env.SUPABASE_PUBLISHABLE_KEY;
if (api !== "http://127.0.0.1:54321" || !serviceKey || !publishableKey) {
  throw new Error(
    "CI fixtures require the disposable loopback Supabase stack and both local keys.",
  );
}

const auth = { persistSession: false, autoRefreshToken: false };
const admin = createClient(api, serviceKey, { auth });

async function read<T>(label: string, operation: PromiseLike<{ data: T | null; error: unknown }>) {
  const { data, error } = await operation;
  if (error || data === null) throw new Error(`Fixture verification failed: ${label}`);
  return data;
}

const tenants = await read(
  "migration-seeded companies",
  admin.from("companies").select("id,slug,owner_id").in("slug", ["acme-studio", "beam-co"]),
);
if (tenants.length !== 2 || tenants[0].owner_id === tenants[1].owner_id) {
  throw new Error("The two migration-seeded companies must have separate owners.");
}
for (const tenant of tenants) {
  await read(
    "seeded service",
    admin.from("services").select("id").eq("company_id", tenant.id).limit(1).single(),
  );
}
const acme = tenants.find((tenant) => tenant.slug === "acme-studio")!;
const mediaPath = acme.id + "/ci-fixture.png";
await read(
  "RBAC media fixture",
  admin
    .from("media_assets")
    .upsert(
      { company_id: acme.id, storage_path: mediaPath, mime_type: "image/png" },
      { onConflict: "company_id,storage_path" },
    )
    .select("id")
    .single(),
);

const users = await read("seeded auth users", admin.auth.admin.listUsers({ perPage: 100 }));
for (const address of ["admin@test.local", "admin@qubickle.com"]) {
  const user = users.users.find(({ email }) => email === address);
  const updated = user
    ? await read(
        "update CI admin persona",
        admin.auth.admin.updateUserById(user.id, {
          password: QA_FIXTURE_PASSWORD,
          email_confirm: true,
        }),
      )
    : await read(
        "create CI admin persona",
        admin.auth.admin.createUser({
          email: address,
          password: QA_FIXTURE_PASSWORD,
          email_confirm: true,
        }),
      );
  if (!updated.user) throw new Error("CI admin persona missing after provision.");
  await read(
    "CI admin role",
    admin
      .from("user_roles")
      .upsert(
        { user_id: updated.user.id, role: "super_admin" },
        { onConflict: "user_id,role", ignoreDuplicates: true },
      )
      .select("user_id"),
  );
}

const isolated = await ensureIsolatedTenant(admin, { slug: "qa01-ci", label: "CI QA" });
if (tenants.some(({ id }) => id === isolated.companyId)) {
  throw new Error("The isolated fixture overlaps a migration-seeded tenant.");
}
await read(
  "persisted isolated customer link",
  admin
    .from("customer_accounts")
    .select("id")
    .eq("company_id", isolated.companyId)
    .eq("id", isolated.customerAccountId)
    .single(),
);

// The migration seed creates customer-a's Acme booking by email only: no
// customer_accounts row and bookings.customer_account_id NULL. The product's
// customer-context contract (hasMyCustomerAppointmentContext, WS38 item 8)
// treats only a LINKED customer as a customer — an unlinked customer-a falls
// through to the workspace-creation runway on /dashboard instead of being
// redirected to /account/bookings, and the account surface has no linked
// bookings to show. Link the fixture customer exactly as the production
// bind flow leaves it (account row + booking pointing at it).
const customerA = users.users.find(({ email }) => email === "customer-a@test.lovable.dev");
if (!customerA) throw new Error("Seeded customer persona missing after provision.");
const customerAccount = await read(
  "CI customer account link",
  admin
    .from("customer_accounts")
    .upsert(
      {
        user_id: customerA.id,
        company_id: acme.id,
        email: "customer-a@test.lovable.dev",
        display_name: "Customer A",
      },
      { onConflict: "user_id,company_id" },
    )
    .select("id")
    .single(),
);
const linkedBookings = await read(
  "CI customer booking link",
  admin
    .from("bookings")
    .update({ customer_account_id: customerAccount.id })
    .eq("company_id", acme.id)
    .eq("customer_email", "customer-a@test.lovable.dev")
    .select("id"),
);
if (!linkedBookings.length) throw new Error("Seeded customer booking missing after link.");
for (const email of [
  "owner-a@test.lovable.dev",
  "owner-b@test.lovable.dev",
  "staff-a@test.lovable.dev",
  "customer-a@test.lovable.dev",
  "admin@test.local",
  "admin@qubickle.com",
  isolated.ownerEmail,
]) {
  const client = createClient(api, publishableKey, { auth });
  const result = await read(
    "sign in to disposable fixture",
    client.auth.signInWithPassword({
      email,
      password: QA_FIXTURE_PASSWORD,
    }),
  );
  if (!result.session) throw new Error("Fixture authentication returned no session.");
}
console.log(
  "Verified two separate browser tenants, an isolated QA tenant, and seven local personas.",
);
