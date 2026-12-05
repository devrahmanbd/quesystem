import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../../src/styles.css", import.meta.url), "utf8");
const component = readFileSync(
  new URL("../../src/components/product-moment.tsx", import.meta.url),
  "utf8",
);

describe("product emotion UI integration", () => {
  it("declares the governed product-moment scopes and stable attributes", () => {
    expect(css).toContain(".que-product-moment");
    expect(css).toContain("data-emotion-valid");
    expect(css).toContain(".que-calm-completion");
    expect(css).toContain(".que-exception-resolution");
    expect(css).toContain(".que-role-identity-cue");
  });

  it("keeps exception feedback explicit and mobile-safe", () => {
    expect(css).toContain(".que-exception-resolution__copy");
    expect(css).toContain(".que-exception-resolution__action");
    expect(css).toContain("@media (max-width: 640px)");
    expect(css).toContain("width: 100%;");
  });

  it("provides reduced-motion and reduced-transparency fallbacks", () => {
    expect(css).toContain("@media (prefers-reduced-motion: no-preference)");
    expect(css).toContain(
      "@media (prefers-reduced-motion: reduce), (prefers-reduced-transparency: reduce)",
    );
    expect(css).toContain("animation: none;");
    expect(css).toContain("box-shadow: none;");
  });

  it("supports forced-colors and keyboard focus without relying on color alone", () => {
    expect(css).toContain("@media (forced-colors: active)");
    expect(css).toContain("outline: 3px solid");
    expect(css).toContain("border-inline-start");
    expect(component).toContain('role="alert"');
    expect(component).toContain('role="status"');
  });

  it("does not ship forbidden celebration or urgency vocabulary in the adapters", () => {
    expect(component).not.toMatch(/confetti|fake-urgency|autoplay-loop|repeated-pulse/);
    expect(css).not.toMatch(/animation-iteration-count\s*:\s*infinite/);
  });

  it("keeps policy violations observable without blocking product content", () => {
    expect(component).toContain("onPolicyViolation");
    expect(component).toContain("data-emotion-valid");
    expect(component).toContain("console.warn");
    expect(component).not.toContain("throw new Error");
  });
});
