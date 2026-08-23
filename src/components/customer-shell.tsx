import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { type ReactNode } from "react";
import { CalendarDays, MessageSquareHeart, Shield } from "./icons";
import { supabase } from "@/integrations/supabase/client";
import { QueLogo } from "@/components/que-logo";
import { useRoles } from "@/hooks/use-roles";

type AccountLink = { to: string; label: string; icon: typeof CalendarDays };

const accountLinks: AccountLink[] = [
  { to: "/account/bookings", label: "Appointments", icon: CalendarDays },
  { to: "/account/reviews", label: "Reviews", icon: MessageSquareHeart },
  { to: "/account/security", label: "Security", icon: Shield },
];

export function CustomerShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isOwner, isSuperAdmin, isStaff } = useRoles();
  const hasWorkspace = isOwner || isSuperAdmin || isStaff;

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-stone-50 text-slate-950">
      <header className="border-b border-stone-200 bg-stone-50/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2" aria-label="QUE home">
            <QueLogo contextual className="h-7 w-7 text-slate-950" />
            <span className="text-sm font-semibold tracking-tight">My QUE</span>
          </Link>
          <div className="flex items-center gap-2">
            {hasWorkspace && (
              <Link
                to="/dashboard"
                className="hidden min-h-10 items-center rounded-lg border border-stone-300 px-3 text-sm font-medium text-slate-700 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 sm:inline-flex"
              >
                Manage workspace
              </Link>
            )}
            <button
              type="button"
              onClick={signOut}
              className="min-h-10 rounded-lg px-3 text-sm font-medium text-slate-600 hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="border-b border-stone-200">
          <nav className="-mb-px flex gap-1 overflow-x-auto" aria-label="Account navigation">
            {accountLinks.map((link) => {
              const Icon = link.icon;
              const active = pathname === link.to || pathname.startsWith(`${link.to}/`);
              return (
                <Link
                  key={link.to}
                  to={link.to as "/account/bookings" | "/account/security"}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? "border-slate-950 text-slate-950"
                      : "border-transparent text-slate-500 hover:border-stone-300 hover:text-slate-800"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="pt-8">{children}</div>
      </main>
    </div>
  );
}
