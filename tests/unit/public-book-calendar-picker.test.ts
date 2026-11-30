/**
 * Phase C premium polish — cal.com-style book-page date/time picker.
 *
 * Static audit in the Phase 5.1 pattern: these tests read the actual
 * book-route source and fail the build if the date/time step regresses
 * to the native date input or loses the accent. The suite intentionally
 * never imports the component tree (the route is @ts-nocheck).
 *
 * Rules pinned here:
 * - The slot step renders a real month calendar (buildMonthGrid from
 *   the governed workspace-calendar lib), never a native input[type=date].
 * - The calendar has previous/next-month navigation with aria-labels.
 * - The selected slot is the design-system accent (primary tokens),
 *   never the flat-grey muted fill.
 * - The book flow applies the tenant accent (companies.accent_color,
 *   with the shared DEFAULT_TENANT_ACCENT fallback) via BrandStyle.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

const BOOK = "src/routes/u.$slug.book.tsx";

describe("book-page date/time picker", () => {
  it("imports the governed month-grid builder", () => {
    const source = read(BOOK);
    expect(source).toMatch(/buildMonthGrid/);
    expect(source).toMatch(/from "@\/lib\/workspace-calendar"/);
  });

  it("has no native date input", () => {
    const source = read(BOOK);
    expect(source).not.toContain('type="date"');
  });

  it("has previous/next-month calendar navigation with aria-labels", () => {
    const source = read(BOOK);
    expect(source).toContain('aria-label="Previous month"');
    expect(source).toContain('aria-label="Next month"');
  });

  it("renders the selected slot in the design-system accent", () => {
    const source = read(BOOK);
    expect(source).toContain("border-primary bg-primary font-semibold text-primary-foreground");
  });

  it("applies the tenant accent from the company record", () => {
    const source = read(BOOK);
    expect(source).toContain("<BrandStyle accent={accent} />");
    expect(source).toContain("config.company.accent_color");
    expect(source).not.toContain("#3e63dd");
  });
});
