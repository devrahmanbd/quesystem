import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  Activity,
  Building2,
  DatabaseBackup,
  Gauge,
  Landmark,
  Menu,
  ReceiptText,
  ScrollText,
  Settings2,
  ShieldCheck,
  UsersRound,
  X,
} from "./icons";
import { supabase } from "@/integrations/supabase/client";
import { QueLogo } from "@/components/que-logo";

type RootTab =
  | "tenants"
  | "plans"
  | "matrix"
  | "commission"
  | "payouts"
  | "testimonials"
  | "settings"
  | "audit"
  | "observability"
  | "backups";
type RootLink = {
  tab: RootTab;
  label: string;
  icon: typeof Gauge;
  group: "Control" | "Commercial" | "Governance" | "Operations";
};

const rootLinks: RootLink[] = [
  { tab: "tenants", label: "Command center", icon: Gauge, group: "Control" },
  { tab: "tenants", label: "Tenants", icon: Building2, group: "Control" },
  { tab: "plans", label: "Plans & entitlements", icon: ReceiptText, group: "Commercial" },
  { tab: "payouts", label: "Payouts", icon: Landmark, group: "Commercial" },
  { tab: "audit", label: "Audit trail", icon: ScrollText, group: "Governance" },
  { tab: "settings", label: "Access & security", icon: ShieldCheck, group: "Governance" },
  { tab: "observability", label: "Observability", icon: Activity, group: "Operations" },
  { tab: "backups", label: "Backups & recovery", icon: DatabaseBackup, group: "Operations" },
  { tab: "settings", label: "System settings", icon: Settings2, group: "Operations" },
];

const groups = ["Control", "Commercial", "Governance", "Operations"] as const;

export function RootShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const activeTab = useRouterState({
    select: (state) => (state.location.search as { tab?: RootTab }).tab ?? "tenants",
  });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const navigation = (
    <nav className="space-y-6" aria-label="Platform operations">
      {groups.map((group) => (
        <section key={group}>
          <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">
            {group}
          </p>
          <div className="mt-2 space-y-1">
            {rootLinks
              .filter((item) => item.group === group)
              .map((item) => {
                const Icon = item.icon;
                const active = pathname === "/root" && activeTab === item.tab;
                return (
                  <Link
                    key={`${item.group}-${item.label}`}
                    to="/root"
                    search={{ tab: item.tab } as never}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 ${
                      active
                        ? "bg-sky-400/15 text-sky-100"
                        : "text-slate-300 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
          </div>
        </section>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-slate-100 text-slate-950">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-72 border-r border-white/10 bg-slate-950 p-5 lg:block">
        <Link
          to="/root"
          className="flex items-center gap-3 px-2"
          aria-label="QUE platform control room"
        >
          {/* The mark is fixed to its approved coral signal dots; the chip is a
              neutral brand surface so the geometry keeps black/white contrast. */}
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/[0.08] ring-1 ring-inset ring-white/10">
            <QueLogo contextual className="h-6 w-6" />
          </span>
          <span>
            <span className="block text-sm font-semibold text-white">QUE Platform</span>
            <span className="block text-xs text-slate-400">Control room</span>
          </span>
        </Link>
        <div className="mt-8">{navigation}</div>
        <div className="absolute inset-x-5 bottom-5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span className="h-2 w-2 rounded-full bg-emerald-400" aria-hidden />
            Production boundary active
          </div>
          <button
            type="button"
            onClick={signOut}
            className="mt-3 w-full rounded-lg border border-white/10 px-3 py-2 text-left text-xs font-medium text-slate-300 transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
          >
            Sign out securely
          </button>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-4 backdrop-blur lg:ml-72 lg:px-8">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="grid h-11 w-11 place-items-center rounded-lg border border-slate-200 text-slate-700 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-600"
            aria-label="Open platform navigation"
          >
            <Menu className="h-5 w-5" aria-hidden />
          </button>
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-slate-500">
              Platform operations
            </p>
            <p className="text-sm font-semibold text-slate-950">Production control plane</p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden />
          Healthy
        </div>
      </header>

      {open && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Platform navigation"
        >
          <button
            className="absolute inset-0 bg-slate-950/50"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
          />
          <aside className="relative h-full w-[18rem] overflow-y-auto bg-slate-950 p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <Link
                to="/root"
                className="flex items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                aria-label="QUE platform control room home"
                onClick={() => setOpen(false)}
              >
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/[0.08] ring-1 ring-inset ring-white/10">
                  <QueLogo contextual className="h-6 w-6" />
                </span>
                <span className="text-sm font-semibold text-white">QUE Platform</span>
              </Link>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="grid h-11 w-11 place-items-center rounded-lg text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                aria-label="Close platform navigation"
              >
                <X className="h-5 w-5" aria-hidden />
              </button>
            </div>
            <div className="mt-8">{navigation}</div>
          </aside>
        </div>
      )}

      <main className="min-h-[calc(100vh-4rem)] p-4 lg:ml-72 lg:p-8">{children}</main>
    </div>
  );
}
