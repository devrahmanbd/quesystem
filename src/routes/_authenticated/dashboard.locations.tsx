// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { WorkspaceModuleHeader } from "@/components/workspace-module-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getMyCompany } from "@/lib/companies.functions";
import { listLocations, upsertLocation, deleteLocation } from "@/lib/locations.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard/locations")({
  component: LocationsPage,
  errorComponent: ({ error }) => (
    <DashboardShell>
      <p className="text-destructive">{error.message}</p>
    </DashboardShell>
  ),
  notFoundComponent: () => (
    <DashboardShell>
      <p>Not found.</p>
    </DashboardShell>
  ),
});

function LocationsPage() {
  const getCompany = useServerFn(getMyCompany);
  const { data: company } = useQuery({ queryKey: ["my-company"], queryFn: () => getCompany() });
  if (!company)
    return (
      <DashboardShell>
        <p>Create a business first.</p>
      </DashboardShell>
    );
  return (
    <DashboardShell>
      <Manager companyId={company.id} />
    </DashboardShell>
  );
}

const emptyForm = { name: "", address: "", phone: "", timezone: "" };

function Manager({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listLocations);
  const save = useServerFn(upsertLocation);
  const del = useServerFn(deleteLocation);
  const [form, setForm] = useState(emptyForm);
  const [editId, setEditId] = useState<string | null>(null);

  const { data: rows = [] } = useQuery({
    queryKey: ["locations", companyId],
    queryFn: () => list({ data: { companyId } }),
  });

  const saveMut = useMutation({
    mutationFn: () =>
      save({
        data: {
          id: editId ?? undefined,
          companyId,
          name: form.name,
          address: form.address || null,
          phone: form.phone || null,
          timezone: form.timezone || null,
        },
      }),
    onSuccess: () => {
      toast.success("Saved");
      setForm(emptyForm);
      setEditId(null);
      qc.invalidateQueries({ queryKey: ["locations", companyId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["locations", companyId] }),
  });

  function edit(r: any) {
    setEditId(r.id);
    setForm({
      name: r.name ?? "",
      address: r.address ?? "",
      phone: r.phone ?? "",
      timezone: r.timezone ?? "",
    });
  }

  return (
    <div className="space-y-8">
      <WorkspaceModuleHeader
        eyebrow="Locations"
        title="Locations"
        description="Where your business operates. Bookings, staff, and availability can be scoped per location — multi-location operation is unproven end to end until locations exist and bookings carry them, so this page starts honest: no locations yet."
        countLabel={`${rows.length} ${rows.length === 1 ? "location" : "locations"}`}
      />

      <div className="grid gap-4 md:grid-cols-4 rounded-lg border p-4">
        <div>
          <Label>Name</Label>
          <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div>
          <Label>Address</Label>
          <Input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
          />
        </div>
        <div>
          <Label>Phone</Label>
          <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </div>
        <div>
          <Label>Timezone</Label>
          <Input
            value={form.timezone}
            onChange={(e) => setForm({ ...form, timezone: e.target.value })}
            placeholder="UTC, America/New_York"
          />
        </div>
        <div className="md:col-span-4 flex gap-2">
          <Button onClick={() => saveMut.mutate()} disabled={!form.name || saveMut.isPending}>
            {editId ? "Update" : "Add"} location
          </Button>
          {editId && (
            <Button
              variant="ghost"
              onClick={() => {
                setEditId(null);
                setForm(emptyForm);
              }}
            >
              Cancel
            </Button>
          )}
        </div>
      </div>

      <div
        className="min-w-0 overflow-x-auto rounded-lg border"
        tabIndex={0}
        aria-label="Locations table"
      >
        <table className="w-full min-w-[46rem] text-sm">
          <thead className="bg-muted/40 text-left">
            <tr>
              <th className="p-3">Name</th>
              <th className="p-3">Address</th>
              <th className="p-3">Phone</th>
              <th className="p-3">Timezone</th>
              <th className="p-3">Active</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r: any) => (
              <tr key={r.id} className="border-t">
                <td className="p-3 font-medium">{r.name}</td>
                <td className="max-w-72 break-words p-3 text-muted-foreground">
                  {r.address ?? "—"}
                </td>
                <td className="break-words p-3">{r.phone ?? "—"}</td>
                <td className="break-words p-3">{r.timezone ?? "—"}</td>
                <td className="p-3">{r.is_active ? "Yes" : "No"}</td>
                <td className="p-3 text-right space-x-2">
                  <Button variant="ghost" size="sm" onClick={() => edit(r)}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => delMut.mutate(r.id)}>
                    Delete
                  </Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  No locations yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
