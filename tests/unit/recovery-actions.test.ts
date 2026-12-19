/**
 * Manual recovery / waitlist-offer commands (Item 1, 2026-12-15).
 *
 * Pure outcome mapping + source contracts. The authority proof itself
 * (owner succeeds, staff/other-tenant denied, expiry, audit rows, no PII)
 * runs against a disposable database in
 * tests/security/manual-recovery-offer.local.sql; these tests pin the
 * shapes that proof and the UI rely on.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isUuid,
  notificationStateLabel,
  parseManualOfferOutcome,
  parseRecoveryTaskOutcome,
} from "@/lib/recovery-actions";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("manual offer outcome mapping", () => {
  it("maps a recorded offer to queued, never sent", () => {
    const result = parseManualOfferOutcome({
      offered: true,
      entry_id: "11111111-1111-4111-8111-111111111111",
      booking_id: "22222222-2222-4222-8222-222222222222",
      offer_expires_at: "2026-12-15T12:15:00.000Z",
      channel: "email",
      notification_status: "pending",
      replayed: false,
    });
    expect(result).toEqual({
      offered: true,
      entryId: "11111111-1111-4111-8111-111111111111",
      bookingId: "22222222-2222-4222-8222-222222222222",
      offerExpiresAt: "2026-12-15T12:15:00.000Z",
      channel: "email",
      notificationStatus: "pending",
      replayed: false,
    });
  });

  it("keeps denial indistinguishable and honest", () => {
    const result = parseManualOfferOutcome({ offered: false, reason: "not_available" });
    expect(result.offered).toBe(false);
    if (!result.offered) {
      expect(result.message).toContain("not available for your role");
      expect(result.message).not.toMatch(/sent|delivered/i);
    }
  });

  it("labels notification states only as recorded", () => {
    expect(notificationStateLabel("pending", "sms")).toContain("queued");
    expect(notificationStateLabel("pending", "sms")).toContain("not sent yet");
    expect(notificationStateLabel("suppressed", "email")).toContain("suppressed");
    expect(notificationStateLabel("sent", "email")).toContain("provider recorded");
    expect(notificationStateLabel(null, null)).toContain("not recorded");
  });

  it("maps task transitions and invalid moves", () => {
    expect(
      parseRecoveryTaskOutcome({
        ok: true,
        task_id: "33333333-3333-4333-8333-333333333333",
        status: "closed",
        replayed: true,
      }),
    ).toEqual({
      ok: true,
      taskId: "33333333-3333-4333-8333-333333333333",
      status: "closed",
      replayed: true,
    });
    const denied = parseRecoveryTaskOutcome({ ok: false, reason: "invalid_transition" });
    expect(denied.ok).toBe(false);
  });

  it("validates id shapes before any RPC", () => {
    expect(isUuid("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
    expect(isUuid(42)).toBe(false);
  });
});

describe("manual recovery source contracts", () => {
  it("server functions accept ids only — no recipient, channel, or company input", () => {
    const source = read("src/lib/recovery-actions.functions.ts");
    expect(source).toContain("requireSupabaseAuth");
    expect(source).toContain("requireActiveSession");
    expect(source).toContain("offer_released_slot_to_waitlist_for_operator");
    expect(source).toContain("offer_waitlist_entry_to_next_slot_for_operator");
    expect(source).toContain("transition_recovery_task_for_operator");
    expect(source).not.toContain("recipientPhone");
    expect(source).not.toContain("recipientEmail");
    expect(source).not.toContain("notify_token");
    expect(source).not.toContain("supabaseAdmin");
    // Candidates come from the per-slot eligible-entries RPC (the offer
    // predicate), never a service-only waitlist fetch on the board.
    expect(source).toContain("list_eligible_waitlist_entries_for_recovery");
    expect(source).not.toContain('.from("waitlist")');
  });

  it("migration keeps helpers ungranted and commands authenticated-only", () => {
    const sql = read("supabase/migrations/20261215160000_manual_recovery_offer.sql");
    for (const helper of [
      "recovery_actor_is_owner(uuid, uuid)",
      "recovery_operation_replay(uuid, uuid, text, uuid, uuid, uuid)",
      "manual_waitlist_offer_core(uuid, uuid, uuid, uuid)",
    ]) {
      expect(sql).toContain(
        `REVOKE ALL ON FUNCTION public.${helper}\n  FROM PUBLIC, anon, authenticated, service_role;`,
      );
    }
    expect(sql).not.toMatch(/GRANT EXECUTE[^;]*TO (anon|PUBLIC)/);
    // Owner authority + live session inside the boundary.
    expect(sql).toContain("recovery_actor_is_owner");
    expect(sql).toContain("current_session_active()");
    // Expiry semantics preserved from the sweep config.
    expect(sql).toContain("waitlist_hold_minutes BETWEEN 5 AND 120");
    // Queued, never fake-sent; no token in the reminder payload.
    expect(sql).toContain("'waitlist_offer', now(), 'pending'");
    expect(sql).not.toContain("'accept_url'");
    // Append-only audit.
    expect(sql).toContain("recovery_action_events is append-only");
  });

  it("dispatch builds the accept link server-side for manual offers", () => {
    const source = read("src/lib/reminder-orchestration.ts");
    expect(source).toContain("waitlistOfferUrl(resolvePublicBaseUrl(), token)");
  });

  it("registers a fail-closed bucket for recovery actions", () => {
    const buckets = read("src/lib/workspace-buckets.server.ts");
    expect(buckets).toContain('"workspace.recovery-actions"');
    expect(buckets).toContain('bucket: "workspace.recovery-actions"');
  });
});
