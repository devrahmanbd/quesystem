import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { deletePlanAdmin, listPlansAdmin, upsertPlanAdmin } from "@/lib/control-plans.functions";
import type { Json } from "@/integrations/supabase/types";

/**
 * A plan row as the matrix reads it: id/name/code plus Json features and an
 * index signature for the col:/num: cells, so a listAllPlans Row is
 * assignable.
 */
type MatrixPlan = {
  id: string;
  name: string;
  code: string;
  features?: Json | null;
  [key: string]: unknown;
};

/**
 * Faithful mirror of the upsertPlan zod input (planSchema in admin.functions:
 * defaults optional, features values boolean|string|number).
 */
type PlanSaveInput = {
  id?: string;
  code: string;
  name: string;
  description?: string | null;
  price_cents: number;
  currency?: string;
  is_active?: boolean;
  highlight?: boolean;
  sort_order?: number;
  max_bookings_per_month?: number | null;
  max_staff?: number | null;
  max_forms?: number | null;
  max_submissions_per_month?: number | null;
  max_pages?: number | null;
  max_locations?: number | null;
  max_customers?: number | null;
  max_branches?: number | null;
  max_blog_posts?: number | null;
  max_newsletter_subscribers?: number | null;
  media_storage_mb?: number | null;
  allow_remove_branding?: boolean;
  allow_custom_domain?: boolean;
  allow_white_label?: boolean;
  allow_priority_support?: boolean;
  billing_interval?: "month" | "year" | "week" | "one_time";
  trial_days?: number;
  stripe_price_id?: string | null;
  features?: Record<string, boolean | string | number>;
};

/** Narrow a plan's Json features to the record planSchema allows. */
function featureRecord(
  features: Json | null | undefined,
): Record<string, boolean | string | number> {
  if (features && typeof features === "object" && !Array.isArray(features)) {
    return features as Record<string, boolean | string | number>;
  }
  return {};
}

/**
 * Feature catalog — single source of truth for the matrix.
 * `path` formats:
 *  - "col:<column_name>"   → stored as a boolean column on `plans`
 *  - "num:<column_name>"   → stored as integer column; truthy when value > 0
 *  - "feat:<key>"          → stored inside `plans.features` jsonb
 */
type Cell = { key: string; label: string; path: string };
type Group = { title: string; cells: Cell[] };

