/**
 * WS1d live proof — durable self-unlink (finding F-Q1-1).
 *
 * Drives the REAL tenant login/account pages on a preview of this
 * branch against the disposable QUE stack, with DB readback at every step:
 *   1. guest booking exists under the customer's email (unlinked)
 *   2. login → automatic bind links the account + backfills the booking
 *   3. account page shows the booking
 *   4. UI unlink → account row deleted, suppression tombstone written,
 *      booking de-linked
 *   5. sign out + login again → automatic bind must NOT re-create the
 *      link (suppression respected); account page shows no history
 *   6. explicit re-link (bind replayed with relink: true through the
 *      app's own serverFn endpoint, using the session the login just
 *      established) → account + history restored, suppression cleared
 *
 *   bun run test:qa:unlink -- --label after
 * Flags: --base <url> (default http://127.0.0.1:3229), --label <name>,
 * --publish-evidence (writes docs/evidence/security-hardening/ws1d-<label>/).
 */
import { createClient } from "@supabase/supabase-js";
import { chromium, type Page, type Request } from "playwright";
import { resolveQaEnv, assertDisposableIdentity } from "../phase01/env";
import { generateRunId, REPO_ROOT } from "../phase01/provision";
import { ensureIsolatedTenant } from "../phase01/tenant";
import * as fs from "node:fs";
import * as path from "node:path";

const args = process.argv.slice(2);
function flag(name: string): string | null {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? null) : null;
}
const base = flag("base") ?? "http://127.0.0.1:3229";
const label = flag("label") ?? "run";
const publish = args.includes("--publish-evidence");

