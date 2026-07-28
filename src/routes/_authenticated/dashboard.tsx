import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { DashboardShell } from "@/components/dashboard-shell";
import { usePermissions } from "@/hooks/use-permissions";
import { permissionForPath } from "@/lib/route-permissions";

export const Route = createFileRoute("/_authenticated/dashboard")({
  component: DashboardLayout,
});

const tabs: { to: string; label: string; exact?: boolean }[] = [
  { to: "/dashboard", label: "Overview", exact: true },
  { to: "/dashboard/profile", label: "Profile" },
  { to: "/dashboard/pages", label: "Pages" },
  { to: "/dashboard/services", label: "Services" },
  { to: "/dashboard/staff", label: "Staff" },
  { to: "/dashboard/staff-overrides", label: "Time off" },
  { to: "/dashboard/gallery", label: "Gallery" },
  { to: "/dashboard/bookings", label: "Bookings" },
  { to: "/dashboard/forms", label: "Forms" },
  { to: "/dashboard/leads", label: "Leads" },
  { to: "/dashboard/inbox", label: "Inbox" },
];

function DashboardLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { has, hasAny, isSuperAdmin, loading } = usePermissions();

  const visibleTabs = tabs.filter((t) => {
    if (isSuperAdmin) return true;
    const req = permissionForPath(t.to);
    if (!req) return true; // unguarded (e.g. Overview, Profile)
    if (loading) return false;
    return Array.isArray(req) ? hasAny(req) : has(req);
  });

  return (
    <DashboardShell>
      <div className="mb-8 flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1">
        {visibleTabs.map((t) => {
          const active = t.exact ? pathname === t.to : pathname.startsWith(t.to);
          return (
            <Link
              key={t.to}
              to={t.to as "/dashboard"}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
                active
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-accent"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </div>
      <Outlet />
    </DashboardShell>
  );
}
