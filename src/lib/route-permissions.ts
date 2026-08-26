// Centralized dashboard route → permission map. Pathname-prefix match.
// Add/extend entries as new dashboard routes ship.

export const ROUTE_PERMISSIONS: { prefix: string; permission: string | string[] }[] = [
  { prefix: "/dashboard/analytics", permission: "analytics.view" },
  { prefix: "/dashboard/billing", permission: "billing.manage" },
  { prefix: "/dashboard/bookings", permission: "bookings.view" },
  { prefix: "/dashboard/branding", permission: "branding.manage" },
  { prefix: "/dashboard/calendar", permission: "calendar.view" },
  { prefix: "/dashboard/cms", permission: "cms.manage" },
  {
    prefix: "/dashboard/content",
    permission: ["cms.manage", "pages.manage", "newsletter.manage", "forms.manage", "embed.manage"],
  },
  { prefix: "/dashboard/coupons", permission: "coupons.manage" },
  { prefix: "/dashboard/embed", permission: "embed.manage" },
  { prefix: "/dashboard/forms", permission: "forms.manage" },
  { prefix: "/dashboard/gallery", permission: "gallery.manage" },
  { prefix: "/dashboard/inbox", permission: "inbox.view" },
  { prefix: "/dashboard/leads", permission: "leads.view" },
  { prefix: "/dashboard/locations", permission: "locations.manage" },
  { prefix: "/dashboard/meetings", permission: "meetings.manage" },
  { prefix: "/dashboard/newsletter", permission: "newsletter.manage" },
  { prefix: "/dashboard/notifications", permission: "notifications.manage" },
  { prefix: "/dashboard/onboarding", permission: "onboarding.view" },
  { prefix: "/dashboard/pages", permission: "pages.manage" },
  { prefix: "/dashboard/payments", permission: "payments.manage" },
  // Recovery is server-authorized owner work. The existing booking capability
  // only controls client navigation; it never grants queue data by itself.
  { prefix: "/dashboard/recovery", permission: "bookings.view" },
  { prefix: "/dashboard/reviews", permission: "reviews.manage" },
  { prefix: "/dashboard/security", permission: "security.view" },
  { prefix: "/dashboard/services", permission: "services.manage" },
  { prefix: "/dashboard/staff", permission: "staff.manage" },
  { prefix: "/dashboard/staff-overrides", permission: "staff.manage" },
  { prefix: "/dashboard/support", permission: "support.view" },
  { prefix: "/dashboard/tickets", permission: "tickets.manage" },
  { prefix: "/dashboard/wallet", permission: "wallet.view" },
  { prefix: "/dashboard/builder", permission: "builder.manage" },
  { prefix: "/dashboard/integrations", permission: "integrations.manage" },
  // The dashboard landing page resolves workspace assignment and role-specific
  // states inside its own route. Do not reuse a child-route capability here:
  // an authenticated owner without `bookings.view` must still be able to reach
  // onboarding, recovery, and their daily workspace entry point. Every direct
  // operational child route above retains its explicit server-backed guard.
  { prefix: "/root", permission: "admin.manage" },
  // Legacy `/admin` paths retain the same server-side requirement while redirecting to `/root`.
  { prefix: "/admin", permission: "admin.manage" },
];

export function permissionForPath(pathname: string): string | string[] | null {
  // longest-prefix wins
  const sorted = [...ROUTE_PERMISSIONS].sort((a, b) => b.prefix.length - a.prefix.length);
  for (const r of sorted)
    if (pathname === r.prefix || pathname.startsWith(r.prefix + "/")) return r.permission;
  return null;
}