const env = resolveQaEnv();
assertDisposableIdentity(env);
const admin = createClient(env.supabaseUrl, env.serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

interface Check {
  step: string;
  name: string;
  pass: boolean;
  detail: string;
}
const checks: Check[] = [];
function check(step: string, name: string, pass: boolean, detail: string) {
  checks.push({ step, name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} [${step}] ${name} — ${detail}`);
}

const runId = generateRunId();
const email = `unlink-${runId}@example.com`;
const password = "Test1234!";
let userId = "";
let bookingId = "";
let companyId = "";
let serviceName = "";
let tenantSlug = "";

async function dbState(): Promise<{
  account: string | null;
  suppression: string | null;
  bookingLink: string | null;
}> {
  const { data: acct } = await admin
    .from("customer_accounts")
    .select("id")
    .eq("company_id", companyId)
    .eq("user_id", userId)
    .maybeSingle();
  const { data: supp } = await admin
    .from("customer_link_suppressions")
    .select("id")
    .eq("company_id", companyId)
    .eq("user_id", userId)
    .maybeSingle();
  const { data: bk } = await admin
    .from("bookings")
    .select("customer_account_id")
    .eq("id", bookingId)
    .maybeSingle();
  return {
    account: acct?.id ?? null,
    suppression: supp?.id ?? null,
    bookingLink: bk?.customer_account_id ?? null,
  };
}

async function signIn(page: Page) {
  await page.goto(`${base}/u/${tenantSlug}/login`, { waitUntil: "domcontentloaded" });
  // The tab click is inert until the page hydrates; retry until the
  // password field actually appears.
  const pwField = page.locator('input[type="password"]').first();
  for (let attempt = 0; attempt < 20; attempt++) {
    if (await pwField.isVisible().catch(() => false)) break;
    await page
      .locator("button", { hasText: /^password$/i })
      .first()
      .click()
      .catch(() => {});
    await page.waitForTimeout(750);
  }
  await pwField.waitFor({ timeout: 20_000 });
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill(password);
  const submit = page
    .locator("form button[type='submit']")
    .filter({ hasText: /sign in|log in|continue/i })
    .first();
  if (await submit.count()) await submit.click();
  else await page.locator('input[type="password"]').first().press("Enter");
  await page.waitForURL(new RegExp(`/u/${tenantSlug}/account`), { timeout: 30_000 });
  // The bind fires on SIGNED_IN / session restore; give it a beat, then
  // reload so the account page reflects the bound state.
  await page.waitForTimeout(2500);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
}

async function main() {
  // ── Fixtures ──────────────────────────────────────────────────────
  // Isolated per-run fixture tenant (published, own service) from
  // the shared scaffolding — the proof no longer books into the
  // shared seeded tenant.
  const tenant = await ensureIsolatedTenant(admin, {
    slug: `qa01-unlink-${runId}`,
    label: `Unlink Proof ${runId}`,
  });
  companyId = tenant.companyId;
  tenantSlug = tenant.slug;
  const { data: svc } = await admin
    .from("services")
    .select("id,name")
    .eq("company_id", companyId)
    .eq("is_active", true)
    .limit(1)
    .single();
  serviceName = svc.name;
  const { data: created, error: cErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: `Unlink Proof ${runId}` },
  });
  if (cErr || !created?.user) throw new Error(`createUser failed: ${cErr?.message}`);
  userId = created.user.id;
  const when = new Date(Date.now() + 5 * 86_400_000);
  when.setUTCHours(15, 0, 0, 0);
  const { data: bk, error: bErr } = await admin
    .from("bookings")
    .insert({
      company_id: companyId,
      service_id: svc.id,
      staff_id: null,
      customer_account_id: null,
      customer_name: `Unlink Proof ${runId}`,
      customer_email: email,
      scheduled_at: when.toISOString(),
      status: "confirmed",
      party_size: 1,
    })
    .select("id")
    .single();
  if (bErr || !bk) throw new Error(`booking fixture failed: ${bErr?.message}`);
  bookingId = bk.id;
  console.log(`fixtures: user=${email} booking=${bookingId} service="${serviceName}"`);

  const browser = await chromium.launch();
  const bindRequests: { url: string; headers: Record<string, string>; body: string }[] = [];
  async function newInstrumentedPage(): Promise<Page> {
    // A fresh context per phase: the second sign-in must start from a
    // genuinely signed-out browser (no localStorage session).
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.addInitScript(() => {
      try {
        localStorage.setItem(
          "que_cookie_consent_v1",
          JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
        );
      } catch {
        /* Storage may be unavailable (private mode / quota); the consent seed is best-effort. */
      }
    });
    page.on("request", (req: Request) => {
      const body = req.postData() ?? "";
      if (req.url().includes("_serverFn") && body.includes(tenantSlug)) {
        bindRequests.push({ url: req.url(), headers: req.headers(), body });
      }
    });
    return page;
  }

  // ── Step 2+3: login binds + history visible ───────────────────────
  let page = await newInstrumentedPage();
  await signIn(page);
  let st = await dbState();
  check(
    "2",
    "login bind creates the account and backfills the booking",
    !!st.account && st.bookingLink === st.account,
    `account=${st.account} bookingLink=${st.bookingLink}`,
  );
  const text1 = await page.locator("body").innerText();
  check(
    "3",
    "account page shows the booking after bind",
    text1.includes(serviceName),
    `service "${serviceName}" ${text1.includes(serviceName) ? "present" : "ABSENT"}`,
  );

  // ── Step 4: UI unlink ─────────────────────────────────────────────
  await page
    .getByRole("button", { name: /unlink booking account/i })
    .first()
    .click();
  await page
    .getByRole("button", { name: /confirm unlink/i })
    .first()
    .click();
  await page.waitForTimeout(2500);
  st = await dbState();
  check(
    "4",
    "unlink deletes the account, writes the suppression, de-links the booking",
    !st.account && !!st.suppression && st.bookingLink === null,
    `account=${st.account} suppression=${st.suppression} bookingLink=${st.bookingLink}`,
  );

  // ── Step 5: re-login must NOT silently re-bind ────────────────────
  await page.context().close();
  page = await newInstrumentedPage();
  await signIn(page);
  st = await dbState();
  check(
    "5a",
    "second login does NOT recreate the account (suppression respected)",
    !st.account && !!st.suppression && st.bookingLink === null,
    `account=${st.account} suppression=${st.suppression} bookingLink=${st.bookingLink}`,
  );
  const text2 = await page.locator("body").innerText();
  check(
    "5b",
    "account page shows no history after the suppressed re-login",
    !text2.includes(serviceName),
    `service "${serviceName}" ${text2.includes(serviceName) ? "PRESENT (leak)" : "absent"}`,
  );

  // ── Step 6: explicit re-link restores everything ──────────────────
  // The account page's Link button calls bind({ slug }) — the current
  // UI does not yet pass relink (recorded UI-lane follow-up). To prove
  // the backend contract through the app's own client path, intercept
  // that one request and add relink: true to its seroval payload
  // (boolean true = constant node {"t":2,"s":2}); the request, session
  // and endpoint are otherwise exactly the app's own.
  let intercepted = false;
  await page.route("**/_serverFn/**", async (route) => {
    const req = route.request();
    const body = req.postData() ?? "";
    if (!intercepted && body.includes('"slug"') && body.includes(tenantSlug)) {
      try {
        const parsed = JSON.parse(body);
        const dataNode = parsed?.t?.p?.v?.[0];
        if (dataNode?.p?.k && Array.isArray(dataNode.p.k)) {
          dataNode.p.k.push("relink");
          dataNode.p.v.push({ t: 2, s: 2 });
          intercepted = true;
          await route.continue({ postData: JSON.stringify(parsed) });
          return;
        }
      } catch {
        /* Unparseable or unexpected payload shape; fall through to an unmodified continue. */
      }
    }
    await route.continue();
  });
  const linkBtn = page.getByRole("button", { name: /^link booking account$/i }).first();
  if (!(await linkBtn.count())) {
    const texts = await page.locator("button").allInnerTexts();
    console.log(`no Link button; page buttons: ${JSON.stringify(texts)}`);
  }
  await linkBtn.click();
  await page.waitForTimeout(3000);
  console.log(`relink interception fired: ${intercepted}`);
  st = await dbState();
  check(
    "6",
    "explicit re-link restores the account, the history link, and clears the suppression",
    intercepted && !!st.account && st.bookingLink === st.account && !st.suppression,
    `account=${st.account} bookingLink=${st.bookingLink} suppression=${st.suppression} intercepted=${intercepted}`,
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.waitForTimeout(1500);
  const text3 = await page.locator("body").innerText();
  check(
    "6b",
    "account page shows the booking again after re-link",
    text3.includes(serviceName),
    `service "${serviceName}" ${text3.includes(serviceName) ? "present" : "ABSENT"}`,
  );

  await browser.close();

  // ── Cleanup ───────────────────────────────────────────────────────
  await admin.from("bookings").delete().eq("id", bookingId);
  await admin
    .from("customer_link_suppressions")
    .delete()
    .eq("company_id", companyId)
    .eq("user_id", userId);
  await admin.from("customer_accounts").delete().eq("company_id", companyId).eq("user_id", userId);
  await admin.auth.admin.deleteUser(userId);

  const passed = checks.filter((c) => c.pass).length;
  console.log(`\n== unlink proof (${label}): ${passed}/${checks.length} checks passed ==`);
  if (publish) {
    const dir = path.join(REPO_ROOT, "docs/evidence/security-hardening", `ws1d-${label}`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, "results.json"),
      JSON.stringify(
        {
          runId,
          label,
          base,
          email,
          bookingId,
          checks,
          summary: { passed, total: checks.length },
        },
        null,
        2,
      ),
    );
    console.log(`evidence: ${dir}/results.json`);
  }
  if (passed !== checks.length) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
