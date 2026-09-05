import { describe, it, expect } from "vitest";
import {
  slugify,
  resolveCollision,
  suggestSlug,
  redirectForSlugChange,
  RESERVED_SLUGS,
  ReservedSlugError,
} from "../../src/lib/slug";
import {
  POST_TRANSITIONS,
  POST_TRANSITION_CAPABILITY,
  validatePostTransition,
  commandForStatusChange,
  InvalidPostTransitionError,
} from "../../src/lib/post-transitions";

describe("slug service (TODO.md step 41)", () => {
  it("normalizes, transliterates, and strips", () => {
    expect(slugify("  Héllo — Wörld! ")).toBe("hello-world");
    expect(slugify("Café & Bar")).toBe("cafe-bar");
    expect(slugify("multiple   spaces___underscores")).toBe("multiple-spaces-underscores");
    expect(slugify("emoji 🎉 test")).toBe("emoji-test");
    expect(slugify("Über- straße")).toBe("uber-strasse");
  });

  it("collision suffixing follows the WordPress grammar", () => {
    expect(resolveCollision("hello", new Set())).toBe("hello");
    expect(resolveCollision("hello", new Set(["hello"]))).toBe("hello-2");
    expect(resolveCollision("hello", new Set(["hello", "hello-2", "hello-3"]))).toBe("hello-4");
  });

  it("reserved slugs are rejected, never suffixed", () => {
    for (const slug of ["book", "login", "account", "blog", "dashboard"]) {
      expect(() => suggestSlug(slug)).toThrow(ReservedSlugError);
    }
    expect(RESERVED_SLUGS.length).toBeGreaterThanOrEqual(15);
  });

  it("suggestSlug is the full pipeline", () => {
    expect(suggestSlug("My First Post!", new Set(["my-first-post"]))).toBe("my-first-post-2");
  });

  it("published slug changes synthesize a 301; drafts don't", () => {
    expect(redirectForSlugChange("old", "new", { wasPublished: true, prefix: "blog" })).toEqual({
      from_path: "/blog/old",
      to_path: "/blog/new",
      status_code: 301,
    });
    expect(redirectForSlugChange("old", "new", { wasPublished: false, prefix: "blog" })).toBeNull();
    expect(
      redirectForSlugChange("same", "same", { wasPublished: true, prefix: "blog" }),
    ).toBeNull();
  });
});

describe("post status-transition contract (TODO.md step 40)", () => {
  it("publish requires review first (structural parity with pages)", () => {
    expect(() => validatePostTransition("publish_reviewed", "draft")).toThrow(
      InvalidPostTransitionError,
    );
    expect(validatePostTransition("publish_reviewed", "in_review").to).toBe("published");
  });

  it("every command carries the right capability", () => {
    expect(POST_TRANSITION_CAPABILITY.submit_for_review).toBe("posts.edit");
    expect(POST_TRANSITION_CAPABILITY.publish_reviewed).toBe("posts.publish");
    expect(POST_TRANSITION_CAPABILITY.trash).toBe("posts.delete");
    expect(POST_TRANSITION_CAPABILITY.restore).toBe("posts.delete");
  });

  it("schedule requires a timestamp; trash works from every active status", () => {
    expect(() => validatePostTransition("schedule", "draft", { scheduledFor: null })).toThrow(
      /scheduled_for/,
    );
    expect(
      validatePostTransition("schedule", "draft", { scheduledFor: "2026-10-01T00:00:00Z" }).to,
    ).toBe("scheduled");
    for (const from of ["draft", "in_review", "published", "scheduled"] as const) {
      expect(validatePostTransition("trash", from).to).toBe("trashed");
    }
  });

  it("restore lands back in draft only", () => {
    expect(validatePostTransition("restore", "trashed").to).toBe("draft");
    expect(() => validatePostTransition("restore", "published")).toThrow(
      InvalidPostTransitionError,
    );
  });

  it("commandForStatusChange resolves the draft-save path", () => {
    expect(commandForStatusChange("draft", "draft")).toBe("save_draft");
    expect(commandForStatusChange("published", "draft")).toBe("unpublish");
    expect(commandForStatusChange("trashed", "published")).toBeNull();
  });
});
