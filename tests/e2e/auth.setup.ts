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
 *
 * Fresh-state reuse: the launch gate invokes Playwright once per browser
 * gate inside a single job, and every invocation re-runs this project. Each
 * re-run used to sign every persona in again, and the product's deliberate
 * sign-in throttle (5 attempts per email+IP per 15 minutes — a control the
 * suite must respect, not defeat) eventually rejected the setup sign-ins
 * for the personas with extra consumers (admin@test.local, owner-a),
 * failing whichever gate ran late in the job (run 47648388185: visual-430,
 * whose own specs never ran). The setup project's contract is "a fresh
 * state file exists", so a state file produced moments ago by an earlier
 * invocation in the same workspace satisfies it: reuse it instead of
 * spending another sign-in. On a fresh checkout (every gated-suite run)
 * no file exists and every persona signs in for real, exactly as before.
 */
import { statSync } from "node:fs";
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

// A state file younger than this was produced by an earlier Playwright
// invocation in the same workspace/run and is reused as-is (see header).
const STATE_REUSE_WINDOW_MS = 20 * 60 * 1000;

function freshStateAgeMs(file: string): number | null {
  try {
    return Date.now() - statSync(file).mtimeMs;
  } catch {
    return null;
  }
}

for (const persona of PERSONAS) {
  setup(`authenticate ${persona.email}`, async ({ page }) => {
    const ageMs = freshStateAgeMs(persona.file);
    if (ageMs !== null && ageMs < STATE_REUSE_WINDOW_MS) {
      console.log(
        `reusing storage state for ${persona.email} (written ${Math.round(ageMs / 1000)}s ago by an earlier invocation)`,
      );
      return;
    }
    await signIn(page, persona.email);
    await page.context().storageState({ path: persona.file });
  });
}
