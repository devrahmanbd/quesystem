import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  BREAKPOINTS,
  BREAKPOINT_PX,
  BREAKPOINT_CSS_VARS,
  maxMediaQuery,
} from "../../src/lib/breakpoints";

const stylesCss = readFileSync(join(process.cwd(), "src/styles.css"), "utf8");

describe("content-surface breakpoint tokens (TODO.md step 10)", () => {
  it("derives from the builder contract — one source of truth, no drift", () => {
    expect(BREAKPOINTS).toEqual([
      { id: "desktop", label: "Desktop", maxPx: null },
      { id: "tablet", label: "Tablet", maxPx: 1024 },
      { id: "mobile", label: "Mobile", maxPx: 767 },
    ]);
    expect(BREAKPOINT_PX.tablet).toBe(1024);
    expect(BREAKPOINT_PX.mobile).toBe(767);
  });

  it("CSS custom properties mirror the TypeScript values exactly", () => {
    expect(stylesCss).toContain(`${BREAKPOINT_CSS_VARS.tablet}: 1024px;`);
    expect(stylesCss).toContain(`${BREAKPOINT_CSS_VARS.mobile}: 767px;`);
  });

  it("the token block names its authority and binding scope", () => {
    expect(stylesCss).toMatch(/Content-surface breakpoint tokens \(TODO\.md step 10\)/);
    expect(stylesCss).toMatch(/BUILDER_BREAKPOINTS/);
  });

  it("produces usable media query strings", () => {
    expect(maxMediaQuery("tablet")).toBe("(max-width: 1024px)");
    expect(maxMediaQuery("mobile")).toBe("(max-width: 767px)");
  });

  it("no third breakpoint may appear in the mirror block", () => {
    const block = stylesCss.slice(
      stylesCss.indexOf("--que-bp-tablet"),
      stylesCss.indexOf("--que-bp-tablet") + 300,
    );
    expect(block).not.toMatch(/--que-bp-(?!tablet|mobile)[a-z]+:/);
  });
});
