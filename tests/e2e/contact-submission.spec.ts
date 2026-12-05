/**
 * Contact-form submission semantics (FS-6).
 *
 * Until this spec existed, what happens when the /contact form is
 * submitted was verified nowhere (Phase 6 gap G7). The contract, from
 * src/routes/api/public/marketing.lead.ts:
 *   - origin check first → 403 without a matching Origin
 *   - zod-strict body (route enum, name ≥ 2, replyAddress email,
 *     question ≥ 20 chars) → 422 on violation
 *   - honeypot field `website` non-empty → 200 { ok: true, requestId }
 *     WITHOUT persisting a lead. The endpoint returns a requestId on
 *     every response by design (it is the per-request correlation id),
 *     so non-persistence is proven by the read-back test below, not by
 *     the response shape. (Phase 9 correction: the first version of
 *     this spec asserted requestId would be absent — wrong.)
 *   - valid submission → 201 { ok: true, requestId }, one row in
 *     marketing_leads (question stored inside `metadata`; the route
 *     is stored in `source` and `metadata.route` — there are no
 *     top-level `route`/`question` columns); there is NO
 *     deduplication (a repeat submission inserts a second row and
 *     returns 201 again)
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
    // Non-persistence is asserted in the read-back test: the endpoint
    // returns a requestId on honeypot responses by design, so the
    // response shape alone cannot prove nothing was stored.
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
    const baseURL = test.info().project.use.baseURL as string;

    // A honeypot submission with its own marker must NOT appear in
    // storage; the valid submission with its marker MUST.
    const honeypotMarker = `honeypot-${Date.now()}`;
    const hp = await request.post(LEAD_PATH, {
      headers: { Origin: baseURL },
      data: { ...validLead(honeypotMarker), website: "http://spam.example.invalid" },
    });
    expect(hp.status()).toBe(200);

    const marker = `readback-${Date.now()}`;
    const res = await request.post(LEAD_PATH, {
      headers: { Origin: baseURL },
      data: validLead(marker),
    });
    expect(res.status()).toBe(201);

    const lookup = await request.get(
      `${supabaseUrl}/rest/v1/marketing_leads?select=id,name,metadata,created_at&order=created_at.desc&limit=10`,
      { headers: { apikey: serviceKey!, Authorization: `Bearer ${serviceKey}` } },
    );
    expect(lookup.ok()).toBeTruthy();
    const rows = (await lookup.json()) as Array<{ metadata?: { question?: string } }>;
    const questions = rows.map((r) => r.metadata?.question ?? "");
    expect(questions.some((q) => q.includes(marker))).toBe(true);
    expect(questions.some((q) => q.includes(honeypotMarker))).toBe(false);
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
      } catch {
        /* Storage may be unavailable (private mode / quota); the consent seed is best-effort. */
      }
    });
    await page.goto("/contact", { waitUntil: "domcontentloaded" });
    await page.waitForLoadState("networkidle").catch(() => {});

    // Fill-and-verify: the form is a controlled React form, and a fill
    // that lands before hydration completes is wiped when React takes
    // over the inputs (observed in the first Phase 9 run: all fields
    // empty at submit time). Retry each fill until the value sticks —
    // the assertion is the user-visible outcome, not a timing guess.
    async function fillAndVerify(field: ReturnType<typeof page.locator>, value: string) {
      await expect(async () => {
        await field.fill(value);
        await expect(field).toHaveValue(value, { timeout: 1_000 });
      }).toPass({ timeout: 10_000 });
    }

    const marker = `ui-${Date.now()}`;
    const nameField = page
      .getByLabel(/your name|full name|name/i)
      .or(page.locator('input[name="name"]'))
      .first();
    await fillAndVerify(nameField, "E2E Contact Probe");
    const emailField = page
      .getByLabel(/email|reply/i)
      .or(page.locator('input[name="replyAddress"], input[type="email"]'))
      .first();
    await fillAndVerify(emailField, "e2e-contact@example.invalid");
    // The route picker is a radio group ("Contact route: …"), not a
    // <select>; "Sales and fit" is checked by default. Select it
    // explicitly when present. (Phase 9 correction: the first version
    // of this spec drove the first <select> on the page — that is the
    // Business type field — and hung waiting for a "sales" option.)
    const salesRoute = page.getByRole("radio", { name: /sales and fit/i }).first();
    if (await salesRoute.count()) {
      const alreadyChecked = await salesRoute.isChecked().catch(() => true);
      if (!alreadyChecked) await salesRoute.check({ force: true });
    }
    const questionField = page
      .getByLabel(/understand first|question|message|how can we help/i)
      .or(page.locator('textarea[name="question"], textarea[name="message"], textarea'))
      .first();
    await fillAndVerify(questionField, `E2E contact form probe ${marker} — please ignore.`);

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
