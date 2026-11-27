/**
 * Embed SDK — RETIREMENT CONTRACT (TM-3).
 *
 * The legacy slug-addressed embed loader was retired totally:
 * src/routes/api/public/embed.$.ts answers EVERY path under
 * /api/public/embed/ with 410 + { code: "governed_publication_required" }
 * and Cache-Control: no-store / X-Content-Type-Options: nosniff, because
 * slug-addressed SDKs carry no opaque publication identity and cannot
 * satisfy governed frame authority. The governed embed surface is the
 * live one (see governed-booking-embed-fixture.spec.ts).
 *
 * RETIRED with that surface — recorded here, not silently deleted: the
 * previous loader-contract, host-page mounting, end-to-end traffic, and
 * cookie-jar tests (7 of the 9 tests this file used to hold). They
 * asserted loader behavior — mounting iframes from
 * /api/public/embed/<slug>.js on a third-party host page — that no longer
 * exists, and they cannot be repointed: no governed publication fixture
 * exists on staging to mount. If a governed fixture is ever seeded, new
 * mounting coverage belongs in a new spec against that surface.
 *
 * What remains verifiable, and what this file now pins:
 *   - the retirement response itself, per tenant slug;
 *   - the totality of the retirement (arbitrary embed paths answer the
 *     same 410 contract — it is not per-slug);
 *   - the slug-injection non-reflection property carried over from the
 *     original loader-contract tests.
 */
import { test, expect } from "@playwright/test";
import { TENANT_A as T_A, TENANT_B as T_B } from "./fixtures/tenants";

const SLUGS = [T_A.slug, T_B.slug] as const;

test.describe("Embed SDK – retirement contract", () => {
  for (const slug of SLUGS) {
    test(`loader for ${slug} answers 410 governed_publication_required`, async ({
      request,
      baseURL,
    }) => {
      const res = await request.get(`${baseURL}/api/public/embed/${slug}.js`);
      expect(res.status()).toBe(410);
      const body = (await res.json()) as { code?: string; message?: string };
      expect(body.code).toBe("governed_publication_required");
      const h = res.headers();
      expect(h["cache-control"] ?? "").toContain("no-store");
      expect(h["x-content-type-options"] ?? "").toBe("nosniff");
    });
  }

  test("retirement is total — arbitrary embed paths answer the same 410", async ({
    request,
    baseURL,
  }) => {
    for (const path of ["no-such-tenant.js", "anything", `${T_A.slug}`]) {
      const res = await request.get(`${baseURL}/api/public/embed/${path}`);
      expect(res.status(), `status for /api/public/embed/${path}`).toBe(410);
      const body = (await res.json()) as { code?: string };
      expect(body.code).toBe("governed_publication_required");
    }
  });

  test("retired loader never reflects script-injection payloads", async ({
    request,
    baseURL,
  }) => {
    const payload = "<script>alert(1)</script>";
    const res = await request.get(
      `${baseURL}/api/public/embed/${encodeURIComponent(payload)}.js`,
    );
    expect(res.status()).toBe(410);
    const body = await res.text();
    expect(body).not.toMatch(/<script>alert/i);
    expect(body).not.toContain(payload);
  });
});
