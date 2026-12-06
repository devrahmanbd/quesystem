/**
 * Auth setup project (playwright.config.ts "setup" project; every other
 * project depends on it, so this runs once before any spec).
 *
 * Produces the persona storage states under tests/.artifacts/ that specs
 * consume via `browser.newContext({ storageState })` (personas, auth-state,
 * admin-responsive, tenant-domain, dashboard-smoke, …). Previously the files
 * existed only as a side effect of personas.spec.ts' serial "Persona
 * sessions" describe: consumers in other files raced it on parallel workers,
 * and one sign-in timeout aborted the serial group, skipping the remaining
 * sign-ins and manufacturing dozens of downstream ENOENT failures
 * (CI run 47581692241: 29 storage-state failures from one slow sign-in).
 *
 * Persona set + credentials mirror personas.spec.ts and the CI seed
 * (tests/scripts/seed-ci.ts): the super_admin state belongs to
 * admin@test.local — super@test.lovable.dev can never hold the role
 * (guard_super_admin_assignment whitelist; see fixtures/tenants.ts).
 */
import { test as setup } from "@playwright/test";
import { signIn } from "./fixtures/auth";

const PERSONAS = [
  { email: "admin@test.local", file: "tests/.artifacts/super.json" },
  { email: "owner-a@test.lovable.dev", file: "tests/.artifacts/owner.json" },
  { email: "staff-a@test.lovable.dev", file: "tests/.artifacts/staff.json" },
  { email: "customer-a@test.lovable.dev", file: "tests/.artifacts/customer.json" },
  // The platform console (/root) requires super_admin AND the code-level
  // admin email whitelist (src/lib/admin.functions.ts) — admin@test.local
  // holds the role but is not whitelisted, so its console content is the
  // Restricted-area page by design. admin@qubickle.com satisfies both and
  // is the console's real authorized persona (admin-responsive.spec.ts).
  { email: "admin@qubickle.com", file: "tests/.artifacts/platform.json" },
] as const;

for (const persona of PERSONAS) {
  setup(`authenticate ${persona.email}`, async ({ page }) => {
    await signIn(page, persona.email);
    await page.context().storageState({ path: persona.file });
  });
}
