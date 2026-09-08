/**
 * Daylight Relay dashboard reminder: Content is an operational launchpad, not
 * a generic card wall. Every entry leads to an implemented, permission-checked
 * surface; source visibility and governed release requirements stay explicit.
 */
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, FileText, Globe, Layers, Megaphone, ScrollText } from "@/components/icons";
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
    | "/dashboard/media"
    | "/dashboard/newsletter"
    | "/dashboard/forms"
    | "/dashboard/embed";
  label: string;
  description: string;
  permission:
    | "cms.manage"
    | "pages.manage"
    | "newsletter.manage"
    | "forms.manage"
    | "embeds.manage";
  icon: typeof ScrollText;
  action: string;
  state: "source" | "governed";
};

const publishDestinations: readonly ContentDestination[] = [
  {
    to: "/dashboard/cms",
    label: "Posts",
    description: "Draft, organize, revise, and manage post metadata in the existing CMS surface.",
    permission: "cms.manage",
    icon: FileText,
    action: "Open posts",
    state: "source",
  },
  {
    to: "/dashboard/pages",
    label: "Pages & SEO",
    description:
      "Manage structured pages, blocks, media, and page-level search metadata in one place.",
    permission: "pages.manage",
    icon: Layers,
    action: "Open pages",
    state: "source",
  },
  {
    to: "/dashboard/media",
    label: "Media Library",
    description:
      "Upload, inspect, attach, and organize images, SVGs, and documents with live reference checks.",
    permission: "pages.manage",
    icon: Layers,
    action: "Open media",
    state: "source",
  },
  {
    to: "/dashboard/newsletter",
    label: "Newsletter",
    description:
      "Review the internal audience surface; consent, suppression, and delivery remain governed.",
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
    description:
      "Build internal form structures; public submission, consent, and abuse controls remain gated.",
    permission: "forms.manage",
    icon: ScrollText,
    action: "Open forms",
    state: "governed",
  },
  {
    to: "/dashboard/embed",
    label: "Booking embed",
    description:
      "Manage governed booking publications and exact HTTPS origins without activating delivery systems.",
    permission: "embeds.manage",
    icon: Globe,
    action: "Open booking embed",
    state: "governed",
  },
];

function ContentWorkspace() {
  const { has: hasPermission, loading } = usePermissions();
  const canOpen = (destination: ContentDestination) => hasPermission(destination.permission);
  const visiblePublish = publishDestinations.filter(canOpen);
  const visibleBooking = bookingDestinations.filter(canOpen);

  return (
    <DashboardShell>
      <main className="content-workspace" aria-labelledby="content-workspace-title">
        <header className="content-workspace__header">
          <div className="content-workspace__intro">
            <p className="content-workspace__eyebrow">Content operations</p>
            <h1 id="content-workspace-title">Publishing, pages, and capture</h1>
            <p>
              Use the surfaces already available to your workspace. Each release posture is shown
              plainly so source capability is never confused with public availability.
            </p>
          </div>
          {hasPermission("cms.manage") && (
            <Button asChild className="content-workspace__create shrink-0">
              <Link to="/dashboard/cms">Create post</Link>
            </Button>
          )}
        </header>

        <aside className="content-workspace__release-note" aria-label="Release posture">
          <span>Release posture</span>
          <p>
            SEO lives with the post and page metadata surfaces. Public routing, technical SEO,
            forms, newsletter delivery, and embeds retain their separate authority and evidence
            gates.
          </p>
        </aside>

        <div className="content-workspace__sections">
          <ContentSection
            title="Publish"
            description="Shape editorial and structured page work without creating a second CMS."
            destinations={visiblePublish}
            loading={loading}
          />
          <ContentSection
            title="Audience & capture"
            description="Bring booking touchpoints and audience work into view with their release boundaries intact."
            destinations={visibleBooking}
            loading={loading}
          />
        </div>

        {!loading && visiblePublish.length + visibleBooking.length === 0 && (
          <section className="content-workspace__empty" role="status">
            <h2>Content access unavailable</h2>
            <p>Ask a workspace owner for the required publishing permission.</p>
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
      className="content-workspace__section"
      aria-labelledby={`${title.toLowerCase().replaceAll(" ", "-")}-title`}
    >
      <div className="content-workspace__section-heading">
        <h2 id={`${title.toLowerCase().replaceAll(" ", "-")}-title`}>{title}</h2>
        <p>{description}</p>
      </div>
      <div className="content-workspace__destination-list">
        {loading
          ? Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="content-workspace__skeleton" aria-hidden="true" />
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
  const stateLabel =
    destination.state === "source" ? "Available in source" : "Governed — release evidence required";
  return (
    <article className="content-workspace__destination" data-release-state={destination.state}>
      <span className="content-workspace__icon" aria-hidden="true">
        <Icon className="h-5 w-5" strokeWidth={1.8} />
      </span>
      <div className="content-workspace__destination-copy">
        <div className="content-workspace__destination-heading">
          <h3>{destination.label}</h3>
          <span>{stateLabel}</span>
        </div>
        <p>{destination.description}</p>
      </div>
      <Link to={destination.to} className="content-workspace__destination-action">
        <span>{destination.action}</span>
        <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
      </Link>
    </article>
  );
}
