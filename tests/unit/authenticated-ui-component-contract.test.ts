import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("authenticated Signal Atlas component contract", () => {
  it("keeps navigation chrome semantic and gated by the existing workspace shell", () => {
    const shell = read("src/components/team-shell.tsx");

    expect(shell).toContain("WorkspaceSidebarV2");
    expect(shell).toContain("workspace-sidebar-v2");
    expect(shell).toContain("workspace-topbar--sidebar");
    expect(shell).toContain("workspace-mobile-dock");
    expect(shell).toContain("navReady && (");
    expect(shell).toContain("hasVerifiedWorkspaceAccess && hasPermissionData");
    expect(shell).toContain("usePermissions({ enabled: !localVisualFixture })");
    expect(shell).toContain("routePolicyForPath(to)");
    expect(shell).toContain("canDiscoverCapabilityRequirement");
    expect(shell).toContain("workspace-nav-skeleton");
  });

  it("uses shared status, workbench, and owner-first form hooks rather than route-local color treatments", () => {
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
    const runway = read("src/components/owner-workspace-runway.tsx");

    // Follow-up: the status display is a colour-coded badge now, not the
    // plain native select (its cream !important base painted every status
    // the same); the select beside it is only the "Change status" action.
    expect(bookings).toContain("workspace-status-badge--${booking.status}");
    expect(bookings).toContain("workspace-control-bar");
    expect(bookings).toContain("workspace-booking-table");
    expect(bookings).not.toContain("bg-blue-500/15");
    expect(runway).toContain("workspace-runway__form workspace-form");
    expect(runway).toContain('data-prism-zone="action-stack"');
  });

  it("keeps the P0 booking workbench factual and linked only to governed schedule context", () => {
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
    const styles = read("src/styles.css");

    expect(bookings).toContain("workspace-booking-attention");
    // Workspace Design contract: the KPI strip is gone; the three queue
    // sets survive as a plain summary line in sentence form.
    expect(bookings).toContain("awaiting confirmation");
    expect(bookings).toContain("confirmed today");
    expect(bookings).toContain("no-shows to review");
    expect(bookings).toContain('to="/dashboard/calendar"');
    expect(bookings).toContain('to="/dashboard/availability"');
    expect(bookings).toContain("booking-status-effect");
    expect(bookings).toContain("version-checked operation");
    expect(bookings).toContain("it does not reschedule");
    expect(styles).toContain("Daylight Relay — P0 booking workbench");
    expect(styles).toContain(".workspace-booking-signal");
  });

  it("adds the P1 operations summary as a redacted read-only surface", () => {
    const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
    const styles = read("src/styles.css");

    expect(bookings).toContain("BookingOperationsSummary");
    // Workspace Design contract: the "Read-only" label is gone. The
    // surface stays read-only by construction — it carries no mutation
    // controls, only Refresh — and says so in plain language instead.
    expect(bookings).not.toContain("<p>Read-only</p>");
    expect(bookings).not.toContain("workspace-booking-operations__safety-note");
    expect(bookings).toContain("Recent lifecycle activity");
    expect(bookings).toContain("Reminder delivery overview");
    expect(bookings).toContain("Follow-up queue");
    expect(bookings).toContain("No replacement figures are shown");
    expect(bookings).toContain("LOCAL_VISUAL_BOOKING_OPERATIONS");
    // Beta v1 polish: the business-timezone sentence renders exactly once
    // on the page (under the heading), not again inside the lifecycle card.
    expect(bookings.match(/\{timezoneSentence\}/g)).toHaveLength(1);
    // Recent lifecycle activity must not lag the bookings table on page
    // re-entry: the static-key operations query always refetches on mount.
    expect(bookings).toContain('refetchOnMount: "always"');
    expect(styles).toContain("Daylight Relay — P1 booking operations");
    expect(styles).toContain(".workspace-booking-operations__grid");
  });

  it("preserves a reduced-motion rule while defining shared responsive navigation and control styles", () => {
    const styles = read("src/styles.css");

    expect(styles).toContain("Signal Atlas — authenticated component-system extension");
    expect(styles).toContain(".workspace-account-menu");
    expect(styles).toContain(".workspace-status-select");
    // Workspace Design contract: the dock active state is one flat
    // action-soft surface + action colour — the old ::before bar (one half
    // of the double left-bar defect) is gone.
    expect(styles).toContain(".workspace-mobile-dock__link.is-active {");
    expect(styles).not.toContain(".workspace-mobile-dock__link.is-active::before");
    expect(styles).toContain("@media (prefers-reduced-motion: reduce)");
    expect(styles).toContain("--card: var(--que-surface-opaque)");
    expect(styles).toContain("--muted-foreground: var(--que-ink-muted)");
    expect(styles).toContain("color-scheme: dark");
  });
});
