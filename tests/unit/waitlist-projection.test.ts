/**
 * listWaitlist projection (hardening round, 2026-11-27).
 *
 * Codex's handoff flagged that listWaitlist returned the full
 * RLS-visible waitlist row, including notify_token — the bearer
 * credential for the offer accept/decline flow. Premise verified in
 * code (the handler used select("*")). The fix is an explicit
 * projection; for a PostgREST select list the string IS the behavior,
 * so this pins the string: the token column must never reappear, and
 * the operational columns the workspace acts on must stay present.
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

describe("listWaitlist projection", () => {
  it("never selects the notify_token credential", () => {
    const block = listWaitlistBlock();
    expect(block).not.toContain("notify_token");
    expect(block).not.toContain('select("*")');
    expect(block).not.toContain("select('*')");
  });

  it("keeps the operational columns the workspace acts on", () => {
    const block = listWaitlistBlock();
    for (const col of [
      "id",
      "company_id",
      "service_id",
      "staff_id",
      "customer_name",
      "status",
      "notified_at",
      "offer_expires_at",
      "offered_booking_id",
      "party_size",
      "created_at",
    ]) {
      expect(block).toContain(col);
    }
  });
});
