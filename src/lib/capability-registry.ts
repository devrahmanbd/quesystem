/**
 * Phase 1 RBAC authority boundary.
 *
 * This registry is deliberately a capability vocabulary and route-discovery
 * policy, not an authorization replacement. Server functions, Postgres RLS,
 * and provider-side credentials remain authoritative for every read or
 * mutation. A client-side positive result may show a navigation option; it
 * can never grant data or permit a server mutation.
 */

export const CAPABILITY_REGISTRY_VERSION = "2026-08-27.phase-9-governed-dr-health" as const;

/** Roles currently persisted by workspace-access.functions.ts. */
export const CURRENT_PERSISTED_WORKSPACE_ROLES = ["super_admin", "owner", "staff"] as const;
export type CurrentPersistedWorkspaceRole = (typeof CURRENT_PERSISTED_WORKSPACE_ROLES)[number];

/**
 * Planned vocabulary only. These values must not be written to user_roles or
 * inferred from an owner/staff session until a separately reviewed migration,
 * RLS rollout, and server-function enforcement work have landed.
 */
export const TARGET_WORKSPACE_ROLES = [
  "workspace_admin",
  "booking_manager",
  "content_editor",
  "support_agent",
] as const;
export type TargetWorkspaceRole = (typeof TARGET_WORKSPACE_ROLES)[number];

export const CAPABILITIES = [
  "admin.manage",
  "analytics.view",
  "billing.manage",
  "bookings.view",
  "branding.manage",
  "builder.manage",
  "calendar.view",
  "cms.manage",
  "communications.manage",
  "coupons.manage",
  "domains.manage",
  "developer_keys.manage",
  "embeds.manage",
  "forms.manage",
  "gallery.manage",
  "inbox.view",
  "integrations.manage",
  "leads.view",
  "locations.manage",
  "meetings.manage",
  "newsletter.manage",
  "onboarding.view",
  "pages.edit",
  "pages.manage",
  "pages.publish",
  "payments.manage",
  "reviews.manage",
  "reliability.view",
  "security.view",
  "services.manage",
  "staff.manage",
  "support.view",
  "tickets.manage",
  "wallet.view",
  "workspace.manage",
] as const;

export type Capability = (typeof CAPABILITIES)[number];
export type CapabilityRequirement = Capability | readonly Capability[];
export type CapabilityRequirementMode = "any" | "all";
export type CapabilityLifecycle = "route-registered" | "source-visible-unreleased";
export type CapabilityDiscovery = "available" | "gated";
export type CapabilityAuthority = "route-discovery-only" | "blocked";

export type CapabilityGovernance = {
  /** This reports route/release state, not proof of every server mutation. */
  lifecycle: CapabilityLifecycle;
  discovery: CapabilityDiscovery;
  /** Phase 1 never claims broad server-mutation enforcement. */
  authority: CapabilityAuthority;
};

const sourceVisibleUnreleased = new Set<Capability>([
  "builder.manage",
  "communications.manage",
  "cms.manage",
  "developer_keys.manage",
  "domains.manage",
  "embeds.manage",
  "forms.manage",
  "newsletter.manage",
  "pages.manage",
  "reliability.view",
]);

/**
 * A route can be implemented in source while still being unavailable to
 * customers. The registry makes that distinction machine-readable. Each
 * releaseable mutation still requires company-scope authorization, RLS,
 * auditability, idempotency where relevant, and independent evidence.
 */
export const CAPABILITY_GOVERNANCE: Readonly<Record<Capability, CapabilityGovernance>> =
  Object.fromEntries(
    CAPABILITIES.map((capability) => {
      const gated = sourceVisibleUnreleased.has(capability);
      return [
        capability,
        {
          lifecycle: gated ? "source-visible-unreleased" : "route-registered",
          discovery: gated ? "gated" : "available",
          authority: gated ? "blocked" : "route-discovery-only",
        },
      ];
    }),
  ) as Record<Capability, CapabilityGovernance>;

export type AuthenticatedRoutePolicy =
  | {
      prefix: string;
      kind: "entry";
      description: string;
      match: "exact";
    }
  | {
      prefix: string;
      kind: "capability";
      description: string;
      requirement: CapabilityRequirement;
      mode: CapabilityRequirementMode;
    };

