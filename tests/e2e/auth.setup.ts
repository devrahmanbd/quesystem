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
import { createHmac } from "node:crypto";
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

/** RFC 6238 TOTP for the disposable CI persona factor (not a real secret). */
function totpCode(secretBase32: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of secretBase32.replace(/=+$/, "").toUpperCase()) {
    bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  }
  const bytes = Buffer.alloc(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const digest = createHmac("sha1", bytes).update(msg).digest();
  const offset = digest[digest.length - 1] & 0x0f;
  const code =
    ((digest[offset] & 0x7f) << 24) |
    (digest[offset + 1] << 16) |
    (digest[offset + 2] << 8) |
    digest[offset + 3];
  return String(code % 1000000).padStart(6, "0");
}

/**
 * Super-admin surfaces require native MFA step-up (AAL2) since the
 * auth/ingress completion round. The platform console persona enrolls
 * a TOTP factor in dashboard security (or steps up an existing one)
 * so its storage state carries an AAL2 session, exactly like a real
 * super admin. The factor secret exists only in the disposable CI DB.
 */
async function stepUpPlatformPersona(page: import("@playwright/test").Page): Promise<void> {
  await page.goto("/dashboard/security", { waitUntil: "domcontentloaded" });
  const add = page.getByRole("button", { name: /add authenticator/i });
  const stepUp = page.getByRole("button", { name: /verify for this session/i });
  const remove = page.getByRole("button", { name: /^remove$/i });
  await add.or(stepUp).or(remove).first().waitFor({ timeout: 30_000 });
  if (
    !(await add.isVisible().catch(() => false)) &&
    !(await stepUp.isVisible().catch(() => false)) &&
    (await page
      .getByText(/unverified/i)
      .first()
      .isVisible()
      .catch(() => false))
  ) {
    // A prior attempt (e.g. a Playwright retry after a failed verify) left
    // an unverified factor: the page then shows neither Add (a factor
    // exists) nor step-up (none is verified). Remove the unverified factor
    // through the same UI a real user would use, then enroll afresh.
    page.once("dialog", (dialog) => void dialog.accept());
    await remove.first().click();
    await add.waitFor({ timeout: 30_000 });
  }
  if (await add.isVisible().catch(() => false)) {
    await add.click();
    const secretCode = page.locator("code").first();
    await secretCode.waitFor({ timeout: 30_000 });
    const secret = (await secretCode.textContent())?.trim() ?? "";
    if (!secret) throw new Error("MFA enrollment secret not shown for platform persona");
    // Do not submit a code in the last seconds of its 30s window: the
    // challenge round-trip can cross the boundary and fail verification.
    const msIntoWindow = Date.now() % 30_000;
    if (msIntoWindow > 25_000) await page.waitForTimeout(30_500 - msIntoWindow);
    await page.locator('input[inputmode="numeric"]').first().fill(totpCode(secret));
    await page.getByRole("button", { name: /verify & enable/i }).click();
  } else {
    // Factor already enrolled in a reused disposable DB: its secret is
    // not recoverable, so this state cannot step up. Fail loudly rather
    // than saving an AAL1 state that fails every admin spec.
    throw new Error(
      "platform persona already has an MFA factor in this database; use a fresh disposable stack",
    );
  }
  await page.getByText(/mfa enabled/i).waitFor({ timeout: 30_000 });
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
    if (persona.file.endsWith("platform.json")) await stepUpPlatformPersona(page);
    await page.context().storageState({ path: persona.file });
  });
}
