import { describe, expect, it } from "vitest";
import {
  editorialArticles,
  validateEditorialArticle,
  validateEditorialCatalog,
} from "@/lib/phase-9-editorial";

describe("Phase 9 editorial contract", () => {
  it("ships at least four substantive initial articles", () => {
    const result = validateEditorialCatalog();
    expect(editorialArticles.length).toBeGreaterThanOrEqual(4);
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("keeps each article accountable and internally connected", () => {
    for (const article of editorialArticles) {
      const result = validateEditorialArticle(article);
      expect(result.wordCount).toBeGreaterThanOrEqual(4000);
      expect(article.author).toBeTruthy();
      expect(article.reviewer).toBeTruthy();
      expect(article.relatedSlugs.length).toBeGreaterThan(0);
    }
  });

  it("rejects unsupported outcome claims", () => {
    const result = validateEditorialArticle({
      ...editorialArticles[0],
      slug: "unsafe-test",
      markdown: `${editorialArticles[0].markdown}\n\nThis guarantees revenue and 100% secure uptime.`,
    });
    expect(result.ok).toBe(false);
    expect(result.errors.some((error) => error.includes("prohibited unsupported claim"))).toBe(
      true,
    );
  });
});
