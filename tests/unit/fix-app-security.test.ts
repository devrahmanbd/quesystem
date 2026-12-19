import React from "react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import { BlockRenderer, type TenantData } from "@/cms/renderer";
import { sanitizeImageUrl, sanitizeLink } from "@/cms/renderer-helpers";
import {
  BrandStyle,
  sanitizeBrandColor,
  sanitizeCustomCss,
  sanitizeFontFamily,
} from "@/components/brand-style";
import { parsePublicMediaPath } from "@/routes/api/public/m.$";
import { hasSupportView } from "@/lib/support-access.server";

/**
 * Audit fix round shard B (2026-12-19): app security / CSP / XSS proof.
 * Payload tests render the production v1 CMS renderer and BrandStyle with
 * stored-XSS / CSS-injection payloads and assert neutralization.
 */

const tenant: TenantData = {
  company: { id: "c1", slug: "acme", name: "Acme", accent_color: "#123456" },
  services: [],
  staff: [
    {
      id: "s1",
      display_name: "Eve",
      title: "Stylist",
      bio: null,
      avatar_url: "javascript:alert(1)",
    },
  ],
  gallery: [
    { id: "g1", title: "x", caption: null, image_url: "data:text/html,<script>1</script>" },
  ],
};

describe("renderer-helpers scheme sanitization", () => {
  it("neutralizes obfuscated dangerous schemes", () => {
    for (const url of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "  javascript:alert(1)",
      "java\tscript:alert(1)",
      "java\nscript:alert(1)",
      "\u0001javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:msgbox(1)",
      "file:///etc/passwd",
      "//evil.example/phish",
    ]) {
      expect(sanitizeLink(url), url).toBe("#");
      expect(sanitizeImageUrl(url), url).toBeUndefined();
    }
  });

  it("keeps legitimate links and images", () => {
    expect(sanitizeLink("https://example.com/book")).toBe("https://example.com/book");
    expect(sanitizeLink("/u/acme/book")).toBe("/u/acme/book");
    expect(sanitizeLink("#pricing")).toBe("#pricing");
    expect(sanitizeLink("mailto:hi@example.com")).toBe("mailto:hi@example.com");
    expect(sanitizeLink("tel:+14165550100")).toBe("tel:+14165550100");
    expect(sanitizeImageUrl("/api/public/m/abc/x.png")).toBe("/api/public/m/abc/x.png");
    expect(sanitizeImageUrl("https://cdn.example.com/x.jpg")).toBe("https://cdn.example.com/x.jpg");
  });
});

describe("CMS v1 BlockRenderer stored-XSS payloads", () => {
  it("neutralizes javascript: CTA hrefs (hero + cta + shortcode)", () => {
    const html = renderToString(
      React.createElement(BlockRenderer, {
        tenant,
        blocks: [
          {
            id: "b1",
            type: "hero",
            props: { title: "Hi", ctaLabel: "Book", ctaHref: "javascript:alert(1)" },
          },
          {
            id: "b2",
            type: "cta",
            props: { title: "Go", ctaLabel: "Click", ctaHref: "java\tscript:alert(2)" },
          },
          {
            id: "b3",
            type: "shortcode",
            props: { code: '[cta label="X" href="javascript:alert(3)"]' },
          },
        ],
      }),
    );
    expect(html).not.toMatch(/href="[^"]*javascript:/i);
    expect(html).toContain('href="#"');
  });

  it("strips script tags, event handlers, and javascript: URLs in [html] shortcode", () => {
    const html = renderToString(
      React.createElement(BlockRenderer, {
        tenant,
        blocks: [
          {
            id: "b1",
            type: "shortcode",
            props: {
              code: '[html]<script>alert(1)</script><img src=x onerror="alert(2)"><a href="javascript:alert(3)">x</a><p onclick="alert(4)">ok</p>[/html]',
            },
          },
        ],
      }),
    );
    expect(html).not.toMatch(/<script[\s>]/i);
    expect(html).not.toMatch(/onerror/i);
    expect(html).not.toMatch(/onclick/i);
    expect(html).not.toMatch(/href="[^"]*javascript:/i);
    expect(html).toContain("ok");
  });

  it("escapes script payloads in text props and drops dangerous image srcs", () => {
    const html = renderToString(
      React.createElement(BlockRenderer, {
        tenant,
        blocks: [
          {
            id: "b1",
            type: "hero",
            props: { title: "<script>alert(1)</script>", ctaLabel: "x", ctaHref: "/book" },
          },
          { id: "b2", type: "staffList", props: { title: "Team" } },
          { id: "b3", type: "gallery", props: { title: "Gallery" } },
        ],
      }),
    );
    expect(html).not.toMatch(/<script[\s>]/i);
    expect(html).toContain("&lt;script&gt;");
    expect(html).not.toMatch(/src="[^"]*(javascript:|data:text\/html)/i);
  });
});

