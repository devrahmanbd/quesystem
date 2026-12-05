import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { listLeads, listForms } from "@/lib/forms-builder.functions";
import type { Json } from "@/integrations/supabase/types";

// form_submissions.fields is a Json column; the CSV export reads the
// submitted values out of it. A non-object value narrows to no fields,
// exactly as the old optional-chaining reads did.
function fieldsRecord(fields: Json): Record<string, unknown> {
  return fields && typeof fields === "object" && !Array.isArray(fields) ? fields : {};
}

export const Route = createFileRoute("/_authenticated/dashboard/leads")({
  component: LeadsPage,
});

function LeadsPage() {
  const listFn = useServerFn(listLeads);
  const formsFn = useServerFn(listForms);
  const [formId, setFormId] = useState<string>("");
  const [q, setQ] = useState("");

  const { data: forms } = useQuery({ queryKey: ["forms"], queryFn: () => formsFn() });
  const { data: leads } = useQuery({
    queryKey: ["leads", formId],
    queryFn: () => listFn({ data: { formId: formId || undefined } }),
  });

  const filtered = useMemo(() => {
    const s = q.toLowerCase().trim();
    if (!s) return leads ?? [];
    return (leads ?? []).filter((l) =>
      [l.name, l.email, l.phone, l.subject, l.message, JSON.stringify(l.fields)]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(s),
    );
  }, [leads, q]);

  function exportCsv() {
    const rows = filtered;
    if (!rows.length) return;
    const keys = Array.from(
      new Set(
        rows.flatMap((r) =>
          r.fields && typeof r.fields === "object" && !Array.isArray(r.fields)
            ? Object.keys(r.fields)
            : [],
        ),
      ),
    );
    const header = ["created_at", "form", "name", "email", "phone", "status", ...keys];
    const csv = [header.join(",")]
      .concat(
        rows.map((r) =>
          [
            r.created_at,
            r.forms?.name ?? "",
            r.name ?? "",
            r.email ?? "",
            r.phone ?? "",
            r.status,
            ...keys.map((k) => JSON.stringify(fieldsRecord(r.fields)[k] ?? "")),
          ]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`)
            .join(","),
        ),
      )
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `leads-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Leads</h1>
          <p className="text-sm text-muted-foreground">All form submissions in one place.</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={formId}
            onChange={(e) => setFormId(e.target.value)}
            className="rounded border border-border bg-background px-2 py-1.5 text-sm"
          >
            <option value="">All forms</option>
            {forms?.forms?.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search…"
            className="rounded border border-border bg-background px-2 py-1.5 text-sm"
          />
          <button
            onClick={exportCsv}
            className="rounded bg-primary px-3 py-1.5 text-sm text-primary-foreground"
          >
            Export CSV
          </button>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-4 py-3">When</th>
              <th className="px-4 py-3">Form</th>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Phone</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((l) => (
              <tr key={l.id} className="border-b border-border last:border-0 align-top">
                <td className="px-4 py-3 text-xs text-muted-foreground">
                  {new Date(l.created_at).toLocaleString()}
                </td>
                <td className="px-4 py-3 text-xs">{l.forms?.name ?? l.form_name ?? "—"}</td>
                <td className="px-4 py-3">{l.name ?? "—"}</td>
                <td className="px-4 py-3">{l.email ?? "—"}</td>
                <td className="px-4 py-3">{l.phone ?? "—"}</td>
                <td className="px-4 py-3">
                  <span className="rounded bg-muted px-2 py-0.5 text-xs">{l.status}</span>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={6} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No leads yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
