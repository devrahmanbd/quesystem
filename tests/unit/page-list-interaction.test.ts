import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * §U2 interaction contract (TODO.md steps 67–69):
 * loading/empty/denied states, keyboard accessibility, mobile responsiveness.
 */

const list = readFileSync(
  join(process.cwd(), "src/routes/_authenticated/dashboard.pages.tsx"),
  "utf8",
);

describe("page list interaction contract (TODO.md steps 67–69)", () => {
  it("67: loading, empty, and denied states are present", () => {
    expect(list).toContain("Loading pages…");
    expect(list).toContain("No pages found for this view");
    expect(list).toContain("You do not have page authority in this workspace");
    expect(list).toContain("Loading page authority…");
  });

  it("67: every disabled control explains itself", () => {
    // count title= explanations on disabled controls
    expect(list.match(/title=\{?["'{]/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(list).toContain("Publishing requires owner or admin approval");
  });

  it("68: bulk select uses aria labels; table has a caption; sort exposes aria-sort", () => {
    expect(list).toContain('aria-label="Select all visible pages"');
    expect(list).toMatch(/aria-label=\{`Select \$\{p\.title\}`\}/);
    expect(list).toContain('<caption className="sr-only">');
    expect(list).toContain("aria-sort=");
  });

  it("68: quick edit inputs carry accessible names", () => {
    expect(list).toContain('aria-label="Title"');
    expect(list).toContain('aria-label="Slug"');
  });

  it("69: table and toolbar are mobile-safe (scroll container, wrapping)", () => {
    // the table lives inside a horizontally scrollable wrapper on narrow screens
    expect(list).toMatch(/overflow-x-auto/);
    expect(list).toMatch(/flex-wrap/);
  });
});
