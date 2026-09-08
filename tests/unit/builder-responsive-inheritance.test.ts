import { describe, it, expect } from "vitest";
import {
  resolveResponsiveStyle,
  getOverrideOrigin,
  setResponsiveOverride,
  clearResponsiveOverride,
  isElementVisibleOnDevice,
  type DeviceMode,
} from "@/cms/builder/responsive-engine";
import type { ResponsiveOverrides } from "@/cms/blocks/builder-contract";

describe("Builder Responsive Inheritance & Breakpoint Merging (Step 125)", () => {
  const baseStyle: Record<string, string> = {
    paddingTop: "2xl",
    fontSize: "4xl",
    color: "accent",
  };

  const responsive: ResponsiveOverrides = {
    tablet: {
      fontSize: "3xl",
    },
    mobile: {
      fontSize: "2xl",
      paddingTop: "md",
    },
  };

  it("resolves desktop styles directly from base style", () => {
    const desktopStyles = resolveResponsiveStyle(baseStyle, responsive, "desktop");
    expect(desktopStyles.paddingTop).toBe("2xl");
    expect(desktopStyles.fontSize).toBe("4xl");
    expect(desktopStyles.color).toBe("accent");

    expect(getOverrideOrigin("paddingTop", responsive, "desktop")).toBe("default");
    expect(getOverrideOrigin("fontSize", responsive, "desktop")).toBe("default");
  });

  it("merges tablet overrides with desktop fallback for untouched keys", () => {
    const tabletStyles = resolveResponsiveStyle(baseStyle, responsive, "tablet");
    // Overridden on tablet:
    expect(tabletStyles.fontSize).toBe("3xl");
    expect(getOverrideOrigin("fontSize", responsive, "tablet")).toBe("local");

    // Inherited from desktop:
    expect(tabletStyles.paddingTop).toBe("2xl");
    expect(getOverrideOrigin("paddingTop", responsive, "tablet")).toBe("default");
    expect(tabletStyles.color).toBe("accent");
  });

  it("merges mobile overrides with tablet then desktop fallbacks", () => {
    const mobileStyles = resolveResponsiveStyle(baseStyle, responsive, "mobile");
    // Overridden on mobile:
    expect(mobileStyles.fontSize).toBe("2xl");
    expect(mobileStyles.paddingTop).toBe("md");
    expect(getOverrideOrigin("fontSize", responsive, "mobile")).toBe("local");
    expect(getOverrideOrigin("paddingTop", responsive, "mobile")).toBe("local");

    // Inherited from desktop (neither mobile nor tablet set color):
    expect(mobileStyles.color).toBe("accent");
  });

  it("inherits from tablet on mobile when tablet has an override but mobile does not", () => {
    const customResponsive: ResponsiveOverrides = {
      tablet: {
        radius: "lg",
      },
    };

    const mobileStyles = resolveResponsiveStyle(baseStyle, customResponsive, "mobile");
    expect(mobileStyles.radius).toBe("lg");
    expect(getOverrideOrigin("radius", customResponsive, "mobile")).toBe("inherited-tablet");
  });

  it("sets and clears responsive overrides cleanly without mutating original object", () => {
    const updated = setResponsiveOverride(responsive, "mobile", "shadow", "xl");
    expect(updated.mobile?.shadow).toBe("xl");
    expect(responsive.mobile?.shadow).toBeUndefined(); // Immutable

    const cleared = clearResponsiveOverride(updated, "mobile", "shadow");
    expect(cleared.mobile?.shadow).toBeUndefined();
    expect(cleared.mobile?.fontSize).toBe("2xl");
  });

  it("respects per-device visibility configuration", () => {
    const hiddenOnMobile: ResponsiveOverrides = {
      visibility: {
        hideOnMobile: true,
      },
    };

    expect(isElementVisibleOnDevice(hiddenOnMobile, "desktop")).toBe(true);
    expect(isElementVisibleOnDevice(hiddenOnMobile, "tablet")).toBe(true);
    expect(isElementVisibleOnDevice(hiddenOnMobile, "mobile")).toBe(false);
  });
});
