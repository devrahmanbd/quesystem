/**
 * Quiet Momentum dashboard reminder: Content is a compact publishing control
 * room, not a documentation index. Every card leads to an implemented,
 * permission-checked product surface; gated expansion is named honestly.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { FileText, Globe, Layers, Megaphone, ScrollText } from "@/components/icons";
import { DashboardShell } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { usePermissions } from "@/hooks/use-permissions";

export const Route = createFileRoute("/_authenticated/dashboard/content")({
  component: ContentWorkspace,
  head: () => ({
    meta: [
      { title: "Content — Que workspace" },
      {
        name: "description",
        content: "Create posts, pages, newsletters, and booking touchpoints in your Que workspace.",
      },
    ],
  }),
});

type ContentDestination = {
  to:
    | "/dashboard/cms"
    | "/dashboard/pages"
    | "/dashboard/newsletter"
    | "/dashboard/forms"
    | "/dashboard/embed";
  label: string;
  permission: "cms.manage" | "pages.manage" | "newsletter.manage" | "forms.manage" | "embed.manage";
  icon: typeof ScrollText;
  action: string;
  state: "ready" | "governed";
};

const publishDestinations: readonly ContentDestination[] = [
  {
    to: "/dashboard/cms",
    label: "Posts",
    permission: "cms.manage",
    icon: FileText,
    action: "Open posts",
    state: "ready",
  },
  {
    to: "/dashboard/pages",
    label: "Pages",
    permission: "pages.manage",
    icon: Layers,
    action: "Open pages",
    state: "ready",
  },
  {
    to: "/dashboard/newsletter",
    label: "Newsletter",
    permission: "newsletter.manage",
    icon: Megaphone,
    action: "Open newsletter",
    state: "governed",
  },
];

const bookingDestinations: readonly ContentDestination[] = [
  {
    to: "/dashboard/forms",
    label: "Forms",
    permission: "forms.manage",
    icon: ScrollText,
    action: "Open forms",
    state: "governed",
  },
  {
    to: "/dashboard/embed",
    label: "Booking embed",
    permission: "embed.manage",
    icon: Globe,
    action: "Open booking embed",
    state: "ready",
  },
];

function ContentWorkspace() {
  const { has: hasPermission, loading } = usePermissions();
  const canOpen = (destination: ContentDestination) => hasPermission(destination.permission);
  const visiblePublish = publishDestinations.filter(canOpen);
  const visibleBooking = bookingDestinations.filter(canOpen);

  return (
    <DashboardShell>
      <main
        className="mx-auto grid w-full max-w-6xl gap-6"
        aria-labelledby="content-workspace-title"
      >
        <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h1
              id="content-workspace-title"
              className="text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-3xl"
            >
              Content
            </h1>
          </div>
          {hasPermission("cms.manage") && (
            <Button asChild className="shrink-0">
              <Link to="/dashboard/cms">Create post</Link>
            </Button>
          )}
        </header>

        <ContentSection title="Publish" destinations={visiblePublish} loading={loading} />
        <ContentSection title="Capture" destinations={visibleBooking} loading={loading} />

        {!loading && visiblePublish.length + visibleBooking.length === 0 && (
          <section className="workspace-panel grid gap-3 p-5 sm:p-7" role="status">
            <h2 className="text-lg font-semibold text-foreground">Content access unavailable</h2>
            <p className="max-w-xl text-sm leading-6 text-muted-foreground">
              Ask a workspace owner for the required publishing permission.
            </p>
          </section>
        )}
      </main>
    </DashboardShell>
  );
}

function ContentSection({
  title,
  destinations,
  loading,
}: {
  title: string;
  destinations: ContentDestination[];
  loading: boolean;
}) {
  return (
    <section
      className="grid gap-4"
      aria-labelledby={`${title.toLowerCase().replaceAll(" ", "-")}-title`}
    >
      <div>
        <h2
          id={`${title.toLowerCase().replaceAll(" ", "-")}-title`}
          className="text-xl font-semibold text-foreground"
        >
          {title}
        </h2>
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {loading
          ? Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="workspace-panel h-48 animate-pulse" />
            ))
          : destinations.map((destination) => (
              <ContentDestinationCard key={destination.to} destination={destination} />
            ))}
      </div>
    </section>
  );
}

function ContentDestinationCard({ destination }: { destination: ContentDestination }) {
  const Icon = destination.icon;
  return (
    <article className="workspace-panel flex min-h-40 flex-col gap-5 p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <span
          className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary"
          aria-hidden="true"
        >
          <Icon className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
          {destination.state === "ready" ? "Available" : "Governed"}
        </span>
      </div>
      <h3 className="text-lg font-semibold text-foreground">{destination.label}</h3>
      <Button asChild variant="outline" className="mt-auto w-fit">
        <Link to={destination.to}>{destination.action}</Link>
      </Button>
    </article>
  );
}