const CATALOG: Group[] = [
  {
    title: "Page builder",
    cells: [
      { key: "core_builder", label: "Core page builder", path: "num:builder_pages_max" },
      { key: "builder_sites", label: "Multi-page sites", path: "num:builder_sites_max" },
      { key: "premium_widgets", label: "Premium widgets", path: "feat:builder_widgets_premium" },
      { key: "custom_css", label: "Custom CSS", path: "feat:builder_custom_css" },
      { key: "export", label: "Export design", path: "feat:builder_export_enabled" },
    ],
  },
  {
    title: "Themes",
    cells: [
      { key: "core_themes", label: "Core themes", path: "feat:themes_core" },
      { key: "premium_themes", label: "Premium themes", path: "feat:themes_premium" },
    ],
  },
  {
    title: "Branding",
    cells: [
      { key: "remove_branding", label: "Remove QUE branding", path: "col:allow_remove_branding" },
      { key: "custom_domain", label: "Custom domain", path: "col:allow_custom_domain" },
      { key: "white_label", label: "Full white-label", path: "col:allow_white_label" },
      { key: "priority_support", label: "Priority support", path: "col:allow_priority_support" },
    ],
  },
  {
    title: "Booking & CRM",
    cells: [
      { key: "group_bookings", label: "Group / event bookings", path: "feat:booking_group" },
      { key: "recurring", label: "Recurring bookings", path: "feat:booking_recurring" },
      { key: "round_robin", label: "Round-robin team", path: "feat:booking_round_robin" },
      { key: "routing_forms", label: "Routing forms", path: "feat:routing_forms" },
      { key: "workflows", label: "Workflows & drips", path: "feat:workflows" },
      { key: "waitlist", label: "Waitlist", path: "feat:waitlist" },
    ],
  },
  {
    title: "Integrations",
    cells: [
      { key: "google_cal", label: "Google Calendar", path: "feat:int_google_calendar" },
      { key: "ms_cal", label: "Microsoft 365 / Outlook", path: "feat:int_microsoft" },
      { key: "caldav", label: "iCal / CalDAV", path: "feat:int_caldav" },
      { key: "zoom", label: "Zoom / Meet", path: "feat:int_conferencing" },
      { key: "webhooks", label: "Outbound webhooks", path: "feat:int_webhooks" },
      { key: "zapier", label: "Zapier / Make / n8n", path: "feat:int_zapier" },
      { key: "api", label: "Public API access", path: "feat:api_access" },
    ],
  },
  {
    title: "Payments",
    cells: [
      { key: "stripe", label: "Stripe", path: "feat:pay_stripe" },
      { key: "paypal", label: "PayPal", path: "feat:pay_paypal" },
      { key: "own_gateway", label: "Bring-your-own gateway", path: "feat:pay_byo" },
      { key: "coupons", label: "Coupons & discounts", path: "feat:coupons" },
      { key: "wallet", label: "Customer wallet", path: "feat:wallet" },
    ],
  },
  {
    title: "Marketing & CMS",
    cells: [
      { key: "blog", label: "Blog / CMS", path: "num:max_blog_posts" },
      { key: "forms", label: "Forms & leads", path: "num:max_forms" },
      { key: "newsletter", label: "Newsletter", path: "num:max_newsletter_subscribers" },
      { key: "seo_panel", label: "SEO panel (Yoast-style)", path: "feat:seo_panel" },
      { key: "gtm", label: "Google Tag Manager", path: "feat:gtm" },
    ],
  },
  {
    title: "Team & enterprise",
    cells: [
      { key: "staff_seats", label: "Staff seats", path: "num:max_staff" },
      { key: "locations", label: "Branches / locations", path: "num:max_locations" },
      { key: "custom_roles", label: "Custom roles (RBAC)", path: "feat:custom_roles" },
      { key: "sso_saml", label: "SAML SSO", path: "feat:sso_saml" },
      { key: "scim", label: "SCIM provisioning", path: "feat:scim" },
      { key: "audit_log", label: "Audit log export", path: "feat:audit_export" },
    ],
  },
];

function readCell(plan: MatrixPlan, path: string): boolean {
  const [kind, key] = path.split(":");
  if (kind === "col") return !!plan?.[key];
  if (kind === "num") return Number(plan?.[key] ?? 0) > 0;
  if (kind === "feat") return !!featureRecord(plan?.features)[key];
  return false;
}

function writeCell(plan: MatrixPlan, path: string, value: boolean): PlanSaveInput {
  const [kind, key] = path.split(":");
  const features = { ...featureRecord(plan.features) };
  const next: MatrixPlan = { ...plan, features };
  if (kind === "col") next[key] = value;
  else if (kind === "num") next[key] = value ? Math.max(1, Number(plan?.[key] ?? 0) || 1) : 0;
  else if (kind === "feat") features[key] = value;
  // The copy is a full plan row with one cell flipped; it satisfies the
  // upsert input at runtime (the row came from the DB / the create literal).
  return next as PlanSaveInput;
}