describe("BrandStyle CSS injection", () => {
  it("rejects breakout colour/font values, keeps legitimate ones", () => {
    expect(sanitizeBrandColor("#af3003")).toBe("#af3003");
    expect(sanitizeBrandColor("rgb(175, 48, 3)")).toBe("rgb(175, 48, 3)");
    expect(sanitizeBrandColor("red} </style><script>alert(1)</script>")).toBeNull();
    expect(sanitizeBrandColor("red; } body{display:none")).toBeNull();
    expect(sanitizeBrandColor("url(https://evil.example/x)")).toBeNull();
    expect(sanitizeFontFamily("Playfair Display")).toBe('"Playfair Display"');
    expect(sanitizeFontFamily('Inter"; } </style><script>alert(1)</script>')).toBeNull();
    expect(sanitizeFontFamily("Inter, sans-serif; }")).toBeNull();
  });

  it("renders no style-tag breakout from stored tenant values", () => {
    const html = renderToString(
      React.createElement(BrandStyle, {
        accent: "red} </style><script>alert(1)</script>",
        secondary: "#00ff00",
        fontHeading: 'x";}</style><script>alert(2)</script>',
        fontBody: "Inter",
        customCss:
          "</style><script>alert(3)</script>@import url(https://evil.example/x.css); .a{background:url(https://evil.example/pixel)} .b{color:red}",
      }),
    );
    expect(html).not.toMatch(/<script[\s>]/i);
    expect(html).not.toContain("@import");
    expect(html).not.toContain("evil.example");
    expect(html).toContain("--brand-secondary:#00ff00");
    expect(html).toContain('"Inter"');
    expect(html).toContain(".b{color:red}");
    // Exactly one style element: no breakout produced a second tag.
    expect(html.match(/<style/g)).toHaveLength(1);
    expect(html.match(/<\/style>/g)).toHaveLength(1);
  });

  it("sanitizeCustomCss strips legacy script-binding vectors", () => {
    const css = sanitizeCustomCss(
      ".a{behavior:url(x.htc);-moz-binding:url(https://evil.example/x.xml);color:blue}",
    );
    expect(css).not.toContain("behavior");
    expect(css).not.toContain("-moz-binding");
    expect(css).toContain("color:blue");
  });
});

describe("public media proxy path scoping", () => {
  const company = "123e4567-e89b-12d3-a456-426614174000";
  it("accepts only the public-by-design shapes", () => {
    expect(
      parsePublicMediaPath(`${company}/123e4567-e89b-12d3-a456-426614174001-hero.png`),
    ).toEqual({ kind: "tenant", companyId: company });
    expect(parsePublicMediaPath(`companies/${company}/logo_url-1700000000000.png`)).toEqual({
      kind: "company-ref",
      companyId: company,
    });
    expect(parsePublicMediaPath("cms/123e4567-e89b-12d3-a456-426614174001.png")).toEqual({
      kind: "cms",
    });
  });

  it("rejects traversal, enumeration, and arbitrary bucket paths", () => {
    for (const p of [
      "",
      "../etc/passwd",
      `${company}/../other/secret.png`,
      `${company}/hero.png`,
      "companies/not-a-uuid/logo_url-1.png",
      `companies/${company}/private-document.pdf`,
      "backups/dump.sql",
      `${company}%2f..%2fsecret`,
      `${company}\\secret.png`,
    ]) {
      expect(parsePublicMediaPath(p), p).toBeNull();
    }
  });
});

describe("support.view gate", () => {
  function fakeSupabase(opts: { ownerId?: string; permitted?: boolean }) {
    return {
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({
              data: opts.ownerId ? { owner_id: opts.ownerId } : null,
              error: null,
            }),
          }),
        }),
      }),
      rpc: async () => ({ data: opts.permitted ?? false, error: null }),
    };
  }

  it("allows owner and support.view holders, denies plain staff membership", async () => {
    const companyId = "123e4567-e89b-12d3-a456-426614174000";
    await expect(
      hasSupportView({ supabase: fakeSupabase({ ownerId: "u1" }), userId: "u1", companyId }),
    ).resolves.toBe(true);
    await expect(
      hasSupportView({
        supabase: fakeSupabase({ ownerId: "owner", permitted: true }),
        userId: "agent",
        companyId,
      }),
    ).resolves.toBe(true);
    // Staff member: not owner, no support.view grant.
    await expect(
      hasSupportView({
        supabase: fakeSupabase({ ownerId: "owner", permitted: false }),
        userId: "staff1",
        companyId,
      }),
    ).resolves.toBe(false);
  });
});

describe("source contracts: auth gates + CSP", () => {
  const read = (rel: string) => readFileSync(path.join(process.cwd(), rel), "utf8");

  it("header/footer and 404 reads require auth + capability, no service role", () => {
    for (const rel of ["src/lib/builder-header-footer.functions.ts", "src/lib/builder-404.ts"]) {
      const src = read(rel);
      expect(src, rel).toContain("requireSupabaseAuth");
      expect(src, rel).toContain("requireCapability");
      expect(src, rel).not.toContain("supabaseAdmin");
    }
  });

  it("crawl audit requires auth + seo.manage and never defaults to first company", () => {
    const src = read("src/lib/seo/crawl-audit.ts");
    expect(src).toContain("requireSupabaseAuth");
    expect(src).toContain('"seo.manage"');
    expect(src).not.toContain("defaultCompany");
  });

  it("CSP script-src has no unsafe allowances and no blanket nonce rewrite", () => {
    const src = read("src/start.ts");
    const scriptSrc =
      src.split("\n").find((l) => l.includes("script-src") && l.includes("nonce-")) ?? "";
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).not.toContain("unsafe-inline");
    expect(scriptSrc).not.toContain("https:");
    expect(src).not.toContain("replace(/<script");
    expect(src).not.toContain("\"connect-src 'self' https: wss:\"");
    expect(read("src/router.tsx")).toContain("ssr: { nonce: getCspNonce() }");
  });

  it("support queue handlers enforce support.view server-side", () => {
    expect(read("src/routes/_authenticated/dashboard.support.tsx")).toContain(
      "supportViewCompanyIds",
    );
    expect(read("src/routes/_authenticated/dashboard.support.tsx")).toContain("requireSupportView");
    expect(read("src/lib/ai/conversation.functions.ts")).toContain("requireSupportView");
  });
});
