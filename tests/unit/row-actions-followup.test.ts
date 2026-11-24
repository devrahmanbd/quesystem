/**
 * Phase C follow-up-2 (Worker 4): bookings row actions are designed
 * controls, reminder counts reconcile, billing marks are consistent.
 *
 * Blocker 4: the status badge was already colour-coded, but the row
 * actions beside it were still template-built — a native-looking
 * "Change status" select (transparent bg, no appearance reset; the
 * mobile/day call sites additionally carry border:0 + max-width from
 * src/styles.css) and a red-tinted Cancel button on every row.
 *
 * Nit (a): the reminder overview showed Failed 7 / Suppressed 23 against
 * 12 bookings with no total and two statuses (sent 9, cancelled 2)
 * silently dropped. The unit is reminder messages, not bookings: Acme
 * has 47 reminder rows across 8 bookings (one booking spawns up to 11
 * rows), so 6 + 9 + 7 + 23 + 2 = 47.
 *
 * Nit (b): billing ✓/— marks had no fixed slot (✓ and — differ in width),
 * the allowance lines carried no mark at all, and each card rendered only
 * its own feature keys (3 rows on Free/Pro/Premium, 5 on Enterprise), so
 * the marks could never line up card to card.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { orderedPlanFeatureKeys } from "@/lib/plan-features";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (relativePath: string) => readFileSync(resolve(ROOT, relativePath), "utf8");

describe("bookings row actions are designed controls, badge untouched", () => {
  const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
  const css = read("src/styles/dashboard-fixes.css");

  it("keeps the colour-coded status badge exactly as the display", () => {
    expect(bookings).toContain("workspace-status-badge workspace-status-badge--${booking.status}");
    expect(bookings).toContain("workspace-status-badge__icon");
    // The rendered class uses a hyphen (no-show); the STATUS_BADGE map
    // key is no_show. display-followup.test.ts pins the same hyphen form.
    for (const status of ["pending", "confirmed", "completed", "cancelled", "no-show"]) {
      expect(css).toContain(`.workspace-status-badge--${status}`);
    }
  });

  it("styles the Change status select as a designed control on every call site", () => {
    // One class owns the design: card surface, 1px border, custom chevron,
    // accent hover/focus. It re-asserts border/max-width/text-transform,
    // which the mobile-card and by-day status classes otherwise strip.
    expect(css).toContain(".que-workspace .workspace-status-change {");
    expect(css).toContain("appearance: none;");
    expect(css).toContain('background-image: url("data:image/svg+xml,');
    expect(css).toContain("border: 1px solid var(--que-border-strong);");
    expect(css).toContain("background-color: var(--que-surface-opaque);");
    expect(css).toContain(".que-workspace .workspace-status-change:hover:not(:disabled) {");
    expect(css).toContain(".que-workspace .workspace-status-change:focus-visible {");
    expect(css).toContain("outline: 2px solid var(--que-action);");
    expect(css).toContain("max-width: none;");
    // No call site carries ad-hoc Tailwind sizing/border classes any more:
    // the desktop table used to pass its own rounded-md/border/px-2.
    expect(bookings).not.toContain("workspace-status-change min-h-9");
    expect(bookings).not.toContain("rounded-md border px-2 py-1 text-xs font-medium");
  });

  it("keeps the mutation path and the offered transitions unchanged", () => {
    expect(bookings).toContain("operatorNextStatuses(booking.status as Status)");
    expect(bookings).toContain(
      "change.mutate({ id: r.id, status, expectedVersion: r.operation_version })",
    );
    expect(bookings).toContain("Change status");
  });

  it("makes Cancel a quiet outline with an affordance, destructive only on hover/focus", () => {
    // At rest: card surface, line-strong outline, ink-2 text — no down tint.
    const rest = css.split(".workspace-cancel-button {")[1].split("}")[0];
    expect(rest).toContain("border: 1px solid var(--que-border-strong);");
    expect(rest).toContain("background: var(--que-surface-opaque);");
    expect(rest).toContain("color: var(--que-ink-muted);");
    expect(rest).not.toContain("var(--que-failure)");
    // The ✕ affordance glyph renders beside the label.
    expect(bookings).toContain("workspace-cancel-button__icon");
    expect(bookings).toContain("✕");
    // Hover/focus reveals the destructive meaning; the dialog's solid
    // confirm keeps the real destructive moment.
    expect(css).toContain(".workspace-cancel-button:hover:not(:disabled),");
    expect(css).toContain("color: var(--que-failure-pressed);");
    expect(css).toContain(".workspace-cancel-button--solid {");
    expect(css).toContain("background: var(--que-failure);");
  });
});

describe("reminder overview counts reconcile", () => {
  const functions = read("src/lib/booking-operations.functions.ts");
  const fixture = read("src/lib/local-visual-dashboard-fixture.ts");
  const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");

  it("counts every reminder status plus a total and its booking scope", () => {
    for (const field of ["sent", "cancelled", "total", "bookingsWithReminders", "capped"]) {
      expect(functions).toContain(field);
    }
    expect(functions).toContain('.select("status, scheduled_at, booking_id")');
    expect(functions).toContain('if (status === "sent") snapshot.reminders.sent += 1;');
    expect(functions).toContain('if (status === "cancelled") snapshot.reminders.cancelled += 1;');
    expect(functions).toContain("snapshot.reminders.total += 1;");
    expect(functions).toContain(
      "snapshot.reminders.bookingsWithReminders = reminderBookingIds.size;",
    );
    expect(functions).toContain(
      "snapshot.reminders.capped = rows.length >= BOOKING_OPERATIONS_REMINDER_LIMIT;",
    );
  });

  it("renders the scope line and all five status tiles, which sum to the total", () => {
    expect(bookings).toContain("workspace-booking-operations__scope");
    expect(bookings).toContain("reminders.total");
    expect(bookings).toContain("reminders.bookingsWithReminders");
    for (const label of ["Pending", "Sent", "Failed", "Suppressed", "Cancelled"]) {
      expect(bookings).toContain(`<dt>${label}</dt>`);
    }
    expect(bookings).toContain("{reminders.sent}");
    expect(bookings).toContain("{reminders.cancelled}");
  });

  it("keeps the visual fixture numbers reconciling (statuses sum to the total)", () => {
    // pending 3 + sent 2 + failed 0 + suppressed 1 + cancelled 0 = total 6.
    expect(fixture).toContain("sent: 2,");
    expect(fixture).toContain("cancelled: 0,");
    expect(fixture).toContain("total: 6,");
    expect(fixture).toContain("bookingsWithReminders: 4,");
    expect(fixture).toContain("capped: false,");
  });
});

describe("billing marks are consistent across all four cards", () => {
  const billing = read("src/routes/_authenticated/dashboard.billing.tsx");
  const css = read("src/styles/dashboard-fixes.css");

  it("renders the same feature rows in the same order on every card", () => {
    // The staging plans: Free {ai, page_builder, custom_domain},
    // Pro {ai, page_builder, custom_domain}, Premium {ai, page_builder,
    // custom_domain}, Enterprise {ai, sso, white_label, page_builder,
    // custom_domain} — the union is the same five rows on all four cards.
    expect(
      orderedPlanFeatureKeys([
        { features: { ai: false, page_builder: false, custom_domain: false } },
        { features: { ai: false, page_builder: true, custom_domain: false } },
        { features: { ai: true, page_builder: true, custom_domain: true } },
        {
          features: {
            ai: true,
            sso: true,
            white_label: true,
            page_builder: true,
            custom_domain: true,
          },
        },
      ]),
    ).toEqual(["ai", "page_builder", "custom_domain", "sso", "white_label"]);
    expect(billing).toContain("orderedPlanFeatureKeys(plans ?? [])");
    expect(billing).toContain("featureKeys.map((k) => {");
    expect(billing).not.toContain("Object.entries(p.features ?? {}).map");
  });

  it("gives every row — allowances included — the same mark treatment", () => {
    expect(billing).toContain(
      '<li className="workspace-billing-feature is-included">',
    );
    expect(billing).toContain("{planBookingsLine(p.max_bookings_per_month)}");
    expect(billing).toContain("{planStaffLine(p.max_staff)}");
    // One fixed-width, centred mark slot; included reads money, excluded muted.
    expect(css).toContain(".que-workspace .workspace-billing-feature__mark {");
    expect(css).toContain("width: 1rem;");
    expect(css).toContain("text-align: center;");
    expect(css).toContain(
      ".que-workspace .workspace-billing-feature.is-included .workspace-billing-feature__mark {",
    );
    expect(css).toContain("color: var(--que-completion);");
    expect(css).toContain(
      ".que-workspace .workspace-billing-feature.is-excluded .workspace-billing-feature__mark {",
    );
    expect(css).toContain("color: var(--que-ink-muted);");
  });
});

/**
 * Phase C follow-up-3 (Worker C, polish): the five status tiles sum to
 * the total, but the "Scheduled in 48h" tile sat in the same grid, so
 * adding all six tiles gave 59 against a total of 47. The due-soon
 * count is a time-window count that overlaps the statuses, not a sixth
 * status — it now lives in its own separated group below the grid.
 * Billing rows likewise drifted card to card because descriptions wrap
 * to different lengths (and the allowance lines differ per plan), so
 * every billing row now takes the same fixed minimum height.
 */
