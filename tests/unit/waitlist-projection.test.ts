/**
 * listWaitlist projection (hardening round, 2026-11-27; narrowed
 * WS11, 2026-11-28).
 *
 * Codex's handoff flagged that listWaitlist returned the full
 * RLS-visible waitlist row, including notify_token — the bearer
 * credential for the offer accept/decline flow. Premise verified in
 * code (the handler used select("*")). The hardening round replaced
 * the wildcard with an explicit operational projection; WS11 then
 * settled the dashboard contract with the owner: exactly the six
 * fields the waitlist surface consumes — the same projection PR #26
 * carries onto the integration branch. The dashboard surface is the
 * function's only consumer on either branch, so the broader list
 * (which included customer email/phone) is retired.
 *
 * For a PostgREST select list the string IS the behavior, so this
 * pins the string: the selected column set must be exactly the six,
 * and the token column must never reappear.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = readFileSync(
  join(process.cwd(), "src/lib/workflows.functions.ts"),
  "utf8",
);

function listWaitlistBlock(): string {
  const start = src.indexOf("export const listWaitlist");
  expect(start).toBeGreaterThan(-1);
  const end = src.indexOf("export const", start + 10);
  return src.slice(start, end === -1 ? undefined : end);
}

function selectedColumns(block: string): string[] {
  const match = block.match(/\.select\(\s*"([^"]+)"/);
  expect(match).not.toBeNull();
  return match![1].split(",").map((c) => c.trim());
}

describe("listWaitlist projection", () => {
  it("never selects the notify_token credential or a wildcard", () => {
    const block = listWaitlistBlock();
    // Scoped to the select list itself: the handler's comment names
    // the column while explaining why it must never be selected.
    expect(selectedColumns(block)).not.toContain("notify_token");
    expect(block).not.toContain('select("*")');
    expect(block).not.toContain("select('*')");
  });

  it("selects exactly the six dashboard fields", () => {
    const cols = selectedColumns(listWaitlistBlock());
    expect(cols).toEqual([
      "id",
      "customer_name",
      "service_id",
      "status",
      "offer_expires_at",
      "party_size",
    ]);
  });

  it("does not leak customer contact details or server-only state", () => {
    const cols = selectedColumns(listWaitlistBlock());
    for (const forbidden of [
      "customer_email",
      "customer_phone",
      "company_id",
      "staff_id",
      "notified_at",
      "offered_booking_id",
      "preferred_from",
      "preferred_to",
      "created_at",
      "updated_at",
    ]) {
      expect(cols).not.toContain(forbidden);
    }
  });
});
