import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { checkIsAdmin } from "@/lib/admin.functions";
import {
  listExperiments,
  upsertExperiment,
  deleteExperiment,
  type ExperimentRecord,
  type ExperimentVariant,
} from "@/lib/experiments-config.functions";

export const Route = createFileRoute("/_authenticated/admin/experiments-config")({
  component: ConfigPage,
});

type Draft = {
  id?: string;
  key: string;
  description: string;
  enabled: boolean;
  variants: ExperimentVariant[];
};

const EMPTY_DRAFT: Draft = {
  key: "",
  description: "",
  enabled: true,
  variants: [
    { key: "A", weight: 1, copy: {} },
    { key: "B", weight: 1, copy: {} },
  ],
};

function toDraft(e: ExperimentRecord): Draft {
  return {
    id: e.id,
    key: e.key,
    description: e.description ?? "",
    enabled: e.enabled,
    variants: e.variants?.length ? e.variants : EMPTY_DRAFT.variants,
  };
}

function ConfigPage() {
  const access = useQuery({ queryKey: ["is-admin"], queryFn: useServerFn(checkIsAdmin) });
  const qc = useQueryClient();
  const list = useServerFn(listExperiments);
  const upsert = useServerFn(upsertExperiment);
  const del = useServerFn(deleteExperiment);

  const q = useQuery({
    queryKey: ["experiments-config"],
    queryFn: () => list(),
    enabled: !!access.data?.isAdmin,
  });

  const [draft, setDraft] = useState<Draft | null>(null);

  const save = useMutation({
    mutationFn: (d: Draft) => upsert({ data: d }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["experiments-config"] });
      setDraft(null);
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["experiments-config"] }),
  });

  if (access.isLoading)
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </DashboardShell>
    );
  if (!access.data?.isAdmin)
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Super-admin only.</p>
      </DashboardShell>
    );

  return (
    <DashboardShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl">Experiment variants</h1>
            <p className="text-sm text-muted-foreground">
              Configure A/B copy and CTAs. Toggle enabled to pause a test without removing data.
            </p>
          </div>
          <div className="flex gap-2">
            <a
              href="/admin/experiments"
              className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted"
            >
              ← Back to metrics
            </a>
            <button
              onClick={() => setDraft({ ...EMPTY_DRAFT })}
              className="rounded-md border border-foreground bg-foreground px-3 py-1.5 text-xs text-background"
            >
              New experiment
            </button>
          </div>
        </header>

        <div className="grid gap-3">
          {(q.data ?? []).map((e) => (
            <div key={e.id} className="rounded-md border border-border bg-card p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{e.key}</code>
                    <span
                      className={`text-xs ${e.enabled ? "text-emerald-600" : "text-muted-foreground"}`}
                    >
                      {e.enabled ? "● live" : "○ paused"}
                    </span>
                  </div>
                  {e.description && (
                    <p className="mt-1 text-xs text-muted-foreground">{e.description}</p>
                  )}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {e.variants?.length ?? 0} variants ·{" "}
                    {(e.variants ?? []).map((v) => `${v.key}(w${v.weight})`).join(", ")}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => setDraft(toDraft(e))}
                    className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`Delete experiment "${e.key}"? Analytics data is preserved.`)) {
                        remove.mutate(e.id);
                      }
                    }}
                    className="rounded-md border border-border px-3 py-1.5 text-xs text-destructive hover:bg-muted"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
          {q.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No experiments yet. Click "New experiment" to start.
            </p>
          )}
        </div>

        {draft && (
          <Editor
            draft={draft}
            setDraft={setDraft}
            onSave={() => save.mutate(draft)}
            onCancel={() => setDraft(null)}
            saving={save.isPending}
            error={save.error?.message}
          />
        )}
      </div>
    </DashboardShell>
  );
}

