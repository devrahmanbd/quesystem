import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { PublicRendererV2 } from "@/cms/renderer-v2";
import { blockRegistry } from "@/cms/blocks/registry";

describe("Step 111: Interactive Widgets (CTA, Testimonial, Accordion, Tabs)", () => {
  describe("CTA Widget", () => {
    it("renders dual action buttons, custom alignment, and variant classes", () => {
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
                    id: "blk-cta",
                    type: "cta" as const,
                    props: {
                      title: "Transform Your Clinical Practice",
                      eyebrow: "Enterprise Solutions",
                      body: "Join over 2,000 modern clinics using QUE for sovereign scheduling.",
                      ctaLabel: "Schedule Demo",
                      ctaHref: "/demo",
                      secondaryLabel: "Explore Features",
                      secondaryHref: "/features",
                      align: "left",
                      variant: "gradient",
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const html = renderToString(React.createElement(PublicRendererV2, { tree }));
      expect(html).toContain('data-testid="widget-cta"');
      expect(html).toContain("Transform Your Clinical Practice");
      expect(html).toContain("Enterprise Solutions");
      expect(html).toContain("Schedule Demo");
      expect(html).toContain('href="/demo"');
      expect(html).toContain("Explore Features");
      expect(html).toContain('href="/features"');
      expect(html).toContain("text-left items-start");
      expect(html).toContain("bg-gradient-to-br");
    });
  });

  describe("Testimonial Widget", () => {
    it("renders semantic quote, author citation, avatar, and star rating with ARIA label", () => {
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
                    id: "blk-testim",
                    type: "testimonial" as const,
                    props: {
                      quote: "QUE eliminated 95% of our no-shows with automated SMS confirmations.",
                      author: "Dr. Alistair Vance",
                      role: "Chief Medical Officer",
                      company: "Aura Health Clinics",
                      rating: 5,
                      avatarUrl: "https://images.unsplash.com/photo-doc?w=100",
                      layout: "card",
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const html = renderToString(React.createElement(PublicRendererV2, { tree }));
      expect(html).toContain('data-testid="widget-testimonial"');
      expect(html).toContain("<figure");
      expect(html).toContain("<blockquote");
      expect(html).toContain("QUE eliminated 95% of our no-shows");
      expect(html).toContain("<cite");
      expect(html).toContain("Dr. Alistair Vance");
      expect(html).toContain("Chief Medical Officer · Aura Health Clinics");
      expect(html).toContain('role="img"');
      expect(html).toContain('aria-label="5 out of 5 stars"');
      expect(html).toContain('src="https://images.unsplash.com/photo-doc?w=100"');
    });

    it("renders quote layout with border accent", () => {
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
                    id: "blk-testim-quote",
                    type: "testimonial" as const,
                    props: {
                      quote: "The cleanest calendar interface we have ever used.",
                      author: "Marcus Aurelius",
                      layout: "quote",
                    },
                  },
                ],
              },
            ],
          },
        ],
      };

      const html = renderToString(React.createElement(PublicRendererV2, { tree }));
      expect(html).toContain("border-l-4 border-primary");
    });
  });

  describe("Accordion Widget (WAI-ARIA Pattern)", () => {
    it("renders accessible accordion with aria-expanded, aria-controls, and role=region", () => {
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
                    id: "blk-accordion",
                    type: "accordion" as const,
                    props: {
                      title: "Billing Questions",
                      eyebrow: "Help Center",
                      items: [
                        {
                          id: "faq-card-testing",
                          title: "How does carding velocity defense work?",
                          content:
                            "Multiple failed attempts within a 15-minute window require CAPTCHA verification.",
                        },
                        {
                          id: "faq-refunds",
                          title: "What is your refund policy?",
                          content:
                            "Full refunds are honored within 14 calendar days of plan activation.",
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
      expect(html).toContain('data-testid="widget-accordion"');
      expect(html).toContain("Billing Questions");
      expect(html).toContain("Help Center");

      // First item is open by default:
      expect(html).toContain('id="accordion-header-faq-card-testing"');
      expect(html).toContain('aria-expanded="true"');
      expect(html).toContain('aria-controls="accordion-panel-faq-card-testing"');
      expect(html).toContain('id="accordion-panel-faq-card-testing"');
      expect(html).toContain('role="region"');
      expect(html).toContain('aria-labelledby="accordion-header-faq-card-testing"');
      expect(html).toContain("Multiple failed attempts within a 15-minute window");

      // Second item is collapsed:
      expect(html).toContain('id="accordion-header-faq-refunds"');
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain('aria-controls="accordion-panel-faq-refunds"');
    });
  });

  describe("Tabs Widget (WAI-ARIA 1.2 Tabs Pattern)", () => {
    it("renders compliant tablist, tabs, tabpanels with aria-selected and keyboard attributes", () => {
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
                    id: "blk-tabs",
                    type: "tabs" as const,
                    props: {
                      defaultTab: "tab-specs",
                      items: [
                        {
                          id: "tab-features",
                          label: "Features",
                          content: "Overview of end-to-end booking infrastructure.",
                        },
                        {
                          id: "tab-specs",
                          label: "Technical Specs",
                          content: "TanStack Start SSR engine with deterministic hydration.",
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
      expect(html).toContain('data-testid="widget-tabs"');
      expect(html).toContain('role="tablist"');

      // tab-features (not selected)
      expect(html).toContain('id="tab-tab-features"');
      expect(html).toContain('role="tab"');
      expect(html).toContain('aria-selected="false"');
      expect(html).toContain('tabindex="-1"');
      expect(html).toContain('aria-controls="tabpanel-tab-features"');

      // tab-specs (selected)
      expect(html).toContain('id="tab-tab-specs"');
      expect(html).toContain('role="tab"');
      expect(html).toContain('aria-selected="true"');
      expect(html).toContain('tabindex="0"');
      expect(html).toContain('aria-controls="tabpanel-tab-specs"');

      // Panels
      expect(html).toContain('id="tabpanel-tab-specs"');
      expect(html).toContain('role="tabpanel"');
      expect(html).toContain('aria-labelledby="tab-tab-specs"');
      expect(html).toContain("TanStack Start SSR engine with deterministic hydration.");
    });
  });

  describe("Schema Validation", () => {
    it("validates all 4 widget schemas via Zod", () => {
      expect(
        blockRegistry.cta.schema.safeParse({
          title: "Get Started",
          ctaLabel: "Sign Up",
          ctaHref: "/signup",
          secondaryLabel: "Docs",
          secondaryHref: "/docs",
          variant: "minimal",
        }).success,
      ).toBe(true);

      expect(
        blockRegistry.testimonial.schema.safeParse({
          quote: "A magnificent platform",
          author: "Alex",
          rating: 4,
          layout: "quote",
        }).success,
      ).toBe(true);

      expect(
        blockRegistry.accordion.schema.safeParse({
          items: [{ id: "i1", title: "Question 1", content: "Answer 1" }],
          allowMultiple: true,
        }).success,
      ).toBe(true);

      expect(
        blockRegistry.tabs.schema.safeParse({
          items: [
            { id: "t1", label: "Tab 1", content: "Content 1" },
            { id: "t2", label: "Tab 2", content: "Content 2" },
          ],
        }).success,
      ).toBe(true);
    });
  });
});
