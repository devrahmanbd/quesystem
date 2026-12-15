import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import {
  Building2,
  CreditCard,
  LayoutGrid,
  Percent,
  Wallet,
  MessageSquareQuote,
  MessageSquare,
  Settings,
  ScrollText,
  Activity,
  DatabaseBackup,
} from "../../components/icons";
import { usePagination } from "@/hooks/use-pagination";
import { TablePager } from "@/components/admin/table-pager";
import { RootShell } from "@/components/root-shell";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";

import {
  checkIsAdmin,
  listTenants,
  setTenantSuspension,
  listPlans,
  setTenantPlan,
  listAuditLog,
  listAllPlans,
  upsertPlan,
  deletePlan,
} from "@/lib/admin.functions";

/*
 * Phase 7.1 code-splitting: the platform console's observability and backups
 * panels are the heaviest modules in the admin experience (error metrics,
 * error lists, backup-health and restore history). They are only rendered
 * when the operator explicitly opens those tabs, so they resolve through
 * `lazyRouteComponent` and never block the console's shell.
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
const SupportModerationPanel = lazyRouteComponent(
  () => import("@/components/admin/support-moderation-panel"),
  "SupportModerationPanel",
);

import { PlanMatrixPanel } from "@/components/admin/plan-matrix";
import {
  listAllTestimonials,
  upsertTestimonial,
  deleteTestimonial,
} from "@/lib/testimonials.functions";
import {
  listCommissionSettings,
  updateCommissionSetting,
  listPayouts,
} from "@/lib/payments-accounts.functions";
import {
  listPlatformSettings,
  upsertPlatformSetting,
  deletePlatformSetting,
  seedPlatformSettings,
  testAiProviderConnection,
} from "@/lib/platform-settings.functions";
import {
  addGatewayModelFn,
  deleteGatewayModelFn,
  getGatewayConsoleState,
  grantCompanyCreditFn,
  revokeCompanyKeyFn,
  setCompanyAiModelsFn,
} from "@/lib/ai/gateway.functions";
import { useSupportRealtime } from "@/hooks/use-support-realtime";
import { findNewUserMessages, playSupportChime } from "@/lib/support-chime";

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
    <RootShell>
      <AdminConsole />
    </RootShell>
  );
}

const TABS = [
  { id: "tenants", label: "Tenants", icon: Building2 },
  { id: "support", label: "Support AI", icon: MessageSquare },
  { id: "plans", label: "Plans", icon: CreditCard },
  { id: "matrix", label: "Plan matrix", icon: LayoutGrid },
  { id: "commission", label: "Commission", icon: Percent },
  { id: "payouts", label: "Payouts", icon: Wallet },
  { id: "testimonials", label: "Testimonials", icon: MessageSquareQuote },
  { id: "settings", label: "Settings", icon: Settings },
  { id: "audit", label: "Audit log", icon: ScrollText },
  { id: "observability", label: "Observability", icon: Activity },
  { id: "backups", label: "Backups", icon: DatabaseBackup },
] as const;
type TabId = (typeof TABS)[number]["id"];

function AdminConsole() {
  const navigate = useNavigate();
  const requestedTab = useRouterState({
    select: (state) => (state.location.search as { tab?: TabId }).tab,
  });
  const tab = TABS.some((item) => item.id === requestedTab) ? (requestedTab as TabId) : "tenants";
  const setTab = (next: TabId) => navigate({ to: "/root", search: { tab: next } as never });
  const active = TABS.find((t) => t.id === tab)!;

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
            {TABS.map((t) => (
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
            {TABS.map((t) => {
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
        {tab === "tenants" && <TenantsPanel />}
        {tab === "support" && (
          <SupportModerationPanel
            newMessageSessionIds={newMessageSessionIds}
            onSessionOpened={handleSessionOpened}
            onIncomingMessages={handleIncomingMessages}
            seedSeenMessages={seedSeenMessages}
            onActiveSessionChange={handleActiveSessionChange}
          />
        )}
        {tab === "plans" && <PlansPanel />}
        {tab === "matrix" && <PlanMatrixPanel />}
        {tab === "commission" && <CommissionPanel />}
        {tab === "payouts" && <PayoutsPanel />}
        {tab === "testimonials" && <TestimonialsPanel />}
        {tab === "settings" && <SettingsPanel />}
        {tab === "audit" && <AuditPanel />}
        {tab === "observability" && <ObservabilityPanel />}
        {tab === "backups" && <BackupsPanel />}
      </div>
    </div>
  );
}

function CommissionPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listCommissionSettings);
  const update = useServerFn(updateCommissionSetting);
  const { data: rows } = useQuery({ queryKey: ["commission"], queryFn: () => list() });
  const m = useMutation({
    mutationFn: (v: NonNullable<Parameters<typeof update>[0]>["data"]) => update({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["commission"] }),
  });
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <h2 className="font-display text-xl">Commission per provider</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Set your cut. Stripe & PayPal split at the gateway (application_fee). 2Checkout &
        Authorize.net settle via invoice.
      </p>
      <div className="mt-4 grid gap-3">
        {(rows ?? []).map((r) => (
          <form
            key={r.provider}
            className="grid gap-3 rounded-lg border border-border p-4 md:grid-cols-[120px_1fr_1fr_1fr_120px_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              m.mutate({
                provider: r.provider,
                commission_bps: Number(f.get("bps")),
                commission_flat_cents: Number(f.get("flat")),
                min_fee_cents: Number(f.get("min")),
                enabled: f.get("enabled") === "on",
              });
            }}
          >
            <div className="font-medium capitalize">{r.provider}</div>
            <label className="text-xs">
              % (bps, 100 = 1%)
              <input
                name="bps"
                type="number"
                min={0}
                max={5000}
                defaultValue={r.commission_bps}
                className="mt-1 w-full rounded border border-border bg-background px-2 py-1"
              />
            </label>
            <label className="text-xs">
              Flat (cents)
              <input
                name="flat"
                type="number"
                min={0}
                defaultValue={r.commission_flat_cents}
                className="mt-1 w-full rounded border border-border bg-background px-2 py-1"
              />
            </label>
            <label className="text-xs">
              Min fee (cents)
              <input
                name="min"
                type="number"
                min={0}
                defaultValue={r.min_fee_cents}
                className="mt-1 w-full rounded border border-border bg-background px-2 py-1"
              />
            </label>
            <label className="flex items-center gap-2 text-xs">
              <input name="enabled" type="checkbox" defaultChecked={r.enabled} />
              Enabled
            </label>
            <button className="rounded bg-foreground px-3 py-1.5 text-xs text-background">
              Save
            </button>
          </form>
        ))}
      </div>
    </div>
  );
}

function PayoutsPanel() {
  const list = useServerFn(listPayouts);
  const { data: rows } = useQuery({ queryKey: ["payouts-all"], queryFn: () => list({ data: {} }) });
  const total = (rows ?? []).reduce(
    (a, r) => ({
      gross: a.gross + r.amount_cents,
      fee: a.fee + r.commission_cents,
      net: a.net + r.net_cents,
    }),
    { gross: 0, fee: 0, net: 0 },
  );
  const money = (c: number) => `$${(c / 100).toFixed(2)}`;
  const {
    page,
    setPage,
    pageCount,
    pageItems,
    total: rowsTotal,
    pageSize,
  } = usePagination(rows, 10);
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Gross processed" value={money(total.gross)} />
        <Stat label="Commission earned" value={money(total.fee)} />
        <Stat label="Net paid out" value={money(total.net)} />
      </div>
      <div className="rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3">Date</th>
                <th>Tenant</th>
                <th>Provider</th>
                <th>Gross</th>
                <th>Fee</th>
                <th>Net</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((p) => (
                <tr key={p.id} className="border-b border-border last:border-0">
                  <td className="p-3">{new Date(p.created_at).toLocaleDateString()}</td>
                  <td className="font-mono text-xs">{p.company_id.slice(0, 8)}</td>
                  <td className="capitalize">{p.provider}</td>
                  <td>{money(p.amount_cents)}</td>
                  <td>{money(p.commission_cents)}</td>
                  <td>{money(p.net_cents)}</td>
                  <td>
                    <span className="rounded bg-muted px-2 py-0.5 text-xs capitalize">
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))}
              {rowsTotal === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-muted-foreground">
                    No payouts yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePager
          page={page}
          pageCount={pageCount}
          total={rowsTotal}
          pageSize={pageSize}
          onPageChange={setPage}
          label="payouts"
        />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl">{value}</p>
    </div>
  );
}

function TenantsPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listTenants);
  const plansFn = useServerFn(listPlans);
  const suspend = useServerFn(setTenantSuspension);
  const setPlan = useServerFn(setTenantPlan);

  const { data: tenants } = useQuery({ queryKey: ["admin-tenants"], queryFn: () => list() });
  const { data: plans } = useQuery({ queryKey: ["plans"], queryFn: () => plansFn() });

  const suspendM = useMutation({
    mutationFn: (v: { companyId: string; suspended: boolean; reason?: string }) =>
      suspend({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-tenants"] }),
  });
  const planM = useMutation({
    mutationFn: (v: { companyId: string; planId: string }) => setPlan({ data: v }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-tenants"] }),
  });

  const { page, setPage, pageCount, pageItems, total, pageSize } = usePagination(tenants, 10);

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">Tenant</th>
              <th className="px-4 py-3">Slug</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((t) => {
              // listTenants returns the subscription as a single object
              // (the subscriptions.company_id FK is one-to-one), not an
              // array, so the [0] read was always undefined. The guard
              // keeps that exact behavior; showing the current plan
              // here needs the read fixed, which is a behavior change.
              const sub = Array.isArray(t.subscriptions) ? t.subscriptions[0] : undefined;
              return (
                <tr key={t.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-3 font-medium">{t.name}</td>
                  <td className="px-4 py-3 text-muted-foreground">{t.slug}</td>
                  <td className="px-4 py-3">
                    <select
                      aria-label={`Plan for ${t.name}`}
                      className="min-h-9 rounded border border-border bg-background px-2 text-xs"
                      value={
                        sub?.plans?.code
                          ? (plans?.find((p) => p.code === sub.plans.code)?.id ?? "")
                          : ""
                      }
                      onChange={(e) =>
                        e.target.value && planM.mutate({ companyId: t.id, planId: e.target.value })
                      }
                    >
                      <option value="">— set plan —</option>
                      {plans?.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    {t.is_suspended ? (
                      <span className="rounded bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                        Suspended
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-600">
                        Active
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() =>
                        suspendM.mutate({
                          companyId: t.id,
                          suspended: !t.is_suspended,
                          reason: t.is_suspended ? undefined : "Admin action",
                        })
                      }
                      className="inline-flex min-h-9 items-center rounded-md border border-border px-3 text-xs hover:bg-accent"
                    >
                      {t.is_suspended ? "Unsuspend" : "Suspend"}
                    </button>
                  </td>
                </tr>
              );
            })}
            {total === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                  No tenants yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePager
        page={page}
        pageCount={pageCount}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        label="tenants"
      />
    </div>
  );
}

type PlanRow = {
  id?: string;
  code: string;
  name: string;
  description?: string | null;
  price_cents: number;
  currency: string;
  is_active: boolean;
  highlight: boolean;
  sort_order: number;
  max_bookings_per_month: number | null;
  max_staff: number | null;
  max_forms: number | null;
  max_submissions_per_month: number | null;
  max_pages: number | null;
  max_locations: number | null;
  max_customers: number | null;
  max_branches: number | null;
  max_blog_posts: number | null;
  max_newsletter_subscribers: number | null;
  media_storage_mb: number | null;
  allow_remove_branding: boolean;
  allow_custom_domain: boolean;
  allow_white_label: boolean;
  allow_priority_support: boolean;
  billing_interval: "month" | "year" | "week" | "one_time";
  trial_days: number;
  stripe_price_id?: string | null;
  features: Record<string, boolean | string | number>;
};

const blankPlan = (): PlanRow => ({
  code: "",
  name: "",
  description: "",
  price_cents: 0,
  currency: "usd",
  is_active: true,
  highlight: false,
  sort_order: 0,
  max_bookings_per_month: null,
  max_staff: null,
  max_forms: null,
  max_submissions_per_month: null,
  max_pages: null,
  max_locations: null,
  max_customers: null,
  max_branches: null,
  max_blog_posts: null,
  max_newsletter_subscribers: null,
  media_storage_mb: null,
  allow_remove_branding: false,
  allow_custom_domain: false,
  allow_white_label: false,
  allow_priority_support: false,
  billing_interval: "month",
  trial_days: 0,
  stripe_price_id: "",
  features: {},
});

function PlansPanel() {
  const qc = useQueryClient();
  const listAll = useServerFn(listAllPlans);
  const upFn = useServerFn(upsertPlan);
  const delFn = useServerFn(deletePlan);
  const { data: plans } = useQuery({ queryKey: ["all-plans"], queryFn: () => listAll() });
  const [editing, setEditing] = useState<PlanRow | null>(null);

  const save = useMutation({
    mutationFn: (p: PlanRow) => upFn({ data: p }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["all-plans"] });
      setEditing(null);
    },
  });
  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["all-plans"] }),
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={() => setEditing(blankPlan())}
          className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground"
        >
          New plan
        </button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {plans?.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border bg-card p-5 ${p.highlight ? "border-primary" : "border-border"}`}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs uppercase text-muted-foreground">{p.code}</p>
                <h3 className="mt-1 font-display text-xl">{p.name}</h3>
              </div>
              {!p.is_active && <span className="rounded bg-muted px-2 py-0.5 text-xs">Hidden</span>}
            </div>
            <p className="mt-2 text-2xl font-semibold">
              ${(p.price_cents / 100).toFixed(0)}
              <span className="text-sm font-normal text-muted-foreground">
                /{p.billing_interval ?? "month"}
              </span>
              {p.trial_days !== null && p.trial_days > 0 && (
                <span className="ml-2 text-xs text-primary">· {p.trial_days}d trial</span>
              )}
            </p>
            {p.description && <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>}
            <ul className="mt-4 space-y-1 text-xs text-muted-foreground">
              <li>Bookings/mo: {p.max_bookings_per_month ?? "∞"}</li>
              <li>
                Staff: {p.max_staff ?? "∞"} · Branches: {p.max_branches ?? "∞"}
              </li>
              <li>
                Customers: {p.max_customers ?? "∞"} · Locations: {p.max_locations ?? "∞"}
              </li>
              <li>
                Pages: {p.max_pages ?? "∞"} · Blog: {p.max_blog_posts ?? "∞"}
              </li>
              <li>
                Forms: {p.max_forms ?? "∞"} · Submissions/mo: {p.max_submissions_per_month ?? "∞"}
              </li>
              <li>Newsletter subs: {p.max_newsletter_subscribers ?? "∞"}</li>
              <li>Media storage: {p.media_storage_mb ? `${p.media_storage_mb} MB` : "∞"}</li>
              <li className="pt-1 text-foreground/70">
                {p.allow_remove_branding ? "✓" : "·"} Remove branding{"  "}
                {p.allow_custom_domain ? "✓" : "·"} Custom domain{"  "}
                {p.allow_white_label ? "✓" : "·"} White-label{"  "}
                {p.allow_priority_support ? "✓" : "·"} Priority support
              </li>
            </ul>
            <div className="mt-4 flex gap-3">
              {/* listAllPlans returns the plans Row (billing_interval:
                  string, features: Json, trial_days nullable); PlanRow is
                  the editor's mirror of the same row — the column only
                  ever holds the four enum values and the record features
                  the upsert writes. */}
              <button
                onClick={() => setEditing(p as unknown as PlanRow)}
                className="text-xs underline"
              >
                Edit
              </button>
              <button
                onClick={() => confirm(`Delete plan "${p.name}"?`) && del.mutate(p.id)}
                className="text-xs text-destructive underline"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <PlanEditor
          plan={editing}
          onClose={() => setEditing(null)}
          onSave={(p) => save.mutate(p)}
          saving={save.isPending}
        />
      )}
    </div>
  );
}

