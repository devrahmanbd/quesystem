import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { getMyCompany } from "@/lib/companies.functions";
import {
  listMyPages, getPageDraft, createPage, saveDraft, publishPage, unpublishPage, deletePage,
} from "@/lib/pages.functions";
import { BlocksSchema } from "@/cms/blocks/registry";

export const Route = createFileRoute("/_authenticated/dashboard/pages")({
  component: PagesAdmin,
});

function PagesAdmin() {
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
  return <PagesInner companyId={company.data.id} />;
}

function PagesInner({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const listFn = useServerFn(listMyPages);
  const createFn = useServerFn(createPage);
  const deleteFn = useServerFn(deletePage);

  const list = useQuery({
    queryKey: ["my-pages", companyId],
    queryFn: () => listFn({ data: { companyId } }),
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newSlug, setNewSlug] = useState("home");
  const [newTitle, setNewTitle] = useState("Home");
  const [createErr, setCreateErr] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: (input: { slug: string; title: string }) => createFn({ data: { companyId, ...input } }),
    onSuccess: (page) => {
      setCreateErr(null);
      qc.invalidateQueries({ queryKey: ["my-pages", companyId] });
      setSelectedId(page.id);
    },
    onError: (e: Error) => setCreateErr(e.message),
  });

  const del = useMutation({
    mutationFn: (pageId: string) => deleteFn({ data: { pageId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-pages", companyId] });
      setSelectedId(null);
    },
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
      <aside className="space-y-4">
        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="font-display text-lg">Pages</h3>
          <ul className="mt-3 space-y-1">
            {(list.data ?? []).map((p) => (
              <li key={p.id}>
                <button
                  onClick={() => setSelectedId(p.id)}
                  className={`flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm ${selectedId === p.id ? "bg-accent" : "hover:bg-accent/50"}`}
                >
                  <span>
                    <span className="font-medium">{p.title}</span>
                    <span className="ml-2 text-xs text-muted-foreground">/{p.slug}</span>
                  </span>
                  <span className={`rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wider ${p.status === "published" ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"}`}>
                    {p.status}
                  </span>
                </button>
              </li>
            ))}
            {list.data?.length === 0 && <p className="text-xs text-muted-foreground">No pages yet.</p>}
          </ul>
        </div>

        <div className="rounded-lg border border-border bg-card p-4">
          <h3 className="font-display text-lg">New page</h3>
          <div className="mt-3 space-y-2">
            <input
              value={newTitle} onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Title"
              className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm"
            />
            <input
              value={newSlug} onChange={(e) => setNewSlug(e.target.value.toLowerCase())}
              placeholder="slug"
              className="w-full rounded border border-border bg-background px-2 py-1.5 text-sm font-mono"
            />
            <button
              onClick={() => create.mutate({ slug: newSlug, title: newTitle })}
              disabled={create.isPending}
              className="w-full rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {create.isPending ? "Creating…" : "Create"}
            </button>
            {createErr && <p className="text-xs text-destructive">{createErr}</p>}
          </div>
        </div>
      </aside>

      <section>
        {selectedId ? (
          <PageEditor key={selectedId} pageId={selectedId} onDelete={() => del.mutate(selectedId)} />
        ) : (
          <div className="rounded-lg border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
            Select a page from the list, or create a new one.
          </div>
        )}
      </section>
    </div>
  );
}

function PageEditor({ pageId, onDelete }: { pageId: string; onDelete: () => void }) {
  const qc = useQueryClient();
  const getDraftFn = useServerFn(getPageDraft);
  const saveDraftFn = useServerFn(saveDraft);
  const publishFn = useServerFn(publishPage);
  const unpublishFn = useServerFn(unpublishPage);

  const draft = useQuery({
    queryKey: ["page-draft", pageId],
    queryFn: () => getDraftFn({ data: { pageId } }),
  });

  const [blocksText, setBlocksText] = useState("");
  const [title, setTitle] = useState("");
  const [parseErr, setParseErr] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  const [lastVersionId, setLastVersionId] = useState<string | null>(null);

  useEffect(() => {
    if (draft.data) {
      setTitle(draft.data.page.title);
      const blocks = draft.data.latestVersion?.blocks ?? [];
      setBlocksText(JSON.stringify(blocks, null, 2));
      setLastVersionId(draft.data.latestVersion?.id ?? null);
    }
  }, [draft.data]);

  const save = useMutation({
    mutationFn: async () => {
      setParseErr(null);
      setSaveErr(null);
      let parsed: unknown;
      try { parsed = JSON.parse(blocksText); } catch (e) { throw new Error("Invalid JSON: " + (e as Error).message); }
      const validated = BlocksSchema.safeParse(parsed);
      if (!validated.success) throw new Error("Invalid blocks: " + validated.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; "));
      return saveDraftFn({ data: { pageId, blocks: validated.data, title } });
    },
    onSuccess: (v) => {
      setLastVersionId(v.id);
      qc.invalidateQueries({ queryKey: ["page-draft", pageId] });
      qc.invalidateQueries({ queryKey: ["my-pages"] });
    },
    onError: (e: Error) => setSaveErr(e.message),
  });

  const publish = useMutation({
    mutationFn: () => {
      if (!lastVersionId) throw new Error("Save a draft first");
      return publishFn({ data: { pageId, versionId: lastVersionId } });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["page-draft", pageId] });
      qc.invalidateQueries({ queryKey: ["my-pages"] });
      qc.invalidateQueries({ queryKey: ["tenant-page"] });
    },
    onError: (e: Error) => setSaveErr(e.message),
  });

  const unpublish = useMutation({
    mutationFn: () => unpublishFn({ data: { pageId } }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["page-draft", pageId] });
      qc.invalidateQueries({ queryKey: ["my-pages"] });
      qc.invalidateQueries({ queryKey: ["tenant-page"] });
    },
  });

  if (draft.isLoading) return <p className="text-sm text-muted-foreground">Loading editor…</p>;
  if (!draft.data) return <p className="text-sm text-destructive">Failed to load page.</p>;

  const published = draft.data.page.status === "published";

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <input
          value={title} onChange={(e) => setTitle(e.target.value)}
          className="flex-1 rounded border border-border bg-background px-3 py-2 text-sm font-display text-xl"
        />
        <span className={`rounded px-2 py-1 text-xs ${published ? "bg-emerald-100 text-emerald-700" : "bg-muted text-muted-foreground"}`}>
          {published ? "Published" : "Draft"}
        </span>
      </div>

      <textarea
        value={blocksText}
        onChange={(e) => setBlocksText(e.target.value)}
        spellCheck={false}
        className="h-[28rem] w-full rounded border border-border bg-background p-3 font-mono text-xs"
      />
      {parseErr && <p className="text-sm text-destructive">{parseErr}</p>}
      {saveErr && <p className="text-sm text-destructive">{saveErr}</p>}

      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => save.mutate()}
          disabled={save.isPending}
          className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          {save.isPending ? "Saving…" : "Save draft"}
        </button>
        <button
          onClick={() => publish.mutate()}
          disabled={publish.isPending || !lastVersionId}
          className="rounded border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-accent disabled:opacity-50"
        >
          {publish.isPending ? "Publishing…" : "Publish latest version"}
        </button>
        {published && (
          <button
            onClick={() => unpublish.mutate()}
            className="rounded border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-accent"
          >
            Unpublish
          </button>
        )}
        <button
          onClick={() => { if (confirm("Delete this page? This cannot be undone.")) onDelete(); }}
          className="ml-auto rounded border border-destructive/40 bg-card px-4 py-2 text-sm font-medium text-destructive hover:bg-destructive/5"
        >
          Delete
        </button>
      </div>

      <p className="text-xs text-muted-foreground">
        Edit blocks as JSON. Each block has <code>id</code>, <code>type</code>, and <code>props</code>.
        Valid types: hero, richText, featureGrid, servicesList, staffList, gallery, faq, cta, bookingWidget.
        Drag-and-drop builder lands in Phase 8.
      </p>
    </div>
  );
}
