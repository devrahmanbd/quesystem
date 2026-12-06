import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { listForms, saveForm, deleteForm, type FormField } from "@/lib/forms-builder.functions";
import type { Json } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/dashboard/forms")({
  component: FormsPage,
});

const FIELD_TYPES: { type: FormField["type"]; label: string }[] = [
  { type: "text", label: "Short text" },
  { type: "textarea", label: "Long text" },
  { type: "email", label: "Email" },
  { type: "phone", label: "Phone" },
  { type: "number", label: "Number" },
  { type: "select", label: "Dropdown" },
  { type: "radio", label: "Radio" },
  { type: "checkbox", label: "Checkbox" },
  { type: "date", label: "Date" },
  { type: "url", label: "URL" },
  { type: "hidden", label: "Hidden" },
];

function uid() {
  return Math.random().toString(36).slice(2, 10);
}
function slugify(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

type FormRow = Awaited<ReturnType<typeof listForms>>["forms"][number];

// A form being created or edited. New drafts carry only the fields the
// "new form" button sets (no id yet); saved rows carry the full row.
type FormDraft = Pick<FormRow, "name" | "slug" | "schema" | "settings" | "is_active"> & {
  id?: string;
};

// The settings column is Json; the builder edits exactly the keys the
// saveForm validator accepts (forms-builder.functions.ts). Unknown keys
// never reach the database — the validator strips them — so the state
// type is the validator's shape, not the raw Json.
type FormSettings = {
  successMessage?: string;
  submitLabel?: string;
  redirectUrl?: string;
  notifyEmail?: string;
};

// The schema column is Json; the builder reads the fields array out of
// the schema object. A malformed schema narrows to no fields, exactly
// as the old optional-chaining reads did.
function formFields(schema: Json): FormField[] {
  if (schema && typeof schema === "object" && !Array.isArray(schema)) {
    const fields = schema.fields;
    return Array.isArray(fields) ? (fields as FormField[]) : [];
  }
  return [];
}

function FormsPage() {
  const qc = useQueryClient();
  const listFn = useServerFn(listForms);
  const delFn = useServerFn(deleteForm);
  const { data } = useQuery({ queryKey: ["forms"], queryFn: () => listFn() });
  const [editing, setEditing] = useState<FormDraft | null>(null);
  const del = useMutation({
    mutationFn: (id: string) => delFn({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["forms"] }),
  });

  if (editing) {
    return (
      <FormBuilder
        initial={editing}
        onClose={() => {
          setEditing(null);
          qc.invalidateQueries({ queryKey: ["forms"] });
        }}
      />
    );
  }

  const forms = data?.forms ?? [];
  const quota = data?.quota;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl">Forms</h1>
          <p className="text-sm text-muted-foreground">
            Build forms with drag-and-drop.{" "}
            {quota?.maxForms != null && `${forms.length}/${quota.maxForms} used.`}
          </p>
        </div>
        <button
          onClick={() =>
            setEditing({
              name: "Untitled form",
              slug: "form-" + uid(),
              schema: { fields: [] },
              settings: {},
              is_active: true,
            })
          }
          className="rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground"
        >
          New form
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {forms.map((f) => (
          <div key={f.id} className="rounded-xl border border-border bg-card p-5">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold">{f.name}</h3>
                <p className="text-xs text-muted-foreground">/{f.slug}</p>
              </div>
              <span
                className={`rounded px-2 py-0.5 text-xs ${f.is_active ? "bg-emerald-500/10 text-emerald-600" : "bg-muted text-muted-foreground"}`}
              >
                {f.is_active ? "Active" : "Off"}
              </span>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {formFields(f.schema).length} fields · {f.submission_count ?? 0} submissions
            </p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setEditing(f)} className="text-xs underline">
                Edit
              </button>
              <button
                onClick={() => confirm("Delete form?") && del.mutate(f.id)}
                className="text-xs text-destructive underline"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
        {forms.length === 0 && (
          <p className="col-span-full rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            No forms yet. Create one to start collecting leads.
          </p>
        )}
      </div>
    </div>
  );
}

function FormBuilder({ initial, onClose }: { initial: FormDraft; onClose: () => void }) {
  const save = useServerFn(saveForm);
  const [name, setName] = useState<string>(initial.name);
  const [slug, setSlug] = useState<string>(initial.slug);
  const [active, setActive] = useState<boolean>(initial.is_active ?? true);
  const [fields, setFields] = useState<FormField[]>(formFields(initial.schema));
  const [settings, setSettings] = useState<FormSettings>(
    () => (initial.settings ?? {}) as FormSettings,
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const saveM = useMutation({
    mutationFn: () =>
      save({
        data: {
          id: initial.id,
          name,
          slug: slugify(slug),
          schema: { fields },
          settings,
          is_active: active,
        },
      }),
    onSuccess: () => onClose(),
    onError: (e) => setErr(e instanceof Error ? e.message : "Failed to save"),
  });

  function addField(type: FormField["type"]) {
    const n = fields.filter((f) => f.type === type).length + 1;
    setFields([
      ...fields,
      {
        id: uid(),
        type,
        label: `${type} ${n}`,
        name: `${type}_${n}`,
        required: false,
        options: ["select", "radio"].includes(type) ? ["Option 1", "Option 2"] : undefined,
      },
    ]);
  }
  function updateField(id: string, patch: Partial<FormField>) {
    setFields(fields.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  }
  function removeField(id: string) {
    setFields(fields.filter((f) => f.id !== id));
    if (selected === id) setSelected(null);
  }
  function onDragStart(i: number) {
    setDragIndex(i);
  }
  function onDragOver(e: React.DragEvent, i: number) {
    e.preventDefault();
    if (dragIndex == null || dragIndex === i) return;
    const next = [...fields];
    const [m] = next.splice(dragIndex, 1);
    next.splice(i, 0, m);
    setDragIndex(i);
    setFields(next);
  }

  const selectedField = useMemo(
    () => fields.find((f) => f.id === selected) ?? null,
    [fields, selected],
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <button onClick={onClose} className="text-sm text-muted-foreground">
          ← Back
        </button>
        <div className="flex flex-1 items-center gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="flex-1 rounded border border-border bg-background px-3 py-2 text-sm"
            placeholder="Form name"
          />
          <span className="text-xs text-muted-foreground">/</span>
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            className="w-40 rounded border border-border bg-background px-3 py-2 text-sm"
            placeholder="slug"
          />
          <label className="flex items-center gap-1 text-xs">
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
            Active
          </label>
          <button
            onClick={() => saveM.mutate()}
            disabled={saveM.isPending}
            className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground"
          >
            {saveM.isPending ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
      {err && (
        <p className="rounded border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive">
          {err}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[200px_1fr_280px]">
        {/* Palette */}
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Add field</p>
          <div className="grid gap-1">
            {FIELD_TYPES.map((t) => (
              <button
                key={t.type}
                onClick={() => addField(t.type)}
                className="rounded border border-border px-2 py-1.5 text-left text-xs hover:bg-accent"
              >
                + {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Canvas */}
        <div className="rounded-xl border border-border bg-card p-4">
          {fields.length === 0 && (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Drag fields here or click from the left.
            </p>
          )}
          <div className="space-y-2">
            {fields.map((f, i) => (
              <div
                key={f.id}
                draggable
                onDragStart={() => onDragStart(i)}
                onDragOver={(e) => onDragOver(e, i)}
                onDragEnd={() => setDragIndex(null)}
                onClick={() => setSelected(f.id)}
                className={`cursor-move rounded-lg border bg-background p-3 ${selected === f.id ? "border-primary" : "border-border"}`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">
                      {f.label}
                      {f.required && " *"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {f.type} · {f.name}
                    </p>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeField(f.id);
                    }}
                    className="text-xs text-destructive"
                  >
                    Remove
                  </button>
                </div>
                <FieldPreview field={f} />
              </div>
            ))}
          </div>
        </div>

        {/* Inspector */}
        <div className="rounded-xl border border-border bg-card p-3">
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Properties</p>
          {!selectedField && (
            <p className="text-xs text-muted-foreground">
              Select a field to edit it, or update form settings below.
            </p>
          )}
          {selectedField && (
            <div className="space-y-2 text-sm">
              <Field label="Label">
                <input
                  className="w-full rounded border border-border bg-background px-2 py-1 text-sm"
                  value={selectedField.label}
                  onChange={(e) => updateField(selectedField.id, { label: e.target.value })}
                />
              </Field>
              <Field label="Name">
                <input
                  className="w-full rounded border border-border bg-background px-2 py-1 text-sm"
                  value={selectedField.name}
                  onChange={(e) =>
                    updateField(selectedField.id, {
                      name: e.target.value.replace(/[^a-z0-9_]/gi, "_"),
                    })
                  }
                />
              </Field>
              <Field label="Placeholder">
                <input
                  className="w-full rounded border border-border bg-background px-2 py-1 text-sm"
                  value={selectedField.placeholder ?? ""}
                  onChange={(e) => updateField(selectedField.id, { placeholder: e.target.value })}
                />
              </Field>
              <Field label="Help">
                <input
                  className="w-full rounded border border-border bg-background px-2 py-1 text-sm"
                  value={selectedField.help ?? ""}
                  onChange={(e) => updateField(selectedField.id, { help: e.target.value })}
                />
              </Field>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={!!selectedField.required}
                  onChange={(e) => updateField(selectedField.id, { required: e.target.checked })}
                />
                Required
              </label>
              {(selectedField.type === "select" || selectedField.type === "radio") && (
                <Field label="Options (one per line)">
                  <textarea
                    className="h-24 w-full rounded border border-border bg-background px-2 py-1 text-xs"
                    value={(selectedField.options ?? []).join("\n")}
                    onChange={(e) =>
                      updateField(selectedField.id, {
                        options: e.target.value.split("\n").filter(Boolean),
                      })
                    }
                  />
                </Field>
              )}
            </div>
          )}
          <hr className="my-3 border-border" />
          <p className="mb-2 text-xs font-semibold uppercase text-muted-foreground">Settings</p>
          <div className="space-y-2 text-sm">
            <Field label="Submit button">
              <input
                className="w-full rounded border border-border bg-background px-2 py-1 text-sm"
                value={settings.submitLabel ?? ""}
                onChange={(e) => setSettings({ ...settings, submitLabel: e.target.value })}
                placeholder="Submit"
              />
            </Field>
            <Field label="Success message">
              <input
                className="w-full rounded border border-border bg-background px-2 py-1 text-sm"
                value={settings.successMessage ?? ""}
                onChange={(e) => setSettings({ ...settings, successMessage: e.target.value })}
              />
            </Field>
            <Field label="Redirect URL">
              <input
                className="w-full rounded border border-border bg-background px-2 py-1 text-sm"
                value={settings.redirectUrl ?? ""}
                onChange={(e) => setSettings({ ...settings, redirectUrl: e.target.value })}
              />
            </Field>
            <Field label="Notify email">
              <input
                className="w-full rounded border border-border bg-background px-2 py-1 text-sm"
                value={settings.notifyEmail ?? ""}
                onChange={(e) => setSettings({ ...settings, notifyEmail: e.target.value })}
              />
            </Field>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}

function FieldPreview({ field }: { field: FormField }) {
  const cls = "mt-2 w-full rounded border border-border bg-muted/40 px-2 py-1.5 text-sm";
  if (field.type === "textarea")
    return <textarea className={cls} placeholder={field.placeholder} disabled />;
  if (field.type === "select")
    return (
      <select className={cls} disabled>
        {(field.options ?? []).map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    );
  if (field.type === "radio" || field.type === "checkbox")
    return (
      <div className="mt-2 space-y-1 text-xs">
        {(field.options ?? ["Option"]).map((o) => (
          <label key={o} className="flex items-center gap-2">
            <input type={field.type} disabled />
            {o}
          </label>
        ))}
      </div>
    );
  if (field.type === "hidden")
    return <p className="mt-1 text-xs text-muted-foreground italic">hidden</p>;
  return (
    <input
      type={field.type === "phone" ? "tel" : field.type}
      className={cls}
      placeholder={field.placeholder}
      disabled
    />
  );
}
