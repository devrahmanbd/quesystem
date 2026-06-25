import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { getBuilderDocument, saveBuilderDocument } from "@/lib/builder.functions";
import { listForms } from "@/lib/forms-builder.functions";

export const Route = createFileRoute("/_authenticated/dashboard/builder/$id")({
  component: BuilderEditor,
});

type Block =
  | { id: string; type: "heading"; text: string }
  | { id: string; type: "text"; text: string }
  | { id: string; type: "newsletter"; title?: string; cta?: string }
  | { id: string; type: "lead_form"; formId?: string; title?: string };

type Tree = { sections: Block[] };

const uid = () => Math.random().toString(36).slice(2, 10);

function BuilderEditor() {
  const { id } = Route.useParams();
  const getFn = useServerFn(getBuilderDocument);
  const saveFn = useServerFn(saveBuilderDocument);
  const formsFn = useServerFn(listForms);

  const { data, isLoading, error } = useQuery({
    queryKey: ["builder-doc", id],
    queryFn: () => getFn({ data: { id } }),
  });
  const { data: formsData } = useQuery({ queryKey: ["forms"], queryFn: () => formsFn() });

  const [tree, setTree] = useState<Tree>({ sections: [] });
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    const t = (data?.tree as Tree) ?? { sections: [] };
    setTree({ sections: Array.isArray(t.sections) ? t.sections : [] });
  }, [data]);

  if (isLoading) return <DashboardShell><p className="text-muted-foreground">Loading editor…</p></DashboardShell>;
  if (error) return <DashboardShell><p className="text-destructive">{(error as Error).message}</p></DashboardShell>;

  function add(block: Block) { setTree((t) => ({ sections: [...t.sections, block] })); setDirty(true); }
  function update(i: number, patch: Partial<Block>) {
    setTree((t) => ({ sections: t.sections.map((b, idx) => idx === i ? { ...b, ...patch } as Block : b) }));
    setDirty(true);
  }
  function remove(i: number) { setTree((t) => ({ sections: t.sections.filter((_, idx) => idx !== i) })); setDirty(true); }
  function move(i: number, dir: -1 | 1) {
    setTree((t) => {
      const arr = [...t.sections]; const j = i + dir;
      if (j < 0 || j >= arr.length) return t;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      return { sections: arr };
    });
    setDirty(true);
  }
  async function save() {
    setSaving(true);
    try { await saveFn({ data: { id, tree, kind: "manual" } }); setDirty(false); }
    finally { setSaving(false); }
  }

  return (
    <DashboardShell>
      <div className="space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold">{data?.document.name}</h1>
            <p className="text-sm text-muted-foreground">
              {data?.document.kind} · {data?.document.status} · {tree.sections.length} block(s){dirty ? " · unsaved" : ""}
            </p>
          </div>
          <div className="flex gap-2">
            <Button asChild variant="outline"><Link to="/dashboard/builder">Back</Link></Button>
            <Button onClick={save} disabled={!dirty || saving}>{saving ? "Saving…" : "Save"}</Button>
          </div>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6">
          <aside className="space-y-2">
            <div className="text-xs uppercase tracking-wide text-muted-foreground mb-2">Widgets</div>
            <WidgetButton label="Heading" onClick={() => add({ id: uid(), type: "heading", text: "New heading" })} />
            <WidgetButton label="Text block" onClick={() => add({ id: uid(), type: "text", text: "Edit this paragraph…" })} />
            <WidgetButton label="Newsletter signup" onClick={() => add({ id: uid(), type: "newsletter", title: "Join our newsletter", cta: "Subscribe" })} />
            <WidgetButton label="Lead form" onClick={() => add({ id: uid(), type: "lead_form", formId: formsData?.forms?.[0]?.id, title: "Get in touch" })} />
          </aside>

          <main className="space-y-3">
            {tree.sections.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-border bg-muted/30 p-12 text-center text-sm text-muted-foreground">
                Click a widget on the left to add it to your page.
              </div>
            ) : tree.sections.map((b, i) => (
              <div key={b.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs uppercase tracking-wide text-muted-foreground">{b.type.replace("_", " ")}</span>
                  <div className="flex gap-1 text-xs">
                    <button onClick={() => move(i, -1)} className="px-2 py-1 hover:bg-muted rounded">↑</button>
                    <button onClick={() => move(i, 1)} className="px-2 py-1 hover:bg-muted rounded">↓</button>
                    <button onClick={() => remove(i)} className="px-2 py-1 text-red-600 hover:bg-muted rounded">Delete</button>
                  </div>
                </div>
                <BlockEditor block={b} forms={formsData?.forms ?? []} onChange={(p) => update(i, p)} />
              </div>
            ))}
          </main>
        </div>
      </div>
    </DashboardShell>
  );
}

function WidgetButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="w-full text-left rounded border border-border bg-card px-3 py-2 text-sm hover:bg-muted">
      + {label}
    </button>
  );
}

function BlockEditor({ block, forms, onChange }: { block: Block; forms: any[]; onChange: (p: Partial<Block>) => void }) {
  const input = "w-full rounded border border-border bg-background px-3 py-2 text-sm";
  if (block.type === "heading")
    return <input className={input} value={block.text} onChange={(e) => onChange({ text: e.target.value } as any)} />;
  if (block.type === "text")
    return <textarea className={input} rows={3} value={block.text} onChange={(e) => onChange({ text: e.target.value } as any)} />;
  if (block.type === "newsletter")
    return (
      <div className="space-y-2">
        <input className={input} placeholder="Title" value={block.title ?? ""} onChange={(e) => onChange({ title: e.target.value } as any)} />
        <input className={input} placeholder="Button label" value={block.cta ?? ""} onChange={(e) => onChange({ cta: e.target.value } as any)} />
        <p className="text-xs text-muted-foreground">Submissions land in Dashboard → Newsletter.</p>
      </div>
    );
  if (block.type === "lead_form")
    return (
      <div className="space-y-2">
        <input className={input} placeholder="Title" value={block.title ?? ""} onChange={(e) => onChange({ title: e.target.value } as any)} />
        <select className={input} value={block.formId ?? ""} onChange={(e) => onChange({ formId: e.target.value } as any)}>
          <option value="">— pick a form —</option>
          {forms.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
        <p className="text-xs text-muted-foreground">Submissions land in Dashboard → Leads.</p>
      </div>
    );
  return null;
}
