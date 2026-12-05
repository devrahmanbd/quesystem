// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { getMyCompany } from "@/lib/companies.functions";
import { SeoSettingsCenter } from "@/components/seo/seo-settings-center";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/dashboard/seo")({
  component: SeoDashboardPage,
  head: () => ({
    meta: [
      { title: "SEO Settings Center — Que workspace" },
      {
        name: "description",
        content:
          "Manage search engine optimization, meta templates, sitemaps, redirects, and robots configuration.",
      },
    ],
  }),
});

function SeoDashboardPage() {
  const { has: hasPermission, loading: isPermissionsLoading } = usePermissions();
  const getCompanyFn = useServerFn(getMyCompany);

  const { data: myCompany, isLoading: isCompanyLoading } = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getCompanyFn(),
  });

  const canManage =
    hasPermission("seo.manage") ||
    hasPermission("pages.publish") ||
    hasPermission("company.owner" as any);

  if (isCompanyLoading || isPermissionsLoading) {
    return (
      <DashboardShell>
        <div className="flex h-64 items-center justify-center text-muted-foreground text-xs font-mono">
          Loading SEO settings…
        </div>
      </DashboardShell>
    );
  }

  if (!myCompany?.id) {
    return (
      <DashboardShell>
        <div className="rounded-xl border border-border bg-card p-10 text-center space-y-2">
          <h2 className="font-display text-lg font-bold text-foreground">Workspace Required</h2>
          <p className="text-xs text-muted-foreground">
            Please select an active workspace to access SEO settings.
          </p>
        </div>
      </DashboardShell>
    );
  }

  if (!canManage) {
    return (
      <DashboardShell>
        <div className="rounded-xl border border-border bg-card p-10 text-center space-y-2">
          <h2 className="font-display text-lg font-bold text-foreground">Access Restricted</h2>
          <p className="text-xs text-muted-foreground">
            You do not have the <code>seo.manage</code> capability in this workspace.
          </p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Search Engine Optimization
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure site-wide metadata templates, XML sitemaps, URL redirects, and search engine
            directives.
          </p>
        </div>

        <SeoSettingsCenter
          companyId={myCompany.id}
          companyName={myCompany.name}
          companySlug={myCompany.slug}
          canManage={canManage}
        />
      </div>
    </DashboardShell>
  );
}
