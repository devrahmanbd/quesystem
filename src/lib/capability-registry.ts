/**
 * Phase 1 RBAC authority boundary.
 *
 * This registry is deliberately a capability vocabulary and route-discovery
 * policy, not an authorization replacement. Server functions, Postgres RLS,
 * and provider-side credentials remain authoritative for every read or
 * mutation. A client-side positive result may show a navigation option; it
 * can never grant data or permit a server mutation.
 */

export const CAPABILITY_REGISTRY_VERSION = "2026-09-04.phase-a-content-families" as const;

/** Roles currently persisted by workspace-access.functions.ts. */
export const CURRENT_PERSISTED_WORKSPACE_ROLES = [
  "super_admin",
  "owner",
  "manager",
  "staff",
] as const;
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
  "media.delete",
  "media.edit",
  "media.read",
  "media.upload",
  "meetings.manage",
  "menus.manage",
  "newsletter.manage",
  "onboarding.view",
  "pages.create",
  "pages.delete",
  "pages.edit",
  "pages.manage",
  "pages.publish",
  "pages.read",
  "payments.manage",
  "posts.create",
  "posts.delete",
  "posts.edit",
  "posts.publish",
  "posts.read",
  "reviews.manage",
  "reliability.view",
  "security.view",
  "seo.manage",
  "services.manage",
  "staff.manage",
  "support.view",
  "taxonomy.manage",
  "themes.manage",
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
  "media.delete",
  "media.edit",
  "media.read",
  "media.upload",
  "menus.manage",
  "pages.create",
  "pages.delete",
  "pages.read",
  "posts.create",
  "posts.delete",
  "posts.edit",
  "posts.publish",
  "posts.read",
  "seo.manage",
  "taxonomy.manage",
  "themes.manage",
  // NOTE (2026-11-22 workspace redesign, contract 5.0.0): `communications.manage`
  // was removed from this set. The Communications staged shell is a shipped
  // surface: its page carries the staged honesty itself (nothing connected,
  // what is needed to connect it), so the route must be discoverable. No
  // access control is weakened — the route is still capability-gated and
  // owner-only via `communications.manage`; only the "unreleased" lifecycle
  // gate is lifted. CMS/embed/developer-keys/content families stay gated:
  // their pages have no staged shell and remain source-visible only.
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

/**
 * Content-platform capability design list (TODO.md step 7, 2026-09-04).
 *
 * DESIGN vocabulary only — none of these grants are enforced yet. Each record
 * names the capability's family, what an authorized role may do, what is
 * explicitly denied even when authorized, and the audit + evidence requirement
 * that must exist before the capability leaves "source-visible-unreleased"
 * (enforcement lands in TODO.md Phase B, step 14+). Route discovery does not
 * change until enforcement ships: these capabilities stay gated in
 * `CAPABILITY_GOVERNANCE`.
 */
export type ContentCapabilityDesign = {
  capability: Capability;
  family: "pages" | "posts" | "media" | "taxonomy" | "menus" | "themes" | "seo";
  summary: string;
  allow: string;
  deny: string;
  audit: string;
  enforcedFrom: string;
};