describe("reminder due-soon count is a separate axis from the status tiles", () => {
  const bookings = read("src/routes/_authenticated/dashboard.bookings.tsx");
  const css = read("src/styles/dashboard-fixes.css");

  it("keeps exactly the five status tiles in the metrics grid", () => {
    const grid = bookings.split(
      '<dl className="workspace-booking-operations__metrics">',
    )[1];
    expect(grid).toBeDefined();
    const gridBody = grid.split("</dl>")[0];
    for (const label of ["Pending", "Sent", "Failed", "Suppressed", "Cancelled"]) {
      expect(gridBody).toContain(`<dt>${label}</dt>`);
    }
    expect(gridBody).not.toContain("Scheduled in");
    expect(gridBody).not.toContain("scheduledSoon");
  });

  it("renders the due-soon count in its own labelled group, not added to the total", () => {
    expect(bookings).toContain("workspace-booking-operations__soon");
    expect(bookings).toContain("Due soon");
    expect(bookings).toContain("{reminders.scheduledSoon}");
    expect(bookings).toContain("{reminders.windowHours}h");
    expect(bookings).toContain("not added to the total");
    // The scope line and the five status values are untouched.
    expect(bookings).toContain("reminders.total");
    expect(bookings).toContain("reminders.bookingsWithReminders");
  });

  it("separates the due-soon group visually from the tile grid", () => {
    const block = css.split(
      ".que-workspace .workspace-booking-operations__soon {",
    )[1];
    expect(block).toBeDefined();
    expect(block.split("}")[0]).toContain("border-top: 1px solid var(--que-hairline);");
    expect(css).toContain(
      ".que-workspace .workspace-booking-operations__soon-label {",
    );
    expect(css).toContain(
      ".que-workspace .workspace-booking-operations__soon-note {",
    );
  });
});

describe("billing feature rows align across cards", () => {
  const css = read("src/styles/dashboard-fixes.css");

  it("gives every billing row the same fixed minimum height", () => {
    const block = css.split(".que-workspace .workspace-billing-feature {")[1];
    expect(block).toBeDefined();
    const body = block.split("}")[0];
    expect(body).toContain("min-height:");
    // The mark aligns to the first line of a wrapped row.
    expect(body).toContain("align-items: flex-start;");
  });
});
