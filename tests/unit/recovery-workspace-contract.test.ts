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
    // Contract 5.0.0 (2026-11-22 workspace redesign): Recovery left the
    // daily rail — the rail is the MVP six — but the queue stays reachable
    // from the surface that owns it (Bookings), and the shell still gates it
    // through the capability registry.
    expect(bookings).toContain('to="/dashboard/recovery"');
    expect(shell).not.toContain('to: "/dashboard/recovery"');
    expect(shell).toContain("canDiscoverCapabilityRequirement");
    expect(shell).not.toContain("ownerOnly");
  });

  it("makes unimplemented side effects explicit in the rendered workspace", () => {
    const route = read("src/routes/_authenticated/dashboard.recovery.tsx");

    expect(route).toContain("Manual review only");
    expect(route).toContain(
      "Messaging, booking changes, retries, replay, and task closure remain unavailable.",
    );
    expect(route).toContain("No queue data is shown until the operational source is available.");
    expect(route).not.toContain("Start call");
    expect(route).not.toContain("Reschedule booking");
    expect(route).not.toContain("Replay queue");
  });
});
