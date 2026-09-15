// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { getMyCompany } from "@/lib/companies.functions";
import { MediaLibraryView } from "@/components/media/media-library-view";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/dashboard/media")({
  component: MediaPage,
  head: () => ({
    meta: [
      { title: "Media Library — Que workspace" },
      {
        name: "description",
        content: "Manage media files, SVGs, documents, and attachments in your Que workspace.",
      },
    ],
  }),
});

function MediaPage() {
  const { has: hasPermission } = usePermissions();
  const getCompanyFn = useServerFn(getMyCompany);

  const { data: myCompany, isLoading: isCompanyLoading } = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getCompanyFn(),
  });

  const canManage =
    hasPermission("pages.manage") ||
    hasPermission("cms.manage") ||
    hasPermission("company.owner" as any);

  if (isCompanyLoading) {
    return (
      <DashboardShell>
        <div className="flex h-64 items-center justify-center text-muted-foreground text-xs font-mono">
          Loading workspace media…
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
            Please select an active workspace to access the media library.
          </p>
        </div>
      </DashboardShell>
    );
  }

  return (
    <DashboardShell>
      <div className="p-4 sm:p-6 lg:p-8">
        <MediaLibraryView companyId={myCompany.id} />
      </div>
    </DashboardShell>
  );
}
