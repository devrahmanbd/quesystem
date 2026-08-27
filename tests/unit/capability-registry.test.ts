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
} from "@/lib/capability-registry";
import { ROUTE_PERMISSIONS, permissionForPath } from "@/lib/route-permissions";

describe("Capability registry", () => {
  it("is versioned, closed, and has unique route prefixes", () => {
    expect(CAPABILITY_REGISTRY_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}\.phase-9-governed-dr-health$/);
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
  });

  it("maps governed content, split page authority, embed, domain, and administrator routes explicitly", () => {
    expect(capabilityRequirementForPath("/dashboard/cms")).toBe("cms.manage");
    expect(capabilityRequirementForPath("/dashboard/pages")).toEqual(["pages.edit", "pages.publish"]);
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
    expect(CURRENT_PERSISTED_WORKSPACE_ROLES).toEqual(["super_admin", "owner", "staff"]);
    expect(TARGET_WORKSPACE_ROLES).toContain("workspace_admin");
    expect(CURRENT_PERSISTED_WORKSPACE_ROLES).not.toContain("workspace_admin");
  });

  it("keeps source-visible CMS and embed capabilities gated for every user type", () => {
    expect(CAPABILITY_GOVERNANCE["cms.manage"].lifecycle).toBe("source-visible-unreleased");
    expect(CAPABILITY_GOVERNANCE["embeds.manage"].authority).toBe("blocked");
    expect(CAPABILITY_GOVERNANCE["developer_keys.manage"].lifecycle).toBe("source-visible-unreleased");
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
