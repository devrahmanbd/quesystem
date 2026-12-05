import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import {
  adminListPosts,
  adminGetPost,
  adminUpsertPost,
  adminDeletePost,
  adminListVersions,
  adminRestoreVersion,
  adminListCmsAudit,
  adminUploadCmsMedia,
  adminListRegenJobs,
  adminTriggerRegen,
  checkCmsAccess,
  type CmsPostUpsertData,
} from "@/lib/cms.functions";
import type { Json } from "@/integrations/supabase/types";
import { renderMarkdown } from "@/lib/markdown";
import { toast } from "sonner";
import { SeoPanel } from "@/components/seo/SeoPanel";
import { getMyCompany } from "@/lib/companies.functions";
import { listPostsV2 } from "@/lib/posts.functions";
import { PostsListV2 } from "@/components/posts/posts-list-v2";

export const Route = createFileRoute("/_authenticated/dashboard/cms")({ component: CmsPage });

type Kind = "blog" | "doc" | "legal";

// Version snapshots, audit metadata and regen-job details are jsonb columns
// (typed Json). Their writers store plain string values under the keys read
// here (post title/slug in snapshots and audit metadata; the regen step
// outcome under "sitemap"), so read them through this narrowing accessor:
// non-object values and non-string entries yield undefined, which is what
// the previous direct property reads produced for those shapes.
function jsonString(value: Json | null | undefined, key: string): string | undefined {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const entry = value[key];
    return typeof entry === "string" ? entry : undefined;
  }
  return undefined;
}

function CmsPage() {
  const check = useServerFn(checkCmsAccess);
  const { data: access, isLoading } = useQuery({
    queryKey: ["cms-access"],
    queryFn: () => check(),
  });
  if (isLoading)
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Checking access…</p>
      </DashboardShell>
    );
  if (!access?.canEdit) {
    return (
      <DashboardShell>
        <div className="rounded-xl border border-border bg-card p-10 text-center">
          <h1 className="font-display text-2xl">Restricted</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            CMS access is limited to platform admins and company owners.
          </p>
        </div>
      </DashboardShell>
    );
  }
  return (
    <DashboardShell>
      <CmsConsole />
    </DashboardShell>
  );
}

