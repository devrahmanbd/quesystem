import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { PublicRendererV2 } from "@/cms/renderer-v2";
import { blockRegistry } from "@/cms/blocks/registry";

describe("Step 108: Governed Form Widget", () => {
  it("renders accessible form with ARIA attributes and labels tied to inputs", () => {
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
                  id: "blk-form",
                  type: "form" as const,
                  props: {
                    title: "Book a Consultation",
                    eyebrow: "Inquiries",
                    description: "Our team typically responds within 2 business hours.",
                    submitLabel: "Request Time",
                    fields: [
                      { name: "fullName", label: "Full Name", type: "text", required: true },
                      { name: "email", label: "Email Address", type: "email", required: true },
                      { name: "phone", label: "Phone Number", type: "tel", required: false },
                      {
                        name: "notes",
                        label: "Treatment Notes",
                        type: "textarea",
                        required: false,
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
    expect(html).toContain('data-testid="widget-form"');
    expect(html).toContain('role="form"');
    expect(html).toContain('aria-label="Book a Consultation"');
    expect(html).toContain("Book a Consultation");
    expect(html).toContain("Inquiries");
    expect(html).toContain("Our team typically responds within 2 business hours.");

    // Input attributes and label associations
    expect(html).toContain('for="field-fullName-0"');
    expect(html).toContain('id="field-fullName-0"');
    expect(html).toContain('name="fullName"');
    expect(html).toContain('aria-required="true"');

    expect(html).toContain('for="field-email-1"');
    expect(html).toContain('id="field-email-1"');
    expect(html).toContain('name="email"');

    expect(html).toContain('for="field-phone-2"');
    expect(html).toContain('id="field-phone-2"');
    expect(html).toContain('name="phone"');

    expect(html).toContain('for="field-notes-3"');
    expect(html).toContain('id="field-notes-3"');
    expect(html).toContain('name="notes"');
    expect(html).toContain("<textarea");

    expect(html).toContain("Request Time");
  });

  it("includes hidden anti-spam honeypot field (_hp_que)", () => {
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
                  id: "blk-form",
                  type: "form" as const,
                  props: {
                    title: "Quick Contact",
                    fields: [{ name: "name", label: "Name", type: "text", required: true }],
                  },
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToString(React.createElement(PublicRendererV2, { tree }));
    expect(html).toContain('name="_hp_que"');
    expect(html).toContain('style="display:none"');
    expect(html).toContain('aria-hidden="true"');
  });

  it("renders consent gate checkbox when consentRequired is true", () => {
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
                  id: "blk-form-consent",
                  type: "form" as const,
                  props: {
                    title: "Medical Intake Consent",
                    consentRequired: true,
                    consentLabel:
                      "I consent to receiving electronic appointment reminders via SMS.",
                    fields: [{ name: "phone", label: "Phone", type: "tel", required: true }],
                  },
                },
              ],
            },
          ],
        },
      ],
    };

    const html = renderToString(React.createElement(PublicRendererV2, { tree }));
    expect(html).toContain('id="form-consent"');
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("I consent to receiving electronic appointment reminders via SMS.");
    expect(html).toContain('for="form-consent"');
  });

  it("validates form props referencing existing /dashboard/forms formId and slug", () => {
    const valid = blockRegistry.form.schema.safeParse({
      title: "Governed Lead Form",
      formId: "11111111-2222-3333-4444-555555555555",
      formSlug: "vip-intake",
      submitLabel: "Register",
      consentRequired: true,
      fields: [{ name: "email", label: "Email", type: "email", required: true }],
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.formId).toBe("11111111-2222-3333-4444-555555555555");
      expect(valid.data.formSlug).toBe("vip-intake");
      expect(valid.data.consentRequired).toBe(true);
    }
  });

  it("rejects invalid form field names and malformed formId", () => {
    const invalidName = blockRegistry.form.schema.safeParse({
      fields: [{ name: "123-invalid name!", label: "Name", type: "text" }],
    });
    expect(invalidName.success).toBe(false);

    const invalidUuid = blockRegistry.form.schema.safeParse({
      formId: "not-a-uuid",
      fields: [{ name: "email", label: "Email", type: "email" }],
    });
    expect(invalidUuid.success).toBe(false);
  });
});