function PlanEditor({
  plan,
  onClose,
  onSave,
  saving,
}: {
  plan: PlanRow;
  onClose: () => void;
  onSave: (p: PlanRow) => void;
  saving: boolean;
}) {
  const [p, setP] = useState<PlanRow>(plan);
  const set = <K extends keyof PlanRow>(k: K, v: PlanRow[K]) => setP({ ...p, [k]: v });
  const num = (v: string): number | null => (v === "" ? null : Math.max(0, parseInt(v, 10) || 0));
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {p.id ? "Edit plan" : "New plan"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <L label="Code">
            <input
              className="i"
              value={p.code}
              onChange={(e) =>
                set("code", e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))
              }
            />
          </L>
          <L label="Name">
            <input className="i" value={p.name} onChange={(e) => set("name", e.target.value)} />
          </L>
          <L label="Price (cents)">
            <input
              type="number"
              className="i"
              value={p.price_cents}
              onChange={(e) => set("price_cents", parseInt(e.target.value || "0", 10))}
            />
          </L>
          <L label="Currency">
            <input
              className="i"
              value={p.currency}
              onChange={(e) => set("currency", e.target.value.toLowerCase())}
              maxLength={3}
            />
          </L>
          <L label="Sort order">
            <input
              type="number"
              className="i"
              value={p.sort_order}
              onChange={(e) => set("sort_order", parseInt(e.target.value || "0", 10))}
            />
          </L>
          <L label="Description" full>
            <textarea
              className="i h-20"
              value={p.description ?? ""}
              onChange={(e) => set("description", e.target.value)}
            />
          </L>
          <L label="Max bookings/mo">
            <input
              className="i"
              placeholder="∞"
              value={p.max_bookings_per_month ?? ""}
              onChange={(e) => set("max_bookings_per_month", num(e.target.value))}
            />
          </L>
          <L label="Max staff">
            <input
              className="i"
              placeholder="∞"
              value={p.max_staff ?? ""}
              onChange={(e) => set("max_staff", num(e.target.value))}
            />
          </L>
          <L label="Max forms">
            <input
              className="i"
              placeholder="∞"
              value={p.max_forms ?? ""}
              onChange={(e) => set("max_forms", num(e.target.value))}
            />
          </L>
          <L label="Max submissions/mo">
            <input
              className="i"
              placeholder="∞"
              value={p.max_submissions_per_month ?? ""}
              onChange={(e) => set("max_submissions_per_month", num(e.target.value))}
            />
          </L>
          <L label="Max pages">
            <input
              className="i"
              placeholder="∞"
              value={p.max_pages ?? ""}
              onChange={(e) => set("max_pages", num(e.target.value))}
            />
          </L>
          <L label="Max locations">
            <input
              className="i"
              placeholder="∞"
              value={p.max_locations ?? ""}
              onChange={(e) => set("max_locations", num(e.target.value))}
            />
          </L>
          <L label="Max customers">
            <input
              className="i"
              placeholder="∞"
              value={p.max_customers ?? ""}
              onChange={(e) => set("max_customers", num(e.target.value))}
            />
          </L>
          <L label="Max branches">
            <input
              className="i"
              placeholder="∞"
              value={p.max_branches ?? ""}
              onChange={(e) => set("max_branches", num(e.target.value))}
            />
          </L>
          <L label="Max blog posts">
            <input
              className="i"
              placeholder="∞"
              value={p.max_blog_posts ?? ""}
              onChange={(e) => set("max_blog_posts", num(e.target.value))}
            />
          </L>
          <L label="Max newsletter subscribers">
            <input
              className="i"
              placeholder="∞"
              value={p.max_newsletter_subscribers ?? ""}
              onChange={(e) => set("max_newsletter_subscribers", num(e.target.value))}
            />
          </L>
          <L label="Media storage (MB)">
            <input
              className="i"
              placeholder="∞"
              value={p.media_storage_mb ?? ""}
              onChange={(e) => set("media_storage_mb", num(e.target.value))}
            />
          </L>
          <L label="Billing interval">
            <select
              className="i"
              value={p.billing_interval}
              onChange={(e) =>
                set("billing_interval", e.target.value as PlanRow["billing_interval"])
              }
            >
              <option value="month">Monthly</option>
              <option value="year">Yearly</option>
              <option value="week">Weekly</option>
              <option value="one_time">One-time</option>
            </select>
          </L>
          <L label="Trial days">
            <input
              type="number"
              className="i"
              value={p.trial_days}
              onChange={(e) => set("trial_days", parseInt(e.target.value || "0", 10))}
            />
          </L>
          <L label="Stripe price ID" full>
            <input
              className="i"
              placeholder="price_xxx"
              value={p.stripe_price_id ?? ""}
              onChange={(e) => set("stripe_price_id", e.target.value)}
            />
          </L>
          <div className="sm:col-span-2 grid grid-cols-2 gap-2 rounded border border-border p-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={p.allow_remove_branding}
                onChange={(e) => set("allow_remove_branding", e.target.checked)}
              />
              Allow remove branding
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={p.allow_custom_domain}
                onChange={(e) => set("allow_custom_domain", e.target.checked)}
              />
              Allow custom domain
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={p.allow_white_label}
                onChange={(e) => set("allow_white_label", e.target.checked)}
              />
              White-label
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={p.allow_priority_support}
                onChange={(e) => set("allow_priority_support", e.target.checked)}
              />
              Priority support
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={p.is_active}
              onChange={(e) => set("is_active", e.target.checked)}
            />
            Active
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={p.highlight}
              onChange={(e) => set("highlight", e.target.checked)}
            />
            Featured
          </label>

          <L label="Feature flags JSON" full>
            <textarea
              className="i h-24 font-mono text-xs"
              defaultValue={JSON.stringify(p.features ?? {}, null, 2)}
              onBlur={(e) => {
                try {
                  set("features", JSON.parse(e.target.value || "{}"));
                } catch {
                  /* ignore */
                }
              }}
            />
          </L>
        </div>
        <DialogFooter className="mt-5">
          <button onClick={onClose} className="rounded border border-border px-4 py-2 text-sm">
            Cancel
          </button>
          <button
            onClick={() => onSave(p)}
            disabled={saving}
            className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground"
          >
            {saving ? "Saving…" : "Save plan"}
          </button>
        </DialogFooter>
        <style>{`.i{width:100%;border:1px solid hsl(var(--border));background:hsl(var(--background));padding:0.4rem 0.6rem;border-radius:.375rem;font-size:.875rem}`}</style>
      </DialogContent>
    </Dialog>
  );
}