function CmsConsole() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const listFn = useServerFn(adminListPosts);
  const upsertFn = useServerFn(adminUpsertPost);
  type CmsForm = CmsPostUpsertData;
  const deleteFn = useServerFn(adminDeletePost);
  const getFn = useServerFn(adminGetPost);
  const versionsFn = useServerFn(adminListVersions);
  const restoreFn = useServerFn(adminRestoreVersion);
  const auditFn = useServerFn(adminListCmsAudit);
  const uploadFn = useServerFn(adminUploadCmsMedia);
  const regenJobsFn = useServerFn(adminListRegenJobs);
  const triggerRegenFn = useServerFn(adminTriggerRegen);

  const [kind, setKind] = useState<Kind>("blog");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [showAudit, setShowAudit] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const getCompanyFn = useServerFn(getMyCompany);
  const { data: myCompany } = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getCompanyFn(),
  });
  const companyId = myCompany?.id;

  const listPostsV2Fn = useServerFn(listPostsV2);
  const [postStatusFilter, setPostStatusFilter] = useState("all");
  const [postCategoryFilter, setPostCategoryFilter] = useState("");
  const [postSearch, setPostSearch] = useState("");

  const { data: v2Data, isLoading: isLoadingV2 } = useQuery({
    queryKey: ["posts-list-v2", companyId, postStatusFilter, postCategoryFilter, postSearch],
    queryFn: () =>
      companyId
        ? listPostsV2Fn({
            data: {
              companyId,
              status: postStatusFilter as
                "all" | "published" | "draft" | "scheduled" | "in_review" | "trashed",
              categoryId: postCategoryFilter || undefined,
              search: postSearch || undefined,
            },
          })
        : { posts: [], counts: { all: 0 }, categories: [] },
    enabled: !!companyId && kind === "blog",
  });

  const { data: posts = [] } = useQuery({
    queryKey: ["cms-posts", kind],
    queryFn: () => listFn({ data: { kind } }),
  });

  const { data: editing } = useQuery({
    queryKey: ["cms-post", editingId],
    queryFn: () => (editingId && editingId !== "new" ? getFn({ data: { id: editingId } }) : null),
    enabled: !!editingId && editingId !== "new",
  });

  const blank = useMemo(
    () => ({
      kind,
      slug: "",
      title: "",
      excerpt: "",
      body_md: "",
      cover_url: "",
      seo_title: "",
      seo_description: "",
      published: false,
    }),
    [kind],
  );
  const [form, setForm] = useState<CmsForm>(blank);

  useEffect(() => {
    if (editingId && editing) setForm(editing);
    if (!editingId) setForm(blank);
  }, [editing, editingId, blank]);

  const save = useMutation({
    mutationFn: (data: CmsForm) => upsertFn({ data }),
    onSuccess: (row) => {
      toast.success("Saved — regenerating sitemap");
      setEditingId(row.id);
      qc.invalidateQueries({ queryKey: ["cms-posts"] });
      qc.invalidateQueries({ queryKey: ["cms-post", row.id] });
      qc.invalidateQueries({ queryKey: ["cms-regen-jobs"] });
      // Browser-side cache warm so the next crawl gets fresh XML even if the
      // server-side fetch was skipped (no PUBLIC_BASE_URL set).
      fetch("/sitemap.xml", { cache: "reload" }).catch(() => {});
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Save failed"),
  });

  const del = useMutation({
    mutationFn: (id: string) => deleteFn({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted");
      setEditingId(null);
      qc.invalidateQueries({ queryKey: ["cms-posts"] });
      qc.invalidateQueries({ queryKey: ["cms-regen-jobs"] });
      fetch("/sitemap.xml", { cache: "reload" }).catch(() => {});
    },
  });

  const restore = useMutation({
    mutationFn: (versionId: string) => restoreFn({ data: { versionId } }),
    onSuccess: () => {
      toast.success("Restored");
      qc.invalidateQueries({ queryKey: ["cms-post", editingId] });
      qc.invalidateQueries({ queryKey: ["cms-versions", editingId] });
      setShowHistory(false);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Restore failed"),
  });

  const slugify = (s: string) =>
    s
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  // ---------------------------------------------------------------------------
  // Image optimization happens at the upload edge, in the browser:
  //   * downscale to MAX_DIM (longest side)
  //   * re-encode to WebP @ ~0.82 quality (falls back to JPEG, then original)
  //   * skip SVG / GIF / very small images (would only hurt quality)
  // This is done browser-side because the Cloudflare Worker runtime can't run
  // `sharp` (native binary) and WASM image libs add ~3MB to the cold start.
  // Outcome is identical: smaller bytes land in storage and on every page view.
  // ---------------------------------------------------------------------------
  const MAX_DIM = 1920;
  const TARGET_QUALITY = 0.82;

  async function bytesToBase64(buf: ArrayBuffer): Promise<string> {
    const bytes = new Uint8Array(buf);
    let bin = "";
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      bin += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + CHUNK)));
    }
    return btoa(bin);
  }

  async function optimizeImage(
    file: File,
  ): Promise<{ blob: Blob; filename: string; contentType: string }> {
    // SVG and animated GIFs: keep as-is. Tiny files (<60KB): not worth re-encoding.
    if (
      file.type === "image/svg+xml" ||
      file.type === "image/gif" ||
      !file.type.startsWith("image/") ||
      file.size < 60_000
    ) {
      return {
        blob: file,
        filename: file.name,
        contentType: file.type || "application/octet-stream",
      };
    }
    try {
      const url = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = rej;
        i.src = url;
      });
      const scale = Math.min(1, MAX_DIM / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * scale);
      const h = Math.round(img.naturalHeight * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no 2d ctx");
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);

      const tryEncode = (mime: string) =>
        new Promise<Blob | null>((res) => canvas.toBlob((b) => res(b), mime, TARGET_QUALITY));
      let out = await tryEncode("image/webp");
      let ext = "webp";
      let ct = "image/webp";
      if (!out || out.size >= file.size) {
        const jpg = await tryEncode("image/jpeg");
        if (jpg && jpg.size < (out?.size ?? file.size)) {
          out = jpg;
          ext = "jpg";
          ct = "image/jpeg";
        }
      }
      if (!out || out.size >= file.size) {
        return { blob: file, filename: file.name, contentType: file.type };
      }
      const base = file.name.replace(/\.[^.]+$/, "");
      return { blob: out, filename: `${base}.${ext}`, contentType: ct };
    } catch {
      return {
        blob: file,
        filename: file.name,
        contentType: file.type || "application/octet-stream",
      };
    }
  }

  async function uploadImage(file: File, mode: "cover" | "inline") {
    if (file.size > 15 * 1024 * 1024) {
      toast.error("Max 15MB");
      return;
    }
    const t = toast.loading("Optimizing…");
    try {
      const opt = await optimizeImage(file);
      const buf = await opt.blob.arrayBuffer();
      const base64 = await bytesToBase64(buf);
      toast.loading("Uploading…", { id: t });
      const res = await uploadFn({
        data: { filename: opt.filename, contentType: opt.contentType, base64 },
      });
      toast.dismiss(t);
      const saved = file.size - opt.blob.size;
      const pct = Math.round((saved / file.size) * 100);
      toast.success(
        saved > 0
          ? `Uploaded (${(opt.blob.size / 1024).toFixed(0)}KB · saved ${pct}%)`
          : `Uploaded (${(opt.blob.size / 1024).toFixed(0)}KB)`,
      );
      if (mode === "cover") {
        setForm((f) => ({ ...f, cover_url: res.url }));
      } else {
        const md = `\n\n![${opt.filename}](${res.url})\n\n`;
        const el = bodyRef.current;
        const cur = form.body_md ?? "";
        if (el) {
          const start = el.selectionStart ?? cur.length;
          setForm((f) => ({ ...f, body_md: cur.slice(0, start) + md + cur.slice(start) }));
        } else {
          setForm((f) => ({ ...f, body_md: cur + md }));
        }
      }
    } catch (e) {
      toast.dismiss(t);
      toast.error(e instanceof Error ? e.message : "Upload failed");
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          Content
        </p>
        <h1 className="mt-2 font-display text-3xl">CMS — Blog, Docs & Legal</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Write in Markdown. SEO, sitemap & schema auto-regenerate.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border">
        <div className="flex gap-2">
          {(["blog", "doc", "legal"] as const).map((k) => (
            <button
              key={k}
              onClick={() => {
                setKind(k);
                setEditingId(null);
              }}
              className={`px-4 py-2 text-sm capitalize ${kind === k ? "border-b-2 border-foreground font-medium" : "text-muted-foreground"}`}
            >
              {k}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowAudit((v) => !v)}
          className="text-xs text-muted-foreground underline"
        >
          {showAudit ? "Hide" : "Show"} activity log
        </button>
      </div>

      {showAudit && <AuditPanel auditFn={auditFn} postId={editingId} />}

      <RegenPanel
        jobsFn={regenJobsFn}
        triggerFn={triggerRegenFn}
        onTriggered={() => {
          qc.invalidateQueries({ queryKey: ["cms-regen-jobs"] });
          fetch("/sitemap.xml", { cache: "reload" }).catch(() => {});
        }}
      />

      {kind === "blog" && !editingId && companyId ? (
        <PostsListV2
          companyId={companyId}
          companySlug={myCompany?.slug}
          posts={v2Data?.posts ?? []}
          categories={v2Data?.categories ?? []}
          counts={v2Data?.counts ?? { all: 0 }}
          canEdit={true}
          canPublish={true}
          canDelete={true}
          isLoading={isLoadingV2}
          onOpen={(id) => void navigate({ to: "/dashboard/cms/$id", params: { id } })}
          onCreateNew={() => {
            setEditingId("new");
            setForm(blank);
          }}
          statusFilter={postStatusFilter}
          onStatusChange={setPostStatusFilter}
          categoryFilter={postCategoryFilter}
          onCategoryChange={setPostCategoryFilter}
          searchTerm={postSearch}
          onSearchChange={setPostSearch}
        />
      ) : (
        <div className="space-y-4">
          {editingId && (
            <div className="flex items-center justify-between pb-2 border-b border-border">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                ← Back to Posts table
              </button>
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
            <aside className="space-y-2">
              <button
                onClick={() => {
                  setEditingId(null);
                  setForm(blank);
                }}
                className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
              >
                + New {kind}
              </button>
              <ul className="space-y-1">
                {posts.map((p) => (
                  <li key={p.id}>
                    <button
                      onClick={() => setEditingId(p.id)}
                      className={`w-full rounded-md border px-3 py-2 text-left text-sm ${editingId === p.id ? "border-foreground bg-accent" : "border-border hover:bg-accent/50"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">{p.title || "(untitled)"}</span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${p.published ? "bg-green-100 text-green-800" : "bg-muted text-muted-foreground"}`}
                        >
                          {p.published ? "live" : "draft"}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs text-muted-foreground">/{p.slug}</div>
                    </button>
                  </li>
                ))}
                {posts.length === 0 && (
                  <li className="text-xs text-muted-foreground">No posts yet.</li>
                )}
              </ul>
            </aside>

            <section className="space-y-4 rounded-xl border border-border bg-card p-5">
              <div className="grid gap-3 md:grid-cols-2">
                <Field
                  label="Title"
                  value={form.title}
                  onChange={(v) => setForm((f) => ({ ...f, title: v, slug: f.slug || slugify(v) }))}
                />
                <Field
                  label="Slug"
                  value={form.slug}
                  onChange={(v) => setForm((f) => ({ ...f, slug: slugify(v) }))}
                />

                <div className="md:col-span-2">
                  <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Cover image
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      value={form.cover_url ?? ""}
                      onChange={(e) => setForm((f) => ({ ...f, cover_url: e.target.value }))}
                      placeholder="https://… or upload"
                      className="flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
                    />
                    <label className="cursor-pointer rounded-md border border-border bg-background px-3 py-2 text-xs hover:bg-accent">
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) uploadImage(f, "cover");
                          e.target.value = "";
                        }}
                      />
                    </label>
                    {form.cover_url && (
                      <img
                        src={form.cover_url}
                        alt=""
                        loading="lazy"
                        className="h-10 w-16 rounded object-cover"
                      />
                    )}
                  </div>
                </div>

                <Field
                  label="Excerpt"
                  value={form.excerpt ?? ""}
                  onChange={(v) => setForm((f) => ({ ...f, excerpt: v }))}
                  className="md:col-span-2"
                />
                <Field
                  label="SEO title"
                  value={form.seo_title ?? ""}
                  onChange={(v) => setForm((f) => ({ ...f, seo_title: v }))}
                />
                <Field
                  label="SEO description"
                  value={form.seo_description ?? ""}
                  onChange={(v) => setForm((f) => ({ ...f, seo_description: v }))}
                />
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Markdown
                  </label>
                  <label className="cursor-pointer text-xs text-signature-coral underline">
                    Insert image
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadImage(f, "inline");
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <textarea
                    ref={bodyRef}
                    value={form.body_md ?? ""}
                    onChange={(e) => setForm((f) => ({ ...f, body_md: e.target.value }))}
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
                  <input
                    type="checkbox"
                    checked={!!form.published}
                    onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))}
                  />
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
                    <button
                      onClick={() => setShowHistory(true)}
                      className="rounded-lg border border-border px-3 py-2 text-xs hover:bg-accent"
                    >
                      History
                    </button>
                    <a
                      href={`/${kind === "doc" ? "docs" : kind === "legal" ? "legal" : "blog"}/${form.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-signature-coral underline"
                    >
                      View ↗
                    </a>
                    <button
                      onClick={() => {
                        if (confirm("Delete this post?")) del.mutate(editingId);
                      }}
                      className="ml-auto rounded-lg border border-destructive px-4 py-2 text-sm text-destructive hover:bg-destructive/10"
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>

              {editingId && (
                <SeoPanel
                  entityType="cms_post"
                  entityId={editingId}
                  liveTitle={form.seo_title || form.title}
                  liveDescription={form.seo_description || form.excerpt || undefined}
                  liveSlug={form.slug}
                  liveContent={form.body_md}
                  defaultSchemaType={kind === "blog" ? "BlogPosting" : "Article"}
                />
              )}
            </section>
          </div>
        </div>
      )}

      {showHistory && editingId && (
        <HistoryDrawer
          postId={editingId}
          versionsFn={versionsFn}
          onClose={() => setShowHistory(false)}
          onRestore={(id) => restore.mutate(id)}
          isRestoring={restore.isPending}
        />
      )}
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  className = "",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
      />
    </label>
  );
}

function HistoryDrawer({
  postId,
  versionsFn,
  onClose,
  onRestore,
  isRestoring,
}: {
  postId: string;
  versionsFn: ReturnType<typeof useServerFn<typeof adminListVersions>>;
  onClose: () => void;
  onRestore: (id: string) => void;
  isRestoring: boolean;
}) {
  const { data: versions = [] } = useQuery({
    queryKey: ["cms-versions", postId],
    queryFn: () => versionsFn({ data: { postId } }),
  });
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <div
        className="h-full w-full max-w-md overflow-y-auto bg-card p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl">Version history</h2>
          <button onClick={onClose} className="text-sm text-muted-foreground">
            ✕
          </button>
        </div>
        <ul className="space-y-2">
          {versions.map((v) => (
            <li key={v.id} className="rounded-md border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">v{v.version_number}</span>
                <span className="text-xs text-muted-foreground">
                  {new Date(v.created_at).toLocaleString()}
                </span>
              </div>
              <div className="mt-1 truncate text-xs text-muted-foreground">
                {jsonString(v.snapshot, "title")}
              </div>
              <button
                disabled={isRestoring}
                onClick={() => {
                  if (confirm(`Restore v${v.version_number}?`)) onRestore(v.id);
                }}
                className="mt-2 rounded border border-border px-2 py-1 text-xs hover:bg-accent disabled:opacity-50"
              >
                Restore
              </button>
            </li>
          ))}
          {versions.length === 0 && (
            <li className="text-xs text-muted-foreground">No versions yet.</li>
          )}
        </ul>
      </div>
    </div>
  );
}

function AuditPanel({
  auditFn,
  postId,
}: {
  auditFn: ReturnType<typeof useServerFn<typeof adminListCmsAudit>>;
  postId: string | null;
}) {
  const { data: rows = [] } = useQuery({
    queryKey: ["cms-audit", postId],
    queryFn: () => auditFn({ data: postId ? { postId } : {} }),
  });
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {postId ? "Activity for this post" : "Recent CMS activity"}
      </div>
      <ul className="max-h-60 space-y-1 overflow-y-auto text-xs">
        {rows.map((r) => (
          <li
            key={r.id}
            className="flex items-center justify-between gap-2 border-b border-border/50 py-1.5"
          >
            <span className="font-mono">{r.action}</span>
            <span className="truncate text-muted-foreground">
              {jsonString(r.metadata, "title")} (/{jsonString(r.metadata, "slug")})
            </span>
            <span className="shrink-0 text-muted-foreground">
              {new Date(r.created_at).toLocaleString()}
            </span>
          </li>
        ))}
        {rows.length === 0 && <li className="text-muted-foreground">No activity yet.</li>}
      </ul>
    </div>
  );
}

function RegenPanel({
  jobsFn,
  triggerFn,
  onTriggered,
}: {
  jobsFn: ReturnType<typeof useServerFn<typeof adminListRegenJobs>>;
  triggerFn: ReturnType<typeof useServerFn<typeof adminTriggerRegen>>;
  onTriggered: () => void;
}) {
  const { data: jobs = [], refetch } = useQuery({
    queryKey: ["cms-regen-jobs"],
    queryFn: () => jobsFn(),
    refetchInterval: 10_000,
  });
  const latest = jobs[0];
  const fail = jobs.find((j) => j.status === "failed");
  const trigger = useMutation({
    mutationFn: () => triggerFn(),
    onSuccess: () => {
      toast.success("Regeneration queued");
      onTriggered();
      refetch();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Regen failed"),
  });
  const statusColor = (s: string) =>
    s === "completed"
      ? "bg-green-500/15 text-green-300"
      : s === "failed"
        ? "bg-red-500/15 text-red-300"
        : s === "processing"
          ? "bg-amber-500/15 text-amber-300"
          : "bg-muted text-muted-foreground";
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Sitemap · robots.txt · JSON-LD
          </div>
          <div className="mt-0.5 text-xs text-muted-foreground">
            Auto-runs after publish, unpublish, or delete. robots.txt is static; JSON-LD is
            per-route.
          </div>
        </div>
        <button
          onClick={() => trigger.mutate()}
          disabled={trigger.isPending}
          className="rounded border border-border px-3 py-1.5 text-xs hover:bg-accent disabled:opacity-50"
        >
          {trigger.isPending ? "Running…" : "Regenerate now"}
        </button>
      </div>
      {fail && (
        <div className="mb-2 rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
          Last failure: {fail.error || "unknown error"}
        </div>
      )}
      <ul className="max-h-48 space-y-1 overflow-y-auto text-xs">
        {jobs.map((j) => (
          <li
            key={j.id}
            className="flex items-center justify-between gap-2 border-b border-border/50 py-1.5"
          >
            <span className={`shrink-0 rounded px-1.5 py-0.5 ${statusColor(j.status)}`}>
              {j.status}
            </span>
            <span className="font-mono text-muted-foreground">{j.trigger}</span>
            <span className="truncate text-muted-foreground" title={j.error ?? ""}>
              {jsonString(j.detail, "sitemap") ? `sitemap: ${jsonString(j.detail, "sitemap")}` : ""}
            </span>
            <span className="shrink-0 text-muted-foreground">
              {new Date(j.created_at).toLocaleTimeString()}
            </span>
          </li>
        ))}
        {jobs.length === 0 && <li className="text-muted-foreground">No regeneration jobs yet.</li>}
      </ul>
      {!latest && (
        <p className="mt-2 text-xs text-muted-foreground">
          Tip: set <code>PUBLIC_BASE_URL</code> in server env to enable server-side cache warming.
        </p>
      )}
    </div>
  );
}