export function PlanMatrixPanel() {
  const qc = useQueryClient();
  const listFn = useServerFn(listPlansAdmin);
  const saveFn = useServerFn(upsertPlanAdmin);
  const delFn = useServerFn(deletePlanAdmin);
  const { data } = useQuery({ queryKey: ["matrix-plans"], queryFn: () => listFn() });
  const plans = data?.plans ?? [];

  const [newName, setNewName] = useState("");
  const [filter, setFilter] = useState("");

  const save = useMutation({
    mutationFn: (p: PlanSaveInput) => saveFn({ data: p }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["matrix-plans"] }),
  });
  const del = useMutation({
    mutationFn: (id: string) => {
      const reason = prompt("Reason (audited). Referenced plans are archived, not deleted:") ?? "";
      return delFn({ data: { planId: id, reason } });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["matrix-plans"] }),
  });

  const filtered = useMemo(() => {
    if (!filter.trim()) return CATALOG;
    const q = filter.toLowerCase();
    return CATALOG.map((g) => ({
      ...g,
      cells: g.cells.filter(
        (c) => c.label.toLowerCase().includes(q) || g.title.toLowerCase().includes(q),
      ),
    })).filter((g) => g.cells.length);
  }, [filter]);

  function createPlan() {
    const name = newName.trim();
    if (!name) return;
    const code =
      name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40) || `plan-${Date.now()}`;
    save.mutate({
      code,
      name,
      price_cents: 0,
      currency: "usd",
      is_active: true,
      highlight: false,
      sort_order: (plans?.length ?? 0) + 1,
      billing_interval: "month",
      trial_days: 14,
      allow_remove_branding: false,
      allow_custom_domain: false,
      allow_white_label: false,
      allow_priority_support: false,
      features: {},
    });
    setNewName("");
  }

  function toggle(plan: MatrixPlan, path: string, value: boolean) {
    save.mutate(writeCell(plan, path, value));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
        <div className="flex-1 min-w-[240px]">
          <label className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
            New plan name
          </label>
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && createPlan()}
            placeholder="e.g. Growth, Pro, Enterprise"
            className="mt-1 w-full rounded border px-3 py-2 text-sm"
          />
        </div>
        <button
          onClick={createPlan}
          disabled={!newName.trim() || save.isPending}
          className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          + Create plan column
        </button>
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Filter features
          </label>
          <input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search…"
            className="mt-1 w-full rounded border px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div className="overflow-auto rounded-lg border bg-card">
        <table className="min-w-full border-collapse text-sm">
          <thead className="sticky top-0 z-10 bg-muted/60 backdrop-blur">
            <tr>
              <th className="sticky left-0 z-20 min-w-[240px] border-b border-r bg-muted/60 px-4 py-3 text-left font-medium">
                Feature
              </th>
              {plans.map((p) => (
                <th key={p.id} className="min-w-[160px] border-b px-3 py-3 text-left align-top">
                  <div className="font-semibold">{p.name}</div>
                  <div className="text-[11px] font-mono text-muted-foreground">{p.code}</div>
                  <button
                    onClick={() => confirm(`Delete plan "${p.name}"?`) && del.mutate(p.id)}
                    className="mt-1 text-[11px] text-destructive hover:underline"
                  >
                    Delete
                  </button>
                </th>
              ))}
              {plans.length === 0 && (
                <th className="px-6 py-3 text-left text-xs text-muted-foreground">
                  ← Create your first plan
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {filtered.map((group) => (
              <>
                <tr key={`g-${group.title}`} className="bg-muted/30">
                  <td
                    colSpan={plans.length + 1}
                    className="sticky left-0 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground"
                  >
                    {group.title}
                  </td>
                </tr>
                {group.cells.map((cell) => (
                  <tr key={cell.key} className="border-t hover:bg-muted/20">
                    <td className="sticky left-0 z-10 border-r bg-card px-4 py-2">
                      <div>{cell.label}</div>
                      <div className="text-[10px] font-mono text-muted-foreground">{cell.path}</div>
                    </td>
                    {plans.map((p) => {
                      const checked = readCell(p, cell.path);
                      return (
                        <td key={p.id} className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={save.isPending}
                            onChange={(e) => toggle(p, cell.path, e.target.checked)}
                            className="h-4 w-4 cursor-pointer accent-primary"
                          />
                          {cell.path.startsWith("num:") && (
                            <span className="ml-1 text-xs text-muted-foreground">
                              {String((p as Record<string, unknown>)[cell.path.slice(4)] ?? "∞")}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-muted-foreground">
        Tip: numeric quotas show their exact value; toggling off sets 0, toggling on restores at
        least 1. Use the Plans view to set exact numbers and pricing. Entitlement changes are
        audited; pricing changes create a new plan version.
      </p>
    </div>
  );
}