/**
 * The complete known authenticated route surface. A new protected path must
 * be classified here before the guard will allow it through. Entry routes are
 * deliberately limited to authenticated landing, recovery, onboarding, and
 * account self-service; they may not be used as a fallback for new dashboard
 * functionality.
 */
export const AUTHENTICATED_ROUTE_POLICIES: readonly AuthenticatedRoutePolicy[] = [
  {
    prefix: "/dashboard",
    kind: "entry",
    description: "Workspace entry and recovery state",
    match: "exact",
  },
  {
    prefix: "/dashboard/onboarding",
    kind: "entry",
    description: "Workspace onboarding",
    match: "exact",
  },
  {
    prefix: "/dashboard/analytics",
    kind: "capability",
    description: "Analytics",
    requirement: "analytics.view",
    mode: "any",
  },
  {
    prefix: "/dashboard/billing",
    kind: "capability",
    description: "Billing",
    requirement: "billing.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/bookings",
    kind: "capability",
    description: "Bookings",
    requirement: "bookings.view",
    mode: "any",
  },
  {
    prefix: "/dashboard/branding",
    kind: "capability",
    description: "Branding",
    requirement: "branding.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/builder",
    kind: "capability",
    description: "Page builder",
    requirement: "builder.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/calendar",
    kind: "capability",
    description: "Calendar",
    requirement: "calendar.view",
    mode: "any",
  },
  {
    prefix: "/dashboard/cms",
    kind: "capability",
    description: "Posts",
    requirement: "cms.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/content",
    kind: "capability",
    description: "Content workspace",
    requirement: [
      "cms.manage",
      "pages.edit",
      "pages.publish",
      "newsletter.manage",
      "forms.manage",
      "embeds.manage",
    ],
    mode: "any",
  },
  {
    prefix: "/dashboard/communications",
    kind: "capability",
    description: "Governed communication state",
    requirement: "communications.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/coupons",
    kind: "capability",
    description: "Coupons",
    requirement: "coupons.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/domain",
    kind: "capability",
    description: "Domain configuration",
    requirement: "domains.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/domains",
    kind: "capability",
    description: "Domains",
    requirement: "domains.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/developers",
    kind: "capability",
    description: "Governed developer credentials",
    requirement: "developer_keys.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/embed",
    kind: "capability",
    description: "Booking embeds",
    requirement: "embeds.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/forms",
    kind: "capability",
    description: "Forms",
    requirement: "forms.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/gallery",
    kind: "capability",
    description: "Gallery",
    requirement: "gallery.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/inbox",
    kind: "capability",
    description: "Inbox",
    requirement: "inbox.view",
    mode: "any",
  },
  {
    prefix: "/dashboard/integrations",
    kind: "capability",
    description: "Integrations",
    requirement: "integrations.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/leads",
    kind: "capability",
    description: "Leads",
    requirement: "leads.view",
    mode: "any",
  },
  {
    prefix: "/dashboard/locations",
    kind: "capability",
    description: "Locations",
    requirement: "locations.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/meetings",
    kind: "capability",
    description: "Meetings",
    requirement: "meetings.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/newsletter",
    kind: "capability",
    description: "Newsletter",
    requirement: "newsletter.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/notifications",
    kind: "capability",
    description: "Retired notification settings",
    requirement: "communications.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/pages",
    kind: "capability",
    description: "Pages",
    requirement: ["pages.edit", "pages.publish"],
    mode: "any",
  },
  {
    prefix: "/dashboard/payments",
    kind: "capability",
    description: "Payments",
    requirement: "payments.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/profile",
    kind: "capability",
    description: "Workspace profile",
    requirement: "workspace.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/recovery",
    kind: "capability",
    description: "Recovery overview",
    requirement: "bookings.view",
    mode: "any",
  },
  {
    prefix: "/dashboard/reliability",
    kind: "capability",
    description: "Governed disaster-recovery health evidence",
    requirement: "reliability.view",
    mode: "any",
  },
  {
    prefix: "/dashboard/reviews",
    kind: "capability",
    description: "Reviews",
    requirement: "reviews.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/security",
    kind: "capability",
    description: "Workspace security",
    requirement: "security.view",
    mode: "any",
  },
  {
    prefix: "/dashboard/services",
    kind: "capability",
    description: "Services",
    requirement: "services.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/staff-overrides",
    kind: "capability",
    description: "Staff overrides",
    requirement: "staff.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/staff",
    kind: "capability",
    description: "Staff",
    requirement: "staff.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/support",
    kind: "capability",
    description: "Support",
    requirement: "support.view",
    mode: "any",
  },
  {
    prefix: "/dashboard/tickets",
    kind: "capability",
    description: "Tickets",
    requirement: "tickets.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/wallet",
    kind: "capability",
    description: "Wallet",
    requirement: "wallet.view",
    mode: "any",
  },
  {
    prefix: "/root",
    kind: "capability",
    description: "Platform administration",
    requirement: "admin.manage",
    mode: "any",
  },
  {
    prefix: "/admin",
    kind: "capability",
    description: "Legacy platform administration",
    requirement: "admin.manage",
    mode: "any",
  },
  { prefix: "/account/bookings", kind: "entry", description: "Personal bookings", match: "exact" },
  {
    prefix: "/account/developers",
    kind: "capability",
    description: "Retired developer-key settings",
    requirement: "developer_keys.manage",
    mode: "any",
  },
  { prefix: "/account/reviews", kind: "entry", description: "Personal reviews", match: "exact" },
  { prefix: "/account/security", kind: "entry", description: "Personal security", match: "exact" },
  { prefix: "/staff", kind: "entry", description: "Staff self-service", match: "exact" },
] as const;