function L({
  label,
  full,
  children,
}: {
  label: string;
  full?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className={`block ${full ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function AuditPanel() {
  const auditFn = useServerFn(listAuditLog);
  const { data: log } = useQuery({ queryKey: ["audit-log"], queryFn: () => auditFn() });
  const { page, setPage, pageCount, pageItems, total, pageSize } = usePagination(log, 20);
  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Metadata</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.map((row) => (
              <tr key={row.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3 text-muted-foreground">
                  {new Date(row.created_at).toLocaleString()}
                </td>
                <td className="px-4 py-3 font-mono text-xs">{row.action}</td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {row.target_type} {row.target_id?.slice(0, 8)}
                </td>
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {JSON.stringify(row.metadata)}
                </td>
              </tr>
            ))}
            {total === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-center text-muted-foreground">
                  No activity yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePager
        page={page}
        pageCount={pageCount}
        total={total}
        pageSize={pageSize}
        onPageChange={setPage}
        label="events"
      />
    </div>
  );
}

function TestimonialsPanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(listAllTestimonials);
  const upsertFn = useServerFn(upsertTestimonial);
  const deleteFn = useServerFn(deleteTestimonial);
  const { data: items = [] } = useQuery({
    queryKey: ["admin-testimonials"],
    queryFn: () => listFn(),
  });

  const save = useMutation({
    mutationFn: (data: NonNullable<Parameters<typeof upsertFn>[0]>["data"]) => upsertFn({ data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-testimonials"] }),
  });
  const remove = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-testimonials"] }),
  });

  const [draft, setDraft] = useState({
    quote: "",
    author_name: "",
    author_role: "",
    author_avatar_url: "",
    rating: 5,
    is_published: true,
    sort_order: 0,
  });

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5">
        <h2 className="mb-3 font-medium">Add testimonial</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            className="rounded border border-border bg-background px-3 py-2 text-sm sm:col-span-2"
            placeholder="Quote"
            value={draft.quote}
            onChange={(e) => setDraft({ ...draft, quote: e.target.value })}
          />
          <input
            className="rounded border border-border bg-background px-3 py-2 text-sm"
            placeholder="Author name"
            value={draft.author_name}
            onChange={(e) => setDraft({ ...draft, author_name: e.target.value })}
          />
          <input
            className="rounded border border-border bg-background px-3 py-2 text-sm"
            placeholder="Author role (e.g. Owner, Halo Studio)"
            value={draft.author_role}
            onChange={(e) => setDraft({ ...draft, author_role: e.target.value })}
          />
          <input
            className="rounded border border-border bg-background px-3 py-2 text-sm"
            placeholder="Avatar URL (optional)"
            value={draft.author_avatar_url}
            onChange={(e) => setDraft({ ...draft, author_avatar_url: e.target.value })}
          />
          <div className="flex items-center gap-3">
            <label className="text-xs text-muted-foreground">Rating</label>
            <input
              type="number"
              min={1}
              max={5}
              className="w-20 rounded border border-border bg-background px-2 py-2 text-sm"
              value={draft.rating}
              onChange={(e) => setDraft({ ...draft, rating: Number(e.target.value) })}
            />
            <label className="text-xs text-muted-foreground">Order</label>
            <input
              type="number"
              className="w-20 rounded border border-border bg-background px-2 py-2 text-sm"
              value={draft.sort_order}
              onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) })}
            />
            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={draft.is_published}
                onChange={(e) => setDraft({ ...draft, is_published: e.target.checked })}
              />
              Published
            </label>
          </div>
        </div>
        <div className="mt-3 flex justify-end">
          <button
            onClick={() => {
              if (!draft.quote || !draft.author_name) return;
              save.mutate(draft);
              setDraft({
                quote: "",
                author_name: "",
                author_role: "",
                author_avatar_url: "",
                rating: 5,
                is_published: true,
                sort_order: 0,
              });
            }}
            disabled={save.isPending}
            className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground"
          >
            {save.isPending ? "Saving…" : "Add"}
          </button>
        </div>
      </div>

      <div className="space-y-3">
        {items.map((it) => (
          <div key={it.id} className="rounded-xl border border-border bg-card p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <textarea
                className="rounded border border-border bg-background px-3 py-2 text-sm sm:col-span-2"
                rows={2}
                defaultValue={it.quote}
                onBlur={(e) => save.mutate({ ...it, quote: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-3 py-2 text-sm"
                defaultValue={it.author_name}
                onBlur={(e) => save.mutate({ ...it, author_name: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-3 py-2 text-sm"
                defaultValue={it.author_role ?? ""}
                onBlur={(e) => save.mutate({ ...it, author_role: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-3 py-2 text-sm"
                placeholder="Avatar URL"
                defaultValue={it.author_avatar_url ?? ""}
                onBlur={(e) => save.mutate({ ...it, author_avatar_url: e.target.value })}
              />
              <div className="flex items-center gap-3 sm:col-span-2">
                <label className="text-xs text-muted-foreground">Rating</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  className="w-20 rounded border border-border bg-background px-2 py-2 text-sm"
                  defaultValue={it.rating}
                  onBlur={(e) => save.mutate({ ...it, rating: Number(e.target.value) })}
                />
                <label className="text-xs text-muted-foreground">Order</label>
                <input
                  type="number"
                  className="w-20 rounded border border-border bg-background px-2 py-2 text-sm"
                  defaultValue={it.sort_order}
                  onBlur={(e) => save.mutate({ ...it, sort_order: Number(e.target.value) })}
                />
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    defaultChecked={it.is_published}
                    onChange={(e) => save.mutate({ ...it, is_published: e.target.checked })}
                  />
                  Published
                </label>
                <button
                  onClick={() => {
                    if (confirm("Delete this testimonial?")) remove.mutate(it.id);
                  }}
                  className="ml-auto rounded border border-border px-3 py-1.5 text-xs text-destructive"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
        {items.length === 0 && (
          <div className="rounded-xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
            No testimonials yet.
          </div>
        )}
      </div>
    </div>
  );
}

function SettingsPanel() {
  const qc = useQueryClient();
  const list = useServerFn(listPlatformSettings);
  const save = useServerFn(upsertPlatformSetting);
  const remove = useServerFn(deletePlatformSetting);
  const seed = useServerFn(seedPlatformSettings);
  const seedMut = useMutation({
    mutationFn: () => seed(),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["platform-settings"] });
      alert(`Seeded ${r?.inserted ?? 0} new keys.`);
    },
  });
  const { data: items = [], isLoading } = useQuery({
    queryKey: ["platform-settings"],
    queryFn: () => list(),
    refetchInterval: 10_000,
  });
  const saveMut = useMutation({
    mutationFn: (input: {
      key: string;
      value: string;
      is_secret?: boolean;
      category?: string;
      description?: string;
    }) => save({ data: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-settings"] }),
  });
  const delMut = useMutation({
    mutationFn: (key: string) => remove({ data: { key } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["platform-settings"] }),
  });

  const [draft, setDraft] = useState<Record<string, string>>({});
  const [reveal, setReveal] = useState<Record<string, boolean>>({});
  const [newRow, setNewRow] = useState({
    key: "",
    value: "",
    category: "general",
    is_secret: false,
    description: "",
  });

  const testAi = useServerFn(testAiProviderConnection);
  const [aiTestResult, setAiTestResult] = useState<
    Awaited<ReturnType<typeof testAi>> | { ok: false; error: string } | null
  >(null);
  const testAiMut = useMutation({
    mutationFn: () => testAi(),
    onSuccess: (res) => setAiTestResult(res),
    onError: (err) =>
      setAiTestResult({ ok: false, error: err instanceof Error ? err.message : "Failed" }),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading settings…</p>;

  const groups = items.reduce<Record<string, (typeof items)[number][]>>((acc, it) => {
    (acc[it.category] ||= []).push(it);
    return acc;
  }, {});

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">
        <p className="max-w-2xl">
          Edit runtime configuration. Values are read by the server with a 10-second cache, so
          changes propagate within seconds without a redeploy. Secret values are masked; type a new
          value and Save to overwrite. Infra keys (database, Supabase, service role) stay in the
          deployment environment.
        </p>
        <button
          type="button"
          className="rounded bg-foreground px-3 py-1.5 text-xs text-background disabled:opacity-50"
          disabled={seedMut.isPending}
          onClick={() => seedMut.mutate()}
        >
          {seedMut.isPending ? "Seeding…" : "Seed default keys"}
        </button>
      </div>

      {/* Track 2: AI Autonomous Agent Configuration & Connection Health Probe */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg">AI Provider & Autonomous Agent Status</h3>
            <p className="text-xs text-muted-foreground">
              Routed through the LiteLLM gateway when configured (Claude, ChatGPT, OpenRouter,
              QUE-provided credits, bring-your-own keys); otherwise direct OpenRouter. The probe
              reports the active path.
            </p>
          </div>
          <button
            type="button"
            className="rounded bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
            disabled={testAiMut.isPending}
            onClick={() => {
              setAiTestResult(null);
              testAiMut.mutate();
            }}
          >
            {testAiMut.isPending ? "Testing Connection…" : "Test AI Connection"}
          </button>
        </div>

        {aiTestResult && (
          <div
            className={`rounded-lg border p-3 text-xs ${
              aiTestResult.ok
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            }`}
          >
            {aiTestResult.ok ? (
              <div className="space-y-1">
                <div className="font-semibold flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block" />
                  Connection Successful!{" "}
                  {aiTestResult.provider === "gateway" ? "LiteLLM gateway" : "Direct OpenRouter"} is
                  active.
                </div>
                <div>
                  Chat Model: <span className="font-mono">{aiTestResult.chatModel}</span> (
                  {aiTestResult.chatLatencyMs}ms)
                </div>
                <div>
                  Embedding Model: <span className="font-mono">{aiTestResult.embeddingModel}</span>{" "}
                  ({aiTestResult.embeddingLatencyMs}ms)
                </div>
                {aiTestResult.sampleResponse && (
                  <div className="text-[11px] opacity-80">
                    Sample reply: {aiTestResult.sampleResponse}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1">
                <div className="font-semibold flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-destructive inline-block" />
                  Connection Failed
                </div>
                <div className="font-mono text-[11px]">{aiTestResult.error}</div>
              </div>
            )}
          </div>
        )}
      </div>

      <GatewayPanel />

      {Object.entries(groups).map(([cat, rows]) => (
        <div key={cat} className="space-y-2">
          <h3 className="font-display text-lg capitalize">{cat}</h3>
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2">Key</th>
                  <th className="px-3 py-2">Value</th>
                  <th className="px-3 py-2 w-40">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((it) => {
                  const isSecret = it.is_secret;
                  const showReveal = reveal[it.key];
                  const current =
                    draft[it.key] ?? (isSecret && !showReveal ? "" : (it.value ?? ""));
                  return (
                    <tr key={it.key} className="border-t border-border">
                      <td className="px-3 py-2 align-top">
                        <div className="font-mono text-xs">{it.key}</div>
                        {it.description && (
                          <div className="mt-1 text-xs text-muted-foreground">{it.description}</div>
                        )}
                        {isSecret && (
                          <span className="mt-1 inline-block rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] uppercase text-amber-600">
                            secret
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <input
                          type={isSecret && !showReveal ? "password" : "text"}
                          className="w-full rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                          placeholder={
                            isSecret && it.has_value ? "•••••••• (set — type to replace)" : ""
                          }
                          value={current}
                          onChange={(e) => setDraft((d) => ({ ...d, [it.key]: e.target.value }))}
                        />
                      </td>
                      <td className="px-3 py-2 align-top">
                        <div className="flex flex-wrap gap-1">
                          {isSecret && (
                            <button
                              type="button"
                              className="rounded border border-border px-2 py-1 text-xs"
                              onClick={() => setReveal((r) => ({ ...r, [it.key]: !r[it.key] }))}
                            >
                              {showReveal ? "Hide" : "Show"}
                            </button>
                          )}
                          <button
                            type="button"
                            className="rounded bg-foreground px-2 py-1 text-xs text-background disabled:opacity-50"
                            disabled={draft[it.key] === undefined || saveMut.isPending}
                            onClick={() => {
                              saveMut.mutate({ key: it.key, value: draft[it.key] ?? "" });
                              setDraft((d) => {
                                const n = { ...d };
                                delete n[it.key];
                                return n;
                              });
                            }}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="rounded border border-border px-2 py-1 text-xs text-destructive"
                            onClick={() => {
                              if (confirm(`Delete ${it.key}?`)) delMut.mutate(it.key);
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <div className="rounded-xl border border-border bg-card p-4">
        <h3 className="font-display text-lg">Add new setting</h3>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input
            className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
            placeholder="KEY_NAME"
            value={newRow.key}
            onChange={(e) => setNewRow({ ...newRow, key: e.target.value.toUpperCase() })}
          />
          <input
            className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
            placeholder="Value"
            value={newRow.value}
            onChange={(e) => setNewRow({ ...newRow, value: e.target.value })}
          />
          <input
            className="rounded border border-border bg-background px-2 py-1.5 text-xs"
            placeholder="Category"
            value={newRow.category}
            onChange={(e) => setNewRow({ ...newRow, category: e.target.value })}
          />
          <input
            className="rounded border border-border bg-background px-2 py-1.5 text-xs"
            placeholder="Description"
            value={newRow.description}
            onChange={(e) => setNewRow({ ...newRow, description: e.target.value })}
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={newRow.is_secret}
              onChange={(e) => setNewRow({ ...newRow, is_secret: e.target.checked })}
            />{" "}
            Secret value (mask)
          </label>
        </div>
        <button
          className="mt-3 rounded bg-foreground px-3 py-1.5 text-sm text-background disabled:opacity-50"
          disabled={!newRow.key || saveMut.isPending}
          onClick={() => {
            saveMut.mutate(newRow);
            setNewRow({
              key: "",
              value: "",
              category: "general",
              is_secret: false,
              description: "",
            });
          }}
        >
          Add setting
        </button>
      </div>
    </div>
  );
}

function GatewayPanel() {
  const qc = useQueryClient();
  const getState = useServerFn(getGatewayConsoleState);
  const addModel = useServerFn(addGatewayModelFn);
  const delModel = useServerFn(deleteGatewayModelFn);
  const grant = useServerFn(grantCompanyCreditFn);
  const revoke = useServerFn(revokeCompanyKeyFn);
  const setModels = useServerFn(setCompanyAiModelsFn);
  const { data: state, isLoading } = useQuery({
    queryKey: ["gateway-console-state"],
    queryFn: () => getState(),
    refetchInterval: 30_000,
  });
  const [notice, setNotice] = useState<string | null>(null);
  const [modelForm, setModelForm] = useState({
    modelName: "",
    providerModel: "",
    apiKey: "",
    apiBase: "",
    customProvider: "",
  });
  const [grantForm, setGrantForm] = useState({ companyId: "", budgetUsd: "" });
  const [overrideForm, setOverrideForm] = useState({
    companyId: "",
    chatModel: "",
    embeddingModel: "",
  });
  const invalidate = () => qc.invalidateQueries({ queryKey: ["gateway-console-state"] });
  const addMut = useMutation({
    mutationFn: (input: {
      modelName: string;
      providerModel: string;
      apiKey: string;
      apiBase?: string | null;
      customProvider?: string | null;
    }) => addModel({ data: input }),
    onSuccess: (r) => {
      setNotice(`Model ${r?.modelName} added to the gateway.`);
      setModelForm({
        modelName: "",
        providerModel: "",
        apiKey: "",
        apiBase: "",
        customProvider: "",
      });
      invalidate();
    },
    onError: (err) =>
      setNotice(err instanceof Error ? err.message || "Add model failed" : "Add model failed"),
  });
  const delMut = useMutation({
    mutationFn: (modelId: string) => delModel({ data: { modelId } }),
    onSuccess: () => {
      setNotice("Model deleted from the gateway.");
      invalidate();
    },
    onError: (err) =>
      setNotice(
        err instanceof Error ? err.message || "Delete model failed" : "Delete model failed",
      ),
  });
  const grantMut = useMutation({
    mutationFn: (input: { companyId: string; budgetUsd: number }) => grant({ data: input }),
    onSuccess: (r) => {
      setNotice(
        `Credit granted: $${r?.budgetUsd} budget${r?.previousKeyOrphaned ? " (previous undecryptable key could not be revoked; it stays orphaned in the gateway)" : ""}.`,
      );
      invalidate();
    },
    onError: (err) =>
      setNotice(err instanceof Error ? err.message || "Grant failed" : "Grant failed"),
  });
  const revokeMut = useMutation({
    mutationFn: (companyId: string) => revoke({ data: { companyId } }),
    onSuccess: () => {
      setNotice("Company key revoked.");
      invalidate();
    },
    onError: (err) =>
      setNotice(err instanceof Error ? err.message || "Revoke failed" : "Revoke failed"),
  });
  const modelsMut = useMutation({
    mutationFn: (input: {
      companyId: string;
      chatModel: string | null;
      embeddingModel: string | null;
    }) => setModels({ data: input }),
    onSuccess: () => {
      setNotice("Company models saved.");
      invalidate();
    },
    onError: (err) =>
      setNotice(err instanceof Error ? err.message || "Save failed" : "Save failed"),
  });

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading gateway state…</p>;

  return (
    <div className="rounded-xl border border-border bg-card p-5 space-y-4">
      <div>
        <h3 className="font-display text-lg">LiteLLM Gateway &amp; AI Credits</h3>
        <p className="text-xs text-muted-foreground">
          {state?.gatewayConfigured
            ? state.live
              ? "Gateway is live. Provider models below are served through it; per-company credit grants create LiteLLM virtual keys with budgets."
              : "Gateway is configured (AI_GATEWAY_URL) but unreachable. Check the gateway deployment."
            : "No gateway configured (AI_GATEWAY_URL unset): QUE uses direct OpenRouter. Set the gateway URL in the deployment environment to enable routing, credits, and bring-your-own keys."}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Platform defaults — chat: <span className="font-mono">{state?.platformChatModel}</span> ·
          embedding: <span className="font-mono">{state?.platformEmbeddingModel}</span>
        </p>
      </div>

      {notice && (
        <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">{notice}</div>
      )}

      {state?.gatewayConfigured && state.live && (
        <>
          <div className="space-y-2">
            <h4 className="text-sm font-medium">Gateway models</h4>
            {state.models.length === 0 ? (
              <p className="text-xs text-muted-foreground">No deployments. Add one below.</p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Provider model</th>
                      <th className="px-3 py-2">API base</th>
                      <th className="px-3 py-2 w-24">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.models.map((m) => (
                      <tr key={m.id} className="border-t border-border">
                        <td className="px-3 py-2 font-mono text-xs">{m.name}</td>
                        <td className="px-3 py-2 font-mono text-xs">{m.providerModel}</td>
                        <td className="px-3 py-2 font-mono text-xs">{m.apiBase ?? "—"}</td>
                        <td className="px-3 py-2">
                          <button
                            type="button"
                            className="rounded border border-border px-2 py-1 text-xs text-destructive"
                            onClick={() => {
                              if (confirm(`Delete gateway model ${m.name}?`)) delMut.mutate(m.id);
                            }}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Model name (e.g. gpt-4o-mini)"
                value={modelForm.modelName}
                onChange={(e) => setModelForm({ ...modelForm, modelName: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Provider model (e.g. openai/gpt-4o-mini)"
                value={modelForm.providerModel}
                onChange={(e) => setModelForm({ ...modelForm, providerModel: e.target.value })}
              />
              <input
                type="password"
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Provider API key"
                value={modelForm.apiKey}
                onChange={(e) => setModelForm({ ...modelForm, apiKey: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="API base (optional, custom endpoints)"
                value={modelForm.apiBase}
                onChange={(e) => setModelForm({ ...modelForm, apiBase: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Provider (optional, e.g. anthropic)"
                value={modelForm.customProvider}
                onChange={(e) => setModelForm({ ...modelForm, customProvider: e.target.value })}
              />
              <button
                type="button"
                className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
                disabled={
                  addMut.isPending ||
                  !modelForm.modelName ||
                  !modelForm.providerModel ||
                  !modelForm.apiKey
                }
                onClick={() =>
                  addMut.mutate({
                    modelName: modelForm.modelName.trim(),
                    providerModel: modelForm.providerModel.trim(),
                    apiKey: modelForm.apiKey,
                    apiBase: modelForm.apiBase.trim() || null,
                    customProvider: modelForm.customProvider.trim() || null,
                  })
                }
              >
                {addMut.isPending ? "Adding…" : "Add model"}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Provider keys are stored in the gateway only, never in QUE. The gateway model name is
              what companies request; keep it identical to the provider model id when the deployment
              is the platform default.
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-medium">Per-company credits &amp; models</h4>
            {state.grants.length === 0 ? (
              <p className="text-xs text-muted-foreground">No companies yet.</p>
            ) : (
              <div className="overflow-hidden rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/30 text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Company</th>
                      <th className="px-3 py-2">Key</th>
                      <th className="px-3 py-2">Budget (USD)</th>
                      <th className="px-3 py-2">Spent (USD)</th>
                      <th className="px-3 py-2">Chat model</th>
                      <th className="px-3 py-2">Embedding model</th>
                      <th className="px-3 py-2">BYO</th>
                      <th className="px-3 py-2 w-28">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.grants.map((g) => (
                      <tr key={g.companyId} className="border-t border-border">
                        <td className="px-3 py-2">{g.companyName ?? g.companyId.slice(0, 8)}</td>
                        <td className="px-3 py-2 font-mono text-xs">{g.keyPrefix ?? "—"}</td>
                        <td className="px-3 py-2">{g.creditBudget ?? "—"}</td>
                        <td className="px-3 py-2">{g.spend ?? "—"}</td>
                        <td className="px-3 py-2 font-mono text-xs">{g.chatModel ?? "default"}</td>
                        <td className="px-3 py-2 font-mono text-xs">
                          {g.embeddingModel ?? "default"}
                        </td>
                        <td className="px-3 py-2 text-xs">{g.byoProvider ?? "—"}</td>
                        <td className="px-3 py-2">
                          {g.keyPrefix && (
                            <button
                              type="button"
                              className="rounded border border-border px-2 py-1 text-xs text-destructive"
                              onClick={() => {
                                if (
                                  confirm(
                                    `Revoke the AI key for ${g.companyName ?? g.companyId.slice(0, 8)}?`,
                                  )
                                )
                                  revokeMut.mutate(g.companyId);
                              }}
                            >
                              Revoke key
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <select
                className="rounded border border-border bg-background px-2 py-1.5 text-xs"
                value={grantForm.companyId}
                onChange={(e) => setGrantForm({ ...grantForm, companyId: e.target.value })}
              >
                <option value="">Select company…</option>
                {state.grants.map((g) => (
                  <option key={g.companyId} value={g.companyId}>
                    {g.companyName ?? g.companyId.slice(0, 8)}
                  </option>
                ))}
              </select>
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Budget USD"
                inputMode="decimal"
                value={grantForm.budgetUsd}
                onChange={(e) => setGrantForm({ ...grantForm, budgetUsd: e.target.value })}
              />
              <button
                type="button"
                className="rounded bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
                disabled={
                  grantMut.isPending || !grantForm.companyId || !(Number(grantForm.budgetUsd) > 0)
                }
                onClick={() =>
                  grantMut.mutate({
                    companyId: grantForm.companyId,
                    budgetUsd: Number(grantForm.budgetUsd),
                  })
                }
              >
                {grantMut.isPending ? "Granting…" : "Grant / update budget"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <select
                className="rounded border border-border bg-background px-2 py-1.5 text-xs"
                value={overrideForm.companyId}
                onChange={(e) =>
                  setOverrideForm({
                    ...overrideForm,
                    companyId: e.target.value,
                  })
                }
              >
                <option value="">Select company…</option>
                {state.grants.map((g) => (
                  <option key={g.companyId} value={g.companyId}>
                    {g.companyName ?? g.companyId.slice(0, 8)}
                  </option>
                ))}
              </select>
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Chat model (empty = platform default)"
                value={overrideForm.chatModel}
                onChange={(e) => setOverrideForm({ ...overrideForm, chatModel: e.target.value })}
              />
              <input
                className="rounded border border-border bg-background px-2 py-1.5 font-mono text-xs"
                placeholder="Embedding model (empty = platform default)"
                value={overrideForm.embeddingModel}
                onChange={(e) =>
                  setOverrideForm({
                    ...overrideForm,
                    embeddingModel: e.target.value,
                  })
                }
              />
              <button
                type="button"
                className="rounded bg-foreground px-3 py-1.5 text-xs text-background disabled:opacity-50"
                disabled={modelsMut.isPending || !overrideForm.companyId}
                onClick={() =>
                  modelsMut.mutate({
                    companyId: overrideForm.companyId,
                    chatModel: overrideForm.chatModel.trim() || null,
                    embeddingModel: overrideForm.embeddingModel.trim() || null,
                  })
                }
              >
                {modelsMut.isPending ? "Saving…" : "Save company models"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
