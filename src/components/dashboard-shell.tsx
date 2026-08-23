import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Menu } from "./icons";
import { supabase } from "@/integrations/supabase/client";
import { useRoles, type AppRole } from "@/hooks/use-roles";
import { TrialBanner } from "@/components/trial-banner";
import { Sheet, SheetContent, SheetTrigger, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { QueLogo } from "@/components/que-logo";
import { useWorkspaceShell } from "@/components/workspace-shell-context";

/*
 * Legacy dashboard compatibility — standalone administrative surfaces retain
 * their full chrome. Children of TeamShell render only their task content,
 * keeping the Signal Atlas workspace rail and top bar single-instance.
 */

type NavLink = { to: string; label: string; roles?: AppRole[]; staffAllowed?: boolean };

// roles undefined = visible to any authenticated user; staffAllowed = visible to staff-only users
const links: NavLink[] = [
  { to: "/dashboard", label: "Overview", roles: ["owner", "super_admin"] },
  { to: "/dashboard/analytics", label: "Analytics", roles: ["owner", "super_admin"] },
  { to: "/dashboard/branding", label: "Branding", roles: ["owner", "super_admin"] },
  { to: "/dashboard/embed", label: "Embed", roles: ["owner", "super_admin"] },
  { to: "/dashboard/notifications", label: "Notifications", roles: ["owner", "super_admin"] },
  { to: "/dashboard/coupons", label: "Coupons", roles: ["owner", "super_admin"] },
  { to: "/dashboard/wallet", label: "Wallet", roles: ["owner", "super_admin"] },
  { to: "/dashboard/payments", label: "Payments", roles: ["owner", "super_admin"] },
  {
    to: "/dashboard/calendar",
    label: "Calendar",
    roles: ["owner", "super_admin", "staff"],
    staffAllowed: true,
  },
  {
    to: "/dashboard/meetings",
    label: "Meetings",
    roles: ["owner", "super_admin", "staff"],
    staffAllowed: true,
  },
  { to: "/dashboard/reviews", label: "Reviews", roles: ["owner", "super_admin"] },
  { to: "/dashboard/locations", label: "Locations", roles: ["owner", "super_admin"] },
  { to: "/dashboard/billing", label: "Billing", roles: ["owner", "super_admin"] },
  {
    to: "/staff",
    label: "Staff queue",
    roles: ["staff", "owner", "super_admin"],
    staffAllowed: true,
  },
  { to: "/dashboard/cms", label: "CMS (Blog)", roles: ["owner", "super_admin"] },
  { to: "/dashboard/forms", label: "Forms", roles: ["owner", "super_admin"] },
  { to: "/dashboard/leads", label: "Leads", roles: ["owner", "super_admin"] },
  { to: "/dashboard/newsletter", label: "Newsletter", roles: ["owner", "super_admin"] },
  { to: "/dashboard/builder", label: "Page Builder", roles: ["owner", "super_admin"] },
  { to: "/dashboard/integrations", label: "Integrations", roles: ["owner", "super_admin"] },
  { to: "/admin", label: "Admin", roles: ["super_admin"] },
  { to: "/admin/security-overview", label: "Security Ops", roles: ["super_admin"] },
  { to: "/admin/erasure", label: "Erasure", roles: ["super_admin"] },
  { to: "/admin/hardening-gate", label: "Hardening Gate", roles: ["super_admin"] },
  { to: "/admin/partner-ecosystem", label: "Partner Ecosystem", roles: ["super_admin"] },
  { to: "/admin/permissions", label: "Permissions", roles: ["super_admin"] },
  { to: "/admin/retention", label: "Retention", roles: ["super_admin"] },
  { to: "/admin/experiments", label: "Experiments", roles: ["super_admin"] },
];

export function DashboardShell({ children }: { children: ReactNode }) {
  const insideWorkspaceShell = useWorkspaceShell();

  if (insideWorkspaceShell) {
    return (
      <>
        <TrialBanner />
        <section className="container-editorial py-6 sm:py-8 lg:py-10">{children}</section>
      </>
    );
  }

  return <LegacyDashboardShell>{children}</LegacyDashboardShell>;
}

function LegacyDashboardShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { hasAnyRole, isOwner, isSuperAdmin, isStaff, loading: rolesLoading } = useRoles();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  // Staff-only users (no owner/super_admin) see a restricted nav.
  const staffOnly = isStaff && !isOwner && !isSuperAdmin;

  const visibleLinks = links.filter((l) => {
    if (rolesLoading) return false;
    if (staffOnly) return l.staffAllowed === true;
    if (!l.roles) return true;
    return hasAnyRole(l.roles);
  });

  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container-editorial flex h-16 items-center justify-between gap-3">
          <Link to="/" className="flex items-center" aria-label="Que home">
            <QueLogo contextual className="h-8 w-8 text-foreground" />
          </Link>
          <nav className="hidden gap-6 md:flex" aria-label="Primary">
            {visibleLinks.map((l) => (
              <Link
                key={l.to}
                to={l.to}
                className={`text-sm ${pathname === l.to ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground"}`}
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <button
              onClick={signOut}
              className="text-sm text-muted-foreground hover:text-foreground"
            >
              Sign out
            </button>
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72 overflow-y-auto">
                <SheetHeader>
                  <SheetTitle className="flex items-center gap-2">
                    <QueLogo contextual className="h-8 w-8 text-foreground" />
                    Navigation
                  </SheetTitle>
                </SheetHeader>
                <nav className="mt-6 flex flex-col gap-1" aria-label="Mobile">
                  {visibleLinks.map((l) => (
                    <Link
                      key={l.to}
                      to={l.to}
                      onClick={() => setMobileOpen(false)}
                      className={`rounded-md px-3 py-2 text-sm ${pathname === l.to ? "bg-accent text-foreground font-medium" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
                    >
                      {l.label}
                    </Link>
                  ))}
                </nav>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>
      <TrialBanner />
      <main className="container-editorial py-12">{children}</main>
    </div>
  );
}
