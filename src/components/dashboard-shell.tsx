import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

const links = [
  { to: "/dashboard", label: "Overview" },
  { to: "/dashboard/analytics", label: "Analytics" },
  { to: "/dashboard/branding", label: "Branding" },
  { to: "/dashboard/embed", label: "Embed" },
  { to: "/dashboard/notifications", label: "Notifications" },
  { to: "/dashboard/coupons", label: "Coupons" },
  { to: "/dashboard/wallet", label: "Wallet" },
  { to: "/dashboard/calendar", label: "Calendar" },
  { to: "/dashboard/reviews", label: "Reviews" },
  { to: "/dashboard/locations", label: "Locations" },
  { to: "/dashboard/billing", label: "Billing" },


  { to: "/staff", label: "Staff queue" },
  { to: "/dashboard/cms", label: "CMS (Blog)" },
  { to: "/admin", label: "Admin" },
] as const;

export function DashboardShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container-editorial flex h-16 items-center justify-between">
          <Link to="/" className="font-display text-xl font-bold">QUE</Link>
          <nav className="hidden gap-6 md:flex">
            {links.map((l) => (
              <Link key={l.to} to={l.to} className={`text-sm ${pathname === l.to ? "text-foreground font-medium" : "text-muted-foreground hover:text-foreground"}`}>
                {l.label}
              </Link>
            ))}
          </nav>
          <button onClick={signOut} className="text-sm text-muted-foreground hover:text-foreground">Sign out</button>
        </div>
      </header>
      <main className="container-editorial py-12">{children}</main>
    </div>
  );
}
