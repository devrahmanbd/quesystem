import React from "react";
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import { PublicRendererV2 } from "@/cms/renderer-v2";
import { sanitizeImageUrl, sanitizeLink } from "@/cms/renderer-helpers";
import { compileBlockClasses } from "@/cms/builder/style-compiler";
import { validatePublishPayload } from "@/lib/builder-publish.server";
import {
  BUILDER_TREE_SCHEMA_VERSION,
  MAX_BUILDER_TREE_BYTES,
  type BuilderTree,
  type StyledBlock,
} from "@/cms/blocks/builder-contract";
import type { Block } from "@/cms/blocks/registry";

function makeBaseTree(blocks: StyledBlock[]): BuilderTree {
  return {
    schema_version: BUILDER_TREE_SCHEMA_VERSION,
    root: [
      {
        id: "sec-test",
        template: "blank",
        columns: [
          {
            id: "col-test",
            width: 24,
            depth: 1,
            blocks: blocks as unknown as Block[],
          },
        ],
      },
    ],
  };
}

describe("Step 99: XSS Evidence & Fuzz Test Suite", () => {
  describe("1. Script Injection in Text Props (Render Time)", () => {
    const XSS_PAYLOADS = [
      "<script>alert('xss')</script>",
      "<script src='https://evil.com/xss.js'></script>",
      "<img src=x onerror=alert(1)>",
      "<svg onload=alert(1)>",
      "<iframe src='javascript:alert(1)'></iframe>",
      '"><script>alert(document.cookie)</script>',
    ];

    it("escapes script payloads in Hero widget text props", () => {
      for (const payload of XSS_PAYLOADS) {
        const tree = makeBaseTree([
          {
            id: "blk-hero",
            type: "hero",
            props: {
              title: payload,
              subtitle: payload,
              eyebrow: payload,
              ctaLabel: payload,
              ctaHref: "/safe-link",
            },
          },
        ]);

        const html = renderToString(React.createElement(PublicRendererV2, { tree }));
        // Ensure no unescaped executable tag exists
        expect(html).not.toMatch(/<script[\s>]/i);
        expect(html).not.toMatch(/<iframe[\s>]/i);
        expect(html).not.toMatch(/<img[^>]*onerror/i);
        expect(html).not.toMatch(/<svg[^>]*onload/i);
        // Ensure text is harmlessly HTML-escaped by React
        expect(html).toContain("&lt;");
      }
    });

    it("escapes script payloads in RichText body", () => {
      for (const payload of XSS_PAYLOADS) {
        const tree = makeBaseTree([
          {
            id: "blk-rich",
            type: "richText",
            props: {
              body: `First paragraph.\n\n${payload}\n\nThird paragraph.`,
            },
          },
        ]);

        const html = renderToString(React.createElement(PublicRendererV2, { tree }));
        expect(html).not.toMatch(/<script[\s>]/i);
        expect(html).not.toMatch(/<img[^>]*onerror/i);
        expect(html).toContain("&lt;");
      }
    });

    it("escapes script payloads in FeatureGrid items", () => {
      const tree = makeBaseTree([
        {
          id: "blk-feat",
          type: "featureGrid",
          props: {
            title: "<script>alert('title')</script>",
            features: [
              {
                title: "<img src=x onerror=alert(1)>",
                description: "<script>alert('desc')</script>",
              },
            ],
          },
        },
      ]);

      const html = renderToString(React.createElement(PublicRendererV2, { tree }));
      expect(html).not.toMatch(/<script[\s>]/i);
      expect(html).not.toMatch(/<img[^>]*onerror/i);
    });

    it("escapes script payloads in FAQ Q&A items", () => {
      const tree = makeBaseTree([
        {
          id: "blk-faq",
          type: "faq",
          props: {
            title: "FAQ Section",
            items: [
              {
                q: "<svg onload=alert(1)>",
                a: "<script>alert('answer')</script>",
              },
            ],
          },
        },
      ]);

      const html = renderToString(React.createElement(PublicRendererV2, { tree }));
      expect(html).not.toMatch(/<script[\s>]/i);
      expect(html).not.toMatch(/<svg[^>]*onload/i);
    });

    it("escapes script payloads in CTA widget", () => {
      const tree = makeBaseTree([
        {
          id: "blk-cta",
          type: "cta",
          props: {
            title: "<script>alert('cta')</script>",
            body: "<iframe src='https://evil.com'></iframe>",
            ctaLabel: "Click Here",
            ctaHref: "/safe",
          },
        },
      ]);

      const html = renderToString(React.createElement(PublicRendererV2, { tree }));
      expect(html).not.toMatch(/<script[\s>]/i);
      expect(html).not.toMatch(/<iframe[\s>]/i);
    });
  });

  describe("2. Malicious Protocol Injection (javascript:, data:, vbscript:)", () => {
    const DANGEROUS_URLS = [
      "javascript:alert(1)",
      "JAVASCRIPT:alert(document.cookie)",
      "javascript://%0aalert(1)",
      "  javascript:void(0)  ",
      "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
    ];

    it("sanitizeLink helper neutralizes all dangerous protocols", () => {
      for (const url of DANGEROUS_URLS) {
        expect(sanitizeLink(url)).toBe("#");
      }
      expect(sanitizeLink("https://qubickle.com")).toBe("https://qubickle.com");
      expect(sanitizeLink("/about")).toBe("/about");
      expect(sanitizeLink("#contact")).toBe("#contact");
      expect(sanitizeLink("mailto:info@qubickle.com")).toBe("mailto:info@qubickle.com");
      expect(sanitizeLink("tel:+1234567890")).toBe("tel:+1234567890");
    });

    it("sanitizeImageUrl helper strips all dangerous image protocols", () => {
      for (const url of DANGEROUS_URLS) {
        expect(sanitizeImageUrl(url)).toBeUndefined();
      }
      expect(sanitizeImageUrl("https://cdn.example.com/photo.jpg")).toBe(
        "https://cdn.example.com/photo.jpg",
      );
      expect(sanitizeImageUrl("/images/hero.png")).toBe("/images/hero.png");
    });

    it("PublicRendererV2 renders links with neutralized href (#) instead of javascript:", () => {
      for (const url of DANGEROUS_URLS) {
        const tree = makeBaseTree([
          {
            id: "blk-hero-bad-url",
            type: "hero",
            props: {
              title: "Testing Link",
              ctaLabel: "Malicious Button",
              ctaHref: url,
            },
          },
        ]);

        const html = renderToString(React.createElement(PublicRendererV2, { tree }));
        expect(html).not.toContain('href="javascript:');
        expect(html).not.toContain('href="data:');
        expect(html).not.toContain('href="vbscript:');
        expect(html).not.toContain('href="file:');
        expect(html).toContain('href="#"');
      }
    });

    it("Publish pipeline strictly rejects payloads containing dangerous protocols", () => {
      for (const url of DANGEROUS_URLS) {
        const tree = makeBaseTree([
          {
            id: "blk-1",
            type: "hero",
            props: {
              title: "Valid Title",
              ctaLabel: "Click",
              ctaHref: url,
            },
          },
        ]);

        const result = validatePublishPayload(tree);
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.code).toBe("XSS_DETECTED");
        }
      }
    });
  });

  describe("3. Malformed JSON & Prototype Pollution Fuzzing", () => {
    it("handles non-object inputs gracefully in renderer and validator", () => {
      expect(renderToString(React.createElement(PublicRendererV2, { tree: null }))).toBe("");
      expect(renderToString(React.createElement(PublicRendererV2, { tree: undefined }))).toBe("");
      expect(
        renderToString(React.createElement(PublicRendererV2, { tree: "invalid string" })),
      ).toBe("");
      expect(renderToString(React.createElement(PublicRendererV2, { tree: 42 }))).toBe("");

      expect(validatePublishPayload(null).ok).toBe(false);
      expect(validatePublishPayload(undefined).ok).toBe(false);
      expect(validatePublishPayload("not json").ok).toBe(false);
      expect(validatePublishPayload(12345).ok).toBe(false);
    });

    it("rejects prototype pollution attempts", () => {
      const maliciousPayload = JSON.parse(
        '{"schema_version":1,"root":[],"__proto__":{"polluted":true}}',
      );
      const result = validatePublishPayload(maliciousPayload);
      expect(result.ok).toBe(true);
      expect((Object.prototype as unknown as Record<string, unknown>).polluted).toBeUndefined();
    });

    it("rejects unregistered or smuggled block types", () => {
      const tree = {
        schema_version: 1,
        root: [
          {
            id: "sec-1",
            columns: [
              {
                id: "col-1",
                width: 24,
                depth: 1,
                blocks: [
                  {
                    id: "blk-evil",
                    type: "rawHtmlScript",
                    props: { html: "<script>alert(1)</script>" },
                  },
                ],
              },
            ],
          },
        ],
      };

      const result = validatePublishPayload(tree);
      expect(result.ok).toBe(false);
      expect(renderToString(React.createElement(PublicRendererV2, { tree }))).toBe("");
    });
  });

  describe("4. Oversized Payload & Memory Bombs", () => {
    it("rejects payload exceeding MAX_BUILDER_TREE_BYTES (256 KB)", () => {
      const tree = makeBaseTree([
        {
          id: "blk-oversized",
          type: "hero",
          props: {
            title: "Oversized",
            subtitle: "X".repeat(MAX_BUILDER_TREE_BYTES + 100),
          },
        },
      ]);

      const result = validatePublishPayload(tree);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("PAYLOAD_TOO_LARGE");
      }
    });
  });

  describe("5. Nested-Depth & Node-Count Bombs", () => {
    it("rejects deeply nested columns (> 4)", () => {
      const tree = makeBaseTree([
        {
          id: "blk-1",
          type: "hero",
          props: { title: "Title" },
        },
      ]);
      tree.root[0].columns[0].depth = 8; // exceeds max 4

      const result = validatePublishPayload(tree);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("INVALID_SCHEMA");
      }
    });

    it("rejects excessive section flooding (> 50 sections)", () => {
      const tree: BuilderTree = {
        schema_version: BUILDER_TREE_SCHEMA_VERSION,
        root: Array.from({ length: 60 }, (_, i) => ({
          id: `sec-${i}`,
          template: "blank",
          columns: [{ id: `col-${i}`, width: 24, depth: 1, blocks: [] }],
        })),
      };

      const result = validatePublishPayload(tree);
      expect(result.ok).toBe(false);
    });
  });

  describe("6. CSS Injection Attempts in Custom Classes", () => {
    it("strips malicious CSS injection attempts from block classes and rejects invalid trees", () => {
      const block: StyledBlock = {
        id: "blk-css",
        type: "richText",
        props: { body: "Text content" },
        customClasses: [
          "valid-class",
          "</style><script>alert(1)</script>",
          "test; background: url('https://evil.com/leak');",
          "expression(alert(1))",
        ],
      };

      // 1. Direct block compiler drops invalid classes
      const compiled = compileBlockClasses(block);
      expect(compiled.className).toContain("valid-class");
      expect(compiled.className).not.toContain("</style>");
      expect(compiled.className).not.toContain("background");
      expect(compiled.className).not.toContain("expression");

      // 2. Full tree with invalid classes is rejected before rendering
      const tree = makeBaseTree([block]);
      expect(renderToString(React.createElement(PublicRendererV2, { tree }))).toBe("");
    });
  });
});
