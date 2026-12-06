import { createFileRoute } from "@tanstack/react-router";
/**
 * Phase 6 canonical embed console: compact operational UI for explicit opaque
 * publications. Discovery is client-side only; server RPCs and RLS authorize.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useRef, useState } from "react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getMyCompany } from "@/lib/companies.functions";
import {
  changeGovernedBookingEmbedOrigin,
  createGovernedBookingEmbedPublication,
  listGovernedBookingEmbeds,
  revokeGovernedBookingEmbedPublication,
} from "@/lib/governed-booking-embeds.functions";
import { governedEmbedSnippet } from "@/lib/governed-booking-embeds";
import { usePermissions } from "@/hooks/use-permissions";
import { isLocalVisualDashboardFixture } from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated/dashboard/embed")({
  component: GovernedEmbedPage,
});

type Publication = {
  id: string;
  company_id: string;
  booking_slug: string;
  status: "active" | "revoked";
  operation_version: number;
  created_at: string;
  revoked_at: string | null;
  origins: Array<{ publication_id: string; origin: string; retired_at: string | null }>;
};

function newOperationId() {
  return crypto.randomUUID();
}

function classifyMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "The request could not be verified.";
  return message;
}

function GovernedEmbedPage() {
  // The fixture branch must not run hooks: the inner component mounts only
  // on the real page, so no server query fires in fixture mode.
  if (isLocalVisualDashboardFixture()) return <GovernedEmbedLocalVisualFixture />;
  return <GovernedEmbedPageInner />;
}

function GovernedEmbedPageInner() {
  const queryClient = useQueryClient();
  const getMine = useServerFn(getMyCompany);
  const listEmbeds = useServerFn(listGovernedBookingEmbeds);
  const createEmbed = useServerFn(createGovernedBookingEmbedPublication);
  const changeOrigin = useServerFn(changeGovernedBookingEmbedOrigin);
  const revokeEmbed = useServerFn(revokeGovernedBookingEmbedPublication);
  const { has } = usePermissions();
  const canManage = has("embeds.manage");
  const createOperationId = useRef(newOperationId());
  const originOperationIds = useRef(new Map<string, string>());
  const revokeOperationIds = useRef(new Map<string, string>());
  const [bookingSlug, setBookingSlug] = useState("");
  const [origin, setOrigin] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [originInput, setOriginInput] = useState<Record<string, string>>({});
  const [pendingOrigin, setPendingOrigin] = useState<string | null>(null);
  const [revocation, setRevocation] = useState<Publication | null>(null);
  const [revokeReason, setRevokeReason] = useState("");
  const [isRevoking, setIsRevoking] = useState(false);

  const companyQuery = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getMine(),
  });
  const company = companyQuery.data;
  const embedsQuery = useQuery({
    queryKey: ["governed-booking-embeds", company?.id],
    queryFn: () => listEmbeds({ data: { companyId: company!.id } }),
    enabled: Boolean(company?.id && canManage),
  });

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["governed-booking-embeds", company?.id] });
  };

  async function createPublication(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!company?.id || !canManage || isCreating) return;
    setIsCreating(true);
    try {
      await createEmbed({
        data: {
          companyId: company.id,
          bookingSlug,
          origin,
          operationId: createOperationId.current,
        },
      });
      toast.success("Embed publication created. Copy the opaque frame snippet below.");
      setBookingSlug("");
      setOrigin("");
      createOperationId.current = newOperationId();
      await refresh();
    } catch (error) {
      toast.error(classifyMessage(error));
    } finally {
      setIsCreating(false);
    }
  }

  async function addOrigin(publication: Publication) {
    const value = originInput[publication.id] ?? "";
    if (!value || pendingOrigin === publication.id || !canManage) return;
    setPendingOrigin(publication.id);
    const operationId = originOperationIds.current.get(publication.id) ?? newOperationId();
    originOperationIds.current.set(publication.id, operationId);
    try {
      await changeOrigin({
        data: {
          publicationId: publication.id,
          expectedVersion: publication.operation_version,
          operationId,
          command: "add",
          origin: value,
        },
      });
      toast.success("Exact origin added to this publication.");
      setOriginInput((current) => ({ ...current, [publication.id]: "" }));
      originOperationIds.current.delete(publication.id);
      await refresh();
    } catch (error) {
      toast.error(classifyMessage(error));
    } finally {
      setPendingOrigin(null);
    }
  }

  async function revokePublication() {
    if (!revocation || !revokeReason.trim() || isRevoking || !canManage) return;
    setIsRevoking(true);
    const operationId = revokeOperationIds.current.get(revocation.id) ?? newOperationId();
    revokeOperationIds.current.set(revocation.id, operationId);
    try {
      await revokeEmbed({
        data: {
          publicationId: revocation.id,
          expectedVersion: revocation.operation_version,
          operationId,
          reason: revokeReason,
        },
      });
      toast.success("Embed publication revoked. New frames are blocked by policy.");
      revokeOperationIds.current.delete(revocation.id);
      setRevocation(null);
      setRevokeReason("");
      await refresh();
    } catch (error) {
      toast.error(classifyMessage(error));
    } finally {
      setIsRevoking(false);
    }
  }

  async function copySnippet(publication: Publication) {
    try {
      await navigator.clipboard.writeText(
        governedEmbedSnippet(window.location.origin, publication.booking_slug, publication.id),
      );
      toast.success("Governed iframe snippet copied.");
    } catch {
      toast.error("Copy failed. Select the snippet manually and retry.");
    }
  }

  if (companyQuery.isLoading) {
    return <p className="text-sm text-muted-foreground">Loading workspace embed authority…</p>;
  }
  if (!company) {
    return (
      <section className="max-w-xl rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="font-display text-2xl">A workspace is required</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Create or join a workspace before managing a booking embed publication.
        </p>
      </section>
    );
  }
  if (!canManage) {
    return (
      <section className="max-w-xl rounded-2xl border border-border bg-card p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
          Embed access
        </p>
        <h1 className="mt-2 font-display text-2xl">Embed publishing is restricted</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          An owner can grant the tenant-scoped <code>embeds.manage</code> capability to an
          authorized operator. Hiding this page does not substitute for server or database
          enforcement.
        </p>
      </section>
    );
  }

  const publications = (embedsQuery.data ?? []) as Publication[];
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
            Booking embeds
          </p>
          <h1 className="mt-1 font-display text-3xl tracking-tight">
            Publish an approved booking frame
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Every frame uses an opaque publication URL and exact HTTPS parent origins. Copying a
            snippet does not test, contact, or authorize a website.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void refresh()}
          disabled={embedsQuery.isFetching}
        >
          {embedsQuery.isFetching ? "Refreshing…" : "Refresh"}
        </Button>
      </header>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,0.82fr)_minmax(22rem,1.18fr)]">
        <form
          onSubmit={createPublication}
          className="rounded-2xl border border-border bg-card p-5 shadow-sm"
        >
          <h2 className="font-display text-xl">New publication</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Start with one exact origin. Wildcards, local addresses, and non-HTTPS origins are
            rejected.
          </p>
          <div className="mt-5 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="embed-booking-slug">Booking slug</Label>
              <Input
                id="embed-booking-slug"
                value={bookingSlug}
                onChange={(event) => setBookingSlug(event.target.value)}
                placeholder="your-booking-link"
                autoCapitalize="none"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="embed-origin">Exact parent origin</Label>
              <Input
                id="embed-origin"
                type="url"
                value={origin}
                onChange={(event) => setOrigin(event.target.value)}
                placeholder="https://www.example.com"
                autoCapitalize="none"
                required
              />
            </div>
            <Button type="submit" className="w-full sm:w-auto" disabled={isCreating}>
              {isCreating ? "Creating publication…" : "Create governed embed"}
            </Button>
          </div>
        </form>

        <aside className="rounded-2xl border border-border bg-muted/30 p-5">
          <h2 className="font-display text-xl">What this does—and does not do</h2>
          <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
            <li>
              Creates a versioned, revocable booking-frame publication with an immutable audit
              event.
            </li>
            <li>
              Restricts browser framing through an exact-origin response policy after deployment.
            </li>
            <li>
              Does not verify domain ownership, send requests to the origin, or collect embed
              analytics.
            </li>
            <li>
              Does not configure custom domains, standalone forms, email, webhooks, queues, or
              providers.
            </li>
          </ul>
        </aside>
      </section>

      <section aria-labelledby="published-embeds-heading">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 id="published-embeds-heading" className="font-display text-2xl">
              Publications
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Only active publications can resolve an embed frame policy.
            </p>
          </div>
          <span className="text-sm tabular-nums text-muted-foreground">{publications.length}</span>
        </div>

        {embedsQuery.isError ? (
          <div className="mt-4 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm">
            <p className="font-medium">Embed publications could not be loaded.</p>
            <p className="mt-1 text-muted-foreground">
              No state is assumed. Refresh to recover from a transient failure.
            </p>
          </div>
        ) : publications.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-dashed border-border bg-card p-8 text-center">
            <h3 className="font-display text-lg">No governed embeds yet</h3>
            <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
              Create a publication only when you know the exact HTTPS host that will contain the
              booking frame.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {publications.map((publication) => {
              const activeOrigins = publication.origins.filter((item) => !item.retired_at);
              return (
                <article
                  key={publication.id}
                  className="rounded-2xl border border-border bg-card p-5 shadow-sm"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-xl">/{publication.booking_slug}</h3>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                            publication.status === "active"
                              ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {publication.status}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          v{publication.operation_version}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Opaque ID: {publication.id}
                      </p>
                    </div>
                    {publication.status === "active" ? (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setRevocation(publication)}
                      >
                        Revoke publication
                      </Button>
                    ) : (
                      <span className="text-sm text-muted-foreground">
                        Revoked{" "}
                        {publication.revoked_at
                          ? new Date(publication.revoked_at).toLocaleDateString()
                          : ""}
                      </span>
                    )}
                  </div>

                  <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto]">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                        Authorized parents
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {activeOrigins.map((item) => (
                          <code key={item.origin} className="rounded-md bg-muted px-2 py-1 text-xs">
                            {item.origin}
                          </code>
                        ))}
                      </div>
                      {publication.status === "active" && (
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                          <Label className="sr-only" htmlFor={`origin-${publication.id}`}>
                            Add exact parent origin
                          </Label>
                          <Input
                            id={`origin-${publication.id}`}
                            type="url"
                            value={originInput[publication.id] ?? ""}
                            onChange={(event) =>
                              setOriginInput((current) => ({
                                ...current,
                                [publication.id]: event.target.value,
                              }))
                            }
                            placeholder="https://booking.example.com"
                            autoCapitalize="none"
                          />
                          <Button
                            type="button"
                            variant="secondary"
                            onClick={() => void addOrigin(publication)}
                            disabled={
                              pendingOrigin === publication.id ||
                              !(originInput[publication.id] ?? "").trim()
                            }
                          >
                            {pendingOrigin === publication.id ? "Adding…" : "Add origin"}
                          </Button>
                        </div>
                      )}
                    </div>
                    <div className="flex items-start">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => void copySnippet(publication)}
                        disabled={publication.status !== "active"}
                      >
                        Copy iframe snippet
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <AlertDialog open={Boolean(revocation)} onOpenChange={(open) => !open && setRevocation(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke this booking embed?</AlertDialogTitle>
            <AlertDialogDescription>
              New frames using this opaque publication will be blocked after the deployment has
              resolved the revocation. This action is audited and cannot be undone by editing an
              origin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label htmlFor="embed-revoke-reason">Reason</Label>
            <Input
              id="embed-revoke-reason"
              value={revokeReason}
              onChange={(event) => setRevokeReason(event.target.value)}
              placeholder="For example, this host is being retired"
              maxLength={500}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isRevoking}>Keep publication</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void revokePublication();
              }}
              disabled={isRevoking || !revokeReason.trim()}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isRevoking ? "Revoking…" : "Revoke publication"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Development-only visual evidence. It has no callable commands or server reads. */
