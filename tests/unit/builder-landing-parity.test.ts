import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { validatePublishPayload } from "@/lib/builder-publish.server";
import { PublicRendererV2 } from "@/cms/renderer-v2";
import type { BuilderTree } from "@/cms/blocks/builder-contract";
import { createDefaultGlobalStyles } from "@/cms/blocks/builder-contract";
import type { TenantData } from "@/cms/renderer";

describe("E2E Landing Page Construction & Public Render Parity (Step 126)", () => {
  const tenantFixture: TenantData = {
    company: {
      id: "tenant-1",
      name: "Aura MediSpa & Wellness",
      slug: "aura-medispa",
      logo_url: "https://example.com/aura-logo.png",
      primary_color: "#6fd8ff",
      accent_color: "#d2ff3f",
      description: "Premier aesthetic medicine and clinical skincare in Brooklyn.",
      company_type: "clinic",
    },
    services: [
      { id: "srv-1", name: "Laser Resurfacing", duration_minutes: 45, price_cents: 25000 },
      { id: "srv-2", name: "HydraFacial Deluxe", duration_minutes: 60, price_cents: 18000 },
    ],
    staff: [
      {
        id: "stf-1",
        display_name: "Dr. Elena Vance, MD",
        title: "Medical Director",
        bio: "Leading physician specialist.",
        avatar_url: "https://example.com/elena.jpg",
      },
      {
        id: "stf-2",
        display_name: "Marcus Shaw, LME",
        title: "Senior Aesthetician",
        bio: "Laser and facial specialist.",
        avatar_url: "https://example.com/marcus.jpg",
      },
    ],
    gallery: [
      {
        id: "gal-1",
        image_url: "https://example.com/clinic-1.jpg",
        caption: "Treatment Suite A",
        title: "Suite A",
      },
      {
        id: "gal-2",
        image_url: "https://example.com/clinic-2.jpg",
        caption: "Relaxation Lounge",
        title: "Lounge",
      },
    ],
    faqs: [
      {
        id: "faq-1",
        question: "How long is downtime after laser treatments?",
        answer: "Most patients experience minimal redness for 24-48 hours.",
      },
      {
        id: "faq-2",
        question: "Do you offer consultations before booking?",
        answer: "Yes, every new client receives a comprehensive skin scan consultation.",
      },
    ],
    posts: [
      {
        id: "pst-1",
        title: "The Clinical Guide to Winter Skincare Barriers",
        slug: "clinical-guide-winter-skincare",
        excerpt: "Why ceramide-dense formulations protect treated dermal layers.",
        published_at: "2026-09-01T10:00:00Z",
      },
    ],
    verified_review_count: 142,
    verified_rating_average: 4.9,
  };

  // Build a complete landing page from blank utilizing 11 widget types
  const fullLandingTree: BuilderTree = {
    schema_version: 1,
    globalStyles: createDefaultGlobalStyles(),
    root: [
      // Section 1: Hero (Widget 1)
      {
        id: "sec-hero",
        template: "blank",
        columns: [
          {
            id: "col-hero",
            width: 24,
            depth: 1,
            blocks: [
              {
                id: "blk-hero",
                type: "hero",
                props: {
                  eyebrow: "Clinical Excellence",
                  title: "Transformative Aesthetics, Rooted in Science",
                  subtitle: "Board-certified dermatologists and bespoke facial therapies.",
                  ctaLabel: "Schedule Consultation",
                  ctaHref: "/book",
                  imageUrl: "https://images.unsplash.com/photo-1576091160399-112ba8d25d1d",
                  imageAlt: "Aura MediSpa Treatment Room",
                },
                style: {
                  bg: "bg-muted",
                  color: "fg",
                  paddingTop: "2xl",
                  paddingBottom: "2xl",
                },
                anchor: "hero",
                motionPreset: "fade-in",
              },
            ],
          },
        ],
      },
      // Section 2: Features Grid (Widget 2) & Services List (Widget 3)
      {
        id: "sec-features-services",
        template: "blank",
        columns: [
          {
            id: "col-features",
            width: 24,
            depth: 1,
            blocks: [
              {
                id: "blk-features",
                type: "featureGrid",
                props: {
                  title: "Why Discerning Patients Choose Aura",
                  features: [
                    {
                      title: "Board-Certified MDs",
                      description: "All clinical procedures performed by physician specialists.",
                    },
                    {
                      title: "FDA-Cleared Technology",
                      description: "Gold-standard picosecond and fractional lasers.",
                    },
                  ],
                },
                style: { paddingTop: "xl", paddingBottom: "xl" },
              },
              {
                id: "blk-services",
                type: "servicesList",
                props: {
                  title: "Signature Clinical Treatments",
                  subtitle: "Transparent durations, pricing, and outcomes.",
                  layout: "grid",
                },
                style: { paddingTop: "lg", paddingBottom: "lg" },
              },
            ],
          },
        ],
      },
      // Section 3: Staff List (Widget 4) & Gallery (Widget 5)
      {
        id: "sec-staff-gallery",
        template: "blank",
        columns: [
          {
            id: "col-staff",
            width: 12,
            depth: 1,
            blocks: [
              {
                id: "blk-staff",
                type: "staffList",
                props: {
                  title: "Meet Your Clinical Providers",
                  showBio: true,
                },
              },
            ],
          },
          {
            id: "col-gallery",
            width: 12,
            depth: 1,
            blocks: [
              {
                id: "blk-gallery",
                type: "gallery",
                props: {
                  columns: "2",
                  gap: "md",
                },
              },
            ],
          },
        ],
      },
      // Section 4: Testimonials (Widget 6) & Dynamic Posts (Widget 7)
      {
        id: "sec-social-proof",
        template: "blank",
        columns: [
          {
            id: "col-testimonials",
            width: 24,
            depth: 1,
            blocks: [
              {
                id: "blk-testimonial",
                type: "testimonial",
                props: {
                  quote:
                    "Dr. Vance customized my laser plan. The recovery was seamless and the results are stunning.",
                  author: "Sophia R., Brooklyn NY",
                  role: "Patient since 2024",
                  rating: 5,
                },
                style: {
                  bg: "bg-elevated",
                  radius: "lg",
                  shadow: "md",
                },
              },
              {
                id: "blk-posts",
                type: "posts",
                props: {
                  title: "Clinical Insights & Patient Guides",
                  count: 3,
                  layout: "grid",
                  showExcerpt: true,
                  showDate: true,
                },
              },
            ],
          },
        ],
      },
      // Section 5: Interactive Accordion FAQs (Widget 8, 9) & Booking Widget (Widget 10) & Closing CTA (Widget 11)
      {
        id: "sec-conversion",
        template: "blank",
        columns: [
          {
            id: "col-conversion",
            width: 24,
            depth: 1,
            blocks: [
              {
                id: "blk-faq",
                type: "faq",
                props: {
                  title: "Frequently Asked Questions",
                  items: [
                    {
                      q: "How long is downtime after laser treatments?",
                      a: "Most patients experience minimal redness for 24-48 hours.",
                    },
                  ],
                },
              },
              {
                id: "blk-accordion",
                type: "accordion",
                props: {
                  items: [
                    {
                      id: "acc-1",
                      title: "Preparation Guidelines",
                      content:
                        "Discontinue retinoids 5 days prior to clinical peel or laser sessions.",
                    },
                    {
                      id: "acc-2",
                      title: "Post-Treatment Protocol",
                      content:
                        "Apply physical SPF 50 mineral sunscreen and keep skin hydrated with barrier balm.",
                    },
                  ],
                },
              },
              {
                id: "blk-booking",
                type: "bookingWidget",
                props: {
                  mode: "servicePicker",
                  buttonLabel: "Select Treatment & Time",
                },
                style: {
                  bg: "bg-elevated",
                  paddingTop: "xl",
                  paddingBottom: "xl",
                  radius: "xl",
                },
              },
              {
                id: "blk-cta",
                type: "cta",
                props: {
                  title: "Begin Your Skin Health Journey Today",
                  body: "Appointments fill weeks in advance. Reserve your bespoke consultation.",
                  ctaLabel: "Reserve Priority Appointment",
                  ctaHref: "/book",
                  secondaryLabel: "Explore Full Menu",
                  secondaryHref: "/services",
                },
                style: {
                  bg: "bg-muted",
                  color: "fg",
                  paddingTop: "2xl",
                  paddingBottom: "2xl",
                },
              },
            ],
          },
        ],
      },
    ],
  };

  it("successfully passes enterprise publish validation with ≥ 8 widget types", () => {
    // Count total widget kinds in landing page
    const widgetKinds = new Set<string>();
    for (const sec of fullLandingTree.root) {
      for (const col of sec.columns) {
        for (const blk of col.blocks) {
          widgetKinds.add(blk.type);
        }
      }
    }

    expect(widgetKinds.size).toBeGreaterThanOrEqual(8);

    const validationResult = validatePublishPayload(fullLandingTree);
    if (!validationResult.ok) {
      console.log("VALIDATION ERROR DETAIL:", validationResult);
    }
    expect(validationResult.ok).toBe(true);

    expect(validationResult.tree.root.length).toBe(5);
  });

  it("renders server-side HTML with full fidelity across all 11 widgets (public render parity)", () => {
    const html = renderToString(
      React.createElement(PublicRendererV2, {
        tree: fullLandingTree,
        tenant: tenantFixture,
        device: "desktop",
      }),
    );

    // Assert render parity for Hero (Widget 1)
    expect(html).toContain("Transformative Aesthetics, Rooted in Science");
    expect(html).toContain("Schedule Consultation");
    expect(html).toContain('id="hero"');

    // Assert render parity for FeatureGrid (Widget 2)
    expect(html).toContain("Why Discerning Patients Choose Aura");
    expect(html).toContain("Board-Certified MDs");

    // Assert render parity for ServicesList (Widget 3)
    expect(html).toContain("Signature Clinical Treatments");
    expect(html).toContain("Laser Resurfacing");
    expect(html).toContain("HydraFacial Deluxe");

    // Assert render parity for StaffList (Widget 4)
    expect(html).toContain("Meet Your Clinical Providers");
    expect(html).toContain("Dr. Elena Vance, MD");
    expect(html).toContain("Marcus Shaw, LME");

    // Assert render parity for Gallery (Widget 5)
    expect(html).toContain("Treatment Suite A");
    expect(html).toContain("Relaxation Lounge");

    // Assert render parity for Testimonial (Widget 6)
    expect(html).toContain("Dr. Vance customized my laser plan");
    expect(html).toContain("Sophia R., Brooklyn NY");

    // Assert render parity for Posts (Widget 7)
    expect(html).toContain("Clinical Insights &amp; Patient Guides");
    expect(html).toContain("The Clinical Guide to Winter Skincare Barriers");

    // Assert render parity for FAQ & Accordion (Widgets 8 & 9)
    expect(html).toContain("Frequently Asked Questions");
    expect(html).toContain("How long is downtime after laser treatments?");
    expect(html).toContain("Preparation Guidelines");

    // Assert render parity for Booking Widget (Widget 10)
    expect(html).toContain("Select Treatment &amp; Time");

    // Assert render parity for CTA (Widget 11)
    expect(html).toContain("Begin Your Skin Health Journey Today");
    expect(html).toContain("Reserve Priority Appointment");
  });

  it("neutralizes malicious XSS payloads embedded in landing page props during render", () => {
    const attackTree: BuilderTree = {
      ...fullLandingTree,
      root: [
        {
          id: "sec-xss",
          template: "blank",
          columns: [
            {
              id: "col-xss",
              width: 24,
              depth: 1,
              blocks: [
                {
                  id: "blk-xss",
                  type: "hero",
                  props: {
                    title: "<script>alert('XSS')</script>",
                    ctaLabel: "Click Here",
                    ctaHref: "javascript:alert(document.cookie)",
                  },
                },
              ],
            },
          ],
        },
      ],
    };

    const rendered = renderToString(
      React.createElement(PublicRendererV2, {
        tree: attackTree,
        tenant: tenantFixture,
        device: "desktop",
      }),
    );

    // Script tags must be safely encoded as text
    expect(rendered).not.toContain("<script>alert('XSS')</script>");
    expect(rendered).toContain("&lt;script&gt;alert(&#x27;XSS&#x27;)&lt;/script&gt;");

    // Dangerous javascript: href must be sanitized to #
    expect(rendered).not.toContain('href="javascript:alert(document.cookie)"');
    expect(rendered).toContain('href="#"');
  });
});