export const CONTENT_CAPABILITY_DESIGN: readonly ContentCapabilityDesign[] = [
  {
    capability: "pages.read",
    family: "pages",
    summary: "Read page list and drafts inside the company scope.",
    allow: "Owner/admin/editor/staff read pages of their own company via repository reads.",
    deny: "Cross-company reads; reading trashed pages beyond the retention window; customer roles.",
    audit: "Reads are not audited; denials surface via security_events for programmatic callers.",
    enforcedFrom: "TODO.md step 14 (Phase B).",
  },
  {
    capability: "pages.create",
    family: "pages",
    summary: "Create a page draft (governed create_page_draft_for_editor RPC).",
    allow:
      "Owner/admin/content_editor create drafts in their company; slug service reserves collisions.",
    deny: "Creating pages in another company; staff/marketing_manager/developer/customer.",
    audit: "page_lifecycle_events row (command create_draft) with actor and payload fingerprint.",
    enforcedFrom:
      "RPC-enforced today (20260827120000); capability check layered in TODO.md step 14.",
  },
  {
    capability: "pages.edit",
    family: "pages",
    summary: "Edit draft content, layout, and per-object SEO meta (route exists today).",
    allow:
      "Owner/admin/content_editor save drafts via save_page_draft_for_editor; SEO meta per step 18 decision.",
    deny: "Publishing; editing published versions directly; global SEO settings; another company's pages.",
    audit: "page_lifecycle_events (save_draft) + seo_meta.updated_by.",
    enforcedFrom:
      "Route discovery live today; server-fn capability check lands in TODO.md step 14.",
  },
  {
    capability: "pages.publish",
    family: "pages",
    summary: "Publish, schedule, unpublish, and restore revisions.",
    allow: "Owner/admin only, after review gates; publish is a server-transactional snapshot.",
    deny: "content_editor and below — submit-for-review only; bypassing lifecycle events.",
    audit:
      "page_lifecycle_events (publish_reviewed) with immutable before/after versions; revert audited.",
    enforcedFrom:
      "RPC-enforced today (20260827120000); capability check layered in TODO.md step 14.",
  },
  {
    capability: "pages.delete",
    family: "pages",
    summary: "Move pages to trash, restore, and delete permanently.",
    allow:
      "Owner/admin; trash is soft-delete with 30-day retention; permanent delete is two-step confirmed.",
    deny: "Editor/staff; hard-deleting a page with live traffic without trash first; cross-company.",
    audit: "audit_log for trash/restore/purge with actor and reason.",
    enforcedFrom: "TODO.md steps 14 + 63 (trash status lands in Phase C).",
  },
  {
    capability: "pages.manage",
    family: "pages",
    summary: "Page administration: templates, hierarchy policy, slug policy (route exists today).",
    allow: "Owner/admin manage template registry and slug policy.",
    deny: "Bypassing the slug service; content editors.",
    audit: "audit_log on policy changes.",
    enforcedFrom: "Source-visible and gated today; enforcement in TODO.md step 14.",
  },
  {
    capability: "posts.create",
    family: "posts",
    summary: "Create blog posts (classic editor).",
    allow: "Owner/admin/content_editor/marketing_manager create drafts in their company.",
    deny: "Platform-level posts by tenants before the cms_posts tenancy migration (Phase C step 32); cross-company.",
    audit: "cms_post_versions snapshot + audit_log via cms_post_audit_trigger.",
    enforcedFrom: "TODO.md steps 14 + 32 (Phase C tenancy migration prerequisite).",
  },
  {
    capability: "posts.edit",
    family: "posts",
    summary: "Edit post drafts, categories, tags, excerpt, featured image.",
    allow: "Author roles within their company; per-post SEO meta per step 18 decision.",
    deny: "Publishing; editing platform (QUE-owned) blog/legal content; other companies' posts.",
    audit: "cms_post_versions + audit_log trigger.",
    enforcedFrom: "TODO.md step 14 + Phase C step 32.",
  },
  {
    capability: "posts.publish",
    family: "posts",
    summary: "Publish, schedule, and unpublish posts.",
    allow: "Owner/admin (editor submits for review — same gate as pages).",
    deny: "Editors; unpublishing platform content; silent state changes without versions.",
    audit: "cms_post_versions (publish snapshot) + audit_log (cms.publish).",
    enforcedFrom: "TODO.md step 14 + Phase C.",
  },
  {
    capability: "posts.read",
    family: "posts",
    summary: "Read the posts list and drafts inside the company scope.",
    allow: "Owner/admin/editor/marketing_manager within their company.",
    deny: "Cross-company reads; customers (public reads stay governed by published status).",
    audit: "Not audited; denial events for programmatic callers.",
    enforcedFrom: "TODO.md step 14 + Phase C.",
  },
  {
    capability: "posts.delete",
    family: "posts",
    summary: "Trash, restore, and permanently delete posts.",
    allow: "Owner/admin via soft-delete retention.",
    deny: "Editors; permanent delete without trash-first.",
    audit: "audit_log with actor and reason.",
    enforcedFrom: "TODO.md step 14 + Phase C.",
  },
  {
    capability: "media.read",
    family: "media",
    summary: "Browse the company media library.",
    allow: "Workspace roles within their company; public assets via published URLs.",
    deny: "Cross-company media reads (RLS on media_assets + storage paths).",
    audit: "Not audited; storage access logged by bucket policies.",
    enforcedFrom: "TODO.md step 14 (Phase B).",
  },
  {
    capability: "media.upload",
    family: "media",
    summary:
      "Upload media through the governed upload pipeline (mime/size allowlist, rate-limited).",
    allow: "Owner/admin/content_editor within quota and allowlist.",
    deny: "Disallowed mime types; oversized files; SVGs that fail sanitization; anonymous uploads.",
    audit: "security_events for rejected uploads; media_assets.created_by for accepted ones.",
    enforcedFrom: "TODO.md step 14 + 164 (Phase I).",
  },
  {
    capability: "media.edit",
    family: "media",
    summary: "Edit alt text, caption, focal point, folder assignment, replace file.",
    allow: "Owner/admin/content_editor on their company's assets.",
    deny: "Editing another company's assets; changing storage paths outside the company prefix.",
    audit: "media_assets.updated_by + audit_log on replace/delete-by-reference warnings.",
    enforcedFrom: "TODO.md step 14 + Phase I.",
  },
  {
    capability: "media.delete",
    family: "media",
    summary: "Delete media with in-use reference scanning.",
    allow:
      "Owner/admin; delete blocked with a reference warning while a builder page or post uses the asset.",
    deny: "Deleting assets in use without override; cross-company deletion.",
    audit: "audit_log with reference scan result.",
    enforcedFrom: "TODO.md step 14 + 168 (Phase I).",
  },
  {
    capability: "taxonomy.manage",
    family: "taxonomy",
    summary: "Create, rename, merge, and delete categories and tags.",
    allow: "Owner/admin/marketing_manager within their company.",
    deny: "Free-tagging by editors beyond the capability-gated setting; deleting a category with posts without reassignment.",
    audit: "audit_log with affected post counts.",
    enforcedFrom: "TODO.md steps 14 + 33 (Phase C migration prerequisite).",
  },
  {
    capability: "menus.manage",
    family: "menus",
    summary: "Create and edit navigation menus; assign to header/footer slots.",
    allow: "Owner/admin within their company.",
    deny: "Editors; injecting arbitrary hrefs (URL validation enforced); cross-company.",
    audit: "audit_log on menu publish.",
    enforcedFrom: "TODO.md steps 14 + 37/133.",
  },
  {
    capability: "themes.manage",
    family: "themes",
    summary: "Preview, activate, and revert the site theme (§U5 gallery).",
    allow: "Owner/admin; activation records theme_version; one-click revert to previous theme.",
    deny: "Editors; uploading arbitrary themes (closed registry in MVP); activating a theme failing the contrast guard.",
    audit: "audit_log with previous/next theme version.",
    enforcedFrom: "TODO.md steps 14 + 134 (Phase G).",
  },
  {
    capability: "seo.manage",
    family: "seo",
    summary:
      "Global SEO center: title/description templates, social profiles, sitemap toggles, redirects, 404 monitor.",
    allow:
      "Owner/admin/marketing_manager per step 18; per-object SEO stays with pages.edit/posts.edit.",
    deny: "Editors changing templates/redirects; sitemap changes that expose noindexed content.",
    audit:
      "audit_log on settings and redirect changes; redirect hits counter is telemetry, not audit.",
    enforcedFrom: "TODO.md steps 14 + 18 + 179/183 (Phase J).",
  },
] as const;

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
    prefix: "/dashboard/agent",
    kind: "entry",
    description: "QUE Agent (staged — no agent capability exists yet)",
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
    prefix: "/dashboard/customers",
    kind: "capability",
    description: "Customers — booking-derived customer list",
    requirement: "bookings.view",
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
    prefix: "/dashboard/mcp",
    kind: "entry",
    description: "MCP control centre (staged — no live MCP endpoint exists yet)",
    match: "exact",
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
    prefix: "/dashboard/settings",
    kind: "capability",
    description: "Business settings",
    requirement: "workspace.manage",
    mode: "any",
  },
  {
    prefix: "/dashboard/reports",
    kind: "capability",
    description: "Booking reports",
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
    // Personal authenticator enrollment/step-up (account self-service, like
    // /account/security): an AAL1 super admin must reach this page to reach
    // AAL2, so it cannot sit behind a capability whose permission envelope
    // is itself Data-API-backed and AAL2-gated at the database hook. The
    // page only manages the signed-in user's own factors via the Auth API.
    prefix: "/dashboard/security",
    kind: "entry",
    description: "Personal authenticator enrollment and step-up",
    match: "exact",
  },
  {
    prefix: "/dashboard/seo",
    kind: "capability",
    description: "SEO settings center",
    requirement: "seo.manage",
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
    prefix: "/dashboard/availability",
    kind: "capability",
    description: "Availability",
    requirement: "staff.manage",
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
  { prefix: "/manager", kind: "entry", description: "Scoped Manager workspace", match: "exact" },
  {
    prefix: "/manager/bookings",
    kind: "entry",
    description: "Scoped Manager bookings",
    match: "exact",
  },
  {
    prefix: "/manager/bookings/new",
    kind: "entry",
    description: "Scoped Manager booking creation",
    match: "exact",
  },
  {
    prefix: "/manager/calendar",
    kind: "entry",
    description: "Scoped Manager calendar",
    match: "exact",
  },
  {
    prefix: "/manager/services",
    kind: "entry",
    description: "Scoped Manager services",
    match: "exact",
  },
  {
    prefix: "/manager/customers",
    kind: "entry",
    description: "Scoped Manager customers",
    match: "exact",
  },
  {
    prefix: "/manager/availability",
    kind: "entry",
    description: "Scoped Manager availability",
    match: "exact",
  },
  { prefix: "/manager/team", kind: "entry", description: "Scoped Manager team", match: "exact" },
  { prefix: "/staff", kind: "entry", description: "Staff self-service", match: "exact" },
  {
    prefix: "/staff/customers",
    kind: "capability",
    description: "Staff customer history",
    requirement: "bookings.view",
    mode: "any",
  },
  { prefix: "/staff/calendar", kind: "entry", description: "Staff calendar", match: "exact" },
  {
    prefix: "/staff/bookings",
    kind: "entry",
    description: "Assigned staff bookings",
    match: "exact",
  },
  { prefix: "/staff/profile", kind: "entry", description: "Staff profile", match: "exact" },
  {
    prefix: "/staff/availability",
    kind: "entry",
    description: "Staff availability",
    match: "exact",
  },
  {
    prefix: "/staff/services",
    kind: "entry",
    description: "Assigned staff services",
    match: "exact",
  },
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
  return ["/dashboard", "/admin", "/root", "/account", "/staff", "/manager"].some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
