import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { RootShell } from "@/components/root-shell";
import { LEGACY_TAB_ALIASES, ROOT_TABS, type RootTabId } from "@/components/admin/root-nav";
import { checkIsAdmin } from "@/lib/admin.functions";
import { useSupportRealtime } from "@/hooks/use-support-realtime";
import { findNewUserMessages, playSupportChime } from "@/lib/support-chime";
import { PlanMatrixPanel } from "@/components/admin/plan-matrix";
import { TenantsPanel } from "@/components/admin/tenants-panel";
import { PlansPanel } from "@/components/admin/plans-panel";
import { TestimonialsPanel } from "@/components/admin/testimonials-panel";
import { SettingsPanel } from "@/components/admin/settings-panel";

/*
 * Phase 7.1 code-splitting: the platform console's observability, backups
 * and support panels are the heaviest modules in the admin experience.
 * They are only rendered when the operator explicitly opens those tabs,
 * so they resolve through `lazyRouteComponent` and never block the
 * console's shell. (Wave 2: the remaining panels were extracted from
 * this file into src/components/admin/*; this route is composition —
 * access gate, tab state, support live feed — only.)
 */
import { lazyRouteComponent } from "@tanstack/react-router";
const ObservabilityPanel = lazyRouteComponent(
  () => import("@/components/admin/observability-panel"),
  "ObservabilityPanel",
);
const BackupsPanel = lazyRouteComponent(
  () => import("@/components/admin/backups-panel"),
  "BackupsPanel",
);
const OverviewPanel = lazyRouteComponent(
  () => import("@/components/admin/overview-panel"),
  "OverviewPanel",
);
const UsersPanel = lazyRouteComponent(() => import("@/components/admin/users-panel"), "UsersPanel");
const SupportModerationPanel = lazyRouteComponent(
  () => import("@/components/admin/support-moderation-panel"),
  "SupportModerationPanel",
);
const SubscriptionsPanel = lazyRouteComponent(
  () => import("@/components/admin/subscriptions-panel"),
  "SubscriptionsPanel",
);
const PromotionsPanel = lazyRouteComponent(
  () => import("@/components/admin/promotions-panel"),
  "PromotionsPanel",
);
const FinancePanel = lazyRouteComponent(
  () => import("@/components/admin/finance-ledger-panel"),
  "FinancePanel",
);
const ActivityPanel = lazyRouteComponent(
  () => import("@/components/admin/activity-panel"),
  "ActivityPanel",
);
const SecurityPanel = lazyRouteComponent(
  () => import("@/components/admin/security-panel"),
  "SecurityPanel",
);
const SupportQueuePanel = lazyRouteComponent(
  () => import("@/components/admin/support-queue-panel"),
  "SupportQueuePanel",
);
const OperationsHealthPanel = lazyRouteComponent(
  () => import("@/components/admin/operations-panels"),
  "OperationsHealthPanel",
);
const InfrastructurePanel = lazyRouteComponent(
  () => import("@/components/admin/operations-panels"),
  "InfrastructurePanel",
);
const BackupsDrPanel = lazyRouteComponent(
  () => import("@/components/admin/operations-panels"),
  "BackupsDrPanel",
);

export const Route = createFileRoute("/_authenticated/root")({ component: AdminPage });

function AdminPage() {
  const check = useServerFn(checkIsAdmin);
  const { data: access, isLoading } = useQuery({ queryKey: ["is-admin"], queryFn: () => check() });

  if (isLoading) {
    return (
      <RootShell>
        <p className="text-sm text-muted-foreground">Checking access…</p>
      </RootShell>
    );
  }
  if (!access?.isAdmin) {
    return (
      <RootShell>
        <div className="rounded-xl border border-border bg-card p-10 text-center">
          <h1 className="font-display text-2xl">Restricted area</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {access?.mfaRequired
              ? "Super admin access requires two-factor step-up. Enroll or verify your authenticator in dashboard security settings, then return here."
              : "You don't have super admin access."}
          </p>
          {access?.mfaRequired && (
            <a className="mt-4 inline-block underline" href="/dashboard/security">
              Open security settings
            </a>
          )}
        </div>
      </RootShell>
    );
  }
  return (
    <RootShell healthEnabled>
      <AdminConsole />
    </RootShell>
  );
}

type TabId = RootTabId;

