/**
 * listWaitlist narrow projection (Muse security integration, 2026-11-28).
 *
 * Codex's handoff flagged that listWaitlist returned the full
 * RLS-visible waitlist row, including notify_token — the bearer
 * credential for the offer accept/decline flow — plus customer phone
 * and email. Premise verified in code (the handler used select("*")).
 * The fix narrows the server function to exactly the fields the
 * dashboard waitlist UI reads. For a PostgREST select list the string
 * IS the behavior, so this pins the string: the credential and the
 * PII columns must never reappear, and the UI's fields must stay.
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

describe("listWaitlist narrow projection", () => {
  it("never selects the notify_token credential or customer phone/email", () => {
    const block = listWaitlistBlock();
    expect(block).not.toContain("notify_token");
    expect(block).not.toContain("customer_phone");
    expect(block).not.toContain("customer_email");
    expect(block).not.toContain('select("*")');
    expect(block).not.toContain("select('*')");
  });

  it("selects exactly the fields the dashboard waitlist UI reads", () => {
    const block = listWaitlistBlock();
    expect(block).toContain(
      'select("id, customer_name, service_id, status, offer_expires_at, party_size")',
    );
  });
});
