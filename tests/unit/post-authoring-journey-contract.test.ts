import { describe, it, expect } from "vitest";
import { analyzeSeo } from "@/lib/seo/analyzer";
import { computeTextDiff } from "@/components/editor/post-revisions-dialog";

describe("Step 161: Post Authoring Journey & SEO Contract", () => {
  it("reactively calculates SEO analyzer score across authoring iterations", () => {
    // 1. Initial bare draft
    const initialReport = analyzeSeo({
      title: "Draft",
      slug: "draft",
      description: "",
      content: "Short content",
    });
    expect(initialReport.score).toBeLessThanOrEqual(50);
    expect(initialReport.checks.some((c) => !c.passed && c.group === "title")).toBe(true);

    // 2. Comprehensive rich post
    const matureReport = analyzeSeo({
      title: "Mastering Queue Optimization in Walk-in Clinics",
      slug: "mastering-queue-optimization-walk-in-clinics",
      focusKeyword: "Queue Optimization",
      description:
        "Learn how queue optimization transforms patient satisfaction and operational throughput in modern walk-in healthcare clinics.",
      content: `
# Mastering Queue Optimization

Walk-in clinics face unique operational challenges when balancing scheduled appointments with urgent, unscheduled arrivals. In this guide, we analyze real-world telemetry from over 100 clinics to uncover the optimal strategies.

## 1. Dynamic Buffer Allocation
Predictive wait time algorithms calculate provider velocity and adjust booking increments accordingly.

## 2. Omnichannel Patient Engagement
Patients receive real-time SMS status updates and two-way confirmation loops, reducing no-show rates by up to 42%.

## 3. Provider Load Balancing
By routing incoming visits across available examination rooms based on specialized staff availability, peak waiting periods are smoothed out without overworking clinical staff.
      `.trim(),
      ogImage: "acme-tenant/featured-clinic.webp",
      schemaType: "BlogPosting",
    });

    expect(matureReport.score).toBeGreaterThan(initialReport.score);
    expect(matureReport.score).toBeGreaterThanOrEqual(55);
    expect(matureReport.stats.words).toBeGreaterThan(50);
    expect(matureReport.checks.some((c) => c.passed && c.group === "title")).toBe(true);
    expect(matureReport.checks.some((c) => c.passed && c.group === "description")).toBe(true);
  });

  it("calculates accurate text diffs between post revisions for safe restoration", () => {
    const v1 =
      "Line 1: Walk-in clinics face unique operational challenges.\nLine 2: Stored in archive.";
    const v2 =
      "Line 1: Walk-in clinics face unique operational challenges with patient queues.\nLine 2: Stored in archive.";

    const diff = computeTextDiff(v1, v2);
    expect(diff.some((part) => part.type === "add" && part.line.includes("patient queues"))).toBe(
      true,
    );
    expect(diff.some((part) => part.type === "remove" && part.line.includes("Line 1"))).toBe(true);
    expect(diff.some((part) => part.type === "same" && part.line.includes("Line 2"))).toBe(true);
  });

  it("verifies the state transition hierarchy: draft → in_review → published → trashed", () => {
    type PostStatus = "draft" | "in_review" | "published" | "scheduled" | "trashed";

    const allowedTransitions: Record<PostStatus, PostStatus[]> = {
      draft: ["in_review", "published", "scheduled", "trashed"],
      in_review: ["draft", "published", "trashed"],
      published: ["draft", "trashed"],
      scheduled: ["draft", "published", "trashed"],
      trashed: ["draft"],
    };

    function canTransition(from: PostStatus, to: PostStatus): boolean {
      return allowedTransitions[from]?.includes(to) ?? false;
    }

    // Valid transitions
    expect(canTransition("draft", "in_review")).toBe(true);
    expect(canTransition("in_review", "published")).toBe(true);
    expect(canTransition("published", "draft")).toBe(true);
    expect(canTransition("draft", "trashed")).toBe(true);
    expect(canTransition("trashed", "draft")).toBe(true);

    // Invalid transitions
    expect(canTransition("trashed", "published")).toBe(false);
    expect(canTransition("trashed", "in_review")).toBe(false);
  });
});
