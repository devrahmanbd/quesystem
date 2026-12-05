import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("Builder Inspector Accessibility & Labeling (Step 123)", () => {
  const inspectorSrc = readFileSync(
    resolve(__dirname, "../../src/components/builder/inspector.tsx"),
    "utf-8",
  );

  it("ensures PropField renders label with htmlFor attribute", () => {
    expect(inspectorSrc).toContain("<label htmlFor={htmlFor}");
    expect(inspectorSrc).toContain("htmlFor?: string;");
  });

  it("ensures General tab inputs have explicit id and htmlFor associations", () => {
    expect(inspectorSrc).toContain("htmlFor={`prop-eyebrow-${block.id}`}");
    expect(inspectorSrc).toContain("id={`prop-eyebrow-${block.id}`}");

    expect(inspectorSrc).toContain("htmlFor={`prop-title-${block.id}`}");
    expect(inspectorSrc).toContain("id={`prop-title-${block.id}`}");

    expect(inspectorSrc).toContain("htmlFor={`prop-subtitle-${block.id}`}");
    expect(inspectorSrc).toContain("id={`prop-subtitle-${block.id}`}");

    expect(inspectorSrc).toContain("htmlFor={`prop-cta-label-${block.id}`}");
    expect(inspectorSrc).toContain("id={`prop-cta-label-${block.id}`}");

    expect(inspectorSrc).toContain("htmlFor={`prop-cta-href-${block.id}`}");
    expect(inspectorSrc).toContain("id={`prop-cta-href-${block.id}`}");

    expect(inspectorSrc).toContain("htmlFor={`prop-image-alt-${block.id}`}");
    expect(inspectorSrc).toContain("id={`prop-image-alt-${block.id}`}");
  });

  it("ensures validation errors are programmatically tied via aria-invalid and aria-describedby", () => {
    // CTA link error
    expect(inspectorSrc).toContain(
      'aria-invalid={linkValidation && !linkValidation.ok ? "true" : undefined}',
    );
    expect(inspectorSrc).toContain(
      "aria-describedby={\n                linkValidation && !linkValidation.ok ? `cta-link-error-${block.id}` : undefined\n              }",
    );
    expect(inspectorSrc).toContain('id={`cta-link-error-${block.id}`}\n              role="alert"');

    // Image alt empty warning
    expect(inspectorSrc).toContain(
      "aria-describedby={\n                props.imageUrl && !props.imageAlt ? `image-alt-warning-${block.id}` : undefined\n              }",
    );
    expect(inspectorSrc).toContain(
      'id={`image-alt-warning-${block.id}`}\n              role="status"',
    );
  });

  it("ensures Advanced tab anchor and custom class inputs have accessible labels and alert roles", () => {
    expect(inspectorSrc).toContain("htmlFor={`adv-anchor-${block.id}`}");
    expect(inspectorSrc).toContain("id={`adv-anchor-${block.id}`}");
    expect(inspectorSrc).toContain('aria-invalid={!anchorValidation.ok ? "true" : undefined}');
    expect(inspectorSrc).toContain('id={`anchor-error-${block.id}`} role="alert"');

    expect(inspectorSrc).toContain("htmlFor={`adv-class-${block.id}`}");
    expect(inspectorSrc).toContain("id={`adv-class-${block.id}`}");
  });

  it("ensures DimensionWithUnitInput binds htmlFor to generated input ID and labels unit dropdown", () => {
    expect(inspectorSrc).toContain("const inputId = `dim-${styleKey}`;");
    expect(inspectorSrc).toContain("<label htmlFor={inputId}");
    expect(inspectorSrc).toContain("id={inputId}");
    expect(inspectorSrc).toContain("aria-label={`${label} unit`}");
  });
});
