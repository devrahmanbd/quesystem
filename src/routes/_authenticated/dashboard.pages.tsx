// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";

import { getMyCompany } from "@/lib/companies.functions";
import {
  createGovernedPageDraft,
  getGovernedPage,
  initialGovernedPageBlocks,
  bulkTransitionGovernedPages,
  listGovernedPageVersions,
  listGovernedPages,
  quickEditGovernedPage,
  revertGovernedPageVersion,
  saveGovernedPageDraft,
  transitionGovernedPage,
} from "@/lib/governed-page-publishing.functions";
import { nextGovernedPageActions, type GovernedPageStatus } from "@/lib/governed-page-publishing";

import { deleteMediaAsset, listMedia, registerMediaAsset } from "@/lib/media.functions";
import {
  cancelScheduleGovernedPage,
  restoreGovernedPage,
  scheduleGovernedPage,
  trashGovernedPage,
  updatePageLayoutSettings,
} from "@/lib/governed-page-publishing.functions";
import { RESERVED_SLUGS, slugify } from "@/lib/slug";
import {
  BlockSchema,
  BlocksSchema,
  SeoSchema,
  blockRegistry,
  type Block,
  type BlockKind,
  type Seo,
} from "@/cms/blocks/registry";
import { supabase } from "@/integrations/supabase/client";
import { SeoPanel } from "@/components/seo/SeoPanel";
import { usePermissions } from "@/hooks/use-permissions";
import { isLocalVisualDashboardFixture } from "@/lib/local-visual-dashboard-fixture";
import { NavMenuManager } from "@/components/nav/nav-menu-manager";
import { ThemeManager } from "@/components/themes/theme-manager";
import { SeoSettingsCenter } from "@/components/seo/seo-settings-center";

export const Route = createFileRoute("/_authenticated/dashboard/pages")({
  component: PagesAdmin,
});

// =============================================================================
// Phase 8 — Visual builder + media library.
// Block list with reorder/add/remove and typed per-block forms (no raw JSON),
// SEO panel, and a media library that uploads directly through the browser
// supabase client (storage RLS scopes everything to the active company).
// Saves are validated against BlockSchema in the browser AND in the server fn.
// =============================================================================

function mediaUrl(path: string) {
  return `/api/public/m/${path}`;
}

function PagesAdmin() {
  if (isLocalVisualDashboardFixture()) return <PagesLocalVisualFixture />;
  return <PagesDataLoader />;
}

/** Development-only visual evidence. It has no mutable IDs and never invokes a server function. */
function PagesLocalVisualFixture() {
  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]" data-testid="governed-pages-fixture">
      <aside className="space-y-4">
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="font-display text-lg">Governed pages</h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Drafts move through review before publication.
          </p>
          <ul className="mt-3 space-y-1" aria-label="Fixture pages">
            <li>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded bg-accent px-2 py-1.5 text-left text-sm"
                aria-current="page"
              >
                <span>
                  <span className="font-medium">Service overview</span>
                  <span className="ml-2 text-xs text-muted-foreground">/services</span>
                </span>
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-amber-700">
                  in review
                </span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent/50"
              >
                <span>
                  <span className="font-medium">Team</span>
                  <span className="ml-2 text-xs text-muted-foreground">/team</span>
                </span>
                <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-emerald-300">
                  published
                </span>
              </button>
            </li>
          </ul>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="font-display text-lg">New draft</h3>
          <p className="mt-2 text-xs text-muted-foreground">
            Preview data is read-only; mutations are disabled.
          </p>
          <button
            type="button"
            disabled
            className="mt-3 w-full rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground opacity-50"
          >
            Create governed draft
          </button>
        </div>
      </aside>
      <section
        className="rounded-lg border border-border bg-card p-5"
        aria-labelledby="fixture-page-heading"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
              Review queue
            </p>
            <h2 id="fixture-page-heading" className="mt-1 font-display text-2xl">
              Service overview
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Version 3 is awaiting an authorized publisher.
            </p>
          </div>
          <span className="rounded bg-amber-500/15 px-2 py-1 text-xs font-medium text-amber-700">
            In review
          </span>
        </div>
        <div className="mt-6 rounded-md border border-border bg-muted/30 p-4 text-sm">
          <p className="font-medium">Publication boundary</p>
          <p className="mt-1 text-muted-foreground">
            Publishing updates only the recorded public version. No newsletter, provider, webhook,
            queue, or external delivery is triggered.
          </p>
        </div>
        <div className="mt-5 flex flex-wrap gap-2" aria-label="Governed review actions">
          <button
            type="button"
            disabled
            className="rounded border border-border px-3 py-1.5 text-sm opacity-50"
          >
            Return to draft
          </button>
          <button
            type="button"
            disabled
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground opacity-50"
          >
            Publish reviewed version
          </button>
        </div>
      </section>
    </div>
  );
}

function PagesDataLoader() {
  const getCompanyFn = useServerFn(getMyCompany);
  const company = useQuery({ queryKey: ["my-company"], queryFn: () => getCompanyFn() });

  if (company.isLoading) return <p className="text-sm text-muted-foreground">Loading…</p>;
  if (!company.data) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-sm">
        Create your company first to manage pages.
      </div>
    );
  }
  return (
    <PagesInner
      companyId={company.data.id}
      companyName={company.data.name}
      companySlug={company.data.slug}
    />
  );
}

