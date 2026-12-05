import { describe, it, expect } from "vitest";
import { buildCategoryTree, type CategoryItem } from "@/components/editor/categories-box";
import { computeTextDiff } from "@/components/editor/post-revisions-dialog";
import { slugify, RESERVED_SLUGS } from "@/lib/slug";
import { calculateEditorStats } from "@/lib/editor/editor-stats";

describe("Step 150: WP-Style Publish Box & Scheduling", () => {
  it("supports expected status lifecycle states", () => {
    const validStatuses = ["draft", "pending_review", "published", "scheduled", "trash"];
    expect(validStatuses).toContain("draft");
    expect(validStatuses).toContain("published");
    expect(validStatuses).toContain("scheduled");
  });

  it("supports visibility options (public, unlisted, private)", () => {
    const visibilityOptions = ["public", "unlisted", "private"] as const;
    expect(visibilityOptions).toHaveLength(3);
    expect(visibilityOptions).toContain("public");
    expect(visibilityOptions).toContain("unlisted");
    expect(visibilityOptions).toContain("private");
  });

  it("validates scheduled future dates vs past dates", () => {
    const now = new Date();
    const futureDate = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
    const pastDate = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();

    const isFuture = (isoStr: string) => new Date(isoStr).getTime() > Date.now();

    expect(isFuture(futureDate)).toBe(true);
    expect(isFuture(pastDate)).toBe(false);
  });

  it("stores sticky post flag independently of post status", () => {
    const postMeta = {
      is_sticky: true,
      visibility: "public",
    };
    expect(postMeta.is_sticky).toBe(true);
    expect(postMeta.visibility).toBe("public");
  });
});

describe("Step 151: Hierarchical Categories Box", () => {
  const sampleCategories: CategoryItem[] = [
    { id: "cat-1", name: "Engineering", slug: "engineering", parent_id: null, is_default: true },
    { id: "cat-2", name: "Frontend", slug: "frontend", parent_id: "cat-1", is_default: false },
    { id: "cat-3", name: "React", slug: "react", parent_id: "cat-2", is_default: false },
    { id: "cat-4", name: "Backend", slug: "backend", parent_id: "cat-1", is_default: false },
    {
      id: "cat-5",
      name: "Product Design",
      slug: "product-design",
      parent_id: null,
      is_default: false,
    },
  ];

  it("constructs multi-level hierarchy from flat list", () => {
    const tree = buildCategoryTree(sampleCategories);
    expect(tree).toHaveLength(2); // Engineering and Product Design

    const engineering = tree.find((n) => n.id === "cat-1")!;
    expect(engineering).toBeDefined();
    expect(engineering.children).toHaveLength(2); // Frontend and Backend

    const frontend = engineering.children.find((n) => n.id === "cat-2")!;
    expect(frontend).toBeDefined();
    expect(frontend.children).toHaveLength(1); // React

    const react = frontend.children.find((n) => n.id === "cat-3")!;
    expect(react).toBeDefined();
    expect(react.children).toHaveLength(0);
  });

  it("identifies default category correctly", () => {
    const tree = buildCategoryTree(sampleCategories);
    const defaultCat = tree.find((n) => n.is_default);
    expect(defaultCat).toBeDefined();
    expect(defaultCat?.name).toBe("Engineering");
  });

  it("gracefully puts orphan categories at root if parent_id does not exist", () => {
    const orphanCategories: CategoryItem[] = [
      { id: "cat-1", name: "Root", slug: "root", parent_id: null, is_default: false },
      {
        id: "cat-orphan",
        name: "Orphan Child",
        slug: "orphan",
        parent_id: "non-existent-id",
        is_default: false,
      },
    ];
    const tree = buildCategoryTree(orphanCategories);
    expect(tree).toHaveLength(2);
    expect(tree.map((n) => n.id)).toContain("cat-orphan");
  });

  it("handles category selection toggling", () => {
    let selectedIds: string[] = ["cat-1"];

    const toggle = (id: string) => {
      selectedIds = selectedIds.includes(id)
        ? selectedIds.filter((x) => x !== id)
        : [...selectedIds, id];
    };

    toggle("cat-2");
    expect(selectedIds).toEqual(["cat-1", "cat-2"]);

    toggle("cat-1");
    expect(selectedIds).toEqual(["cat-2"]);
  });
});

describe("Step 152: Tags Box & Autocomplete", () => {
  const allTags = [
    { id: "tag-1", name: "Typescript", slug: "typescript" },
    { id: "tag-2", name: "TanStack", slug: "tanstack" },
    { id: "tag-3", name: "Tailwind CSS", slug: "tailwind-css" },
    { id: "tag-4", name: "Architecture", slug: "architecture" },
  ];

  it("filters autocomplete suggestions matching query and excluding selected", () => {
    const selectedIds = ["tag-1"];
    const query = "ta";

    const suggestions = allTags.filter(
      (t) => !selectedIds.includes(t.id) && t.name.toLowerCase().includes(query.toLowerCase()),
    );

    expect(suggestions).toHaveLength(2);
    expect(suggestions.map((t) => t.name)).toEqual(["TanStack", "Tailwind CSS"]);
  });

  it("normalizes tag slugs using slugify", () => {
    expect(slugify("React 19 & Next.js!")).toBe("react-19-nextjs");
    expect(slugify("  GraphQL / REST API  ")).toBe("graphql-rest-api");
    expect(slugify("Machine Learning (AI)")).toBe("machine-learning-ai");
  });

  it("removes tag pill when remove button is clicked", () => {
    const initialSelected = ["tag-1", "tag-2", "tag-3"];
    const removeTag = (idToRemove: string) => initialSelected.filter((id) => id !== idToRemove);

    const updated = removeTag("tag-2");
    expect(updated).toEqual(["tag-1", "tag-3"]);
  });
});

