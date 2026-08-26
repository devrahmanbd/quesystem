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
  description: string;
  permission: "cms.manage" | "pages.manage" | "newsletter.manage" | "forms.manage" | "embed.manage";
  icon: typeof ScrollText;
  action: string;
  state: "ready" | "governed";
};

const publishDestinations: readonly ContentDestination[] = [
  {
    to: "/dashboard/cms",
    label: "Posts",
    description: "Write, revise, and publish your knowledge, updates, and articles.",
    permission: "cms.manage",
    icon: FileText,
    action: "Open posts",
    state: "ready",
  },
  {
    to: "/dashboard/pages",
    label: "Pages",
    description: "Build public pages, manage SEO, schedule publication, and restore versions.",
    permission: "pages.manage",
    icon: Layers,
    action: "Open pages",
    state: "ready",
  },
  {
    to: "/dashboard/newsletter",
    label: "Newsletter",
    description: "Review your audience, subscription state, and the supported signup touchpoint.",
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
    description: "Create tenant-scoped forms for approved workspace journeys.",
    permission: "forms.manage",
    icon: ScrollText,
    action: "Open forms",
    state: "governed",
  },
  {
    to: "/dashboard/embed",
    label: "Booking embed",
    description: "Configure the supported booking surface for an existing website.",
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
        className="mx-auto grid w-full max-w-6xl gap-8"
        aria-labelledby="content-workspace-title"
      >
        <section className="workspace-panel grid gap-5 p-5 sm:p-7">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
            <div className="max-w-2xl space-y-2">
              <p className="text-sm font-semibold text-primary">Content workspace</p>
              <h1
                id="content-workspace-title"
                className="text-3xl font-semibold tracking-[-0.03em] text-foreground sm:text-4xl"
              >
                Publish what moves bookings forward.
              </h1>
              <p className="text-base leading-7 text-muted-foreground">
                Manage posts, pages, audience touchpoints, and the approved booking surfaces from
                one calm workspace.
              </p>
            </div>
            {hasPermission("cms.manage") && (
              <Button asChild className="shrink-0">
                <Link to="/dashboard/cms">Create a post</Link>
              </Button>
            )}
          </div>
        </section>

        <ContentSection
          title="Publish"
          description="The content tools connected to your public presence."
          destinations={visiblePublish}
          loading={loading}
        />
        <ContentSection
          title="Booking touchpoints"
          description="Supported ways to place your availability in front of customers."
          destinations={visibleBooking}
          loading={loading}
        />

        {!loading && visiblePublish.length + visibleBooking.length === 0 && (
          <section className="workspace-panel grid gap-3 p-5 sm:p-7" role="status">
            <h2 className="text-lg font-semibold text-foreground">
              Content access is not available for this workspace role.
            </h2>
            <p className="max-w-xl text-sm leading-6 text-muted-foreground">
              Ask a workspace owner to grant the appropriate publishing permission. Access is always
              enforced by the route and server, not by this page.
            </p>
          </section>
        )}
      </main>
    </DashboardShell>
  );
}

function ContentSection({
  title,
  description,
  destinations,
  loading,
}: {
  title: string;
  description: string;
  destinations: ContentDestination[];
  loading: boolean;
}) {
  return (
    <section
      className="grid gap-4"
      aria-labelledby={`${title.toLowerCase().replaceAll(" ", "-")}-title`}
    >
      <div className="flex flex-col gap-1">
        <h2
          id={`${title.toLowerCase().replaceAll(" ", "-")}-title`}
          className="text-xl font-semibold text-foreground"
        >
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{description}</p>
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
    <article className="workspace-panel flex min-h-48 flex-col gap-5 p-5 sm:p-6">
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
      <div className="space-y-2">
        <h3 className="text-lg font-semibold text-foreground">{destination.label}</h3>
        <p className="text-sm leading-6 text-muted-foreground">{destination.description}</p>
      </div>
      <Button asChild variant="outline" className="mt-auto w-fit">
        <Link to={destination.to}>{destination.action}</Link>
      </Button>
    </article>
  );
}
