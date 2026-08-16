import { describe, expect, it } from "vitest";
import { readBlogContent, validateBlogContent } from "@/lib/blog-content-contract";

describe("blog content contract", () => {
  it("accepts the canonical Blog page", () => {
    const result = validateBlogContent(readBlogContent());
    expect(result.ok, result.errors.join("\n")).toBe(true);
    expect(result.wordCount).toBeGreaterThanOrEqual(4000);
  });

  it("rejects a short or governance-incomplete draft", () => {
    const result = validateBlogContent("# QUE Blog\n\nA short draft.");
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/4,000|editorial marker|FAQ/i);
  });

  it("rejects unsupported commercial or outcome assertions", () => {
    const result = validateBlogContent(
      `${"word ".repeat(4000)} We guarantee results and never miss an appointment.`,
    );
    expect(result.ok).toBe(false);
    expect(result.errors.join(" ")).toMatch(/unsupported assertion/i);
  });
});
