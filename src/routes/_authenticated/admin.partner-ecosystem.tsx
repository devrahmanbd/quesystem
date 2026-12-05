import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { checkIsAdmin } from "@/lib/admin.functions";
import {
  listAllPartners,
  listAllPartnerApps,
  listAllAbuseReviews,
  getPartnerAbuseStats,
  getAppDirectory,
  getAppDirectorySummaryFn,
  resolvePartnerAbuseReview,
} from "@/lib/admin.partner.functions";

export const Route = createFileRoute("/_authenticated/admin/partner-ecosystem")({
  component: AdminPartnerEcosystemPage,
  beforeLoad: async () => {
    // Will be checked client-side; server functions enforce super_admin
  },
});

type TabType = "overview" | "partners" | "apps" | "abuse" | "directory";

function AdminPartnerEcosystemPage() {
  const [activeTab, setActiveTab] = useState<TabType>("overview");

  const access = useQuery({ queryKey: ["is-admin"], queryFn: useServerFn(checkIsAdmin) });

  const partnersFn = useServerFn(listAllPartners);
  const appsFn = useServerFn(listAllPartnerApps);
  const abuseFn = useServerFn(listAllAbuseReviews);
  const abuseStatsFn = useServerFn(getPartnerAbuseStats);
  const directoryFn = useServerFn(getAppDirectory);
  const directorySummaryFn = useServerFn(getAppDirectorySummaryFn);
  const resolveReviewFn = useServerFn(resolvePartnerAbuseReview);

  const { data: partners } = useQuery({
    queryKey: ["admin-partners"],
    queryFn: () => partnersFn({ data: { limit: 50 } }),
    enabled: !!access.data?.isAdmin,
  });

  const { data: apps } = useQuery({
    queryKey: ["admin-partner-apps"],
    queryFn: () => appsFn({ data: { limit: 50 } }),
    enabled: !!access.data?.isAdmin,
  });

  const { data: abuseReviews } = useQuery({
    queryKey: ["admin-abuse-reviews"],
    queryFn: () => abuseFn({ data: { limit: 50 } }),
    enabled: !!access.data?.isAdmin,
  });

  const { data: abuseStats } = useQuery({
    queryKey: ["admin-abuse-stats"],
    queryFn: () => abuseStatsFn(),
    enabled: !!access.data?.isAdmin,
  });

  const { data: directoryEntries } = useQuery({
    queryKey: ["admin-app-directory"],
    queryFn: () => directoryFn(),
    enabled: !!access.data?.isAdmin,
  });

  const { data: directorySummary } = useQuery({
    queryKey: ["admin-app-directory-summary"],
    queryFn: () => directorySummaryFn(),
    enabled: !!access.data?.isAdmin,
  });

  if (!access.data?.isAdmin) {
    return (
      <DashboardShell>
        <div className="p-8 text-center">
          <p className="text-foreground">Access denied. Super admin required.</p>
        </div>
      </DashboardShell>
    );
  }

  const tabs: { id: TabType; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "partners", label: "Partners" },
    { id: "apps", label: "Apps" },
    { id: "abuse", label: "Abuse Queue" },
    { id: "directory", label: "App Directory" },
  ];

  return (
    <DashboardShell>
      <div className="p-6 max-w-6xl mx-auto">
        <h1 className="text-2xl font-bold text-foreground mb-1">Partner Ecosystem</h1>
        <p className="text-sm text-muted-foreground mb-6">
          Manage partner onboarding, app registrations, abuse controls, and the internal app
          directory.
        </p>

        {/* Tabs */}
        <div className="flex gap-1 mb-6 border-b border-border">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === tab.id
                  ? "border-[#d2ff3f] text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Overview Tab */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-card border border-border rounded-lg p-4">
                <p className="text-xs text-muted-foreground mb-1">Total Partners</p>
                <p className="text-2xl font-bold text-foreground">
                  {directorySummary?.totalPartners ?? 0}
                </p>
              </div>
              <div className="bg-card border border-border rounded-lg p-4">
                <p className="text-xs text-muted-foreground mb-1">Active Apps</p>
                <p className="text-2xl font-bold text-foreground">
                  {directorySummary?.activeApps ?? 0}
                </p>
              </div>
              <div className="bg-card border border-border rounded-lg p-4">
                <p className="text-xs text-muted-foreground mb-1">Open Abuse Reviews</p>
                <p className="text-2xl font-bold text-[#ff7a59]">{abuseStats?.openCount ?? 0}</p>
              </div>
              <div className="bg-card border border-border rounded-lg p-4">
                <p className="text-xs text-muted-foreground mb-1">Avg Quota Utilization</p>
                <p className="text-2xl font-bold text-foreground">
                  {directorySummary?.averageQuotaUtilization ?? 0}%
                </p>
              </div>
            </div>

            {abuseStats && abuseStats.criticalCount > 0 && (
              <div className="bg-[#ff7a59]/10 border border-[#ff7a59]/30 rounded-lg p-4">
                <p className="text-sm text-[#ff7a59] font-medium">
                  ⚠ {abuseStats.criticalCount} critical abuse review(s) require immediate attention
                </p>
              </div>
            )}
          </div>
        )}

        {/* Partners Tab */}
        {activeTab === "partners" && (
          <div>
            {partners && partners.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        Name
                      </th>
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        Slug
                      </th>
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        Tier
                      </th>
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        Status
                      </th>
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        Created
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {partners.map((p) => (
                      <tr key={p.id} className="border-b border-border/50 hover:bg-muted/30">
                        <td className="py-2 px-3 text-foreground font-medium">{p.name}</td>
                        <td className="py-2 px-3 text-muted-foreground">{p.slug}</td>
                        <td className="py-2 px-3 text-muted-foreground">{p.tier}</td>
                        <td className="py-2 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                              p.status === "active"
                                ? "bg-emerald-400/10 text-emerald-400"
                                : p.status === "pending"
                                  ? "bg-amber-400/10 text-amber-400"
                                  : "bg-red-400/10 text-red-400"
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-muted-foreground">
                          {new Date(p.created_at).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">No partners registered yet.</p>
            )}
          </div>
        )}

        {/* Apps Tab */}
        {activeTab === "apps" && (
          <div>
            {apps && apps.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        App Name
                      </th>
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        Partner ID
                      </th>
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        Client ID
                      </th>
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        Scopes
                      </th>
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        Quota Used
                      </th>
                      <th className="text-left py-2 px-3 text-muted-foreground font-medium">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {apps.map((app) => (
                      <tr key={app.id} className="border-b border-border/50 hover:bg-muted/30">
                        <td className="py-2 px-3 text-foreground font-medium">{app.name}</td>
                        <td className="py-2 px-3 text-muted-foreground text-xs">
                          {app.partner_id.slice(0, 8)}...
                        </td>
                        <td className="py-2 px-3 text-muted-foreground text-xs">{app.client_id}</td>
                        <td className="py-2 px-3 text-muted-foreground text-xs">
                          {app.scopes.length} scopes
                        </td>
                        <td className="py-2 px-3 text-muted-foreground">
                          {app.daily_requests_used.toLocaleString()} /{" "}
                          {app.daily_quota.toLocaleString()}
                        </td>
                        <td className="py-2 px-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                              app.status === "active"
                                ? "bg-emerald-400/10 text-emerald-400"
                                : app.status === "draft"
                                  ? "bg-slate-400/10 text-slate-400"
                                  : "bg-red-400/10 text-red-400"
                            }`}
                          >
                            {app.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">No partner apps registered yet.</p>
            )}
          </div>
        )}

        {/* Abuse Queue Tab */}
        {activeTab === "abuse" && (
          <div>
            {abuseReviews && abuseReviews.length > 0 ? (
              <div className="space-y-3">
                {abuseReviews.map((review) => (
                  <div key={review.id} className="bg-card border border-border rounded-lg p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <p className="text-sm font-medium text-foreground">{review.trigger}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          App: {review.partnerAppId.slice(0, 8)}... · Created:{" "}
                          {new Date(review.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                          review.severity === "critical"
                            ? "bg-red-400/10 text-red-400"
                            : review.severity === "high"
                              ? "bg-[#ff7a59]/10 text-[#ff7a59]"
                              : "bg-amber-400/10 text-amber-400"
                        }`}
                      >
                        {review.severity}
                      </span>
                    </div>
                    <pre className="text-xs text-muted-foreground bg-muted rounded p-2 mt-2 overflow-x-auto">
                      {JSON.stringify(review.details, null, 2)}
                    </pre>
                    <div className="flex gap-2 mt-3">
                      <button
                        onClick={() =>
                          resolveReviewFn({
                            data: {
                              reviewId: review.id,
                              action: "suspend",
                              note: "Suspended via admin review",
                            },
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium bg-[#ff7a59]/10 text-[#ff7a59] border border-[#ff7a59]/30 rounded hover:bg-[#ff7a59]/20 transition-colors"
                      >
                        Suspend
                      </button>
                      <button
                        onClick={() =>
                          resolveReviewFn({
                            data: {
                              reviewId: review.id,
                              action: "dismiss",
                              note: "Dismissed as false positive",
                            },
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium bg-muted text-muted-foreground border border-border rounded hover:bg-muted/80 transition-colors"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">
                No open abuse reviews. Partner ecosystem is healthy.
              </p>
            )}
          </div>
        )}

        {/* App Directory Tab */}
        {activeTab === "directory" && (
          <div>
            {directoryEntries && directoryEntries.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2">
                {directoryEntries.map((entry) => (
                  <div key={entry.appId} className="bg-card border border-border rounded-lg p-4">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <h3 className="text-sm font-medium text-foreground">{entry.appName}</h3>
                        <p className="text-xs text-muted-foreground">by {entry.partnerName}</p>
                      </div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
                          entry.status === "active"
                            ? "bg-emerald-400/10 text-emerald-400"
                            : "bg-red-400/10 text-red-400"
                        }`}
                      >
                        {entry.status}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-2">
                      Tier: {entry.partnerTier} · Quota: {entry.quotaPercentUsed}% used
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {entry.scopes.map((scope) => (
                        <span
                          key={scope}
                          className="px-1.5 py-0.5 text-[10px] font-mono bg-muted text-muted-foreground rounded"
                        >
                          {scope}
                        </span>
                      ))}
                    </div>
                    {entry.webhookUrl && (
                      <p className="text-xs text-muted-foreground mt-2">
                        Webhook: {entry.webhookUrl}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">No apps in the directory yet.</p>
            )}
          </div>
        )}
      </div>
    </DashboardShell>
  );
}
