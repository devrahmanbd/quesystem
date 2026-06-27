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

export const SUPER_EMAIL = "super@test.lovable.dev";

export interface SeededTenant {
  slug: string;
  ownerEmail: string;
  staffEmail?: string;
  customerEmail?: string;
}

export const TENANT_A: SeededTenant = {
  slug: "acme-studio",
  ownerEmail: "owner-a@test.lovable.dev",
  staffEmail: "staff-a@test.lovable.dev",
  customerEmail: "customer-a@test.lovable.dev",
};

export const TENANT_B: SeededTenant = {
  slug: "beam-co",
  ownerEmail: "owner-b@test.lovable.dev",
};

export const TENANTS = [TENANT_A, TENANT_B] as const;
export const TENANT_SLUGS = TENANTS.map((t) => t.slug);
