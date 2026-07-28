import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { getCompanyQuotaUsage } from "@/lib/quota.functions";

const LABELS: Record<string, string> = {
  staff: "Staff",
  branches: "Branches",
  locations: "Locations",
  pages: "Pages",
  blog_posts: "Blog posts",
  forms: "Forms",
  customers: "Leads",
  newsletter_subscribers: "Subscribers",
  bookings_per_month: "Bookings / mo",
  submissions_per_month: "Submissions / mo",
};

export function QuotaPanel({ companyId }: { companyId: string }) {
  const fn = useServerFn(getCompanyQuotaUsage);
  const { data, isLoading } = useQuery({
    queryKey: ["quota-usage", companyId],
    queryFn: () => fn({ data: { companyId } }),
    enabled: !!companyId,
  });

  if (isLoading || !data)
    return <div className="text-sm text-muted-foreground">Loading usage…</div>;

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="font-medium">Plan usage</h3>
          <p className="text-xs text-muted-foreground">Current plan: {data.plan_name}</p>
        </div>
        <Link to="/dashboard/billing" className="text-xs font-medium text-primary hover:underline">
          Upgrade →
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {Object.entries(data.usage).map(([k, used]) => {
          const limit = data.limits[k];
          const pct = limit ? Math.min(100, Math.round(((used as number) / limit) * 100)) : 0;
          const over = limit != null && (used as number) >= limit;
          return (
            <div key={k} className="rounded border p-3">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-muted-foreground">{LABELS[k] ?? k}</span>
                <span className={over ? "font-semibold text-destructive" : "font-medium"}>
                  {used as number}
                  {limit != null ? `/${limit}` : ""}
                </span>
              </div>
              {limit != null && (
                <div className="mt-2 h-1.5 overflow-hidden rounded bg-muted">
                  <div
                    className={
                      over
                        ? "h-full bg-destructive"
                        : pct > 80
                          ? "h-full bg-amber-500"
                          : "h-full bg-primary"
                    }
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