function PagesInner({
  companyId,
  companyName,
  companySlug,
}: {
  companyId: string;
  companyName?: string;
  companySlug?: string;
}) {
  const qc = useQueryClient();
  const {
    has,
    loading: permissionsLoading,
    error: permissionsError,
    retry: retryPermissions,
  } = usePermissions();
  const listFn = useServerFn(listGovernedPages);
  const createFn = useServerFn(createGovernedPageDraft);
  const canEdit = has("pages.edit");
  const canPublish = has("pages.publish");
  const canDelete = has("pages.delete");
  const canManageSeo = has("seo.manage") || canPublish;

  const list = useQuery({
    queryKey: ["my-pages", companyId],
    queryFn: () => listFn({ data: { companyId } }),
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newSlug, setNewSlug] = useState("home");
  const [newTitle, setNewTitle] = useState("Home");
  const [createErr, setCreateErr] = useState<string | null>(null);
  const createOperationId = useRef<string | null>(null);

  const create = useMutation({
    mutationFn: (input: { slug: string; title: string }) => {
      const operationId = createOperationId.current ?? crypto.randomUUID();
      createOperationId.current = operationId;
      return createFn({
        data: {
          companyId,
          ...input,
          blocks: initialGovernedPageBlocks(input.title),
          seo: {},
          operationId,
        },
      });
    },
    onSuccess: (page) => {
      setCreateErr(null);
      createOperationId.current = null;
      qc.invalidateQueries({ queryKey: ["my-pages", companyId] });
      setSelectedId(page.id);
    },
    onError: (e: Error) => setCreateErr(e.message),
  });

  if (permissionsLoading)
    return <p className="text-sm text-muted-foreground">Loading page authority…</p>;
  if (permissionsError) {
    return (
      <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-5 text-sm">
        <p className="font-medium">Page authority could not be verified.</p>
        <button
          onClick={() => retryPermissions()}
          className="mt-3 rounded border border-border px-3 py-1.5 text-sm hover:bg-accent"
        >
          Retry
        </button>
      </div>
    );
  }
  if (!canEdit && !canPublish) {
    return (
      <div className="rounded-lg border border-border bg-card p-6 text-sm">
        <p className="font-medium">You do not have page authority in this workspace.</p>
        <p className="mt-1 text-muted-foreground">
          Ask a workspace owner to grant the scoped editor or publisher capability.
        </p>
      </div>
    );
  }

  const [activeTab, setActiveTab] = useState<"pages" | "menus" | "themes" | "seo">("pages");

  if (selectedId) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => {
            if (!dirty || window.confirm("Leave the editor? Unsaved changes will be lost.")) {
              setSelectedId(null);
            }
          }}
          className="rounded px-2 py-1 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          ← All pages
        </button>
        <PageEditor
          key={selectedId}
          pageId={selectedId}
          companyId={companyId}
          canEdit={canEdit}
          canPublish={canPublish}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Primary Site Content Section Tabs */}
      <div className="flex border-b border-border text-sm">
        <button
          type="button"
          onClick={() => setActiveTab("pages")}
          className={`border-b-2 px-4 py-2 font-medium transition-colors ${
            activeTab === "pages"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Pages
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("menus")}
          className={`border-b-2 px-4 py-2 font-medium transition-colors ${
            activeTab === "menus"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Navigation Menus
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("themes")}
          className={`border-b-2 px-4 py-2 font-medium transition-colors ${
            activeTab === "themes"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Themes & Identity
        </button>
        {canManageSeo && (
          <button
            type="button"
            onClick={() => setActiveTab("seo")}
            className={`border-b-2 px-4 py-2 font-medium transition-colors ${
              activeTab === "seo"
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            SEO Settings
          </button>
        )}
      </div>

      {activeTab === "pages" && (
        <PagesListV2
          companyId={companyId}
          pages={list.data ?? []}
          canEdit={canEdit}
          canPublish={canPublish}
          canDelete={canDelete}
          isLoading={list.isLoading}
          onOpen={setSelectedId}
          onCreate={async (input) => {
            const page = await create.mutateAsync(input);
            setSelectedId(page.id);
            return page;
          }}
          createPending={create.isPending}
          createError={createErr}
        />
      )}

      {activeTab === "menus" && (
        <NavMenuManager companyId={companyId} canManage={canEdit || canPublish} />
      )}

      {activeTab === "themes" && (
        <ThemeManager companyId={companyId} canManage={canPublish} />
      )}

      {activeTab === "seo" && (
        <SeoSettingsCenter
          companyId={companyId}
          companyName={companyName}
          companySlug={companySlug}
          canManage={canManageSeo}
        />
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// §U2 list screen (TODO.md steps 53–56): count-links switcher, toolbar with
// bulk + search, table with hover row actions, quick-edit inline expansion.
// -----------------------------------------------------------------------------

type PageRow = {
  id: string;
  slug: string;
  title: string;
  status: string;
  updated_at: string | null;
};

type StatusView = "all" | "published" | "in_review" | "scheduled" | "draft" | "trashed";

function PagesListV2({
  companyId,
  pages,
  canEdit,
  canPublish,
  canDelete,
  isLoading,
  onOpen,
  onCreate,
  createPending,
  createError,
}: {
  companyId: string;
  pages: PageRow[];
  canEdit: boolean;
  canPublish: boolean;
  canDelete: boolean;
  isLoading: boolean;
  onOpen: (pageId: string) => void;
  onCreate: (input: { slug: string; title: string }) => Promise<{ id: string }>;
  createPending: boolean;
  createError: string | null;
}) {
  const qc = useQueryClient();
  const saveDraftFn = useServerFn(saveGovernedPageDraft);
  const [statusView, setStatusView] = useState<StatusView>("all");
  const [search, setSearch] = useState("");
  const [sortDesc, setSortDesc] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkCommand, setBulkCommand] = useState<string>("");
  const [bulkResult, setBulkResult] = useState<string | null>(null);
  const [quickEdit, setQuickEdit] = useState<{ id: string; title: string; slug: string } | null>(
    null,
  );
  const [rowErr, setRowErr] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newSlug, setNewSlug] = useState("");
  const getDraftFn = useServerFn(getGovernedPage);

  const counts = useMemo(() => {
    const c: Record<string, number> = {
      all: pages.length,
      published: 0,
      in_review: 0,
      scheduled: 0,
      draft: 0,
      trashed: 0,
    };
    for (const p of pages) c[p.status] = (c[p.status] ?? 0) + 1;
    return c;
  }, [pages]);

  const visible = useMemo(() => {
    let rows = statusView === "all" ? pages : pages.filter((p) => p.status === statusView);
    const term = search.trim().toLowerCase();
    if (term)
      rows = rows.filter((p) => p.title.toLowerCase().includes(term) || p.slug.includes(term));
    rows = [...rows].sort((a, b) =>
      sortDesc ? b.title.localeCompare(a.title) : a.title.localeCompare(b.title),
    );
    return rows;
  }, [pages, statusView, search, sortDesc]);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["my-pages", companyId] });

  const bulk = useMutation({
    mutationFn: (input: {
      pageIds: string[];
      command: "submit_for_review" | "return_to_draft" | "publish_reviewed";
    }) =>
      bulkTransitionGovernedPages({
        data: {
          companyId,
          pageIds: input.pageIds,
          command: input.command,
          operationId: crypto.randomUUID(),
        },
      }),
    onSuccess: (result) => {
      invalidate();
      setSelected(new Set());
      setBulkResult(
        `Bulk action applied: ${result.succeeded.length} succeeded${result.failed.length ? `, ${result.failed.length} failed (${result.failed.map((f) => f.reason).join(", ")})` : ""}.`,
      );
    },
    onError: (e: Error) => setBulkResult(e.message),
  });

  const quickEditSave = useMutation({
    mutationFn: (input: { id: string; title: string; slug: string }) =>
      quickEditGovernedPage({
        data: {
          companyId,
          pageId: input.id,
          title: input.title,
          slug: input.slug,
          operationId: crypto.randomUUID(),
        },
      }),
    onSuccess: () => {
      invalidate();
      setQuickEdit(null);
      setRowErr(null);
    },
    onError: (e: Error) => setRowErr(e.message),
  });

  const trash = useMutation({
    mutationFn: (pageId: string) =>
      trashGovernedPage({ data: { companyId, pageId, reason: "trashed from pages list" } }),
    onSuccess: () => invalidate(),
    onError: (e: Error) => setBulkResult(e.message),
  });
  const restore = useMutation({
    mutationFn: (pageId: string) => restoreGovernedPage({ data: { companyId, pageId } }),
    onSuccess: () => invalidate(),
    onError: (e: Error) => setBulkResult(e.message),
  });
  const hardDelete = useMutation({
    mutationFn: (pageId: string) => hardDeleteGovernedPage({ data: { companyId, pageId } }),
    onSuccess: () => invalidate(),
    onError: (e: Error) => setBulkResult(e.message),
  });

  // Step 65: full duplicate — blocks + SEO deep-copied into a fresh draft,
  // slug collision handled by the governed create (slug service).
  const duplicate = useMutation({
    mutationFn: async (page: PageRow) => {
      const draft = await getDraftFn({ data: { pageId: page.id } });
      const created = await onCreate({
        title: `${page.title} copy`,
        slug: `${page.slug}-copy`,
      });
      await saveDraftFn({
        data: {
          pageId: created.id,
          expectedVersion: 1,
          operationId: crypto.randomUUID(),
          blocks: draft.latestVersion.blocks,
          seo: draft.latestVersion.seo ?? {},
          title: `${page.title} copy`,
        },
      });
      return created;
    },
    onSuccess: () => invalidate(),
  });

  const canTrash = !canDelete; // trashed rows swap action set via canDelete
  const statusChip = (status: string) =>
    status === "published"
      ? "bg-emerald-500/15 text-emerald-300"
      : status === "in_review"
        ? "bg-amber-500/15 text-amber-700"
        : status === "scheduled"
          ? "bg-sky-500/15 text-sky-700"
          : status === "trashed"
            ? "bg-muted text-muted-foreground line-through"
            : "bg-muted text-muted-foreground";

  const selection = pages.filter((p) => selected.has(p.id));
  const bulkApplicable =
    selection.length > 0 &&
    selection.every((p) => (bulkCommand ? true : false)) &&
    bulkCommand !== "";

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading pages…</p>;
  }

  return (
    <div className="space-y-4">
      {/* §U2 header: title + count badge + primary action */}
      <div className="flex items-center gap-3">
        <h2 className="font-display text-xl">
          Pages{" "}
          <span className="ml-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            {pages.length}
          </span>
        </h2>
        <button
          onClick={() => setShowCreate((v) => !v)}
          className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Add Page
        </button>
      </div>

      {bulkResult && (
        <div
          className="flex items-start justify-between rounded border border-border bg-card p-3 text-sm"
          role="status"
        >
          <span>{bulkResult}</span>
          <button
            onClick={() => setBulkResult(null)}
            className="text-muted-foreground hover:text-foreground"
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {showCreate && (
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="font-display text-lg">New draft</h3>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Title"
              aria-label="New page title"
              className="rounded border border-border bg-background px-2 py-1.5 text-sm"
            />
            <input
              value={newSlug}
              onChange={(e) => setNewSlug(e.target.value.toLowerCase())}
              placeholder="slug"
              aria-label="New page slug"
              className="rounded border border-border bg-background px-2 py-1.5 text-sm font-mono"
            />
            <button
              onClick={async () => {
                await onCreate({ slug: newSlug, title: newTitle });
                setShowCreate(false);
                setNewTitle("");
                setNewSlug("");
              }}
              disabled={createPending || !newTitle}
              className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {createPending ? "Creating…" : "Create governed draft"}
            </button>
            {createError && <span className="text-xs text-destructive">{createError}</span>}
          </div>
        </div>
      )}

      {/* §U2.1 status switcher as linked counts */}
      <nav aria-label="Filter pages by status" className="text-sm">
        {(
          [
            ["all", "All"],
            ["published", "Published"],
            ["in_review", "In review"],
            ["scheduled", "Scheduled"],
            ["draft", "Draft"],
            ["trashed", "Trash"],
          ] as const
        ).map(([view, label], i, arr) => (
          <span key={view}>
            {statusView === view ? (
              <span className="font-semibold">{`${label} (${counts[view] ?? 0})`}</span>
            ) : (
              <button
                onClick={() => setStatusView(view)}
                className="text-muted-foreground hover:text-foreground"
              >
                {`${label} (${counts[view] ?? 0})`}
              </button>
            )}
            {i < arr.length - 1 && <span className="mx-2 text-border">|</span>}
          </span>
        ))}
      </nav>

      {/* §U2.2 toolbar: bulk actions + search */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="bulk-action">
          Bulk actions
        </label>
        <select
          id="bulk-action"
          value={bulkCommand}
          onChange={(e) => setBulkCommand(e.target.value)}
          disabled={!canEdit && !canPublish}
          className="rounded border border-border bg-background px-2 py-1.5 text-sm"
        >
          <option value="">Bulk actions</option>
          {canEdit && <option value="submit_for_review">Submit for review</option>}
          {canEdit && <option value="return_to_draft">Return to draft</option>}
          {canPublish && <option value="publish_reviewed">Publish</option>}
        </select>
        <button
          onClick={() => bulk.mutate({ pageIds: [...selected], command: bulkCommand as never })}
          disabled={!bulkApplicable || bulk.isPending}
          title={
            bulkApplicable ? `Apply to ${selected.size} page(s)` : "Select pages and an action"
          }
          className="rounded border border-border px-3 py-1.5 text-sm hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          {bulk.isPending ? "Applying…" : "Apply"}
        </button>
        <span className="ml-auto" />
        <label className="sr-only" htmlFor="page-search">
          Search pages
        </label>
        <input
          id="page-search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search pages…"
          className="rounded border border-border bg-background px-3 py-1.5 text-sm"
        />
      </div>

      {/* §U2.3 table (horizontal scroll on narrow screens — TODO.md step 69) */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <caption className="sr-only">Pages list. Hover a row for its actions.</caption>
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th scope="col" className="w-8 py-2">
                <input
                  type="checkbox"
                  aria-label="Select all visible pages"
                  checked={visible.length > 0 && visible.every((p) => selected.has(p.id))}
                  onChange={(e) =>
                    setSelected(e.target.checked ? new Set(visible.map((p) => p.id)) : new Set())
                  }
                />
              </th>
              <th scope="col" className="py-2">
                <button
                  onClick={() => setSortDesc((v) => !v)}
                  className="flex items-center gap-1 hover:text-foreground"
                  aria-sort={sortDesc ? "descending" : "ascending"}
                >
                  Title {sortDesc ? "▼" : "▲"}
                </button>
              </th>
              <th scope="col" className="py-2">
                Slug
              </th>
              <th scope="col" className="py-2">
                Status
              </th>
              <th scope="col" className="py-2">
                Updated
              </th>
            </tr>
          </thead>
          <tbody>
            {visible.map((p) => (
              <Fragment key={p.id}>
                <tr className="group border-b border-border align-top hover:bg-accent/30">
                  <td className="py-2">
                    <input
                      type="checkbox"
                      aria-label={`Select ${p.title}`}
                      checked={selected.has(p.id)}
                      onChange={() => toggle(p.id)}
                    />
                  </td>
                  <td className="py-2">
                    <button onClick={() => onOpen(p.id)} className="font-semibold hover:underline">
                      {p.title}
                    </button>
                    <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button onClick={() => onOpen(p.id)} className="hover:underline">
                        Edit
                      </button>
                      {canEdit && p.status !== "trashed" && (
                        <button
                          onClick={() => setQuickEdit({ id: p.id, title: p.title, slug: p.slug })}
                          className="hover:underline"
                        >
                          Quick Edit
                        </button>
                      )}
                      {canEdit && p.status !== "trashed" && (
                        <button
                          onClick={() => duplicate.mutate(p)}
                          disabled={duplicate.isPending}
                          className="hover:underline disabled:opacity-50"
                        >
                          Duplicate
                        </button>
                      )}
                      {p.status === "trashed" ? (
                        <>
                          {canDelete && (
                            <button
                              onClick={() => restore.mutate(p.id)}
                              disabled={restore.isPending}
                              className="hover:underline disabled:opacity-50"
                            >
                              Restore
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Permanently delete "${p.title}"? This cannot be undone.`,
                                  ) &&
                                  window.confirm(
                                    "Final confirmation: permanently delete this page?",
                                  )
                                ) {
                                  hardDelete.mutate(p.id);
                                }
                              }}
                              disabled={hardDelete.isPending}
                              className="text-destructive hover:underline disabled:opacity-50"
                            >
                              Delete permanently
                            </button>
                          )}
                        </>
                      ) : canDelete ? (
                        <button
                          onClick={() => {
                            if (
                              window.confirm(
                                `Move "${p.title}" to trash? It can be restored for 30 days.`,
                              )
                            ) {
                              trash.mutate(p.id);
                            }
                          }}
                          disabled={trash.isPending}
                          className="hover:underline disabled:opacity-50"
                        >
                          Trash
                        </button>
                      ) : (
                        <span
                          className="cursor-not-allowed opacity-50"
                          title="Trash requires owner or admin approval"
                        >
                          Trash
                        </span>
                      )}
                      {p.status === "published" ? (
                        <a
                          href={`/u/${companySlug}/${p.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline"
                        >
                          View
                        </a>
                      ) : (
                        <a
                          href={`/dashboard/pages/${p.id}/preview?company=${companyId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="hover:underline"
                          title="Draft preview — not indexed, not public"
                        >
                          Preview
                        </a>
                      )}
                      <button onClick={() => onOpen(p.id)} className="hover:underline">
                        Open editor
                      </button>
                      {canEdit && p.status !== "trashed" && (
                        <a
                          href={`/dashboard/pages/${p.id}/build`}
                          className="hover:underline"
                          title="Open the visual builder takeover"
                        >
                          Build
                        </a>
                      )}
                    </div>
                  </td>
                  <td className="py-2 font-mono text-xs text-muted-foreground">/{p.slug}</td>
                  <td className="py-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wider ${statusChip(p.status)}`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="py-2 text-xs text-muted-foreground">
                    {p.updated_at ? new Date(p.updated_at).toLocaleString() : "—"}
                  </td>
                </tr>
                {quickEdit?.id === p.id && (
                  <tr className="border-b border-border bg-muted/20">
                    <td />
                    <td colSpan={4} className="py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={quickEdit.title}
                          onChange={(e) => setQuickEdit({ ...quickEdit, title: e.target.value })}
                          aria-label="Title"
                          className="rounded border border-border bg-background px-2 py-1 text-sm"
                        />
                        <input
                          value={quickEdit.slug}
                          onChange={(e) =>
                            setQuickEdit({ ...quickEdit, slug: e.target.value.toLowerCase() })
                          }
                          aria-label="Slug"
                          className="rounded border border-border bg-background px-2 py-1 font-mono text-xs"
                        />
                        <button
                          onClick={() => quickEditSave.mutate(quickEdit)}
                          disabled={quickEditSave.isPending}
                          className="rounded bg-primary px-3 py-1 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
                        >
                          {quickEditSave.isPending ? "Saving…" : "Save"}
                        </button>
                        <button
                          onClick={() => setQuickEdit(null)}
                          className="rounded border border-border px-3 py-1 text-sm hover:bg-accent"
                        >
                          Cancel
                        </button>
                        {rowErr && <span className="text-xs text-destructive">{rowErr}</span>}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      {/* §U2.6 repeated bulk bar + item count */}
      <div className="flex items-center justify-between border-t border-border pt-3 text-sm">
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">{selected.size} selected</span>
        </div>
        <span className="text-muted-foreground">{visible.length} items</span>
      </div>

      {visible.length === 0 && !isLoading && (
        <div className="rounded-lg border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
          No pages found for this view.{" "}
          <button onClick={() => setShowCreate(true)} className="text-primary hover:underline">
            Add the first page.
          </button>
        </div>
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Page editor
// -----------------------------------------------------------------------------
// -----------------------------------------------------------------------------
// Page editor
// -----------------------------------------------------------------------------

type Tab = "blocks" | "seo" | "media";

function PageEditor({
  pageId,
  companyId,
  companySlug,
  allPages,
  canEdit,
  canPublish,
}: {
  pageId: string;
  companyId: string;
  companySlug: string;
  allPages: PageRow[];
  canEdit: boolean;
  canPublish: boolean;
}) {
  const qc = useQueryClient();
  const getDraftFn = useServerFn(getGovernedPage);
  const saveDraftFn = useServerFn(saveGovernedPageDraft);
  const transitionFn = useServerFn(transitionGovernedPage);

  const draft = useQuery({
    queryKey: ["page-draft", pageId],
    queryFn: () => getDraftFn({ data: { pageId } }),
  });

  const [tab, setTab] = useState<Tab>("blocks");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugError, setSlugError] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [seo, setSeo] = useState<Seo>({});
  const [dirty, setDirty] = useState(false);
  // Layout settings (TODO.md steps 60–61)
  const [parentId, setParentId] = useState<string | null>(null);
  const [menuOrder, setMenuOrder] = useState(0);
  const [template, setTemplate] = useState("blank");
  const [layoutState, setLayoutState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [layoutErr, setLayoutErr] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [lastVersionId, setLastVersionId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState<((url: string) => void) | null>(null);
  const [returnReason, setReturnReason] = useState("");
  const saveOperationId = useRef<string | null>(null);
  const transitionOperationIds = useRef<Record<string, string | undefined>>({});

  useEffect(() => {
    if (!draft.data) return;
    setTitle(draft.data.page.title);
    setSlug(draft.data.page.slug);
    const raw = draft.data.latestVersion?.blocks ?? [];
    const parsed = BlocksSchema.safeParse(raw);
    setBlocks(parsed.success ? parsed.data : []);
    const seoParsed = SeoSchema.safeParse(draft.data.latestVersion?.seo ?? {});
    setSeo(seoParsed.success ? seoParsed.data : {});
    setLastVersionId(draft.data.latestVersion?.id ?? null);
    // Layout settings (TODO.md steps 60–61)
    setParentId(draft.data.page.parent_id ?? null);
    setMenuOrder(draft.data.page.menu_order ?? 0);
    setTemplate(draft.data.page.template ?? "blank");
    setDirty(false);
  }, [draft.data]);

  // Step 58: dirty-state guard — warn before losing unsaved editor work.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const updateBlocks = (next: Block[]) => {
    setBlocks(next);
    setDirty(true);
  };
  const updateSeo = (next: Seo) => {
    setSeo(next);
    setDirty(true);
  };
  const updateTitle = (next: string) => {
    setTitle(next);
    setDirty(true);
  };

  const save = useMutation({
    mutationFn: async () => {
      setSaveErr(null);
      const validated = BlocksSchema.safeParse(blocks);
      if (!validated.success) {
        throw new Error(
          "Invalid blocks: " +
            validated.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; "),
        );
      }
      const operationId = saveOperationId.current ?? crypto.randomUUID();
      saveOperationId.current = operationId;
      return saveDraftFn({
        data: {
          pageId,
          expectedVersion: draft.data!.page.operation_version,
          operationId,
          blocks: validated.data,
          seo,
          title,
          slug,
        },
      });
    },
    onSuccess: (v) => {
      setLastVersionId(v.id);
      saveOperationId.current = null;
      setDirty(false);
      qc.invalidateQueries({ queryKey: ["page-draft", pageId] });
      qc.invalidateQueries({ queryKey: ["page-versions", pageId] });
      qc.invalidateQueries({ queryKey: ["my-pages"] });
    },
    onError: (e: Error) => setSaveErr(e.message),
  });

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const schedule = useMutation({
    mutationFn: (iso: string) =>
      scheduleGovernedPage({
        data: {
          companyId,
          pageId,
          scheduledFor: new Date(iso).toISOString(),
          operationId: crypto.randomUUID(),
        },
      }),
    onSuccess: () => {
      setScheduleOpen(false);
      qc.invalidateQueries({ queryKey: ["page-draft", pageId] });
      qc.invalidateQueries({ queryKey: ["my-pages", companyId] });
    },
  });
  const cancelSchedule = useMutation({
    mutationFn: () => cancelScheduleGovernedPage({ data: { companyId, pageId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["page-draft", pageId] });
      qc.invalidateQueries({ queryKey: ["my-pages", companyId] });
    },
  });

  const transition = useMutation({
    mutationFn: ({
      command,
      reason,
    }: {
      command: "submit_for_review" | "return_to_draft" | "publish_reviewed";
      reason?: string;
    }) => {
      const operationId = transitionOperationIds.current[command] ?? crypto.randomUUID();
      transitionOperationIds.current[command] = operationId;
      return transitionFn({
        data: {
          pageId,
          expectedVersion: draft.data!.page.operation_version,
          operationId,
          command,
          reason,
        },
      });
    },
    onSuccess: () => {
      transitionOperationIds.current = {};
      setReturnReason("");
      qc.invalidateQueries({ queryKey: ["page-draft", pageId] });
      qc.invalidateQueries({ queryKey: ["my-pages"] });
      qc.invalidateQueries({ queryKey: ["tenant-page"] });
    },
    onError: (e: Error) => setSaveErr(e.message),
  });

  if (draft.isLoading) return <p className="text-sm text-muted-foreground">Loading editor…</p>;
  if (!draft.data) return <p className="text-sm text-destructive">Failed to load page.</p>;
  const status = draft.data.page.status as GovernedPageStatus | "scheduled";
  const actions = status === "scheduled" ? [] : nextGovernedPageActions(status);
  const hasDeferredBlock = blocks.some(
    (block) => block.type === "form" || block.type === "shortcode",
  );
  const canEditThisDraft = canEdit && !hasDeferredBlock;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <input
          value={title}
          onChange={(e) => updateTitle(e.target.value)}
          className="flex-1 min-w-[14rem] rounded border border-border bg-background px-3 py-2 font-display text-xl"
        />
        <span
          className={`rounded px-2 py-1 text-xs ${status === "published" ? "bg-emerald-500/15 text-emerald-300" : status === "in_review" ? "bg-amber-500/15 text-amber-700" : "bg-muted text-muted-foreground"}`}
        >
          {status[0].toUpperCase() + status.slice(1)}
        </span>
        {dirty && <span className="text-xs text-amber-600">Unsaved changes</span>}
      </div>

      {/* §U3 editor header (TODO.md step 58): status chip, save state */}
      <div className="flex flex-wrap items-center gap-3 rounded-t-lg border border-b-0 border-border bg-card px-4 py-2">
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wider ${draft.data.page.status === "published" ? "bg-emerald-500/15 text-emerald-300" : "bg-muted text-muted-foreground"}`}
        >
          {draft.data.page.status}
        </span>
        <span
          className={`text-xs ${dirty ? "font-medium text-foreground" : "text-muted-foreground"}`}
          role="status"
        >
          {dirty ? "Unsaved changes" : "Saved"}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">
          Last version {draft.data.latestVersion.version_no}
        </span>
      </div>

      <div className="flex items-center gap-1 border-b border-border">
        {(["blocks", "seo", "media"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm capitalize ${tab === t ? "border-b-2 border-primary font-medium" : "text-muted-foreground hover:text-foreground"}`}
          >
            {t}
          </button>
        ))}
        <button
          onClick={() => setHistoryOpen(true)}
          className="ml-auto rounded px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          History
        </button>
        <span className="px-3 py-2 text-xs text-muted-foreground">
          Version {draft.data.latestVersion.version_no}
        </span>
      </div>

      {tab === "blocks" && (
        <fieldset disabled={!canEditThisDraft} className="space-y-4 disabled:opacity-60">
          {/* §U3 title + slug with live permalink preview (TODO.md step 59) */}
          <div className="space-y-1 border-b border-border pb-4">
            <input
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setDirty(true);
              }}
              aria-label="Page title"
              placeholder="Page title"
              className="w-full rounded border border-transparent bg-transparent font-display text-3xl font-semibold focus:border-border focus:px-2 focus:py-1 focus:outline-none"
            />
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">Permalink:</span>
              <span className="font-mono text-xs text-muted-foreground">/u/{companySlug}/</span>
              <input
                value={slug}
                onChange={(e) => {
                  const next = e.target.value.toLowerCase();
                  setSlug(next);
                  setDirty(true);
                  const normalized = slugify(next);
                  if (next !== normalized) setSlugError(`Normalizes to "${normalized}"`);
                  else if ((RESERVED_SLUGS as readonly string[]).includes(normalized))
                    setSlugError(`"${normalized}" is reserved for system pages`);
                  else setSlugError(null);
                }}
                aria-label="Page slug"
                className="w-48 rounded border border-border bg-background px-2 py-0.5 font-mono text-xs"
              />
              {slugError ? (
                <span className="text-xs text-destructive">{slugError}</span>
              ) : (
                <span className="text-xs text-muted-foreground">
                  → /u/{companySlug}/{slug}
                </span>
              )}
            </div>
          </div>
          <BlocksEditor
            blocks={blocks}
            onChange={updateBlocks}
            openMediaPicker={(cb) => setPickerOpen(() => cb)}
          />
        </fieldset>
      )}
      {tab === "seo" && (
        <fieldset disabled={!canEditThisDraft} className="space-y-6 disabled:opacity-60">
          <SeoEditor
            seo={seo}
            onChange={updateSeo}
            openMediaPicker={(cb) => setPickerOpen(() => cb)}
          />
          <SeoPanel
            entityType={draft.data.page.slug === "home" ? "tenant_home" : "tenant_page"}
            entityId={pageId}
            companyId={companyId}
            liveTitle={seo.title || title}
            liveDescription={seo.description}
            liveSlug={draft.data.page.slug}
            defaultSchemaType="WebPage"
          />

          {/* §U3 page settings (TODO.md steps 60–61): hierarchy, order, template */}
          <fieldset className="space-y-3 rounded-lg border border-border p-4">
            <legend className="px-1 text-sm font-medium">Page settings</legend>
            <label className="block text-sm">
              <span className="mb-1 block text-muted-foreground">Parent page</span>
              <select
                value={parentId ?? ""}
                onChange={(e) => setParentId(e.target.value || null)}
                className="w-full rounded border border-border bg-background px-2 py-1.5"
              >
                <option value="">— None (top level) —</option>
                {allPages
                  .filter((p) => p.id !== pageId && p.status !== "trashed")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-muted-foreground">Menu order</span>
              <input
                type="number"
                min={0}
                max={9999}
                value={menuOrder}
                onChange={(e) => setMenuOrder(Number(e.target.value) || 0)}
                className="w-32 rounded border border-border bg-background px-2 py-1.5"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-muted-foreground">Template</span>
              <select
                value={template}
                onChange={(e) => setTemplate(e.target.value)}
                className="w-full rounded border border-border bg-background px-2 py-1.5"
              >
                {["blank", "landing", "about", "contact", "blog_index"].map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={async () => {
                setLayoutState("saving");
                setLayoutErr(null);
                try {
                  await updatePageLayoutSettings({
                    data: { companyId, pageId, parentId, menuOrder, template: template as "blank" },
                  });
                  setLayoutState("saved");
                } catch (e) {
                  setLayoutState("error");
                  setLayoutErr(e instanceof Error ? e.message : "Could not save page settings.");
                }
              }}
              disabled={layoutState === "saving" || !canEditThisDraft}
              className="rounded border border-border px-3 py-1.5 text-sm hover:bg-accent disabled:opacity-50"
            >
              {layoutState === "saving"
                ? "Saving…"
                : layoutState === "saved"
                  ? "Settings saved"
                  : "Save page settings"}
            </button>
            {layoutErr && <p className="text-xs text-destructive">{layoutErr}</p>}
          </fieldset>
        </fieldset>
      )}
      {tab === "media" && (
        <fieldset disabled={!canEditThisDraft} className="disabled:opacity-60">
          <MediaLibrary companyId={companyId} />
        </fieldset>
      )}

      {scheduleOpen && (
        <ScheduleDialog
          busy={schedule.isPending}
          onClose={() => setScheduleOpen(false)}
          onConfirm={(iso) => schedule.mutate(iso)}
        />
      )}
      {historyOpen && (
        <HistoryDrawer
          pageId={pageId}
          canPublish={canPublish}
          onClose={() => setHistoryOpen(false)}
          onReverted={() => {
            setHistoryOpen(false);
            void draft.refetch();
          }}
        />
      )}

      {saveErr && <p className="text-sm text-destructive">{saveErr}</p>}
      {hasDeferredBlock && (
        <p className="rounded border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800">
          This legacy page contains a deferred form or shortcode block. It remains readable, but
          cannot enter the governed editor until that separate safety work is complete.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
        <button
          onClick={() => save.mutate()}
          disabled={!canEditThisDraft || save.isPending || !dirty}
          className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {save.isPending ? "Saving…" : "Save draft"}
        </button>
        {actions.includes("submit_for_review") && (
          <button
            onClick={() => transition.mutate({ command: "submit_for_review" })}
            disabled={!canEditThisDraft || transition.isPending || dirty}
            className="rounded border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            {transition.isPending ? "Submitting…" : "Submit for review"}
          </button>
        )}
        {actions.includes("publish_reviewed") && (
          <button
            onClick={() => transition.mutate({ command: "publish_reviewed" })}
            disabled={!canPublish || transition.isPending}
            title={canPublish ? undefined : "Publishing requires owner or admin approval"}
            className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {transition.isPending ? "Publishing…" : "Publish reviewed version"}
          </button>
        )}
        {(status === "draft" || status === "in_review") && canPublish && (
          <button
            onClick={() => setScheduleOpen(true)}
            className="rounded border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-accent"
          >
            Schedule…
          </button>
        )}
        {status === "scheduled" && (
          <span className="flex items-center gap-2 rounded border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-sm text-sky-700">
            Scheduled for{" "}
            {draft.data.page.scheduled_for
              ? new Date(draft.data.page.scheduled_for).toLocaleString()
              : "—"}
            <button
              onClick={() => cancelSchedule.mutate()}
              disabled={cancelSchedule.isPending}
              className="rounded border border-border px-2 py-0.5 text-xs hover:bg-accent disabled:opacity-50"
            >
              Cancel schedule
            </button>
          </span>
        )}
        {actions.includes("return_to_draft") && (
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <input
              value={returnReason}
              onChange={(event) => setReturnReason(event.target.value)}
              maxLength={500}
              placeholder="Reason for returning this draft"
              disabled={!canPublish || transition.isPending}
              title={canPublish ? undefined : "Publishing requires owner or admin approval"}
              aria-label="Reason for returning the page to draft"
              className="min-w-52 flex-1 rounded border border-border bg-background px-3 py-2 text-sm"
            />
            <button
              onClick={() =>
                transition.mutate({ command: "return_to_draft", reason: returnReason })
              }
              disabled={!canPublish || transition.isPending || !returnReason.trim()}
              className="rounded border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
            >
              Return to draft
            </button>
          </div>
        )}
        {status === "scheduled" && (
          <p className="text-sm text-amber-700">
            This legacy scheduled page requires the documented migration path before it can enter
            governed review.
          </p>
        )}
      </div>

      {pickerOpen && (
        <MediaPickerDialog
          companyId={companyId}
          onClose={() => setPickerOpen(null)}
          onPick={(url) => {
            pickerOpen(url);
            setPickerOpen(null);
          }}
        />
      )}
    </div>
  );
}

// -----------------------------------------------------------------------------
// Schedule dialog + History drawer
// -----------------------------------------------------------------------------

function ScheduleDialog({
  busy,
  onClose,
  onConfirm,
}: {
  busy: boolean;
  onClose: () => void;
  onConfirm: (iso: string) => void;
}) {
  // Default to 1h from now, rounded to the nearest 15min, formatted for datetime-local.
  const defaultValue = useMemo(() => {
    const d = new Date(Date.now() + 60 * 60_000);
    d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }, []);
  const [value, setValue] = useState(defaultValue);
  const [err, setErr] = useState<string | null>(null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg border border-border bg-background p-6 shadow-xl"
      >
        <h4 className="font-display text-lg">Schedule publish</h4>
        <p className="mt-1 text-sm text-muted-foreground">
          The current draft will publish automatically at this time.
        </p>
        <label className="mt-4 block text-xs font-medium text-muted-foreground">Publish at</label>
        <input
          type="datetime-local"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="mt-1 w-full rounded border border-border bg-background px-2 py-1.5 text-sm"
        />
        {err && <p className="mt-2 text-xs text-destructive">{err}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded px-3 py-1.5 text-sm hover:bg-accent">
            Cancel
          </button>
          <button
            disabled={busy}
            onClick={() => {
              const d = new Date(value);
              if (Number.isNaN(d.getTime())) {
                setErr("Pick a valid date and time");
                return;
              }
              if (d.getTime() <= Date.now()) {
                setErr("Time must be in the future");
                return;
              }
              onConfirm(d.toISOString());
            }}
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {busy ? "Scheduling…" : "Schedule"}
          </button>
        </div>
      </div>
    </div>
  );
}

function HistoryDrawer({
  pageId,
  canPublish,
  onClose,
  onReverted,
}: {
  pageId: string;
  canPublish: boolean;
  onClose: () => void;
  onReverted: () => void;
}) {
  const listFn = useServerFn(listGovernedPageVersions);
  const revertFn = useServerFn(revertGovernedPageVersion);
  const contentFn = useServerFn(getGovernedVersionContent);
  const versions = useQuery({
    queryKey: ["page-versions", pageId],
    queryFn: () => listFn({ data: { pageId } }),
  });
  const revert = useMutation({
    mutationFn: (versionId: string) =>
      revertFn({ data: { pageId, versionId, operationId: crypto.randomUUID() } }),
    onSuccess: () => onReverted(),
  });
  // TODO.md step 64: restore is a publication-level action gated to
  // content.publish with a two-step confirm; diff preview loads on demand.
  const canRestore = canPublish;
  const [armedId, setArmedId] = useState<string | null>(null);
  const [diffFor, setDiffFor] = useState<string | null>(null);
  const diff = useQuery({
    queryKey: ["page-version-diff", diffFor],
    queryFn: () => contentFn({ data: { pageId, versionId: diffFor! } }),
    enabled: !!diffFor,
  });
  const [diffText, setDiffText] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="h-full w-full max-w-md overflow-auto border-l border-border bg-background p-5 shadow-xl"
      >
        <div className="flex items-center justify-between">
          <h4 className="font-display text-lg">Version history</h4>
          <button onClick={onClose} className="rounded px-2 py-1 text-sm hover:bg-accent">
            Close
          </button>
        </div>
        {versions.isLoading ? (
          <p className="mt-4 text-sm text-muted-foreground">Loading…</p>
        ) : (
          <ul className="mt-4 space-y-2">
            {(versions.data ?? []).map((v) => (
              <li key={v.id} className="rounded border border-border bg-card p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-medium">v{v.version_no}</div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(v.created_at).toLocaleString()}
                    </div>
                    {v.note && (
                      <div className="mt-1 text-xs italic text-muted-foreground">{v.note}</div>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setDiffFor(diffFor === v.id ? null : v.id);
                          setDiffText(null);
                        }}
                        className="rounded border border-border bg-background px-2 py-1 text-xs hover:bg-accent"
                      >
                        {diffFor === v.id ? "Hide diff" : "Diff"}
                      </button>
                      <button
                        disabled={revert.isPending || !canRestore}
                        title={
                          canRestore
                            ? "Creates a new draft version from this snapshot"
                            : "Restoring revisions requires owner or admin approval"
                        }
                        aria-disabled={!canRestore}
                        onClick={() => {
                          if (!canRestore) return;
                          // Two-step confirm (TODO.md step 64)
                          if (armedId !== v.id) {
                            setArmedId(v.id);
                            return;
                          }
                          setArmedId(null);
                          revert.mutate(v.id);
                        }}
                        className={`rounded border px-2 py-1 text-xs disabled:cursor-not-allowed disabled:opacity-50 ${
                          armedId === v.id
                            ? "border-destructive bg-destructive/10 text-destructive"
                            : "border-border bg-background hover:bg-accent"
                        }`}
                      >
                        {armedId === v.id ? "Confirm restore" : "Restore"}
                      </button>
                    </div>
                  </div>
                </div>
                {diffFor === v.id && (
                  <div className="mt-2 rounded border border-border bg-background p-2 font-mono text-[11px]">
                    {diff.isLoading ? (
                      <span className="text-muted-foreground">Loading version content…</span>
                    ) : diffText ? (
                      <pre className="max-h-48 overflow-auto whitespace-pre-wrap">{diffText}</pre>
                    ) : (
                      <button
                        onClick={() => {
                          const blocks = (diff.data as { blocks?: unknown } | undefined)?.blocks;
                          const raw = JSON.stringify(blocks, null, 2) ?? "";
                          setDiffText(raw.length > 4000 ? `${raw.slice(0, 4000)}…` : raw);
                        }}
                        className="text-primary hover:underline"
                      >
                        Show JSON diff source
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
            {versions.data?.length === 0 && (
              <p className="text-sm text-muted-foreground">No versions yet.</p>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Blocks editor (cards + per-kind forms)
// -----------------------------------------------------------------------------

function BlocksEditor({
  blocks,
  onChange,
  openMediaPicker,
}: {
  blocks: Block[];
  onChange: (next: Block[]) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
}) {
  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= blocks.length) return;
    const next = blocks.slice();
    [next[idx], next[j]] = [next[j], next[idx]];
    onChange(next);
  };
  const remove = (idx: number) => onChange(blocks.filter((_, i) => i !== idx));
  const updateOne = (idx: number, next: Block) =>
    onChange(blocks.map((b, i) => (i === idx ? next : b)));
  const add = (kind: BlockKind) => {
    const def = blockRegistry[kind].default as Block["props"];
    const candidate = { id: crypto.randomUUID(), type: kind, props: def } as unknown;
    const parsed = BlockSchema.safeParse(candidate);
    if (!parsed.success) return;
    onChange([...blocks, parsed.data]);
  };

  return (
    <div className="space-y-3">
      {blocks.length === 0 && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          No blocks yet. Add one below.
        </div>
      )}
      {blocks.map((b, i) => (
        <BlockCard
          key={b.id}
          block={b}
          index={i}
          total={blocks.length}
          onMoveUp={() => move(i, -1)}
          onMoveDown={() => move(i, 1)}
          onRemove={() => remove(i)}
          onChange={(next) => updateOne(i, next)}
          openMediaPicker={openMediaPicker}
        />
      ))}
      <AddBlockBar onAdd={add} />
    </div>
  );
}

function AddBlockBar({ onAdd }: { onAdd: (kind: BlockKind) => void }) {
  const [open, setOpen] = useState(false);
  const kinds = (Object.keys(blockRegistry) as BlockKind[]).filter(
    (kind) => kind !== "form" && kind !== "shortcode",
  );
  return (
    <div className="rounded-lg border border-dashed border-border p-3">
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full rounded bg-accent/50 px-3 py-2 text-sm font-medium hover:bg-accent"
      >
        + Add block
      </button>
      {open && (
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {kinds.map((k) => (
            <button
              key={k}
              onClick={() => {
                onAdd(k);
                setOpen(false);
              }}
              className="rounded border border-border bg-background p-3 text-left text-xs hover:bg-accent"
            >
              <div className="font-medium capitalize">{k}</div>
              <div className="mt-0.5 text-muted-foreground">{blockRegistry[k].description}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function BlockCard({
  block,
  index,
  total,
  onMoveUp,
  onMoveDown,
  onRemove,
  onChange,
  openMediaPicker,
}: {
  block: Block;
  index: number;
  total: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  onChange: (next: Block) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);

  // Edits go through BlockSchema so we never let an invalid block into state.
  const update = (props: unknown) => {
    const candidate = { ...block, props } as unknown;
    const parsed = BlockSchema.safeParse(candidate);
    if (parsed.success) onChange(parsed.data);
    else onChange({ ...block, props } as Block); // surface error via save validation
  };

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider">
            {block.type}
          </span>
          <span className="text-xs text-muted-foreground">#{index + 1}</span>
        </div>
        <div className="flex items-center gap-1">
          <IconBtn label="Move up" onClick={onMoveUp} disabled={index === 0}>
            ↑
          </IconBtn>
          <IconBtn label="Move down" onClick={onMoveDown} disabled={index === total - 1}>
            ↓
          </IconBtn>
          <IconBtn
            label={collapsed ? "Expand" : "Collapse"}
            onClick={() => setCollapsed((v) => !v)}
          >
            {collapsed ? "▸" : "▾"}
          </IconBtn>
          <IconBtn label="Remove" onClick={onRemove} danger>
            ✕
          </IconBtn>
        </div>
      </div>
      {!collapsed && (
        <div className="p-3">
          <BlockForm block={block} onChange={update} openMediaPicker={openMediaPicker} />
        </div>
      )}
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  disabled,
  danger,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`h-7 w-7 rounded text-xs ${disabled ? "opacity-30" : "hover:bg-accent"} ${danger ? "text-destructive" : ""}`}
    >
      {children}
    </button>
  );
}

// -----------------------------------------------------------------------------
// Per-block forms
// -----------------------------------------------------------------------------

function BlockForm({
  block,
  onChange,
  openMediaPicker,
}: {
  block: Block;
  onChange: (props: unknown) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
}) {
  switch (block.type) {
    case "hero": {
      const p = block.props;
      return (
        <FormGrid>
          <Field label="Eyebrow">
            <Text
              value={p.eyebrow ?? ""}
              onChange={(v) => onChange({ ...p, eyebrow: v || undefined })}
            />
          </Field>
          <Field label="Title">
            <Text value={p.title} onChange={(v) => onChange({ ...p, title: v })} />
          </Field>
          <Field label="Subtitle" full>
            <TextArea
              value={p.subtitle ?? ""}
              onChange={(v) => onChange({ ...p, subtitle: v || undefined })}
            />
          </Field>
          <Field label="CTA label">
            <Text
              value={p.ctaLabel ?? ""}
              onChange={(v) => onChange({ ...p, ctaLabel: v || undefined })}
            />
          </Field>
          <Field label="CTA href">
            <Text
              value={p.ctaHref ?? ""}
              onChange={(v) => onChange({ ...p, ctaHref: v || undefined })}
            />
          </Field>
          <Field label="Image" full>
            <MediaInput
              value={p.imageUrl ?? ""}
              onChange={(v) => onChange({ ...p, imageUrl: v || undefined })}
              openPicker={openMediaPicker}
            />
          </Field>
          <Field label="Align">
            <Select
              value={p.align ?? "center"}
              onChange={(v) => onChange({ ...p, align: v as "center" | "left" })}
              options={[
                ["center", "Center"],
                ["left", "Left"],
              ]}
            />
          </Field>
        </FormGrid>
      );
    }
    case "richText": {
      const p = block.props;
      return (
        <Field label="Body (use blank lines for paragraphs)" full>
          <TextArea rows={10} value={p.body} onChange={(v) => onChange({ ...p, body: v })} />
        </Field>
      );
    }
    case "featureGrid": {
      const p = block.props;
      const set = (next: Partial<typeof p>) => onChange({ ...p, ...next });
      return (
        <FormGrid>
          <Field label="Eyebrow">
            <Text value={p.eyebrow ?? ""} onChange={(v) => set({ eyebrow: v || undefined })} />
          </Field>
          <Field label="Title">
            <Text value={p.title ?? ""} onChange={(v) => set({ title: v || undefined })} />
          </Field>
          <Field label="Features" full>
            <RepeatList
              items={p.features}
              onChange={(items) => set({ features: items })}
              empty={{ title: "", description: "" }}
              max={12}
              render={(item, set2) => (
                <div className="grid gap-2 sm:grid-cols-[1fr_2fr]">
                  <Text
                    value={item.title}
                    onChange={(v) => set2({ ...item, title: v })}
                    placeholder="Title"
                  />
                  <Text
                    value={item.description}
                    onChange={(v) => set2({ ...item, description: v })}
                    placeholder="Description"
                  />
                </div>
              )}
            />
          </Field>
        </FormGrid>
      );
    }
    case "servicesList":
    case "staffList":
    case "gallery": {
      const p = block.props;
      return (
        <FormGrid>
          <Field label="Eyebrow">
            <Text
              value={p.eyebrow ?? ""}
              onChange={(v) => onChange({ ...p, eyebrow: v || undefined })}
            />
          </Field>
          <Field label="Title">
            <Text
              value={p.title ?? ""}
              onChange={(v) => onChange({ ...p, title: v || undefined })}
            />
          </Field>
          <p className="col-span-full text-xs text-muted-foreground">
            Data is pulled from your tenant's{" "}
            {block.type === "servicesList"
              ? "services"
              : block.type === "staffList"
                ? "staff"
                : "gallery"}
            .
          </p>
        </FormGrid>
      );
    }
    case "faq": {
      const p = block.props;
      const set = (next: Partial<typeof p>) => onChange({ ...p, ...next });
      return (
        <FormGrid>
          <Field label="Eyebrow">
            <Text value={p.eyebrow ?? ""} onChange={(v) => set({ eyebrow: v || undefined })} />
          </Field>
          <Field label="Title">
            <Text value={p.title ?? ""} onChange={(v) => set({ title: v || undefined })} />
          </Field>
          <Field label="Items" full>
            <RepeatList
              items={p.items}
              onChange={(items) => set({ items })}
              empty={{ q: "", a: "" }}
              max={30}
              render={(item, set2) => (
                <div className="grid gap-2">
                  <Text
                    value={item.q}
                    onChange={(v) => set2({ ...item, q: v })}
                    placeholder="Question"
                  />
                  <TextArea
                    value={item.a}
                    onChange={(v) => set2({ ...item, a: v })}
                    placeholder="Answer"
                  />
                </div>
              )}
            />
          </Field>
        </FormGrid>
      );
    }
    case "cta": {
      const p = block.props;
      return (
        <FormGrid>
          <Field label="Title" full>
            <Text value={p.title} onChange={(v) => onChange({ ...p, title: v })} />
          </Field>
          <Field label="Body" full>
            <TextArea
              value={p.body ?? ""}
              onChange={(v) => onChange({ ...p, body: v || undefined })}
            />
          </Field>
          <Field label="CTA label">
            <Text value={p.ctaLabel} onChange={(v) => onChange({ ...p, ctaLabel: v })} />
          </Field>
          <Field label="CTA href">
            <Text value={p.ctaHref} onChange={(v) => onChange({ ...p, ctaHref: v })} />
          </Field>
        </FormGrid>
      );
    }
    case "bookingWidget": {
      const p = block.props;
      return (
        <FormGrid>
          <Field label="Title">
            <Text
              value={p.title ?? ""}
              onChange={(v) => onChange({ ...p, title: v || undefined })}
            />
          </Field>
          <Field label="Body" full>
            <TextArea
              value={p.body ?? ""}
              onChange={(v) => onChange({ ...p, body: v || undefined })}
            />
          </Field>
        </FormGrid>
      );
    }
    case "form": {
      const p = block.props;
      const set = (next: Partial<typeof p>) => onChange({ ...p, ...next });
      return (
        <FormGrid>
          <Field label="Eyebrow">
            <Text value={p.eyebrow ?? ""} onChange={(v) => set({ eyebrow: v || undefined })} />
          </Field>
          <Field label="Title">
            <Text value={p.title ?? ""} onChange={(v) => set({ title: v || undefined })} />
          </Field>
          <Field label="Description" full>
            <TextArea
              value={p.description ?? ""}
              onChange={(v) => set({ description: v || undefined })}
            />
          </Field>
          <Field label="Submit button label">
            <Text value={p.submitLabel} onChange={(v) => set({ submitLabel: v })} />
          </Field>
          <Field label="Form name (internal)">
            <Text value={p.formName ?? ""} onChange={(v) => set({ formName: v || undefined })} />
          </Field>
          <Field label="Success message" full>
            <TextArea value={p.successMessage} onChange={(v) => set({ successMessage: v })} />
          </Field>
          <Field label="Fields" full>
            <RepeatList
              items={p.fields}
              onChange={(items) => set({ fields: items })}
              empty={{ name: "field", label: "Field", type: "text" as const }}
              max={12}
              render={(item, set2) => (
                <div className="grid gap-2 sm:grid-cols-[1fr_1.5fr_120px_80px]">
                  <Text
                    value={item.name}
                    onChange={(v) => set2({ ...item, name: v })}
                    placeholder="name (key)"
                  />
                  <Text
                    value={item.label}
                    onChange={(v) => set2({ ...item, label: v })}
                    placeholder="Label"
                  />
                  <Select
                    value={item.type}
                    onChange={(v) => set2({ ...item, type: v as typeof item.type })}
                    options={[
                      ["text", "Text"],
                      ["email", "Email"],
                      ["tel", "Phone"],
                      ["textarea", "Textarea"],
                    ]}
                  />
                  <label className="flex items-center gap-1 text-xs">
                    <input
                      type="checkbox"
                      checked={!!item.required}
                      onChange={(e) => set2({ ...item, required: e.target.checked })}
                    />
                    Required
                  </label>
                </div>
              )}
            />
          </Field>
        </FormGrid>
      );
    }
  }
}

// -----------------------------------------------------------------------------
// Form primitives
// -----------------------------------------------------------------------------

function FormGrid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}
function Field({
  label,
  children,
  full,
}: {
  label: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <label className={`block ${full ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
function Text({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm"
    />
  );
}
function TextArea({
  value,
  onChange,
  rows,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={rows ?? 4}
      placeholder={placeholder}
      className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm"
    />
  );
}
function Select({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm"
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
function MediaInput({
  value,
  onChange,
  openPicker,
}: {
  value: string;
  onChange: (v: string) => void;
  openPicker: (cb: (url: string) => void) => void;
}) {
  return (
    <div className="flex gap-2">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="https://… or /api/public/m/…"
        className="flex-1 rounded border border-border bg-background px-2 py-1.5 text-sm"
      />
      <button
        type="button"
        onClick={() => openPicker(onChange)}
        className="rounded border border-border bg-card px-3 text-sm hover:bg-accent"
      >
        Browse
      </button>
      {value && /\.(jpe?g|png|gif|webp|avif|svg)(\?|$)/i.test(value) && (
        <img
          src={value}
          alt=""
          loading="lazy"
          className="h-10 w-10 rounded border border-border object-cover"
        />
      )}
    </div>
  );
}

function RepeatList<T>({
  items,
  onChange,
  render,
  empty,
  max,
}: {
  items: T[];
  onChange: (next: T[]) => void;
  render: (item: T, set: (next: T) => void) => React.ReactNode;
  empty: T;
  max: number;
}) {
  const set = (idx: number, next: T) => onChange(items.map((it, i) => (i === idx ? next : it)));
  const move = (idx: number, dir: -1 | 1) => {
    const j = idx + dir;
    if (j < 0 || j >= items.length) return;
    const next = items.slice();
    [next[idx], next[j]] = [next[j], next[idx]];
    onChange(next);
  };
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="rounded border border-border bg-background p-2">
          <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
            <span>#{i + 1}</span>
            <span className="flex gap-1">
              <IconBtn label="Move up" onClick={() => move(i, -1)} disabled={i === 0}>
                ↑
              </IconBtn>
              <IconBtn
                label="Move down"
                onClick={() => move(i, 1)}
                disabled={i === items.length - 1}
              >
                ↓
              </IconBtn>
              <IconBtn
                label="Remove"
                onClick={() => onChange(items.filter((_, k) => k !== i))}
                danger
              >
                ✕
              </IconBtn>
            </span>
          </div>
          {render(it, (next) => set(i, next))}
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...items, empty])}
        disabled={items.length >= max}
        className="rounded bg-accent/50 px-2 py-1 text-xs hover:bg-accent disabled:opacity-50"
      >
        + Add item
      </button>
    </div>
  );
}

// -----------------------------------------------------------------------------
// SEO editor
// -----------------------------------------------------------------------------

function SeoEditor({
  seo,
  onChange,
  openMediaPicker,
}: {
  seo: Seo;
  onChange: (next: Seo) => void;
  openMediaPicker: (cb: (url: string) => void) => void;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <FormGrid>
        <Field label="SEO title" full>
          <Text
            value={seo.title ?? ""}
            onChange={(v) => onChange({ ...seo, title: v || undefined })}
          />
        </Field>
        <Field label="SEO description" full>
          <TextArea
            value={seo.description ?? ""}
            onChange={(v) => onChange({ ...seo, description: v || undefined })}
          />
        </Field>
        <Field label="OG image" full>
          <MediaInput
            value={seo.ogImage ?? ""}
            onChange={(v) => onChange({ ...seo, ogImage: v || undefined })}
            openPicker={openMediaPicker}
          />
        </Field>
      </FormGrid>
      <p className="mt-3 text-xs text-muted-foreground">
        Title and description default to the page title and first Hero block when left blank.
      </p>
    </div>
  );
}

// -----------------------------------------------------------------------------
// Media library
// -----------------------------------------------------------------------------

function useMediaList(companyId: string) {
  const listFn = useServerFn(listMedia);
  return useQuery({
    queryKey: ["media", companyId],
    queryFn: () => listFn({ data: { companyId } }),
  });
}

function MediaLibrary({ companyId }: { companyId: string }) {
  const { has: hasPermission } = usePermissions();
  const canDeleteMedia = hasPermission("media.delete");
  const qc = useQueryClient();
  const media = useMediaList(companyId);
  const registerFn = useServerFn(registerMediaAsset);
  const deleteFn = useServerFn(deleteMediaAsset);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setBusy(true);
    setErr(null);
    try {
      await Promise.all(
        Array.from(files).map(async (file) => {
          if (file.size > 10 * 1024 * 1024) throw new Error(`${file.name}: max 10MB`);
          const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
          const path = `${companyId}/${crypto.randomUUID()}-${safe}`;
          const { error } = await supabase.storage.from("media").upload(path, file, {
            cacheControl: "31536000",
            contentType: file.type || undefined,
            upsert: false,
          });
          if (error) throw error;
          // Probe dimensions for images
          let width: number | undefined, height: number | undefined;
          if (file.type.startsWith("image/")) {
            try {
              const dim = await readImageDimensions(file);
              width = dim.width;
              height = dim.height;
            } catch {
              /* ignore */
            }
          }
          await registerFn({
            data: {
              companyId,
              storagePath: path,
              mimeType: file.type || undefined,
              sizeBytes: file.size,
              width,
              height,
            },
          });
        }),
      );
      qc.invalidateQueries({ queryKey: ["media", companyId] });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const del = useMutation({
    mutationFn: (assetId: string) => deleteFn({ data: { assetId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["media", companyId] }),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-border p-4">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          onChange={(e) => upload(e.target.files)}
          className="text-sm"
        />
        {busy && <span className="text-xs text-muted-foreground">Uploading…</span>}
        {err && <span className="text-xs text-destructive">{err}</span>}
      </div>
      {media.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {(media.data ?? []).map((m) => (
            <figure key={m.id} className="overflow-hidden rounded-lg border border-border bg-card">
              <img
                src={mediaUrl(m.storage_path)}
                alt={m.alt ?? ""}
                loading="lazy"
                className="h-32 w-full object-cover"
              />
              <figcaption className="space-y-1 p-2 text-xs">
                <input
                  readOnly
                  value={mediaUrl(m.storage_path)}
                  onFocus={(e) => e.currentTarget.select()}
                  className="w-full truncate rounded border border-border bg-background px-1 py-0.5 font-mono text-[10px]"
                />
                <div className="flex items-center justify-between text-muted-foreground">
                  <span>{m.width && m.height ? `${m.width}×${m.height}` : "—"}</span>
                  <button
                    disabled={!canDeleteMedia || del.isPending}
                    title={
                      canDeleteMedia
                        ? "Delete this image"
                        : "Deleting media requires owner or workspace admin access"
                    }
                    aria-disabled={!canDeleteMedia}
                    onClick={() => {
                      if (!canDeleteMedia) return;
                      if (confirm("Delete this image?")) del.mutate(m.id);
                    }}
                    className="text-destructive hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </figcaption>
            </figure>
          ))}
          {media.data?.length === 0 && (
            <p className="col-span-full text-sm text-muted-foreground">No media yet.</p>
          )}
        </div>
      )}
    </div>
  );
}

function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

function MediaPickerDialog({
  companyId,
  onPick,
  onClose,
}: {
  companyId: string;
  onPick: (url: string) => void;
  onClose: () => void;
}) {
  const media = useMediaList(companyId);
  const items = useMemo(() => media.data ?? [], [media.data]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[80vh] w-full max-w-3xl overflow-auto rounded-lg border border-border bg-background p-4 shadow-xl"
      >
        <div className="mb-3 flex items-center justify-between">
          <h4 className="font-display text-lg">Pick an image</h4>
          <button onClick={onClose} className="rounded px-2 py-1 text-sm hover:bg-accent">
            Close
          </button>
        </div>
        {items.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            No media yet — upload from the Media tab.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {items.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onPick(mediaUrl(m.storage_path))}
                className="overflow-hidden rounded border border-border hover:ring-2 hover:ring-primary"
              >
                <img
                  src={mediaUrl(m.storage_path)}
                  alt={m.alt ?? ""}
                  loading="lazy"
                  className="h-32 w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
