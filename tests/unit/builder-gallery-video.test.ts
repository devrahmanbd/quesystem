import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { PublicRendererV2 } from "@/cms/renderer-v2";
import { parseVideoEmbed } from "@/cms/renderer-helpers";
import { blockRegistry } from "@/cms/blocks/registry";

describe("Step 107: Gallery & Video Widgets", () => {
  describe("Video URL Parser (Privacy-Enhanced & No Arbitrary Iframes)", () => {
    it("parses standard YouTube watch URL to youtube-nocookie.com", () => {
      const parsed = parseVideoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
      expect(parsed.valid).toBe(true);
      expect(parsed.provider).toBe("youtube");
      expect(parsed.videoId).toBe("dQw4w9WgXcQ");
      expect(parsed.embedUrl).toContain("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
      expect(parsed.embedUrl).toContain("rel=0");
    });

    it("parses shortened youtu.be URL", () => {
      const parsed = parseVideoEmbed("https://youtu.be/dQw4w9WgXcQ");
      expect(parsed.valid).toBe(true);
      expect(parsed.videoId).toBe("dQw4w9WgXcQ");
      expect(parsed.embedUrl).toContain("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    });

    it("parses YouTube shorts URL", () => {
      const parsed = parseVideoEmbed("https://www.youtube.com/shorts/dQw4w9WgXcQ");
      expect(parsed.valid).toBe(true);
      expect(parsed.videoId).toBe("dQw4w9WgXcQ");
      expect(parsed.embedUrl).toContain("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
    });

    it("parses Vimeo URL and sets dnt=1 (Do Not Track)", () => {
      const parsed = parseVideoEmbed("https://vimeo.com/123456789");
      expect(parsed.valid).toBe(true);
      expect(parsed.provider).toBe("vimeo");
      expect(parsed.videoId).toBe("123456789");
      expect(parsed.embedUrl).toContain("https://player.vimeo.com/video/123456789?dnt=1");
    });

    it("parses Vimeo player URL with loop and autoplay options", () => {
      const parsed = parseVideoEmbed("https://player.vimeo.com/video/987654321", {
        autoplay: true,
        loop: true,
      });
      expect(parsed.valid).toBe(true);
      expect(parsed.embedUrl).toContain("dnt=1");
      expect(parsed.embedUrl).toContain("autoplay=1");
      expect(parsed.embedUrl).toContain("loop=1");
    });

    it("rejects non-whitelisted video URLs, arbitrary hosts, and malicious scripts", () => {
      expect(parseVideoEmbed("https://malicious-site.com/video.mp4").valid).toBe(false);
      expect(parseVideoEmbed("javascript:alert(1)").valid).toBe(false);
      expect(parseVideoEmbed("data:text/html,<iframe src='evil.com'></iframe>").valid).toBe(false);
      expect(parseVideoEmbed("https://dailymotion.com/video/x7tgad0").valid).toBe(false);
      expect(parseVideoEmbed(null).valid).toBe(false);
      expect(parseVideoEmbed("").valid).toBe(false);
    });
  });

  describe("VideoWidget Rendering", () => {
    it("renders iframe with safe sandbox and privacy embed for valid YouTube video", () => {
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
                    id: "blk-video",
                    type: "video" as const,
                    props: {
                      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
                      title: "Product Demo",
                      aspectRatio: "16:9",
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const html = renderToString(React.createElement(PublicRendererV2, { tree }));
      expect(html).toContain('data-testid="widget-video"');
      expect(html).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
      expect(html).toContain('title="Product Demo"');
      expect(html).toContain('loading="lazy"');
    });

    it("renders fallback notice and NO iframe when video URL is invalid or unsafe", () => {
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
                    id: "blk-video-bad",
                    type: "video" as const,
                    props: {
                      url: "https://evil.attacker.com/embed",
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const html = renderToString(React.createElement(PublicRendererV2, { tree }));
      expect(html).toContain('data-testid="widget-video-fallback"');
      expect(html).not.toContain("<iframe");
      expect(html).toContain("Valid YouTube or Vimeo URL required");
    });
  });

  describe("GalleryWidget Rendering", () => {
    it("renders explicit images array with captions and lazy loading", () => {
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
                    id: "blk-gallery",
                    type: "gallery" as const,
                    props: {
                      title: "Studio Showcase",
                      columns: "2",
                      gap: "lg",
                      images: [
                        {
                          url: "https://images.unsplash.com/photo-151?w=800",
                          alt: "Treatment Suite",
                          caption: "Private Consultation Area",
                        },
                        {
                          url: "https://images.unsplash.com/photo-152?w=800",
                          alt: "Reception Lounge",
                        },
                      ],
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const html = renderToString(React.createElement(PublicRendererV2, { tree }));
      expect(html).toContain('data-testid="widget-gallery"');
      expect(html).toContain("Studio Showcase");
      expect(html).toContain("Treatment Suite");
      expect(html).toContain("Private Consultation Area");
      expect(html).toContain("<figure");
      expect(html).toContain("<figcaption");
      expect(html).toContain("sm:grid-cols-2");
      expect(html).toContain("gap-6");
    });

    it("falls back to ambient tenant.gallery when explicit images are empty", () => {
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
                    id: "blk-gallery-ambient",
                    type: "gallery" as const,
                    props: {
                      title: "Clinic Gallery",
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const mockTenant = {
        company: { id: "c1", slug: "clinic-q", name: "Clinic Q", accent_color: null },
        services: [],
        staff: [],
        gallery: [
          {
            id: "g1",
            title: "Operating Room",
            caption: "Sterile Facility",
            image_url: "https://images.unsplash.com/photo-ambient?w=800",
          },
        ],
      };

      const html = renderToString(
        React.createElement(PublicRendererV2, { tree, tenant: mockTenant }),
      );
      expect(html).toContain("Clinic Gallery");
      expect(html).toContain("Operating Room");
      expect(html).toContain("Sterile Facility");
      expect(html).toContain("https://images.unsplash.com/photo-ambient?w=800");
    });

    it("sanitizes dangerous image URLs in gallery", () => {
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
                    id: "blk-gallery-xss",
                    type: "gallery" as const,
                    props: {
                      images: [
                        {
                          url: "javascript:alert(1)",
                          alt: "XSS attempt",
                        },
                      ],
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const html = renderToString(React.createElement(PublicRendererV2, { tree }));
      expect(html).not.toContain("javascript:alert");
    });
  });

  describe("Schema Validation", () => {
    it("validates gallery props with Zod", () => {
      const valid = blockRegistry.gallery.schema.safeParse({
        title: "My Gallery",
        columns: "4",
        gap: "sm",
        images: [{ url: "https://example.com/img.jpg", alt: "Photo" }],
      });
      expect(valid.success).toBe(true);
    });

    it("validates video props with Zod", () => {
      const valid = blockRegistry.video.schema.safeParse({
        url: "https://youtube.com/watch?v=12345678901",
        title: "Test Video",
        aspectRatio: "21:9",
        controls: false,
      });
      expect(valid.success).toBe(true);
    });
  });
});
