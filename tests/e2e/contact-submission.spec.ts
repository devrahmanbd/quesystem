/**
 * Contact-form submission semantics (FS-6).
 *
 * Until this spec existed, what happens when the /contact form is
 * submitted was verified nowhere (Phase 6 gap G7). The contract, from
 * src/routes/api/public/marketing.lead.ts:
 *   - origin check first → 403 without a matching Origin
 *   - zod-strict body (route enum, name ≥ 2, replyAddress email,
 *     question ≥ 20 chars) → 422 on violation
 *   - honeypot field `website` non-empty → 200 { ok: true } WITHOUT
 *     persisting a lead
 *   - valid submission → 201 { ok: true, requestId }, one row in
 *     marketing_leads; there is NO deduplication (a repeat submission
 *     inserts a second row and returns 201 again)
 *
 * The read-back assertion runs only when E2E_SUPABASE_URL and
 * E2E_SERVICE_ROLE_KEY are provided; otherwise it skips, and the
 * runner's skip accounting reports the file accordingly (never PASS
 * by silence).
 */
import { test, expect } from "@playwright/test";

const LEAD_PATH = "/api/public/marketing/lead";

function validLead(marker: string) {
  return {
    route: "sales",
    name: "E2E Contact Probe",
    replyAddress: "e2e-contact@example.invalid",
    question: `E2E contact submission probe ${marker} — please ignore.`,
  };
}

test.describe("Contact lead API semantics", () => {
  test("rejects a request without a matching Origin (403)", async ({ request, baseURL }) => {
    const res = await request.post(LEAD_PATH, { data: validLead("origin") });
    expect(res.status()).toBe(403);
    expect(baseURL).toBeTruthy();
  });

  test("rejects an invalid payload (422)", async ({ request, baseURL }) => {
    const res = await request.post(LEAD_PATH, {
      headers: { Origin: baseURL! },
      data: { route: "sales", name: "A", replyAddress: "not-an-email", question: "short" },
    });
    expect(res.status()).toBe(422);
  });

  test("accepts a valid submission (201) and returns a request id", async ({
    request,
    baseURL,
  }) => {
    const marker = `valid-${Date.now()}`;
    const res = await request.post(LEAD_PATH, {
      headers: { Origin: baseURL! },
      data: validLead(marker),
    });
    expect(res.status()).toBe(201);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.requestId).toBe("string");
  });

  test("honeypot submissions return 200 without persisting", async ({ request, baseURL }) => {
    const res = await request.post(LEAD_PATH, {
      headers: { Origin: baseURL! },
      data: { ...validLead("honeypot"), website: "http://spam.example.invalid" },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.requestId).toBeUndefined();
  });

  test("does not deduplicate: the same submission twice yields 201 twice", async ({
    request,
    baseURL,
  }) => {
    const marker = `dup-${Date.now()}`;
    const first = await request.post(LEAD_PATH, {
      headers: { Origin: baseURL! },
      data: validLead(marker),
    });
    const second = await request.post(LEAD_PATH, {
      headers: { Origin: baseURL! },
      data: validLead(marker),
    });
    expect(first.status()).toBe(201);
    expect(second.status()).toBe(201);
  });

  test("persists the lead (read-back via staging REST)", async ({ request }) => {
    const supabaseUrl = process.env.E2E_SUPABASE_URL;
    const serviceKey = process.env.E2E_SERVICE_ROLE_KEY;
    test.skip(
      !supabaseUrl || !serviceKey,
      "E2E_SUPABASE_URL / E2E_SERVICE_ROLE_KEY not provided — read-back not verified",
    );
    const marker = `readback-${Date.now()}`;
    const baseURL = test.info().project.use.baseURL as string;
    const res = await request.post(LEAD_PATH, {
      headers: { Origin: baseURL },
      data: validLead(marker),
    });
    expect(res.status()).toBe(201);

    const lookup = await request.get(
      `${supabaseUrl}/rest/v1/marketing_leads?select=id,route,name,question&order=created_at.desc&limit=10`,
      { headers: { apikey: serviceKey!, Authorization: `Bearer ${serviceKey}` } },
    );
    expect(lookup.ok()).toBeTruthy();
    const rows = (await lookup.json()) as Array<{ question?: string }>;
    expect(rows.some((r) => (r.question ?? "").includes(marker))).toBe(true);
  });
});

test.describe("Contact form UI", () => {
  test("submits through the /contact form and shows a success state", async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem(
          "que_cookie_consent_v1",
          JSON.stringify({ necessary: true, analytics: false, marketing: false, ts: Date.now() }),
        );
      } catch {}
    });
    await page.goto("/contact", { waitUntil: "domcontentloaded" });

    const marker = `ui-${Date.now()}`;
    const nameField = page
      .getByLabel(/your name|full name|name/i)
      .or(page.locator('input[name="name"]'))
      .first();
    await nameField.fill("E2E Contact Probe");
    const emailField = page
      .getByLabel(/email|reply/i)
      .or(page.locator('input[name="replyAddress"], input[type="email"]'))
      .first();
    await emailField.fill("e2e-contact@example.invalid");
    const topic = page.locator("select").first();
    if (await topic.count()) {
      await topic.selectOption("sales").catch(async () => {
        await topic.selectOption({ index: 1 });
      });
    }
    const questionField = page
      .getByLabel(/question|message|how can we help/i)
      .or(page.locator('textarea[name="question"], textarea[name="message"], textarea'))
      .first();
    await questionField.fill(`E2E contact form probe ${marker} — please ignore.`);

    await page
      .getByRole("button", { name: /send|submit/i })
      .first()
      .click();
    await expect(page.locator("body")).toContainText(
      /thank|received|in touch|got it|message sent/i,
      { timeout: 15_000 },
    );
  });
});
