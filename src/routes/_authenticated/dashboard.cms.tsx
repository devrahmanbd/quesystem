import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { checkIsAdmin } from "@/lib/admin.functions";
import {
  adminListPosts,
  adminGetPost,
  adminUpsertPost,
  adminDeletePost,
} from "@/lib/cms.functions";
import { renderMarkdown } from "@/lib/markdown";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard/cms")({ component: CmsPage });

type Kind = "blog" | "doc" | "legal";

function CmsPage() {
  const check = useServerFn(checkIsAdmin);
  const { data: access, isLoading } = useQuery({ queryKey: ["is-admin"], queryFn: () => check() });
  if (isLoading) return <DashboardShell><p className="text-sm text-muted-foreground">Checking access…</p></DashboardShell>;
  if (!access?.isAdmin) {
    return (
      <DashboardShell>
        <div className="rounded-xl border border-border bg-card p-10 text-center">
          <h1 className="font-display text-2xl">Restricted</h1>
          <p className="mt-2 text-sm text-muted-foreground">Super admin access required.</p>
        </div>
      </DashboardShell>
    );
  }
  return <DashboardShell><CmsConsole /></DashboardShell>;
}

function CmsConsole() {
  const qc = useQueryClient();
  const listFn = useServerFn(adminListPosts);
  const upsertFn = useServerFn(adminUpsertPost);
  const deleteFn = useServerFn(adminDeletePost);
  const getFn = useServerFn(adminGetPost);

  const [kind, setKind] = useState<Kind>("blog");
  const [editingId, setEditingId] = useState<string | null>(null);

  const { data: posts = [] } = useQuery({
    queryKey: ["cms-posts", kind],
    queryFn: () => listFn({ data: { kind } }),
  });

  const { data: editing } = useQuery({
    queryKey: ["cms-post", editingId],
    queryFn: () => (editingId ? getFn({ data: { id: editingId } }) : null),
    enabled: !!editingId,
  });

  const blank = useMemo(
    () => ({ kind, slug: "", title: "", excerpt: "", body_md: "", cover_url: "", seo_title: "", seo_description: "", published: false }),
    [kind],
  );
  const [form, setForm] = useState<any>(blank);

  useEffect(() => {
    if (editingId && editing) setForm(editing);
    if (!editingId) setForm(blank);
  }, [editing, editingId, blank]);

  const save = useMutation({
    mutationFn: (data: any) => upsertFn({ data }),
    onSuccess: (row: any) => {
      toast.success("Saved");
      setEditingId(row.id);
      qc.invalidateQueries({ queryKey: ["cms-posts"] });
      qc.invalidateQueries({ queryKey: ["cms-post", row.id] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Save failed"),
  });

  const del = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted");
      setEditingId(null);
      qc.invalidateQueries({ queryKey: ["cms-posts"] });
    },
  });

  const slugify = (s: string) => s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">Content</p>
        <h1 className="mt-2 font-display text-3xl">CMS — Blog, Docs & Legal</h1>
        <p className="mt-1 text-sm text-muted-foreground">Write in Markdown. SEO, sitemap & schema are auto-generated.</p>
      </div>

      <div className="flex gap-2 border-b border-border">
        {(["blog", "doc", "legal"] as const).map((k) => (
          <button
            key={k}
            onClick={() => { setKind(k); setEditingId(null); }}
            className={`px-4 py-2 text-sm capitalize ${kind === k ? "border-b-2 border-foreground font-medium" : "text-muted-foreground"}`}
          >
            {k}
          </button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        {/* List */}
        <aside className="space-y-2">
          <button
            onClick={() => { setEditingId(null); setForm(blank); }}
            className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            + New {kind}
          </button>
          <ul className="space-y-1">
            {posts.map((p: any) => (
              <li key={p.id}>
                <button
                  onClick={() => setEditingId(p.id)}
                  className={`w-full rounded-md border px-3 py-2 text-left text-sm ${editingId === p.id ? "border-foreground bg-accent" : "border-border hover:bg-accent/50"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{p.title || "(untitled)"}</span>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${p.published ? "bg-green-100 text-green-800" : "bg-muted text-muted-foreground"}`}>
                      {p.published ? "live" : "draft"}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground">/{p.slug}</div>
                </button>
              </li>
            ))}
            {posts.length === 0 && <li className="text-xs text-muted-foreground">No posts yet.</li>}
          </ul>
        </aside>

        {/* Editor */}
        <section className="space-y-4 rounded-xl border border-border bg-card p-5">
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Title" value={form.title} onChange={(v) => setForm((f: any) => ({ ...f, title: v, slug: f.slug || slugify(v) }))} />
            <Field label="Slug" value={form.slug} onChange={(v) => setForm((f: any) => ({ ...f, slug: slugify(v) }))} />
            <Field label="Cover image URL" value={form.cover_url ?? ""} onChange={(v) => setForm((f: any) => ({ ...f, cover_url: v }))} className="md:col-span-2" />
            <Field label="Excerpt" value={form.excerpt ?? ""} onChange={(v) => setForm((f: any) => ({ ...f, excerpt: v }))} className="md:col-span-2" />
            <Field label="SEO title" value={form.seo_title ?? ""} onChange={(v) => setForm((f: any) => ({ ...f, seo_title: v }))} />
            <Field label="SEO description" value={form.seo_description ?? ""} onChange={(v) => setForm((f: any) => ({ ...f, seo_description: v }))} />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted-foreground">Markdown</label>
            <div className="grid gap-3 md:grid-cols-2">
              <textarea
                value={form.body_md ?? ""}
                onChange={(e) => setForm((f: any) => ({ ...f, body_md: e.target.value }))}
                className="min-h-[420px] w-full rounded-md border border-border bg-background p-3 font-mono text-sm"
                placeholder={"# Heading\n\nWrite content in **Markdown**..."}
              />
              <div
                className="prose prose-neutral max-w-none overflow-auto rounded-md border border-border bg-background p-4 dark:prose-invert"
                dangerouslySetInnerHTML={{ __html: renderMarkdown(form.body_md ?? "") }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!form.published} onChange={(e) => setForm((f: any) => ({ ...f, published: e.target.checked }))} />
              Published
            </label>
            <button
              onClick={() => save.mutate({ ...form, id: editingId ?? undefined, kind })}
              disabled={save.isPending || !form.title || !form.slug}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {save.isPending ? "Saving…" : editingId ? "Update" : "Create"}
            </button>
            {editingId && (
              <>
                <a
                  href={`/${kind === "doc" ? "docs" : kind === "legal" ? "legal" : "blog"}/${form.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-sm text-signature-coral underline"
                >
                  View ↗
                </a>
                <button
                  onClick={() => { if (confirm("Delete this post?")) del.mutate(editingId); }}
                  className="ml-auto rounded-lg border border-destructive px-4 py-2 text-sm text-destructive hover:bg-destructive/10"
                >
                  Delete
                </button>
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function Field({ label, value, onChange, className = "" }: { label: string; value: string; onChange: (v: string) => void; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
      />
    </label>
  );
}
