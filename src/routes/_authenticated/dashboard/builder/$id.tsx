import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { DashboardShell } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { getBuilderDocument } from "@/lib/builder.functions";

export const Route = createFileRoute("/_authenticated/dashboard/builder/$id")({
  component: BuilderEditor,
});

function BuilderEditor() {
  const { id } = Route.useParams();
  const fn = useServerFn(getBuilderDocument);
  const { data, isLoading, error } = useQuery({
    queryKey: ["builder-doc", id],
    queryFn: () => fn({ data: { id } }),
  });

  if (isLoading) {
    return (
      <DashboardShell>
        <p className="text-muted-foreground">Loading editor…</p>
      </DashboardShell>
    );
  }
  if (error) {
    return (
      <DashboardShell>
        <p className="text-destructive">{(error as Error).message}</p>
      </DashboardShell>
    );
  }

  const tree = data?.tree as { sections?: unknown[] };
  const sectionCount = tree?.sections?.length ?? 0;

  return (
    <DashboardShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">{data?.document.name}</h1>
            <p className="text-sm text-muted-foreground">
              {data?.document.kind} · {data?.document.status} · {sectionCount} section(s)
            </p>
          </div>
          <Button asChild variant="outline">
            <Link to="/dashboard/builder">Back to all pages</Link>
          </Button>
        </header>

        <div className="rounded-xl border-2 border-dashed border-border bg-muted/30 p-12 text-center">
          <h2 className="font-display text-xl">Drag-and-drop canvas — Phase 2</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
            The document store is wired and ready. The interactive canvas, widget library, style
            inspector, and responsive controls land in the next phases.
          </p>
        </div>
      </div>
    </DashboardShell>
  );
}