function AdminConsole() {
  const navigate = useNavigate();
  const requestedTab = useRouterState({
    select: (state) => (state.location.search as { tab?: TabId }).tab,
  });
  const tab = ROOT_TABS.some((item) => item.id === requestedTab)
    ? (requestedTab as TabId)
    : requestedTab && requestedTab in LEGACY_TAB_ALIASES
      ? LEGACY_TAB_ALIASES[requestedTab]
      : "overview";
  const setTab = (next: TabId) => navigate({ to: "/root", search: { tab: next } as never });
  const active = ROOT_TABS.find((t) => t.id === tab)!;

  // Console-level live feed (TODO 10.3): the subscription lives here so
  // the chime + tab badge survive tab switches (the support panel
  // unmounts when another tab is open). The shared seen-set dedupes
  // Realtime events against the panel's polling diff; history never
  // chimes because the panel seeds the set silently on first load.
  const [newMessageSessionIds, setNewMessageSessionIds] = useState<ReadonlySet<string>>(new Set());
  const seenMessageIds = useRef<Set<string>>(new Set());
  const activeSessionIdRef = useRef<string | null>(null);
  const handleIncomingMessages = useCallback(
    (incoming: { id: string; role: string; sessionId: string }[]) => {
      const fresh = findNewUserMessages(seenMessageIds.current, incoming);
      if (fresh.length === 0) return;
      for (const m of fresh) seenMessageIds.current.add(m.id);
      playSupportChime();
      setNewMessageSessionIds((prev) => {
        const next = new Set(prev);
        for (const m of fresh) {
          if (m.sessionId !== activeSessionIdRef.current) next.add(m.sessionId);
        }
        return next;
      });
    },
    [],
  );
  const seedSeenMessages = useCallback((ids: string[]) => {
    for (const id of ids) seenMessageIds.current.add(id);
  }, []);
  const handleSessionOpened = useCallback((sessionId: string) => {
    setNewMessageSessionIds((prev) => {
      if (!prev.has(sessionId)) return prev;
      const next = new Set(prev);
      next.delete(sessionId);
      return next;
    });
  }, []);
  const handleActiveSessionChange = useCallback((sessionId: string | null) => {
    activeSessionIdRef.current = sessionId;
  }, []);
  useSupportRealtime({
    onCustomerMessage: (msg) => handleIncomingMessages([msg]),
    sessionsKey: ["admin-support-sessions"],
    messagesKeyPrefix: ["admin-session-messages"],
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          Platform admin
        </p>
        <h1 className="font-display text-2xl sm:text-3xl">Super admin console</h1>
        <p className="text-sm text-muted-foreground">
          {active.label} · manage tenants, billing, and platform-wide settings.
        </p>
      </div>

      {/* Mobile: select. Desktop: scrollable pill bar. Sticky for quick navigation. */}
      <div className="sticky top-0 z-20 -mx-4 border-b border-border/60 bg-background/85 px-4 py-2 backdrop-blur supports-[backdrop-filter]:bg-background/60 sm:-mx-6 sm:px-6">
        <div className="sm:hidden">
          <label htmlFor="admin-tab" className="sr-only">
            Section
          </label>
          <select
            id="admin-tab"
            value={tab}
            onChange={(e) => setTab(e.target.value as TabId)}
            className="block w-full min-h-11 rounded-lg border border-border bg-card px-3 text-sm font-medium"
          >
            {ROOT_TABS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id === "support" && newMessageSessionIds.size > 0
                  ? `${t.label} (${newMessageSessionIds.size} new)`
                  : t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="hidden sm:block">
          <div
            role="tablist"
            aria-label="Admin sections"
            className="flex items-center gap-1 overflow-x-auto pb-1"
          >
            {ROOT_TABS.map((t) => {
              const Icon = t.icon;
              const isActive = t.id === tab;
              return (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 min-h-11 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-foreground text-background shadow-sm"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden />
                  <span>{t.label}</span>
                  {t.id === "support" && newMessageSessionIds.size > 0 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-[11px] font-bold text-white">
                      {newMessageSessionIds.size}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="min-h-[300px]">
        {tab === "overview" && <OverviewPanel onNavigate={(t) => setTab(t as TabId)} />}
        {tab === "tenants" && <TenantsPanel />}
        {tab === "users" && <UsersPanel />}
        {tab === "plans" && (
          <div className="space-y-8">
            <PlansPanel />
            <div>
              <h2 className="mb-3 font-display text-xl">Entitlement matrix</h2>
              <PlanMatrixPanel />
            </div>
          </div>
        )}
        {tab === "subscriptions" && <SubscriptionsPanel />}
        {tab === "promotions" && <PromotionsPanel />}
        {tab === "finance" && <FinancePanel />}
        {tab === "testimonials" && <TestimonialsPanel />}
        {tab === "activity" && <ActivityPanel />}
        {tab === "security" && <SecurityPanel />}
        {tab === "support" && (
          <div className="space-y-8">
            <SupportQueuePanel />
            <div>
              <h2 className="mb-3 font-display text-xl">Support AI sessions</h2>
              <SupportModerationPanel
                newMessageSessionIds={newMessageSessionIds}
                onSessionOpened={handleSessionOpened}
                onIncomingMessages={handleIncomingMessages}
                seedSeenMessages={seedSeenMessages}
                onActiveSessionChange={handleActiveSessionChange}
              />
            </div>
          </div>
        )}
        {tab === "observability" && (
          <div className="space-y-8">
            <OperationsHealthPanel />
            <div>
              <h2 className="mb-3 font-display text-xl">Observability configuration</h2>
              <ObservabilityPanel />
            </div>
          </div>
        )}
        {tab === "infrastructure" && <InfrastructurePanel />}
        {tab === "backups" && (
          <div className="space-y-8">
            <BackupsDrPanel />
            <BackupsPanel />
          </div>
        )}
        {tab === "settings" && <SettingsPanel />}
      </div>
    </div>
  );
}