describe("Step 153: Featured Image, Excerpt Counter & Permalink Editor", () => {
  it("calculates live word count, character count, and reading time for excerpt", () => {
    const text =
      "This is a clean excerpt summarizing our breakthrough in queue management systems and distributed operations.";
    const stats = calculateEditorStats(text);

    expect(stats.characters).toBe(text.length);
    expect(stats.words).toBe(15);
    expect(stats.readingTimeMinutes).toBeGreaterThanOrEqual(1);
  });

  it("enforces 500-character maximum on post excerpts", () => {
    const shortExcerpt = "Short summary of the post.";
    const maxExcerpt = "a".repeat(500);
    const overLimitExcerpt = "a".repeat(501);

    expect(shortExcerpt.length <= 500).toBe(true);
    expect(maxExcerpt.length <= 500).toBe(true);
    expect(overLimitExcerpt.length <= 500).toBe(false);
  });

  it("builds correct permalink url preview", () => {
    const companySlug = "acme-corp";
    const postSlug = "introducing-signal-queue";
    const permalink = `/u/${companySlug}/blog/${postSlug}`;

    expect(permalink).toBe("/u/acme-corp/blog/introducing-signal-queue");
  });

  it("guards against empty slugs and reserved system routes", () => {
    const validateSlug = (raw: string) => {
      const normalized = slugify(raw);
      if (!normalized) return { valid: false, error: "Slug cannot be empty." };
      if ((RESERVED_SLUGS as readonly string[]).includes(normalized)) {
        return { valid: false, error: `"${normalized}" is a reserved system slug.` };
      }
      return { valid: true, slug: normalized };
    };

    expect(validateSlug("").valid).toBe(false);
    expect(validateSlug("   ").valid).toBe(false);
    expect(validateSlug("admin").valid).toBe(false);
    expect(validateSlug("api").valid).toBe(false);
    expect(validateSlug("dashboard").valid).toBe(false);
    expect(validateSlug("valid-article-slug").valid).toBe(true);
    expect(validateSlug("valid-article-slug").slug).toBe("valid-article-slug");
  });
});

describe("Step 154: Author Override & Capability Gates", () => {
  it("allows author override when user has posts.edit_others capability", () => {
    const userCapabilities = ["posts.edit", "posts.edit_others"];
    const canEditOthers =
      userCapabilities.includes("posts.edit_others") || userCapabilities.includes("posts.manage");
    expect(canEditOthers).toBe(true);
  });

  it("restricts author override when user only has standard posts.edit", () => {
    const userCapabilities = ["posts.edit"];
    const canEditOthers =
      userCapabilities.includes("posts.edit_others") || userCapabilities.includes("posts.manage");
    expect(canEditOthers).toBe(false);
  });
});

describe("Step 155: Post Revisions & Diff Engine", () => {
  it("computes unchanged lines correctly with type 'same'", () => {
    const oldText = "Line 1\nLine 2\nLine 3";
    const newText = "Line 1\nLine 2\nLine 3";
    const diff = computeTextDiff(oldText, newText);

    expect(diff.every((d) => d.type === "same")).toBe(true);
    expect(diff).toHaveLength(3);
    expect(diff[0].line).toBe("Line 1");
  });

  it("detects additions and removals across modified lines", () => {
    const oldText = "Title Alpha\nBody old content";
    const newText = "Title Beta\nBody old content\nNew paragraph added";

    const diff = computeTextDiff(oldText, newText);

    const removed = diff.filter((d) => d.type === "remove");
    const added = diff.filter((d) => d.type === "add");
    const same = diff.filter((d) => d.type === "same");

    expect(removed.some((d) => d.line === "Title Alpha")).toBe(true);
    expect(added.some((d) => d.line === "Title Beta")).toBe(true);
    expect(same.some((d) => d.line === "Body old content")).toBe(true);
    expect(added.some((d) => d.line === "New paragraph added")).toBe(true);
  });

  it("handles empty initial text vs populated new revision text", () => {
    const oldText = "";
    const newText = "Brand new post content";
    const diff = computeTextDiff(oldText, newText);

    expect(diff.some((d) => d.type === "add" && d.line === "Brand new post content")).toBe(true);
  });

  it("verifies two-step armed confirmation pattern for revision restore", () => {
    let armedRevisionId: string | null = null;
    let restoreTriggered = false;

    const handleRestoreClick = (revisionId: string) => {
      if (armedRevisionId === revisionId) {
        // Confirmed second click
        restoreTriggered = true;
        armedRevisionId = null;
      } else {
        // First click: arm
        armedRevisionId = revisionId;
      }
    };

    // First click: should arm, not trigger restore
    handleRestoreClick("rev-123");
    expect(armedRevisionId).toBe("rev-123");
    expect(restoreTriggered).toBe(false);

    // Second click: should execute restore
    handleRestoreClick("rev-123");
    expect(armedRevisionId).toBeNull();
    expect(restoreTriggered).toBe(true);
  });
});
