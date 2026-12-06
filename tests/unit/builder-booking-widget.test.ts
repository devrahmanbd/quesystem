import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { PublicRendererV2 } from "@/cms/renderer-v2";
import { blockRegistry } from "@/cms/blocks/registry";

describe("Step 109: Booking Widget (Service Picker & Embed)", () => {
  const mockTenant = {
    company: { id: "c1", slug: "luxe-spa", name: "Luxe Spa", accent_color: null },
    services: [
      {
        id: "srv-1",
        name: "Deep Tissue Massage",
        description: "60 min focused relief",
        duration_minutes: 60,
        price_cents: 12000,
      },
      {
        id: "srv-2",
        name: "Signature Hydrafacial",
        description: "Multi-step glow",
        duration_minutes: 45,
        price_cents: 18000,
      },
    ],
    staff: [],
    gallery: [],
  };

  it("renders servicePicker mode with services dropdown and customized button label", () => {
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
                  id: "blk-booking",
                  type: "bookingWidget" as const,
                  props: {
                    title: "Reserve Your Session",
                    body: "Select a service below to view open appointment slots.",
                    mode: "servicePicker",
                    buttonLabel: "Select Date & Time",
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
    expect(html).toContain('data-testid="widget-booking"');
    expect(html).toContain("Reserve Your Session");
    expect(html).toContain("Select a service below to view open appointment slots.");
    expect(html).toContain('data-testid="booking-service-picker"');
    expect(html).toContain("Deep Tissue Massage — $120.00 (60m)");
    expect(html).toContain("Signature Hydrafacial — $180.00 (45m)");
    expect(html).toContain('data-testid="booking-cta-button"');
    expect(html).toContain("Select Date &amp; Time");
    expect(html).toContain('href="/u/luxe-spa/book?service=srv-1"');
  });

  it("renders link mode with direct booking CTA card", () => {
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
                  id: "blk-booking-link",
                  type: "bookingWidget" as const,
                  props: {
                    title: "Online Booking Portal",
                    mode: "link",
                    buttonLabel: "Open Calendar",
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
    expect(html).toContain('data-testid="widget-booking"');
    expect(html).not.toContain('data-testid="booking-service-picker"');
    expect(html).toContain('href="/u/luxe-spa/book"');
    expect(html).toContain("Open Calendar");
  });

  it("renders embed mode with sandboxed iframe respecting publicationId gate", () => {
    const pubId = "99999999-8888-7777-6666-555555555555";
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
                  id: "blk-booking-embed",
                  type: "bookingWidget" as const,
                  props: {
                    title: "Instant Booking",
                    mode: "embed",
                    publicationId: pubId,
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
    expect(html).toContain('data-testid="widget-booking-embed"');
    expect(html).toContain("<iframe");
    expect(html).toContain(`src="/u/luxe-spa/book?embed=1&amp;publication=${pubId}"`);
    expect(html).toContain('sandbox="allow-scripts allow-same-origin allow-forms allow-popups"');
    expect(html).toContain('title="Instant Booking"');
    expect(html).toContain('loading="lazy"');
  });

  it("validates booking widget props schema", () => {
    const valid = blockRegistry.bookingWidget.schema.safeParse({
      title: "Schedule Appointment",
      body: "Instant confirmation",
      mode: "embed",
      buttonLabel: "Book Now",
      publicationId: "22222222-3333-4444-5555-666666666666",
    });
    expect(valid.success).toBe(true);
  });
});
