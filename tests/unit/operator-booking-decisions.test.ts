/**
 * PR #48 owner A/A/A decisions + review fix list (2026-12-11).
 * Source-contract assertions; SQL behaviour is proven in the disposable
 * DB (tests/security/pr48-operator-decisions.local.sql).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");
const hardening = read("supabase/migrations/20261212160000_pr48_manager_scope_hardening.sql");
const decisions = read("supabase/migrations/20261212161000_pr48_operator_booking_decisions.sql");
const operatorFns = read("src/lib/operator-booking.functions.ts");
const form = read("src/components/operator-booking-form.tsx");

describe("I-1 legacy AI/support policies exclude manager", () => {
  it("covers all six tables and narrows membership to non-manager", () => {
    for (const table of [
      "visitor_personas",
      "conversation_sessions",
      "conversation_messages",
      "support_tickets",
      "callback_requests",
      "company_knowledge_base",
    ]) {
      expect(hardening).toContain(`'${table}'`);
    }
    expect(hardening).toContain("role::text <> ''manager''");
    expect(hardening).toContain("AS RESTRICTIVE FOR INSERT TO authenticated");
  });
});

describe("I-5 location scope requires manager_location_id", () => {
  it("constrains both membership and invites, deletion restricted", () => {
    expect(hardening).toContain("manager_scope = 'location' AND manager_location_id IS NOT NULL");
    expect(hardening.match(/ON DELETE RESTRICT/g)?.length).toBeGreaterThanOrEqual(2);
    expect(hardening).not.toContain("ON DELETE SET NULL (manager_location_id)");
  });
});

describe("staff provisioning (bookings.create role proof)", () => {
  it("acceptance grants user_roles staff; backfill covers existing staff", () => {
    expect(hardening).toContain("INSERT INTO public.user_roles (user_id, role)");
    expect(hardening).toContain("VALUES (actor, 'staff'::public.app_role)");
    expect(hardening).toContain("WHERE m.role::text = 'staff'");
  });
});

describe("A1 operator bookings born confirmed", () => {
  it("confirms in-transaction, clears deadline, audits actor+source", () => {
    expect(decisions).toContain("SET status = 'confirmed', confirm_deadline = NULL");
    expect(decisions).toContain("'source', 'operator'");
    expect(decisions).toContain("actor, 'operator'");
    expect(decisions).not.toContain("submitted_deadline");
    expect(decisions).toContain("create_public_booking_serialized_internal");
  });
});

describe("A2 blocklist check with audited override", () => {
  it("surfaces the match and requires override + reason", () => {
    expect(decisions).toContain("operator_booking_blocklisted");
    expect(decisions).toContain("'entry_value', blocklist_match.entry_value");
    expect(decisions).toContain("coalesce(_blocklist_override, false) AND override_reason IS NULL");
    expect(decisions).toContain("'matched_entry_id', blocklist_match.id");
    expect(operatorFns).toContain('status: "blocklisted"');
    expect(form).toContain("Override blocklist");
    expect(form).toContain("Override reason (recorded in the audit log)");
  });
});

describe("A3 location stamping at admission", () => {
  it("explicit > staff > service > sole; unresolved multi-location must choose", () => {
    expect(decisions).toContain("operator_booking_location_required");
    expect(decisions).toContain("bookings_stamp_location");
    expect(decisions).toContain("HAVING count(*) = 1");
    expect(operatorFns).toContain('status: "location_required"');
    expect(form).toContain("const needsLocation = locationChoices.length > 1;");
    expect(form).toContain("locationChoices.length === 1");
    expect(form).toContain(
      "locationChoices.find((location) => location.id === selectedLocationId)?.id",
    );
    expect(form).toContain('aria-label="Location"');
    expect(form).toContain("setTime("");");
  });

  it("WS12: operator RPC is authenticated-only, no anon/PUBLIC grant", () => {
    expect(decisions).toContain("FROM PUBLIC, anon, service_role");
    expect(decisions).toContain("TO authenticated");
    expect(decisions).not.toMatch(/GRANT EXECUTE[^;]*TO (anon|PUBLIC)/);
  });
});
