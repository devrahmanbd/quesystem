/**
 * Authoritative test fixtures.
 *
 * These mirror the seed migration (supabase/migrations/...seed test data...sql)
 * which creates two tenants and their users. Importing these constants prevents
 * spec drift where one file hardcodes "tenant-a" while another uses the real
 * seeded slug "acme-studio".
 *
 * If you add a new seeded tenant or change a slug/email in the migration, edit
 * this file and the spec suite picks the change up automatically.
 */
export const PASSWORD = "Test1234!";

// The super_admin persona is admin@test.local, NOT super@test.lovable.dev:
// the product's guard_super_admin_assignment() trigger whitelists which
// emails may hold the super_admin role (admin@qubickle.com,
// devrahmanbd@gmail.com, admin@test.local), and admin@test.local is the
// seeded account that actually holds the role row. super@test.lovable.dev
// exists but can never be granted super_admin under that guard — specs
// that treated it as the super_admin persona were asserting against an
// account the product deliberately keeps role-less (Phase 01 continuation,
// 2026-11-27).
export const SUPER_EMAIL = "admin@test.local";

// The platform console (/root, reached via the /admin redirect) applies a
// second, deliberate gate on top of the role: checkIsAdmin requires the
// super_admin role AND an email in ADMIN_EMAIL_WHITELIST
// (src/lib/admin.functions.ts: admin@qubickle.com, devrahmanbd@gmail.com).
// admin@test.local holds the role but is not whitelisted, so it lands on
// the console's "Restricted area" state by design. This staging fixture
// (created 2026-12-03, PR #30 pre-merge closure; password = PASSWORD)
// satisfies both halves and is the persona for console-reachability
// assertions. Staging only — no such account is provisioned in
// production by the test programme.
export const SUPER_ADMIN_CONSOLE_EMAIL = "admin@qubickle.com";

export interface SeededTenant {
  slug: string;
  ownerEmail: string;
  staffEmail?: string;
  customerEmail?: string;
}

// TENANT_A defaults to the seeded acme-studio personas. The Phase 01
// acceptance runner overrides it per run (QUE_E2E_TENANT_A_* in the
// spec env) to point at the run's ISOLATED fixture tenant — created by
// scripts/qa/phase01/provision.ts — so acceptance runs never accumulate
// records in the shared seeded tenant. Without the env (every ad-hoc
// spec run) the seeded values apply unchanged.
export const TENANT_A: SeededTenant = {
  slug: process.env.QUE_E2E_TENANT_A_SLUG ?? "acme-studio",
  ownerEmail: process.env.QUE_E2E_TENANT_A_OWNER_EMAIL ?? "owner-a@test.lovable.dev",
  staffEmail: process.env.QUE_E2E_TENANT_A_STAFF_EMAIL ?? "staff-a@test.lovable.dev",
  customerEmail: process.env.QUE_E2E_TENANT_A_CUSTOMER_EMAIL ?? "customer-a@test.lovable.dev",
};

export const TENANT_B: SeededTenant = {
  slug: "beam-co",
  ownerEmail: "owner-b@test.lovable.dev",
};

export const TENANTS = [TENANT_A, TENANT_B] as const;
export const TENANT_SLUGS = TENANTS.map((t) => t.slug);
