/**
 * Codex handoff completion backend contracts (docs/handoffs/codex.md):
 * scoped recovery projection, eligible waitlist matches, workspace
 * notifications feed, waitlist join entry point, neutral pending shell.
 * Source-contract style, matching prism-shell.test.ts.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

describe("scoped recovery + waitlist match projection", () => {
  const recovery = read("src/lib/recovery-queue.functions.ts");
  it("accepts staff/location/date filters and validates them", () => {
    expect(recovery).toContain("staffId?: string");
    expect(recovery).toContain("locationId?: string");
    expect(recovery).toContain("createdFrom?: string");
    expect(recovery).toContain("parseRecoveryQueueInput");
  });
  it("derives association from the referenced booking, company-scoped", () => {
    expect(recovery).toContain("ref_booking_id");
    expect(recovery).toContain('.eq("company_id", companyId)');
    expect(recovery).toContain("assigned_staff_ids");
  });
  it("withholds unscoped tasks from filtered reads", () => {
    expect(recovery).toContain("if (!booking) return false;");
  });
  it("eligible matches come from the owner-checked RPC, not estimation", () => {
    expect(recovery).toContain("list_released_slots_for_recovery");
    expect(recovery).toContain("waiting_count");
    expect(recovery).toContain("slotMatches");
  });
  it("dashboard consumes the scoped projection under filters", () => {
    const home = read("src/components/business-home.tsx");
    expect(home).toContain("includeSlotMatches: true");
    expect(home).toContain("eligible waitlist");
    expect(home).not.toContain("Booking details are unavailable.");
  });
});

describe("workspace notifications feed backend", () => {
  const migration = read("supabase/migrations/20261219090000_workspace_notifications_feed.sql");
  const fns = read("src/lib/workspace-notifications.functions.ts");
  it("table carries recipient, read state and dedupe", () => {
    expect(migration).toContain("CREATE TABLE IF NOT EXISTS public.workspace_notifications");
    expect(migration).toContain("recipient_user_id");
    expect(migration).toContain("read_at");
    expect(migration).toContain("UNIQUE (recipient_user_id, dedupe_key)");
  });
  it("RLS restricts to recipient; producers are trigger-only", () => {
    expect(migration).toContain("recipient_user_id = auth.uid()");
    expect(migration).toContain("workspace_notify_followup_task");
    expect(migration).toContain("workspace_notify_released_slot");
    expect(migration).toContain("workspace_notify_booking_pending");
    expect(migration).toContain("workspace_notify_waitlist_join");
    expect(migration).not.toMatch(
      /GRANT INSERT ON public\.workspace_notifications TO authenticated/,
    );
  });
  it("read/mark-read are authorized server functions", () => {
    expect(fns).toContain("getWorkspaceNotifications");
    expect(fns).toContain("markWorkspaceNotificationsRead");
    expect(fns).toContain("requireSupabaseAuth");
    expect(fns).toContain("resolveBookingOperationsCompanyId");
  });
  it("bell is wired to the real feed, not disabled", () => {
    const shell = read("src/components/team-shell.tsx");
    expect(shell).toContain("OwnerNotificationsBell");
    expect(shell).not.toContain("Notifications unavailable");
  });
});

describe("waitlist join entry point", () => {
  it("customer form calls the validated joinWaitlist backend", () => {
    const form = read("src/components/waitlist-join.tsx");
    expect(form).toContain("joinWaitlist");
    const book = read("src/routes/u.$slug.book.tsx");
    expect(book).toContain("waitlist-join");
  });
});

describe("neutral pending shell + mobile dock", () => {
  it("owner chrome only for verified owner", () => {
    const shell = read("src/components/team-shell.tsx");
    expect(shell).toContain("const ownerShell = isDashboardPath && isOwner;");
    expect(shell).toContain("que-shell-pending");
    expect(shell).not.toContain("(isOwner || loading)");
  });
  it("dock columns follow destination count and labels show", () => {
    const css = read("src/components/workspace-navigation.css");
    expect(css).toContain("repeat(auto-fit, minmax(0, 1fr))");
    expect(css).toContain(".workspace-mobile-dock__link > span");
  });
});
