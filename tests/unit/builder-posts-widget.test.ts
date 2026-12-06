import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { PublicRendererV2 } from "@/cms/renderer-v2";
import { blockRegistry, blocksNeed, type Block } from "@/cms/blocks/registry";

describe("Step 110: Posts Widget (Dynamic SSR & Revalidated)", () => {
  const mockTenant = {
    company: { id: "c1", slug: "wellness-hub", name: "Wellness Hub", accent_color: null },
    services: [],
    staff: [],
    gallery: [],
    posts: [
      {
        id: "post-1",
        slug: "benefits-of-infrared-sauna",
        title: "5 Science-Backed Benefits of Infrared Saunas",
        excerpt: "Discover how deep thermal therapy aids cellular recovery and longevity.",
        published_at: "2026-08-15T10:00:00Z",
      },
      {
        id: "post-2",
        slug: "nutrition-for-longevity",
        title: "Micro-Nutrients That Slow Biological Aging",
        excerpt: "A clinical guide to daily cellular nourishment.",
        published_at: "2026-08-20T14:30:00Z",
      },
      {
        id: "post-3",
        slug: "cold-plunge-protocols",
        title: "Cold Water Immersion: Protocols and Safety",
        excerpt: "How 3 minutes of cold exposure triggers dopamine and reduces inflammation.",
        published_at: "2026-09-01T09:15:00Z",
      },
    ],
  };

  it("blocksNeed correctly identifies when posts block is present", () => {
    const blocksWithPost: Block[] = [{ id: "b1", type: "posts", props: {} }];
    expect(blocksNeed(blocksWithPost).posts).toBe(true);

    const blocksWithoutPost: Block[] = [{ id: "b2", type: "hero", props: { title: "Hello" } }];
    expect(blocksNeed(blocksWithoutPost).posts).toBe(false);

    const blocksWithShortcode: Block[] = [
      { id: "b3", type: "shortcode", props: { code: "[posts count=3]" } },
    ];
    expect(blocksNeed(blocksWithShortcode).posts).toBe(true);
  });

  it("renders posts in grid layout with dates, excerpts, and article links", () => {
    const tree = {
      schema_version: 1,
      root: [
        {
          id: "sec-1",
          template: "landing" as const,
          columns: [
            {
              id: "col-1",
              width: 24 as const,
              depth: 1 as const,
              blocks: [
                {
                  id: "blk-posts",
                  type: "posts" as const,
                  props: {
                    title: "Longevity Journal",
                    eyebrow: "Articles",
                    layout: "grid",
                    columns: "3",
                    count: 3,
                    showDate: true,
                    showExcerpt: true,
                    readMoreLabel: "Read full post →",
                  },
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToString(
      React.createElement(PublicRendererV2, { tree, tenant: mockTenant }),
    );
    expect(html).toContain('data-testid="widget-posts"');
    expect(html).toContain("Longevity Journal");
    expect(html).toContain("Articles");

    // All 3 posts rendered
    expect(html).toContain("5 Science-Backed Benefits of Infrared Saunas");
    expect(html).toContain("Discover how deep thermal therapy aids cellular recovery");
    expect(html).toContain('href="/u/wellness-hub/posts/benefits-of-infrared-sauna"');

    expect(html).toContain("Micro-Nutrients That Slow Biological Aging");
    expect(html).toContain('href="/u/wellness-hub/posts/nutrition-for-longevity"');

    expect(html).toContain("Cold Water Immersion: Protocols and Safety");
    expect(html).toContain('href="/u/wellness-hub/posts/cold-plunge-protocols"');

    expect(html).toContain("Read full post →");
    expect(html).toContain("sm:grid-cols-2 lg:grid-cols-3");
  });

  it("renders posts in list layout and respects count limits", () => {
    const tree = {
      schema_version: 1,
      root: [
        {
          id: "sec-1",
          template: "landing" as const,
          columns: [
            {
              id: "col-1",
              width: 24 as const,
              depth: 1 as const,
              blocks: [
                {
                  id: "blk-posts-list",
                  type: "posts" as const,
                  props: {
                    layout: "list",
                    count: 2,
                  },
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToString(
      React.createElement(PublicRendererV2, { tree, tenant: mockTenant }),
    );
    expect(html).toContain("space-y-4 max-w-3xl");
    expect(html).toContain("5 Science-Backed Benefits of Infrared Saunas");
    expect(html).toContain("Micro-Nutrients That Slow Biological Aging");
    // 3rd post should be excluded due to count: 2
    expect(html).not.toContain("Cold Water Immersion: Protocols and Safety");
  });

  it("renders graceful fallback when no posts are published", () => {
    const tree = {
      schema_version: 1,
      root: [
        {
          id: "sec-1",
          template: "landing" as const,
          columns: [
            {
              id: "col-1",
              width: 24 as const,
              depth: 1 as const,
              blocks: [
                {
                  id: "blk-posts-empty",
                  type: "posts" as const,
                  props: { title: "Recent Updates" },
                },
              ],
            },
          ],
        },
      ],
    };

    const emptyTenant = { ...mockTenant, posts: [] };
    const html = renderToString(
      React.createElement(PublicRendererV2, { tree, tenant: emptyTenant }),
    );
    expect(html).toContain("Recent Updates");
    expect(html).toContain("No published articles available.");
  });

  it("validates PostsProps schema via Zod", () => {
    const valid = blockRegistry.posts.schema.safeParse({
      title: "Blog",
      layout: "grid",
      columns: "2",
      count: 10,
      showExcerpt: false,
      showDate: true,
      readMoreLabel: "Continue",
    });
    expect(valid.success).toBe(true);
  });
});
