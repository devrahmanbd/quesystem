/**
 * Shell workline — genuine overlap, real overdue work (decision-deck round).
 *
 * The workline used to derive conflict from a rolling 2-hour window (any
 * two confirmed bookings near now counted, regardless of staff or
 * duration) and staff at-risk from `queueCount - 1` arithmetic. Both are
 * now derived the same way as the owner deck: genuine same-staff window
 * intersection, and the staff member's own overdue-pending count. The
 * pure helper is pinned behaviourally; the handler is pinned by source
 * (the handlers are not unit runnable, and the composer is exercised live
 * on staging).
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  findOverlappingCandidates,
  type OverlapCandidate,
} from "@/lib/decision-deck";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

function candidate(
  id: string,
  scheduledAt: string,
  staffKey: string | null,
  durationMinutes: number | null = 30,
): OverlapCandidate {
  return { id, scheduledAt, durationMinutes, staffKey };
}

describe("workline conflict is a genuine overlap, not a rolling window", () => {
  it("two 30-minute confirmed slots an hour apart on one staff member are NOT a conflict", () => {
    // The old rolling-window definition flagged exactly this shape.
    const rows = [
      candidate("a", "2026-11-21T10:00:00Z", "staff-a"),
      candidate("b", "2026-11-21T11:00:00Z", "staff-a"),
    ];
    expect(findOverlappingCandidates(rows)).toEqual([]);
  });

  it("two 30-minute slots an hour apart on DIFFERENT staff are not a conflict either", () => {
    const rows = [
      candidate("a", "2026-11-21T10:00:00Z", "staff-a"),
      candidate("b", "2026-11-21T10:15:00Z", "staff-b"),
    ];
    expect(findOverlappingCandidates(rows)).toEqual([]);
  });

  it("a genuine same-staff overlap IS a conflict", () => {
    const rows = [
      candidate("a", "2026-11-21T10:00:00Z", "staff-a"),
      candidate("b", "2026-11-21T10:15:00Z", "staff-a"),
    ];
    expect(findOverlappingCandidates(rows).map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("adjacent slots (end === start) are not a conflict", () => {
    const rows = [
      candidate("a", "2026-11-21T10:00:00Z", "staff-a"),
      candidate("b", "2026-11-21T10:30:00Z", "staff-a"),
    ];
    expect(findOverlappingCandidates(rows)).toEqual([]);
  });
});

describe("workline handler alignment (source pins)", () => {
  const pulse = () => read("src/lib/workspace-pulse.functions.ts");

  it("derives workline conflict from the deck's genuine-overlap helper", () => {
    const source = pulse();
    expect(source).toContain("findOverlappingCandidates");
    expect(source).toContain("findOverlappingCandidates(candidates).length > 1");
  });

  it("no workline conflict query uses the rolling window anymore", () => {
    const source = pulse();
    expect(source).not.toContain("new Date(Date.now() - OVERLAP_WINDOW_MS)");
    // The constant survives only as the deprecated export the
    // workline-signature audit pins — nothing reads it for a decision.
    expect(source).toContain("export const OVERLAP_WINDOW_MS");
  });

  it("staff at-risk is a real overdue-pending count, never queueCount - 1", () => {
    const source = pulse();
    expect(source).not.toContain("queueCount - 1");
    expect(source).not.toContain("queueCount > 1 ? queueCount - 1 : 0");
    expect(source).toContain("pendingOverdueCount: staffPendingOverdue");
    expect(source).toContain("capacityConflict: staffCapacityConflict");
  });

  it("the staff workline path reads bookings through supabaseAdmin only", () => {
    const source = pulse();
    const staffPath = source.slice(source.indexOf("// Staff path."));
    expect(staffPath).toMatch(/supabaseAdmin\s*\n\s*\.from\("bookings"\)/);
    expect(staffPath).not.toMatch(/context\.supabase\s*\n\s*\.from\("bookings"\)/);
  });

  it("the staff queue-count query carries no .single() after a head count", () => {
    const source = pulse();
    expect(source).not.toMatch(/count:\s*"exact"[\s\S]{0,400}\.single</);
    expect(source).not.toContain(".single<{ count: number }>()");
  });

  it("the workline carries no manager role", () => {
    const source = pulse();
    expect(source).not.toContain('"manager"');
    expect(source).toContain('role: "owner" | "staff"');
    expect(source).toContain('role: "owner" as const');
    const signature = read("src/lib/workline-signature.ts");
    expect(signature).toContain('role: "owner" | "staff"');
    expect(signature).not.toContain('"manager"');
  });

  it("both pulses are day-scoped to the company day", () => {
    const source = pulse();
    expect(source).toContain("companyDayBoundsForDate");
    // No pulse count reads company-wide pending or UTC-now upcoming.
    const ownerPulse = source.slice(
      source.indexOf("export const getOwnerWorkspacePulse"),
      source.indexOf("export const getStaffWorkspacePulse"),
    );
    expect(ownerPulse).toContain('.gte("scheduled_at", day.startIso)');
    expect(ownerPulse).toContain('.lt("scheduled_at", day.endIso)');
    expect(ownerPulse).not.toContain('.gte("scheduled_at", now)');
  });
});
