/**
 * Recheck round (2026-11-25) — regression pins for the two assessed items.
 *
 * 1. upsertMyGalleryItem carried the D3 id-branch defect the workflows
 *    round fixed in eight other upserts and explicitly left here as a
 *    follow-up: branching on `data.id` presence sent an insert with a
 *    client-generated id down the update path, where .single() on zero
 *    rows failed with an opaque PostgREST error and created nothing.
 *    The fix mirrors the D3 pattern (existence lookup scoped to the
 *    company, branch on existingId, client id stripped from the row).
 *    The createServerFn handler is not unit runnable, so source probes
 *    pin the pattern, matching the D3 pins in backend-workflows.test.ts
 *    (which now also lists this upsert in its UPSERTS table).
 *
 * 2. The recorded "webhooks.functions.ts notifications.server import
 *    bug" (Phase A audit, carried forward unverified) is NOT present in
 *    the merged code: neither webhooks file references notifications at
 *    all, and webhooks.server.ts is an inert Phase 8 containment stub
 *    with zero imports. These pins document the assessed state and
 *    guard the containment behaviour; no working code was changed.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { deliverWebhook, fanoutBookingEvent } from "@/lib/webhooks.server";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

describe("recheck — upsertMyGalleryItem D3 id-branch fix", () => {
  const source = read("src/lib/gallery.functions.ts");
  const slice = source.slice(
    source.indexOf("export const upsertMyGalleryItem"),
    source.indexOf("export const deleteMyGalleryItem"),
  );

  it("looks the row up (company-scoped) and branches on existence, not id presence", () => {
    expect(slice).toContain("let existingId: string | null = null;");
    expect(slice).toContain('.from("gallery_items")');
    expect(slice).toContain('.eq("id", data.id)');
    expect(slice).toContain('.eq("company_id", companyId)');
    expect(slice).toContain(".maybeSingle()");
    expect(slice).toContain("const { data: result, error } = existingId");
    expect(slice).toContain('.eq("id", existingId)');
    expect(slice).not.toContain("const { data: result, error } = data.id");
  });

  it("the client-supplied id never reaches the inserted or updated row", () => {
    expect(slice).toContain("const { id, ...fields } = data;");
    expect(slice).toContain("const row = { ...fields, company_id: companyId };");
    expect(slice).not.toContain("const row = { ...data, company_id: companyId };");
    expect(slice).toContain(".insert(row).select().single()");
  });
});

describe("recheck — webhooks notifications-import assessment (not a defect)", () => {
  it("webhooks.functions.ts has no notifications import or reference", () => {
    const source = read("src/lib/webhooks.functions.ts");
    expect(source).not.toContain("notifications");
    expect(source).toContain('from "./company-access"');
    expect(source).toContain('"./webhooks.server"');
  });

  it("webhooks.server.ts is an inert stub with zero imports", () => {
    const source = read("src/lib/webhooks.server.ts");
    expect(source).not.toMatch(/^import /m);
    expect(source).not.toContain("notifications");
    expect(source).toContain("Outbound webhook delivery is not enabled.");
  });

  it("deliverWebhook fails closed with the retired message and makes no delivery", async () => {
    await expect(deliverWebhook()).resolves.toEqual({
      ok: false,
      error: "Outbound webhook delivery is not enabled.",
    });
  });

  it("fanoutBookingEvent delivers nothing", async () => {
    await expect(fanoutBookingEvent()).resolves.toEqual({ delivered: 0, failed: 0 });
  });
});
