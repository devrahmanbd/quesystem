import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Trash2, Plus, Save } from "@/components/icons";
import { listMyServices, upsertMyService, deleteMyService } from "@/lib/services.functions";
import { listMyStaff } from "@/lib/staff.functions";
import { SeoPanel } from "@/components/seo/SeoPanel";

export const Route = createFileRoute("/_authenticated/dashboard/services")({
  component: Services,
});

type BookingQuestion = {
  key: string;
  label: string;
  type: "text" | "textarea" | "select" | "checkbox" | "number";
  required: boolean;
  options?: string[];
  visibleIf?: { key: string; equals: string };
};

type Row = {
  id?: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price_cents: number;
  is_active: boolean;
  sort_order: number;
  buffer_before_min: number;
  buffer_after_min: number;
  capacity: number;
  is_recurring: boolean;
  recurrence_rule: string | null;
  cancellation_window_hours: number;
  min_notice_minutes: number;
  booking_window_days: number;
  is_event: boolean;
  event_start_at: string | null;
  event_end_at: string | null;
  allow_group: boolean;
  max_party_size: number;
  assignment_mode: "single" | "round_robin" | "collective";
  assigned_staff_ids: string[];
  daily_booking_cap: number;
  weekly_booking_cap: number;
  booking_questions: BookingQuestion[];
};

const emptyRow: Row = {
  name: "",
  description: "",
  duration_minutes: 30,
  price_cents: 0,
  is_active: true,
  sort_order: 0,
  buffer_before_min: 0,
  buffer_after_min: 0,
  capacity: 1,
  is_recurring: false,
  recurrence_rule: null,
  cancellation_window_hours: 24,
  min_notice_minutes: 0,
  booking_window_days: 60,
  is_event: false,
  event_start_at: null,
  event_end_at: null,
  allow_group: false,
  max_party_size: 1,
  assignment_mode: "single",
  assigned_staff_ids: [],
  daily_booking_cap: 0,
  weekly_booking_cap: 0,
  booking_questions: [],
};

function Services() {
  const list = useServerFn(listMyServices);
  const upsert = useServerFn(upsertMyService);
  const del = useServerFn(deleteMyService);
  const qc = useQueryClient();
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["my-services"],
    queryFn: () => list(),
  });

  const [draft, setDraft] = useState<Row>(emptyRow);

  const save = useMutation({
    mutationFn: (row: Row) => upsert({ data: row }),
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["my-services"] });
      setDraft(emptyRow);
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["my-services"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-6">
        <h3 className="font-display text-lg mb-4 flex items-center gap-2">
          <Plus className="h-4 w-4" /> Add a service
        </h3>
        <ServiceForm value={draft} onChange={setDraft} />
        <button
          onClick={() => save.mutate(draft)}
          disabled={save.isPending || !draft.name}
          className="mt-4 rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          Add service
        </button>
      </div>

      <div className="space-y-3">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">No services yet.</p>}
        {rows.map((r) => (
          <ServiceRow
            key={r.id}
            row={r as unknown as Row}
            onSave={save.mutate}
            onDelete={(id) => remove.mutate(id)}
            saving={save.isPending}
          />
        ))}
      </div>
    </div>
  );
}

