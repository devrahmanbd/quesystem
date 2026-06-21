import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Plus, Save, Trash2 } from "lucide-react";
import { listMyStaff, upsertMyStaff, deleteMyStaff } from "@/lib/staff.functions";
import { getMyCompany } from "@/lib/companies.functions";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard/staff")({
  component: Staff,
});

type Row = {
  id?: string;
  display_name: string;
  title: string | null;
  bio: string | null;
  avatar_url: string | null;
  sort_order: number;
};

function Staff() {
  const list = useServerFn(listMyStaff);
  const upsert = useServerFn(upsertMyStaff);
  const del = useServerFn(deleteMyStaff);
  const getMine = useServerFn(getMyCompany);
  const qc = useQueryClient();
  const { data: rows = [], isLoading } = useQuery({ queryKey: ["my-staff"], queryFn: () => list() });
  const { data: company } = useQuery({ queryKey: ["my-company"], queryFn: () => getMine() });

  const [draft, setDraft] = useState<Row>({ display_name: "", title: "", bio: "", avatar_url: "", sort_order: 0 });

  const save = useMutation({
    mutationFn: (row: Row) => upsert({ data: row }),
    onSuccess: () => { toast.success("Saved"); qc.invalidateQueries({ queryKey: ["my-staff"] }); setDraft({ display_name: "", title: "", bio: "", avatar_url: "", sort_order: 0 }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => { toast.success("Deleted"); qc.invalidateQueries({ queryKey: ["my-staff"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  async function upload(file: File, onPath: (p: string) => void) {
    if (!company) return;
    const ext = file.name.split(".").pop() || "jpg";
    const path = `companies/${company.id}/staff-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from("media").upload(path, file, { upsert: true, contentType: file.type });
    if (error) { toast.error(error.message); return; }
    onPath(path);
  }

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="font-display text-lg mb-4 flex items-center gap-2"><Plus className="h-4 w-4" /> Add a staff member</h3>
        <StaffForm value={draft} onChange={setDraft} onUpload={(f) => upload(f, (p) => setDraft((d) => ({ ...d, avatar_url: p })))} />
        <button onClick={() => save.mutate(draft)} disabled={save.isPending || !draft.display_name} className="mt-4 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50">
          Add staff
        </button>
      </div>

      <div className="space-y-3">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No staff yet.</p>}
        {rows.map((r) => (
          <EditableRow key={r.id} row={r as Row} onSave={save.mutate} onDelete={(id) => remove.mutate(id)} saving={save.isPending}
            onUpload={(f, cb) => upload(f, cb)} />
        ))}
      </div>
    </div>
  );
}

function EditableRow({ row, onSave, onDelete, saving, onUpload }: { row: Row; onSave: (r: Row) => void; onDelete: (id: string) => void; saving: boolean; onUpload: (f: File, cb: (p: string) => void) => void }) {
  const [v, setV] = useState<Row>(row);
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <StaffForm value={v} onChange={setV} onUpload={(f) => onUpload(f, (p) => setV((d) => ({ ...d, avatar_url: p })))} />
      <div className="mt-4 flex gap-2">
        <button onClick={() => onSave(v)} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"><Save className="h-3.5 w-3.5" /> Save</button>
        <button onClick={() => { if (confirm("Remove this staff member?") && v.id) onDelete(v.id); }} className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 px-4 py-2 text-sm font-medium text-destructive hover:bg-destructive/10"><Trash2 className="h-3.5 w-3.5" /> Remove</button>
      </div>
    </div>
  );
}

const inp = "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none";
function StaffForm({ value, onChange, onUpload }: { value: Row; onChange: (r: Row) => void; onUpload: (f: File) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label><span className="text-xs uppercase tracking-widest text-muted-foreground">Display name</span>
        <input className={inp} value={value.display_name} onChange={(e) => onChange({ ...value, display_name: e.target.value })} /></label>
      <label><span className="text-xs uppercase tracking-widest text-muted-foreground">Title</span>
        <input className={inp} value={value.title ?? ""} onChange={(e) => onChange({ ...value, title: e.target.value })} /></label>
      <label className="sm:col-span-2"><span className="text-xs uppercase tracking-widest text-muted-foreground">Bio</span>
        <textarea rows={3} className={inp} value={value.bio ?? ""} onChange={(e) => onChange({ ...value, bio: e.target.value })} /></label>
      <label><span className="text-xs uppercase tracking-widest text-muted-foreground">Sort</span>
        <input type="number" min={0} className={inp} value={value.sort_order} onChange={(e) => onChange({ ...value, sort_order: Number(e.target.value) })} /></label>
      <div>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Avatar</span>
        {value.avatar_url && <p className="mt-1 break-all text-[10px] font-mono text-muted-foreground">{value.avatar_url}</p>}
        <input type="file" accept="image/*" className="mt-2 text-xs" onChange={(e) => { const f = e.target.files?.[0]; if (f) onUpload(f); }} />
      </div>
    </div>
  );
}