const capabilitySet = new Set<string>(CAPABILITIES);

export function isCapability(value: string): value is Capability {
  return capabilitySet.has(value);
}

export function routePolicyForPath(pathname: string): AuthenticatedRoutePolicy | null {
  const sorted = [...AUTHENTICATED_ROUTE_POLICIES].sort(
    (a, b) => b.prefix.length - a.prefix.length,
  );
  return (
    sorted.find(
      (policy) =>
        pathname === policy.prefix ||
        (policy.kind === "capability" && pathname.startsWith(`${policy.prefix}/`)),
    ) ?? null
  );
}

export function capabilityRequirementForPath(pathname: string): CapabilityRequirement | null {
  const policy = routePolicyForPath(pathname);
  return policy?.kind === "capability" ? policy.requirement : null;
}

export function hasCapabilityRequirement(
  granted: readonly string[],
  requirement: CapabilityRequirement,
  mode: CapabilityRequirementMode = "any",
): boolean {
  const requirements: readonly Capability[] =
    typeof requirement === "string" ? [requirement] : requirement;
  return mode === "all"
    ? requirements.every((capability) => granted.includes(capability))
    : requirements.some((capability) => granted.includes(capability));
}

export function isCapabilityRequirementDiscoverable(
  requirement: CapabilityRequirement,
  mode: CapabilityRequirementMode = "any",
): boolean {
  const requirements: readonly Capability[] =
    typeof requirement === "string" ? [requirement] : requirement;
  const availability = requirements.map(
    (capability) => CAPABILITY_GOVERNANCE[capability].discovery === "available",
  );
  return mode === "all" ? availability.every(Boolean) : availability.some(Boolean);
}

export function canDiscoverCapabilityRequirement(
  granted: readonly string[],
  requirement: CapabilityRequirement,
  mode: CapabilityRequirementMode = "any",
  isSuperAdmin = false,
): boolean {
  if (!isCapabilityRequirementDiscoverable(requirement, mode)) return false;
  if (isSuperAdmin) return true;
  return hasCapabilityRequirement(granted, requirement, mode);
}

export function isKnownDashboardRoute(pathname: string): boolean {
  return pathname.startsWith("/dashboard") && routePolicyForPath(pathname) !== null;
}

export function isRegistryProtectedNamespace(pathname: string): boolean {
  return ["/dashboard", "/admin", "/root", "/account", "/staff"].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
