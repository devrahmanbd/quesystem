/** Wave 2 extraction from root.tsx (behaviour preserved): tenants panel. */
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { listTenants, setTenantSuspension, listPlans, setTenantPlan } from "@/lib/admin.functions";
import { usePagination } from "@/hooks/use-pagination";
import { TablePager } from "@/components/admin/table-pager";

export function TenantsPanel() {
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