function GovernedEmbedLocalVisualFixture() {
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10" data-testid="governed-booking-embed-fixture">
      <header className="flex flex-col gap-3 border-b border-border pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-signature-coral">
            Booking embeds
          </p>
          <h1 className="mt-1 font-display text-3xl tracking-tight">
            Publish an approved booking frame
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Preview data is read-only; mutations are disabled. An opaque publication resolves only
            after the governed database policy is deployed.
          </p>
        </div>
        <Button type="button" variant="outline" disabled>
          Refresh
        </Button>
      </header>

      <section className="grid gap-6 lg:grid-cols-[minmax(0,0.82fr)_minmax(22rem,1.18fr)]">
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-display text-xl">New publication</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Exact HTTPS parents are recorded one at a time.
          </p>
          <div className="mt-5 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="fixture-embed-booking-slug">Booking slug</Label>
              <Input id="fixture-embed-booking-slug" value="atlas-preview" disabled readOnly />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fixture-embed-origin">Exact parent origin</Label>
              <Input
                id="fixture-embed-origin"
                value="https://book.atlas.example"
                disabled
                readOnly
              />
            </div>
            <Button type="button" disabled>
              Create governed embed
            </Button>
          </div>
        </div>
        <aside className="rounded-2xl border border-border bg-muted/30 p-5">
          <h2 className="font-display text-xl">Publication boundary</h2>
          <p className="mt-3 text-sm text-muted-foreground">
            This preview neither verifies a domain nor activates a frame. No analytics, provider,
            webhook, queue, DNS, form, or outbound request is triggered.
          </p>
        </aside>
      </section>

      <section aria-labelledby="fixture-publications-heading">
        <div className="flex items-baseline justify-between gap-3">
          <div>
            <h2 id="fixture-publications-heading" className="font-display text-2xl">
              Publications
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              One recorded opaque publication in preview state.
            </p>
          </div>
          <span className="text-sm tabular-nums text-muted-foreground">1</span>
        </div>
        <article className="mt-4 rounded-2xl border border-border bg-card p-5 shadow-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-xl">/atlas-preview</h3>
                <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  active
                </span>
                <span className="text-xs text-muted-foreground">v2</span>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Opaque ID preview only</p>
            </div>
            <Button type="button" variant="outline" disabled>
              Revoke publication
            </Button>
          </div>
          <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Authorized parents
              </p>
              <code className="mt-2 inline-block rounded-md bg-muted px-2 py-1 text-xs">
                https://book.atlas.example
              </code>
            </div>
            <div className="flex items-start">
              <Button type="button" variant="outline" disabled>
                Copy iframe snippet
              </Button>
            </div>
          </div>
        </article>
      </section>
    </div>
  );
}
