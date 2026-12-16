import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("E1 governed Recovery workspace contract", () => {
  it("uses the owner-only booking operations authority instead of generic booking visibility", () => {
    const source = read("src/lib/recovery-queue.functions.ts");

    expect(source).toContain("requireSupabaseAuth");
    expect(source).toContain("resolveBookingOperationsCompanyId");
    expect(source).toContain('klass: "permission"');
    expect(source).toContain("httpStatus: 403");
    expect(source).not.toContain("requireCompanyAccess");
    expect(source).not.toContain("isCompanyMember");
  });

  it("keeps the reader bounded, tenant-scoped, and free of side-effect paths", () => {
    const source = read("src/lib/recovery-queue.functions.ts");

    expect(source).toContain("RECOVERY_QUEUE_LIMIT = 50");
    expect(source).toContain('.eq("company_id", companyId)');
    expect(source).toContain('.in("status", ACTIVE_RECOVERY_STATUSES)');
    expect(source).toContain("resilientWorkspaceCall");
    expect(source).not.toContain("supabaseAdmin");
    expect(source).not.toContain(".insert(");
    expect(source).not.toContain(".update(");
    expect(source).not.toContain(".delete(");
    expect(source).not.toContain("voice_call_schedules");
    expect(source).not.toContain("dispatchDueReminders");
  });

  it("registers a fail-closed rate-limit bucket for customer-adjacent queue data", () => {
    const buckets = read("src/lib/workspace-buckets.server.ts");

    expect(buckets).toContain('"workspace.recovery"');
    expect(buckets).toContain('bucket: "workspace.recovery"');
    expect(buckets).toContain("limit: 8");
    expect(buckets).toContain("sensitive: true");
  });

  it("keeps the dashboard destination capability-aware without role-derived navigation", () => {
    const registry = read("src/lib/capability-registry.ts");
    const shell = read("src/components/team-shell.tsx");
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");

    expect(registry).toContain('prefix: "/dashboard/recovery"');
    expect(registry).toContain('requirement: "bookings.view"');
    // Stitch follow-up (2026-12-13, owner-directed): Recovery is back in
    // the primary rail and stays reachable from Bookings; the shell
    // still gates it through the capability registry.
    expect(bookings).toContain('to="/dashboard/recovery"');
    expect(shell).toContain('to: "/dashboard/recovery"');
    expect(shell).toContain("canDiscoverCapabilityRequirement");
    expect(shell).not.toContain("ownerOnly");
  });

  it("enables audited manual actions without claiming delivery", () => {
    const route = read("src/routes/_authenticated/dashboard.recovery.tsx");

    expect(route).toContain("Manual actions, honestly recorded");
    expect(route).toContain("Released slots");
    expect(route).toContain("Send waitlist offer");
    expect(route).toContain("queued, not sent");
    expect(route).toContain("No queue data is shown until the operational source is available.");
    expect(route).not.toContain("Manual review only");
    expect(route).not.toContain("Start call");
    expect(route).not.toContain("Reschedule booking");
    expect(route).not.toContain("Replay queue");
  });
});
