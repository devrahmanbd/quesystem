import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { checkSlugAvailable, createMyCompany } from "@/lib/companies.functions";
import { getOwnerWorkspacePulse } from "@/lib/workspace-pulse.functions";

import { useRoles } from "@/hooks/use-roles";
import { CircleAlert, RefreshCw } from "@/components/icons";
import { WorkspaceAccessEmpty } from "@/components/workspace-operational-home";
import { DecisionDeck } from "@/components/decision-deck";
import { StaffFlowView } from "@/components/staff-flow-view";
import { useWorkspaceHealth } from "@/components/workspace-health";

export const Route = createFileRoute("/_authenticated/dashboard/")({
  component: Dashboard,
  head: () => ({
    meta: [
      { title: "Today — Que Workspace" },
      {
        name: "description",
        content: "View your next appointments and the work that needs attention in Que Workspace.",
      },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

function Dashboard() {
  const { isOwner, isSuperAdmin, isStaff, loading, error, accessUnavailable, retry } = useRoles();

  if (loading) return <DashboardLoading />;
  if (error || accessUnavailable) return <WorkspaceAccessResolutionError onRetry={() => void retry()} />;
  if (isOwner || isSuperAdmin) return <OwnerDashboard />;
  if (isStaff) return <StaffDashboard />;
  return <WorkspaceAccessEmpty />;
}

function WorkspaceAccessResolutionError({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="workspace-home workspace-home--error" role="alert" aria-live="assertive">
      <div className="workspace-deck workspace-deck--error">
        <CircleAlert size={20} strokeWidth={1.8} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="workspace-decision__title">Workspace access could not be verified</p>
          <p className="workspace-decision__why">
            QUE could not confirm your workspace assignment right now. No workspace data has been
            shown. Try again in a moment; if the problem continues, contact your account owner.
          </p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="workspace-button workspace-button--secondary whitespace-nowrap"
        >
          <RefreshCw size={15} strokeWidth={2} aria-hidden="true" />
          Try again
        </button>
      </div>
    </section>
  );
}

/**
 * Phase 5.1: the owner home leads with the Decision Deck — one lead
 * decision, a chronological run sheet, and the Workline as context. The
 * legacy pulse query stays: the deck itself derives its decision from the
 * deck endpoint, and the pulse remains the source for the company name
 * displayed in the heading. The two caches are intentionally separate.
 */
function OwnerDashboard() {
  const getPulse = useServerFn(getOwnerWorkspacePulse);
  const { observeFailure } = useWorkspaceHealth();
  const {
    data: pulse,
    error,
    isLoading,
    refetch,
  } = useQuery({
    queryKey: ["owner-workspace-pulse"],
    queryFn: () => getPulse(),
    staleTime: 30_000,
    retry: 1,
  });
  useEffect(() => {
    if (error) observeFailure("getOwnerWorkspacePulse", error);
  }, [error, observeFailure]);

  if (isLoading) return <DashboardLoading />;
  if (error) return <OwnerPulseError onRetry={() => void refetch()} />;
  if (!pulse) return <Onboarding onCreated={() => void refetch()} />;
  return <DecisionDeck companyName={pulse.company?.name ?? null} />;
}

/**
 * The route-level identity query is separate from the Decision Deck query. If
 * it fails, do not throw through the authenticated boundary: that would turn a
 * recoverable dependency outage into a blank route and hide the deck's own
 * deliberate degraded-state contract. Keep the copy operational, disclose
 * that today's decision surface is unavailable, and expose one local retry.
 */
function OwnerPulseError({ onRetry }: { onRetry: () => void }) {
  return (
    <section className="workspace-home workspace-home--error" role="alert" aria-live="assertive">
      <div className="workspace-deck workspace-deck--error">
        <CircleAlert size={20} strokeWidth={1.8} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="workspace-decision__title">Your workspace overview could not load</p>
          <p className="workspace-decision__why">
            Today&apos;s decision surface is temporarily unavailable. No unverified workspace data
            is shown.
          </p>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="workspace-button workspace-button--secondary whitespace-nowrap"
        >
          <RefreshCw size={15} strokeWidth={2} aria-hidden="true" />
          Try again
        </button>
      </div>
    </section>
  );
}

/**
 * Phase 5.2: the staff home leads with the Flow View — one lead (the next
 * appointment and its preparation state), a personal chronological queue,
 * availability status, and the Workline as operational context. The flow
 * view owns its own query; the route does not carry a staff pulse query
 * anymore, because the deck's twin lives entirely in the component and
 * observes its own failures through the shared health contract.
 */
function StaffDashboard() {
  return <StaffFlowView />;
}

function DashboardLoading() {
  return (
    <section
      className="workspace-home"
      aria-busy="true"
      aria-live="polite"
      aria-label="Loading your workspace overview"
    >
      <div className="space-y-3">
        <div className="workspace-skeleton h-3 w-28" />
        <div className="workspace-skeleton h-11 w-[min(22rem,80vw)]" />
        <div className="workspace-skeleton h-4 w-[min(28rem,88vw)]" />
      </div>
      <div className="workspace-home__grid">
        <div className="workspace-skeleton min-h-96 rounded-2xl" />
        <div className="workspace-skeleton min-h-72 rounded-2xl" />
      </div>
    </section>
  );
}

function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
}

function Onboarding({ onCreated }: { onCreated: () => void }) {
  const checkSlug = useServerFn(checkSlugAvailable);
  const createCompany = useServerFn(createMyCompany);
  const router = useRouter();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [tagline, setTagline] = useState("");
  const [touchedSlug, setTouchedSlug] = useState(false);
  const [avail, setAvail] = useState<null | boolean>(null);

  useEffect(() => {
    if (!touchedSlug) setSlug(slugify(name));
  }, [name, touchedSlug]);

  useEffect(() => {
    if (slug.length < 3) {
      setAvail(null);
      return;
    }
    let cancel = false;
    const t = setTimeout(async () => {
      try {
        const result = await checkSlug({ data: { slug } });
        if (!cancel) setAvail(result.available);
      } catch {
        if (!cancel) setAvail(null);
      }
    }, 350);
    return () => {
      cancel = true;
      clearTimeout(t);
    };
  }, [slug, checkSlug]);

  const mutation = useMutation({
    mutationFn: () => createCompany({ data: { slug, name, tagline: tagline || null } }),
    onSuccess: () => {
      toast.success("Profile created");
      onCreated();
      router.invalidate();
      navigate({ to: "/dashboard" });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-[var(--ws-border)] bg-[var(--ws-surface)] p-6 shadow-[var(--ws-shadow-float)] sm:p-8">
      <p className="workspace-eyebrow">Welcome to Que</p>
      <h1 className="workspace-display mt-3 text-3xl font-bold text-[var(--ws-ink)]">
        Claim your profile
      </h1>
      <p className="mt-2 text-sm text-[var(--ws-muted)]">
        Pick a name and a slug. You can edit everything else later.
      </p>

      <form
        className="mt-6 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate();
        }}
      >
        <div>
          <label
            htmlFor="workspace-business-name"
            className="text-sm font-semibold text-[var(--ws-ink)]"
          >
            Business name
          </label>
          <input
            id="workspace-business-name"
            required
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1 min-h-11 w-full rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 py-2.5 text-sm text-[var(--ws-ink)] outline-none transition-colors placeholder:text-[var(--ws-muted)] focus:border-[var(--ws-action)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--ws-action)_22%,transparent)]"
          />
        </div>
        <div>
          <label
            htmlFor="workspace-public-slug"
            className="text-sm font-semibold text-[var(--ws-ink)]"
          >
            Public slug
          </label>
          <div className="mt-1 flex min-h-11 items-center rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface)] transition-colors focus-within:border-[var(--ws-action)] focus-within:ring-2 focus-within:ring-[color-mix(in_srgb,var(--ws-action)_22%,transparent)]">
            <span className="px-3 text-sm text-[var(--ws-muted)]">/u/</span>
            <input
              id="workspace-public-slug"
              required
              value={slug}
              onChange={(event) => {
                setTouchedSlug(true);
                setSlug(slugify(event.target.value));
              }}
              minLength={3}
              maxLength={32}
              className="w-full bg-transparent px-1 py-2.5 text-sm text-[var(--ws-ink)] outline-none"
            />
          </div>
          {slug.length >= 3 && avail !== null && (
            <p
              className={`mt-1 text-xs font-medium ${avail ? "text-[var(--ws-success)]" : "text-[var(--ws-danger)]"}`}
              aria-live="polite"
            >
              {avail ? "Available" : "Taken — try another"}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="workspace-tagline" className="text-sm font-semibold text-[var(--ws-ink)]">
            Tagline <span className="font-normal text-[var(--ws-muted)]">(optional)</span>
          </label>
          <input
            id="workspace-tagline"
            value={tagline}
            onChange={(event) => setTagline(event.target.value)}
            maxLength={200}
            className="mt-1 min-h-11 w-full rounded-xl border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3 py-2.5 text-sm text-[var(--ws-ink)] outline-none transition-colors placeholder:text-[var(--ws-muted)] focus:border-[var(--ws-action)] focus:ring-2 focus:ring-[color-mix(in_srgb,var(--ws-action)_22%,transparent)]"
          />
        </div>
        <button
          type="submit"
          disabled={mutation.isPending || avail === false || slug.length < 3}
          className="workspace-button workspace-button--primary w-full disabled:opacity-50"
        >
          {mutation.isPending ? "Creating…" : "Create profile"}
        </button>
      </form>
    </div>
  );
}
