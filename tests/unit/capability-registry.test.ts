import { describe, expect, it } from "vitest";
import {
  AUTHENTICATED_ROUTE_POLICIES,
  CAPABILITIES,
  CAPABILITY_GOVERNANCE,
  CAPABILITY_REGISTRY_VERSION,
  CURRENT_PERSISTED_WORKSPACE_ROLES,
  TARGET_WORKSPACE_ROLES,
  canDiscoverCapabilityRequirement,
  capabilityRequirementForPath,
  hasCapabilityRequirement,
  isCapability,
  isKnownDashboardRoute,
  routePolicyForPath,
  CONTENT_CAPABILITY_DESIGN,
} from "@/lib/capability-registry";
import { ROUTE_PERMISSIONS, permissionForPath } from "@/lib/route-permissions";

describe("Capability registry", () => {
  it("is versioned, closed, and has unique route prefixes", () => {
    expect(CAPABILITY_REGISTRY_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.phase-a-content-families$/);
    expect(new Set(CAPABILITIES).size).toBe(CAPABILITIES.length);
    expect(new Set(AUTHENTICATED_ROUTE_POLICIES.map((policy) => policy.prefix)).size).toBe(
      AUTHENTICATED_ROUTE_POLICIES.length,
    );

    for (const policy of AUTHENTICATED_ROUTE_POLICIES) {
      if (policy.kind !== "capability") continue;
      for (const capability of Array.isArray(policy.requirement)
        ? policy.requirement
        : [policy.requirement]) {
        expect(isCapability(capability)).toBe(true);
      }
    }
  });

  it("uses the most specific route policy and keeps onboarding as an entry-only surface", () => {
    expect(capabilityRequirementForPath("/dashboard/integrations/status")).toBe(
      "integrations.manage",
    );
    expect(routePolicyForPath("/dashboard/onboarding")?.kind).toBe("entry");
    expect(routePolicyForPath("/dashboard")?.kind).toBe("entry");
    // Authenticator enrollment/step-up is personal account self-service:
    // an AAL1 super admin must reach it to reach AAL2, so it cannot sit
    // behind a Data-API-backed capability envelope.
    expect(routePolicyForPath("/dashboard/security")?.kind).toBe("entry");
    expect(capabilityRequirementForPath("/dashboard/security")).toBeNull();
  });

  it("maps governed content, split page authority, embed, domain, and administrator routes explicitly", () => {
    expect(capabilityRequirementForPath("/dashboard/cms")).toBe("cms.manage");
    expect(capabilityRequirementForPath("/dashboard/pages")).toEqual([
      "pages.edit",
      "pages.publish",
    ]);
    expect(capabilityRequirementForPath("/dashboard/content")).toContain("pages.edit");
    expect(capabilityRequirementForPath("/dashboard/content")).toContain("pages.publish");
    expect(capabilityRequirementForPath("/dashboard/content")).not.toContain("pages.manage");
    expect(capabilityRequirementForPath("/dashboard/forms")).toBe("forms.manage");
    expect(capabilityRequirementForPath("/dashboard/newsletter")).toBe("newsletter.manage");
    expect(capabilityRequirementForPath("/dashboard/embed")).toBe("embeds.manage");
    expect(capabilityRequirementForPath("/dashboard/communications")).toBe("communications.manage");
    expect(capabilityRequirementForPath("/dashboard/developers")).toBe("developer_keys.manage");
    expect(capabilityRequirementForPath("/dashboard/reliability")).toBe("reliability.view");
    expect(capabilityRequirementForPath("/dashboard/domains")).toBe("domains.manage");
    expect(capabilityRequirementForPath("/admin/security")).toBe("admin.manage");
    expect(permissionForPath("/dashboard/bookings")).toBe("bookings.view");
    expect(ROUTE_PERMISSIONS).toContainEqual({
      prefix: "/dashboard/recovery",
      permission: "bookings.view",
    });
  });

  it("denies unregistered dashboard paths instead of treating them as capability-free", () => {
    expect(isKnownDashboardRoute("/dashboard/bookings")).toBe(true);
    expect(isKnownDashboardRoute("/dashboard/future-unregistered-surface")).toBe(false);
    expect(routePolicyForPath("/dashboard/future-unregistered-surface")).toBeNull();
  });

  it("keeps future roles separate from currently persisted role values", () => {
    expect(CURRENT_PERSISTED_WORKSPACE_ROLES).toEqual(["super_admin", "owner", "manager", "staff"]);
    expect(TARGET_WORKSPACE_ROLES).toContain("workspace_admin");
    expect(CURRENT_PERSISTED_WORKSPACE_ROLES).not.toContain("workspace_admin");
  });

  it("keeps source-visible CMS and embed capabilities gated for every user type", () => {
    expect(CAPABILITY_GOVERNANCE["cms.manage"].lifecycle).toBe("source-visible-unreleased");
    expect(CAPABILITY_GOVERNANCE["embeds.manage"].authority).toBe("blocked");
    expect(CAPABILITY_GOVERNANCE["developer_keys.manage"].lifecycle).toBe(
      "source-visible-unreleased",
    );
    expect(canDiscoverCapabilityRequirement(["cms.manage"], "cms.manage")).toBe(false);
    expect(canDiscoverCapabilityRequirement([], "cms.manage", "any", true)).toBe(false);
    expect(canDiscoverCapabilityRequirement([], "bookings.view", "any", true)).toBe(true);
  });

  it("evaluates any and all capability requirements without inferring role grants", () => {
    expect(hasCapabilityRequirement(["pages.manage"], ["pages.manage", "cms.manage"], "any")).toBe(
      true,
    );
    expect(hasCapabilityRequirement(["pages.manage"], ["pages.manage", "cms.manage"], "all")).toBe(
      false,
    );
    expect(hasCapabilityRequirement([], "bookings.view")).toBe(false);
  });
});