function Editor({
  draft,
  setDraft,
  onSave,
  onCancel,
  saving,
  error,
}: {
  draft: Draft;
  setDraft: (d: Draft) => void;
  onSave: () => void;
  onCancel: () => void;
  saving: boolean;
  error?: string;
}) {
  const update = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const updateVariant = (i: number, patch: Partial<ExperimentVariant>) => {
    const next = draft.variants.slice();
    next[i] = { ...next[i], ...patch };
    update({ variants: next });
  };
  const updateCopyKey = (i: number, key: string, value: string) => {
    const next = draft.variants.slice();
    next[i] = { ...next[i], copy: { ...next[i].copy, [key]: value } };
    update({ variants: next });
  };
  const addCopyField = (i: number) => {
    const k = prompt("Field name (e.g. headline, cta, badge)")?.trim();
    if (!k) return;
    updateCopyKey(i, k, "");
  };
  const removeCopyField = (i: number, key: string) => {
    const next = draft.variants.slice();
    const c = { ...next[i].copy };
    delete c[key];
    next[i] = { ...next[i], copy: c };
    update({ variants: next });
  };
  const addVariant = () => {
    const used = new Set(draft.variants.map((v) => v.key));
    const k = "ABCDEFGH".split("").find((c) => !used.has(c)) ?? `V${draft.variants.length + 1}`;
    update({ variants: [...draft.variants, { key: k, weight: 1, copy: {} }] });
  };
  const removeVariant = (i: number) => {
    if (draft.variants.length <= 1) return;
    update({ variants: draft.variants.filter((_, idx) => idx !== i) });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4">
      <div className="my-8 w-full max-w-3xl rounded-lg border border-border bg-background p-5 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-lg">
            {draft.id ? "Edit experiment" : "New experiment"}
          </h2>
          <button
            onClick={onCancel}
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            <span className="mb-1 block text-muted-foreground">Key (slug)</span>
            <input
              value={draft.key}
              onChange={(e) =>
                update({ key: e.target.value.replace(/[^a-z0-9_-]/gi, "_").toLowerCase() })
              }
              placeholder="home_hero"
              className="w-full rounded-md border border-border bg-background px-2 py-2"
            />
          </label>
          <label className="flex items-end gap-2 text-xs">
            <input
              type="checkbox"
              checked={draft.enabled}
              onChange={(e) => update({ enabled: e.target.checked })}
              className="h-4 w-4"
            />
            <span>Enabled (active for visitors)</span>
          </label>
          <label className="block text-xs sm:col-span-2">
            <span className="mb-1 block text-muted-foreground">Description</span>
            <input
              value={draft.description}
              onChange={(e) => update({ description: e.target.value })}
              placeholder="Landing page hero copy + CTA A/B test"
              className="w-full rounded-md border border-border bg-background px-2 py-2"
            />
          </label>
        </div>

        <div className="mt-5 flex items-center justify-between">
          <h3 className="text-sm font-medium">Variants</h3>
          <button
            onClick={addVariant}
            className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
          >
            + Add variant
          </button>
        </div>

        <div className="mt-2 space-y-3">
          {draft.variants.map((v, i) => (
            <div key={i} className="rounded-md border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs">
                  <span className="mr-1 text-muted-foreground">Key</span>
                  <input
                    value={v.key}
                    onChange={(e) => updateVariant(i, { key: e.target.value.slice(0, 32) })}
                    className="w-20 rounded-md border border-border bg-background px-2 py-1"
                  />
                </label>
                <label className="text-xs">
                  <span className="mr-1 text-muted-foreground">Weight</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={v.weight}
                    onChange={(e) => updateVariant(i, { weight: Number(e.target.value) || 0 })}
                    className="w-20 rounded-md border border-border bg-background px-2 py-1"
                  />
                </label>
                <button
                  onClick={() => removeVariant(i)}
                  disabled={draft.variants.length <= 1}
                  className="ml-auto rounded-md border border-border px-2 py-1 text-xs text-destructive hover:bg-muted disabled:opacity-40"
                >
                  Remove
                </button>
              </div>

              <div className="mt-3 space-y-2">
                {Object.keys(v.copy).length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    No copy fields. Click "Add field" to start.
                  </p>
                )}
                {Object.entries(v.copy).map(([k, val]) => (
                  <div key={k} className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
                    <input
                      value={k}
                      readOnly
                      className="rounded-md border border-border bg-muted/40 px-2 py-1.5 text-xs font-mono"
                    />
                    <textarea
                      value={val}
                      onChange={(e) => updateCopyKey(i, k, e.target.value)}
                      rows={2}
                      className="rounded-md border border-border bg-background px-2 py-1.5 text-xs"
                    />
                    <button
                      onClick={() => removeCopyField(i, k)}
                      className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
                    >
                      ✕
                    </button>
                  </div>
                ))}
                <button
                  onClick={() => addCopyField(i)}
                  className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted"
                >
                  + Add field
                </button>
              </div>
            </div>
          ))}
        </div>

        {error && <p className="mt-3 text-xs text-destructive">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <button
            onClick={onCancel}
            className="rounded-md border border-border px-3 py-1.5 text-xs hover:bg-muted"
          >
            Cancel
          </button>
          <button
            onClick={onSave}
            disabled={saving || !draft.key}
            className="rounded-md border border-foreground bg-foreground px-3 py-1.5 text-xs text-background disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save experiment"}
          </button>
        </div>
      </div>
    </div>
  );
}
