import React from "react";
import { describe, it, expect } from "vitest";
import { renderToString } from "react-dom/server";
import { PublicRendererV2 } from "@/cms/renderer-v2";
import type { TenantData } from "@/cms/renderer";
import {
  BUILDER_TREE_SCHEMA_VERSION,
  BLOCK_KINDS,
  type BuilderTree,
  type StyledBlock,
} from "@/cms/blocks/builder-contract";
import type { DeviceMode } from "@/cms/builder/responsive-engine";

const mockTenant: TenantData = {
  company: {
    id: "11111111-1111-4111-8111-111111111111",
    slug: "aurora-wellness",
    name: "Aurora Wellness",
    accent_color: "#d2ff3f",
  },
  services: [
    {
      id: "srv-1",
      name: "Signature Facial",
      description: "Rejuvenating 60-minute botanical facial with lymphatic drainage.",
      duration_minutes: 60,
      price_cents: 14500,
    },
    {
      id: "srv-2",
      name: "Deep Tissue Therapy",
      description: "Targeted tension relief for chronic muscle soreness.",
      duration_minutes: 90,
      price_cents: 18500,
    },
  ],
  staff: [
    {
      id: "stf-1",
      display_name: "Dr. Elena Rostova",
      title: "Lead Aesthetician",
      bio: "Board-certified aesthetic medicine specialist with 12+ years experience.",
      avatar_url: "https://images.unsplash.com/photo-1594824813629-4927b2e88a08?w=200",
    },
  ],
  gallery: [
    {
      id: "gal-1",
      title: "Main Treatment Suite",
      caption: "Serene private room with climate control and soft ambient lighting.",
      image_url: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=600",
    },
  ],
};

function createWidgetBlock(kind: (typeof BLOCK_KINDS)[number]): StyledBlock {
  const baseBlock: StyledBlock = {
    id: `blk-${kind}`,
    type: kind,
    props: {},
    style: {
      bg: "bg-elevated",
      padding: "md",
      radius: "lg",
    },
    responsive: {
      tablet: {
        padding: "sm",
      },
      mobile: {
        padding: "xs",
      },
    },
  };

  switch (kind) {
    case "hero":
      baseBlock.props = {
        title: "Experience Radiance",
        eyebrow: "Holistic Skin Health",
        subtitle: "Personalized treatments blending clinical precision with restorative luxury.",
        headingLevel: "h1",
        ctaLabel: "Schedule Session",
        ctaHref: "/book",
        imageUrl: "https://images.unsplash.com/photo-1540555700478-4be289fbecef?w=800",
        imageAlt: "Clinic interior",
        align: "center",
      };
      break;

    case "richText":
      baseBlock.props = {
        body: "Welcome to our clinic.\n\nWe provide tailored medical-aesthetic treatments focused on skin integrity and longevity.\n\nBook your initial consultation online.",
      };
      break;

    case "featureGrid":
      baseBlock.props = {
        title: "The QUE Standard",
        eyebrow: "Clinical Principles",
        features: [
          {
            title: "Zero Wait Time",
            description: "Scheduled appointments begin promptly upon arrival with smart check-in.",
          },
          {
            title: "Medical Oversight",
            description: "Every treatment protocol is verified by licensed practitioners.",
          },
          {
            title: "Quiet Luxury",
            description: "Acoustically isolated suites ensuring total privacy and calm.",
          },
        ],
      };
      break;

    case "servicesList":
      baseBlock.props = {
        title: "Selected Treatments",
        eyebrow: "Treatment Menu",
      };
      break;

    case "staffList":
      baseBlock.props = {
        title: "Practitioners",
        eyebrow: "Care Team",
      };
      break;

    case "gallery":
      baseBlock.props = {
        title: "Our Space",
        eyebrow: "Visual Tour",
      };
      break;

    case "faq":
      baseBlock.props = {
        title: "Frequently Asked Questions",
        eyebrow: "Information",
        items: [
          {
            q: "What is the cancellation policy?",
            a: "Appointments may be rescheduled or cancelled up to 24 hours in advance with zero penalty.",
          },
          {
            q: "How should I prepare for my appointment?",
            a: "Arrive 5 minutes early. Complimentary refreshments and consultation intake will be ready.",
          },
        ],
      };
      break;

    case "cta":
      baseBlock.props = {
        title: "Begin Your Treatment Plan",
        body: "Reserve your consultation with our clinical specialists today.",
        ctaLabel: "Book Appointment",
        ctaHref: "/u/aurora-wellness/book",
      };
      break;

    case "bookingWidget":
      baseBlock.props = {
        title: "Instant Booking",
        body: "Choose your service and therapist with real-time schedule availability.",
      };
      break;

    case "form":
      baseBlock.props = {
        title: "Contact Concierge",
        description: "Inquiries regarding bespoke treatment programs and private events.",
        submitLabel: "Send Message",
        fields: [
          { name: "name", label: "Your Full Name", type: "text", required: true },
          { name: "email", label: "Email Address", type: "email", required: true },
          { name: "message", label: "Treatment Inquiries", type: "textarea", required: true },
        ],
      };
      break;

    case "shortcode":
      baseBlock.props = {
        code: '[booking service="facial" staff="elena"]',
      };
      break;
  }

  return baseBlock;
}

function makeTreeForBlock(block: StyledBlock): BuilderTree {
  return {
    schema_version: BUILDER_TREE_SCHEMA_VERSION,
    root: [
      {
        id: "sec-golden",
        template: "landing",
        columns: [
          {
            id: "col-golden",
            width: 24,
            depth: 1,
            blocks: [block],
          },
        ],
      },
    ],
  };
}

describe("Step 100: Renderer Golden Tests (11 widgets × 3 device breakpoints)", () => {
  const DEVICES: DeviceMode[] = ["desktop", "tablet", "mobile"];

  // Run snapshot test for every combination (33 golden tests)
  for (const kind of BLOCK_KINDS) {
    describe(`Widget: ${kind}`, () => {
      for (const device of DEVICES) {
        it(`renders golden snapshot on ${device}`, () => {
          const block = createWidgetBlock(kind);
          const tree = makeTreeForBlock(block);

          const html = renderToString(
            React.createElement(PublicRendererV2, {
              tree,
              tenant: mockTenant,
              device,
            }),
          );

          // Golden snapshot assertion
          expect(html).toMatchSnapshot();

          // Semantic structure checks
          expect(html).toContain(`data-widget-type="${kind}"`);
          expect(html).toContain("q-builder-canvas");
          expect(html).toContain("q-section");
          expect(html).toContain("q-column");
        });
      }
    });
  }

  describe("Deterministic SSR & Zero Hydration Drift", () => {
    it("produces byte-for-byte identical HTML across repeated SSR executions", () => {
      const block = createWidgetBlock("hero");
      const tree = makeTreeForBlock(block);

      const run1 = renderToString(
        React.createElement(PublicRendererV2, {
          tree,
          tenant: mockTenant,
          device: "desktop",
        }),
      );

      const run2 = renderToString(
        React.createElement(PublicRendererV2, {
          tree,
          tenant: mockTenant,
          device: "desktop",
        }),
      );

      expect(run1).toBe(run2);
      expect(run1.length).toBeGreaterThan(200);
    });
  });
});