describe("Content capability design list (TODO.md step 7)", () => {
  const NEW_FAMILIES = [
    "pages.create",
    "pages.delete",
    "pages.read",
    "posts.create",
    "posts.delete",
    "posts.edit",
    "posts.publish",
    "posts.read",
    "media.read",
    "media.upload",
    "media.edit",
    "media.delete",
    "taxonomy.manage",
    "menus.manage",
    "themes.manage",
    "seo.manage",
  ] as const;

  it("declares every new content capability as design-only and gated", () => {
    for (const cap of NEW_FAMILIES) {
      expect(isCapability(cap)).toBe(true);
      expect(CAPABILITY_GOVERNANCE[cap]).toEqual({
        lifecycle: "source-visible-unreleased",
        discovery: "gated",
        authority: "blocked",
      });
    }
  });

  it("documents allow, deny, audit, and enforcement origin for every design record", () => {
    const families = new Set(CONTENT_CAPABILITY_DESIGN.map((d) => d.family));
    expect([...families].sort()).toEqual([
      "media",
      "menus",
      "pages",
      "posts",
      "seo",
      "taxonomy",
      "themes",
    ]);
    expect(CONTENT_CAPABILITY_DESIGN.length).toBe(19);
    for (const d of CONTENT_CAPABILITY_DESIGN) {
      expect(isCapability(d.capability)).toBe(true);
      expect(d.summary.length).toBeGreaterThan(10);
      expect(d.allow.length).toBeGreaterThan(10);
      expect(d.deny.length).toBeGreaterThan(10);
      expect(d.audit.length).toBeGreaterThan(10);
      expect(d.enforcedFrom).toMatch(/TODO\.md steps? \d+/);
    }
    // every new capability has exactly one design record
    for (const cap of NEW_FAMILIES) {
      expect(CONTENT_CAPABILITY_DESIGN.filter((d) => d.capability === cap)).toHaveLength(1);
    }
    // publish authority stays owner/admin-only in the design
    const publish = CONTENT_CAPABILITY_DESIGN.find((d) => d.capability === "pages.publish")!;
    expect(publish.allow).toMatch(/Owner\/admin/);
    const postPublish = CONTENT_CAPABILITY_DESIGN.find((d) => d.capability === "posts.publish")!;
    expect(postPublish.allow).toMatch(/Owner\/admin/);
    // per-object SEO stays with editors; global SEO stays gated (step 18 decision)
    const seo = CONTENT_CAPABILITY_DESIGN.find((d) => d.capability === "seo.manage")!;
    expect(seo.allow).toMatch(/marketing_manager/);
    expect(seo.deny).toMatch(/Editors changing templates/);
  });
});