function ServiceRow({
  row,
  onSave,
  onDelete,
  saving,
}: {
  row: Row;
  onSave: (r: Row) => void;
  onDelete: (id: string) => void;
  saving: boolean;
}) {
  const [v, setV] = useState<Row>(row);
  const [showSeo, setShowSeo] = useState(false);
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <ServiceForm value={v} onChange={setV} />
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          onClick={() => onSave(v)}
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
        >
          <Save className="h-3.5 w-3.5" /> Save
        </button>
        <button
          onClick={() => {
            if (confirm("Delete this service?") && v.id) onDelete(v.id);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 px-4 py-2 text-sm font-medium text-destructive hover:bg-destructive/10"
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
        {v.id && (
          <button
            onClick={() => setShowSeo((s) => !s)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-accent"
          >
            {showSeo ? "Hide SEO" : "SEO"}
          </button>
        )}
      </div>
      {showSeo && v.id && (
        <div className="mt-4">
          <SeoPanel
            entityType="service"
            entityId={v.id}
            liveTitle={v.name}
            liveDescription={v.description ?? ""}
            liveSlug={v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
            liveContent={v.description ?? ""}
            defaultSchemaType="Service"
          />
        </div>
      )}
    </div>
  );
}

const inp =
  "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none";
function ServiceForm({ value, onChange }: { value: Row; onChange: (r: Row) => void }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="sm:col-span-2">
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Name</span>
        <input
          className={inp}
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </label>
      <label className="sm:col-span-2">
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Description</span>
        <textarea
          rows={2}
          className={inp}
          value={value.description ?? ""}
          onChange={(e) => onChange({ ...value, description: e.target.value })}
        />
      </label>
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">
          Duration (min)
        </span>
        <input
          type="number"
          min={5}
          max={480}
          className={inp}
          value={value.duration_minutes}
          onChange={(e) => onChange({ ...value, duration_minutes: Number(e.target.value) })}
        />
      </label>
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">
          Price (cents)
        </span>
        <input
          type="number"
          min={0}
          className={inp}
          value={value.price_cents}
          onChange={(e) => onChange({ ...value, price_cents: Number(e.target.value) })}
        />
      </label>
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Sort</span>
        <input
          type="number"
          min={0}
          className={inp}
          value={value.sort_order}
          onChange={(e) => onChange({ ...value, sort_order: Number(e.target.value) })}
        />
      </label>
      <label className="flex items-center gap-2 self-end pb-2">
        <input
          type="checkbox"
          checked={value.is_active}
          onChange={(e) => onChange({ ...value, is_active: e.target.checked })}
          className="h-4 w-4"
        />
        <span className="text-sm">Active</span>
      </label>

      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">
          Buffer before (min)
        </span>
        <input
          type="number"
          min={0}
          max={240}
          className={inp}
          value={value.buffer_before_min}
          onChange={(e) => onChange({ ...value, buffer_before_min: Number(e.target.value) })}
        />
      </label>
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">
          Buffer after (min)
        </span>
        <input
          type="number"
          min={0}
          max={240}
          className={inp}
          value={value.buffer_after_min}
          onChange={(e) => onChange({ ...value, buffer_after_min: Number(e.target.value) })}
        />
      </label>
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">
          Capacity (group size)
        </span>
        <input
          type="number"
          min={1}
          max={500}
          className={inp}
          value={value.capacity}
          onChange={(e) => onChange({ ...value, capacity: Number(e.target.value) })}
        />
      </label>
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">
          Cancellation window (hours)
        </span>
        <input
          type="number"
          min={0}
          max={720}
          className={inp}
          value={value.cancellation_window_hours}
          onChange={(e) =>
            onChange({ ...value, cancellation_window_hours: Number(e.target.value) })
          }
        />
      </label>
      <label className="sm:col-span-2 flex items-center gap-2">
        <input
          type="checkbox"
          checked={value.is_recurring}
          onChange={(e) => onChange({ ...value, is_recurring: e.target.checked })}
          className="h-4 w-4"
        />
        <span className="text-sm">Recurring service</span>
      </label>
      {value.is_recurring && (
        <label className="sm:col-span-2">
          <span className="text-xs uppercase tracking-widest text-muted-foreground">
            Recurrence rule (RRULE / human)
          </span>
          <input
            className={inp}
            placeholder="e.g. FREQ=WEEKLY;BYDAY=MO,WE,FR"
            value={value.recurrence_rule ?? ""}
            onChange={(e) => onChange({ ...value, recurrence_rule: e.target.value || null })}
          />
        </label>
      )}

      <label className="sm:col-span-2 flex items-center gap-2">
        <input
          type="checkbox"
          checked={value.allow_group}
          onChange={(e) => onChange({ ...value, allow_group: e.target.checked })}
          className="h-4 w-4"
        />
        <span className="text-sm">Allow group bookings (party size &gt; 1)</span>
      </label>
      {value.allow_group && (
        <label>
          <span className="text-xs uppercase tracking-widest text-muted-foreground">
            Max party size
          </span>
          <input
            type="number"
            min={1}
            max={500}
            className={inp}
            value={value.max_party_size}
            onChange={(e) => onChange({ ...value, max_party_size: Number(e.target.value) })}
          />
        </label>
      )}

      <label className="sm:col-span-2 flex items-center gap-2">
        <input
          type="checkbox"
          checked={value.is_event}
          onChange={(e) => onChange({ ...value, is_event: e.target.checked })}
          className="h-4 w-4"
        />
        <span className="text-sm">Event (fixed date/time, ticketed capacity)</span>
      </label>
      {value.is_event && (
        <>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Event starts
            </span>
            <input
              type="datetime-local"
              className={inp}
              value={value.event_start_at?.slice(0, 16) ?? ""}
              onChange={(e) =>
                onChange({
                  ...value,
                  event_start_at: e.target.value ? new Date(e.target.value).toISOString() : null,
                })
              }
            />
          </label>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Event ends
            </span>
            <input
              type="datetime-local"
              className={inp}
              value={value.event_end_at?.slice(0, 16) ?? ""}
              onChange={(e) =>
                onChange({
                  ...value,
                  event_end_at: e.target.value ? new Date(e.target.value).toISOString() : null,
                })
              }
            />
          </label>
        </>
      )}

      <div className="sm:col-span-2 border-t pt-4 mt-2">
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
          Scheduling guardrails
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Minimum notice (min)
            </span>
            <input
              type="number"
              min={0}
              max={20160}
              className={inp}
              value={value.min_notice_minutes}
              onChange={(e) => onChange({ ...value, min_notice_minutes: Number(e.target.value) })}
            />
          </label>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Booking window (days ahead)
            </span>
            <input
              type="number"
              min={1}
              max={365}
              className={inp}
              value={value.booking_window_days}
              onChange={(e) => onChange({ ...value, booking_window_days: Number(e.target.value) })}
            />
          </label>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Daily booking cap (0 = no cap)
            </span>
            <input
              type="number"
              min={0}
              className={inp}
              value={value.daily_booking_cap}
              onChange={(e) => onChange({ ...value, daily_booking_cap: Number(e.target.value) })}
            />
          </label>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Weekly booking cap (0 = no cap)
            </span>
            <input
              type="number"
              min={0}
              className={inp}
              value={value.weekly_booking_cap}
              onChange={(e) => onChange({ ...value, weekly_booking_cap: Number(e.target.value) })}
            />
          </label>
        </div>
      </div>

      <div className="sm:col-span-2 border-t pt-4">
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
          Team assignment
        </p>
        <label>
          <span className="text-xs uppercase tracking-widest text-muted-foreground">
            Assignment mode
          </span>
          <select
            className={inp}
            value={value.assignment_mode}
            onChange={(e) =>
              onChange({ ...value, assignment_mode: e.target.value as Row["assignment_mode"] })
            }
          >
            <option value="single">Single (booker picks staff)</option>
            <option value="round_robin">Round-robin (least busy)</option>
            <option value="collective">Collective (whole team required)</option>
          </select>
        </label>
        <TeamSelector
          value={value.assigned_staff_ids}
          onChange={(ids) => onChange({ ...value, assigned_staff_ids: ids })}
        />
      </div>

      <div className="sm:col-span-2 border-t pt-4">
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
          Booking questions
        </p>
        <QuestionsBuilder
          value={value.booking_questions}
          onChange={(q) => onChange({ ...value, booking_questions: q })}
        />
      </div>
    </div>
  );
}

function TeamSelector({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const fetchStaff = useServerFn(listMyStaff);
  const q = useQuery({ queryKey: ["staff"], queryFn: () => fetchStaff() });
  const staff = (q.data ?? []) as Array<{ id: string; display_name: string }>;
  if (!staff.length)
    return <p className="mt-2 text-xs text-muted-foreground">Add staff first to assign teams.</p>;
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {staff.map((s) => {
        const on = value.includes(s.id);
        return (
          <label
            key={s.id}
            className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
          >
            <input
              type="checkbox"
              checked={on}
              onChange={(e) =>
                onChange(e.target.checked ? [...value, s.id] : value.filter((x) => x !== s.id))
              }
            />
            {s.display_name}
          </label>
        );
      })}
    </div>
  );
}

function QuestionsBuilder({
  value,
  onChange,
}: {
  value: BookingQuestion[];
  onChange: (q: BookingQuestion[]) => void;
}) {
  const add = () =>
    onChange([
      ...value,
      { key: `q${value.length + 1}`, label: "New question", type: "text", required: false },
    ]);
  const upd = (i: number, patch: Partial<BookingQuestion>) =>
    onChange(value.map((q, idx) => (idx === i ? { ...q, ...patch } : q)));
  const rm = (i: number) => onChange(value.filter((_, idx) => idx !== i));
  return (
    <div className="space-y-3">
      {value.map((q, i) => (
        <div key={i} className="rounded-md border border-border p-3 space-y-2">
          <div className="grid gap-2 sm:grid-cols-4">
            <input
              className={inp}
              placeholder="key"
              value={q.key}
              onChange={(e) => upd(i, { key: e.target.value })}
            />
            <input
              className={inp + " sm:col-span-2"}
              placeholder="Label shown to booker"
              value={q.label}
              onChange={(e) => upd(i, { label: e.target.value })}
            />
            <select
              className={inp}
              value={q.type}
              onChange={(e) => upd(i, { type: e.target.value as BookingQuestion["type"] })}
            >
              <option value="text">Text</option>
              <option value="textarea">Textarea</option>
              <option value="select">Select</option>
              <option value="checkbox">Checkbox</option>
              <option value="number">Number</option>
            </select>
          </div>
          {q.type === "select" && (
            <input
              className={inp}
              placeholder="Comma-separated options"
              value={(q.options ?? []).join(", ")}
              onChange={(e) =>
                upd(i, {
                  options: e.target.value
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean),
                })
              }
            />
          )}
          <div className="grid gap-2 sm:grid-cols-3 items-center">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={q.required}
                onChange={(e) => upd(i, { required: e.target.checked })}
              />{" "}
              Required
            </label>
            <input
              className={inp}
              placeholder="Show if key (optional)"
              value={q.visibleIf?.key ?? ""}
              onChange={(e) =>
                upd(i, {
                  visibleIf: e.target.value
                    ? { key: e.target.value, equals: q.visibleIf?.equals ?? "" }
                    : undefined,
                })
              }
            />
            <input
              className={inp}
              placeholder="…equals value"
              value={q.visibleIf?.equals ?? ""}
              onChange={(e) =>
                upd(i, {
                  visibleIf: q.visibleIf?.key
                    ? { key: q.visibleIf.key, equals: e.target.value }
                    : undefined,
                })
              }
            />
          </div>
          <button onClick={() => rm(i)} className="text-xs text-destructive hover:underline">
            Remove question
          </button>
        </div>
      ))}
      <button
        onClick={add}
        className="rounded-md border border-dashed border-border px-3 py-2 text-sm hover:bg-accent"
      >
        + Add question
      </button>
    </div>
  );
}
