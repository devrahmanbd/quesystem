import { describe, it, expect } from "vitest";
import {
  validatePluginManifest,
  hasPluginPermission,
  PLUGIN_MANIFEST_SPEC_VERSION,
} from "../../src/lib/plugin-manifest";

describe("Plugin Manifest & Sandboxed Registry", () => {
  const validManifest = {
    specVersion: PLUGIN_MANIFEST_SPEC_VERSION,
    id: "com.atelier.hair-swatches",
    name: "Hair Color Swatch Picker",
    version: "1.0.0",
    description: "Interactive color swatches for salon appointment bookings",
    author: {
      name: "Atelier Studio",
      url: "https://atelier.example.com",
    },
    permissions: ["bookings:read", "availability:read"],
    blocks: [
      {
        type: "hair-swatch",
        label: "Color Swatch Grid",
        category: "commerce",
        defaultProps: { columns: 4 },
      },
    ],
    webhooks: ["booking.created"],
  };

  it("validates a compliant plugin manifest", () => {
    const res = validatePluginManifest(validManifest);
    expect(res.valid).toBe(true);
    expect(res.manifest?.name).toBe("Hair Color Swatch Picker");
    expect(res.manifest?.blocks.length).toBe(1);
  });

  it("rejects non-reverse-DNS plugin IDs", () => {
    const invalid = { ...validManifest, id: "my-plugin-without-dots" };
    const res = validatePluginManifest(invalid);
    expect(res.valid).toBe(false);
    expect(res.errors?.some((e) => e.includes("reverse-DNS"))).toBe(true);
  });

  it("rejects invalid semver", () => {
    const invalid = { ...validManifest, version: "v1" };
    const res = validatePluginManifest(invalid);
    expect(res.valid).toBe(false);
    expect(res.errors?.some((e) => e.includes("SemVer"))).toBe(true);
  });

  it("rejects unauthorized permissions", () => {
    const invalid = {
      ...validManifest,
      permissions: ["admin:root_escalation"],
    };
    const res = validatePluginManifest(invalid);
    expect(res.valid).toBe(false);
  });

  it("checks granted permissions accurately", () => {
    const res = validatePluginManifest(validManifest);
    expect(res.valid).toBe(true);
    const manifest = res.manifest!;
    expect(hasPluginPermission(manifest, "bookings:read")).toBe(true);
    expect(hasPluginPermission(manifest, "content:write")).toBe(false);
  });
});
