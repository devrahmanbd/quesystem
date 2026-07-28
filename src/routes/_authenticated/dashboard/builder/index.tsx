import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import {
  getBuilderQuota,
  listBuilderDocuments,
  createBuilderDocument,
  deleteBuilderDocument,
  listBuilderSites,
  createBuilderSite,
} from "@/lib/builder.functions";
import { listBuilderThemes, createBuilderFromTheme } from "@/lib/builder-themes.functions";

export const Route = createFileRoute("/_authenticated/dashboard/builder/")({
  component: BuilderIndex,
});

function BuilderIndex() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const quotaFn = useServerFn(getBuilderQuota);
  const listFn = useServerFn(listBuilderDocuments);
  const sitesFn = useServerFn(listBuilderSites);
  const createFn = useServerFn(createBuilderDocument);
  const deleteFn = useServerFn(deleteBuilderDocument);
  const createSiteFn = useServerFn(createBuilderSite);
  const themesFn = useServerFn(listBuilderThemes);
  const fromThemeFn = useServerFn(createBuilderFromTheme);

  const quota = useQuery({ queryKey: ["builder-quota"], queryFn: () => quotaFn() });
  const docs = useQuery({ queryKey: ["builder-docs"], queryFn: () => listFn() });
  const sites = useQuery({ queryKey: ["builder-sites"], queryFn: () => sitesFn() });
  const themes = useQuery({ queryKey: ["builder-themes"], queryFn: () => themesFn() });

  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState("standalone");
  const [newSiteName, setNewSiteName] = useState("");
  const [newSiteSlug, setNewSiteSlug] = useState("");

  const createDoc = useMutation({
    mutationFn: async () => createFn({ data: { name: newName, kind: newKind } }),
    onSuccess: (r) => {
      toast.success("Document created");
      setNewName("");
      qc.invalidateQueries({ queryKey: ["builder-docs"] });
      navigate({ to: "/dashboard/builder/$id", params: { id: r.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeDoc = useMutation({
    mutationFn: async (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["builder-docs"] });
    },
  });

  const createSite = useMutation({
    mutationFn: async () => createSiteFn({ data: { name: newSiteName, slug: newSiteSlug } }),
    onSuccess: () => {
      toast.success("Site created");
      setNewSiteName("");
      setNewSiteSlug("");
      qc.invalidateQueries({ queryKey: ["builder-sites"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const useTheme = useMutation({
    mutationFn: async (themeKey: string) => fromThemeFn({ data: { themeKey } }),
    onSuccess: (r) => {
      toast.success("Theme applied — opening editor");
      qc.invalidateQueries({ queryKey: ["builder-docs"] });
      navigate({ to: "/dashboard/builder/$id", params: { id: r.id } });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const q = quota.data;
  const docsUsed = docs.data?.length ?? 0;
  const sitesUsed = sites.data?.length ?? 0;
  const pagesLocked = q ? docsUsed >= q.builder_pages_max : true;
  const sitesLocked = q ? sitesUsed >= q.builder_sites_max : true;

  return (
    <DashboardShell>
      <div className="space-y-8">
        <header className="space-y-2">
          <h1 className="font-display text-3xl font-bold">Page Builder</h1>
          <p className="text-muted-foreground">
            Drag-and-drop pages, sites, and templates.{" "}
            {q ? (
              <span>
                Plan quota:{" "}
                <b>
                  {docsUsed}/{q.builder_pages_max}
                </b>{" "}
                pages,{" "}
                <b>
                  {sitesUsed}/{q.builder_sites_max}
                </b>{" "}
                sites.
              </span>
            ) : null}
          </p>
        </header>

        {q && q.builder_pages_max === 0 ? (
          <Card>
            <CardContent className="py-8 text-center">
              <p className="mb-4 text-muted-foreground">
                The visual page builder is part of Pro / Team / Enterprise plans.
              </p>
              <Button asChild>
                <Link to="/dashboard/billing">View plans</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle>New page</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-3">
                <Input
                  className="flex-1 min-w-[200px]"
                  placeholder="Page name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                />
                <select
                  className="rounded-md border bg-background px-3 text-sm"
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value)}
                >
                  <option value="standalone">Standalone page</option>
                  <option value="tenant_page">Tenant page</option>
                  <option value="site_page">Site page</option>
                  <option value="blog_archive">Blog archive</option>
                </select>
                <Button
                  disabled={!newName || pagesLocked || createDoc.isPending}
                  onClick={() => createDoc.mutate()}
                >
                  {pagesLocked ? "Quota reached" : "Create"}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Start from a theme</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="mb-4 text-sm text-muted-foreground">
                  Pre-built industry sites. Click one to clone into a new page you can edit.
                </p>
                <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {themes.data?.map((t) => (
                    <div
                      key={t.key}
                      className="rounded-lg border bg-card p-4 transition hover:border-primary/60"
                    >
                      <Badge variant="outline" className="mb-2">
                        {t.industry}
                      </Badge>
                      <h3 className="font-display text-lg font-semibold">{t.name}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">{t.tagline}</p>
                      <Button
                        size="sm"
                        className="mt-3 w-full"
                        disabled={pagesLocked || useTheme.isPending}
                        onClick={() => useTheme.mutate(t.key)}
                      >
                        {pagesLocked ? "Quota reached" : "Use this theme"}
                      </Button>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-semibold">Your pages</h2>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {docs.data?.map((d) => (
                  <Card key={d.id}>
                    <CardContent className="space-y-2 pt-6">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to="/dashboard/builder/$id"
                          params={{ id: d.id }}
                          className="font-medium hover:underline"
                        >
                          {d.name}
                        </Link>
                        <Badge variant={d.status === "published" ? "default" : "outline"}>
                          {d.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{d.kind}</p>
                      <div className="flex gap-2 pt-2">
                        <Button asChild size="sm" variant="outline">
                          <Link to="/dashboard/builder/$id" params={{ id: d.id }}>
                            Edit
                          </Link>
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => removeDoc.mutate(d.id)}>
                          Delete
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                {docs.data && docs.data.length === 0 && (
                  <p className="text-sm text-muted-foreground">
                    No pages yet — create your first one above.
                  </p>
                )}
              </div>
            </section>

            <Card>
              <CardHeader>
                <CardTitle>New thematic site</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-3">
                <Input
                  className="flex-1 min-w-[180px]"
                  placeholder="Site name"
                  value={newSiteName}
                  onChange={(e) => setNewSiteName(e.target.value)}
                />
                <Input
                  className="flex-1 min-w-[180px]"
                  placeholder="slug"
                  value={newSiteSlug}
                  onChange={(e) =>
                    setNewSiteSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))
                  }
                />
                <Button
                  disabled={!newSiteName || !newSiteSlug || sitesLocked || createSite.isPending}
                  onClick={() => createSite.mutate()}
                >
                  {sitesLocked ? "Quota reached" : "Create site"}
                </Button>
              </CardContent>
            </Card>

            <section className="space-y-3">
              <h2 className="font-display text-xl font-semibold">Your sites</h2>
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {sites.data?.map((s) => (
                  <Card key={s.id}>
                    <CardContent className="space-y-1 pt-6">
                      <div className="flex items-start justify-between">
                        <p className="font-medium">{s.name}</p>
                        <Badge variant={s.is_published ? "default" : "outline"}>
                          {s.is_published ? "Live" : "Draft"}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">/{s.slug}</p>
                    </CardContent>
                  </Card>
                ))}
                {sites.data && sites.data.length === 0 && (
                  <p className="text-sm text-muted-foreground">No sites yet.</p>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
