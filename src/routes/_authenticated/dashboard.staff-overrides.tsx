import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { listMyStaff } from "@/lib/staff.functions";
import {
  listStaffOverrides,
  upsertStaffOverride,
  deleteStaffOverride,
} from "@/lib/staff-overrides.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export const Route = createFileRoute("/_authenticated/dashboard/staff-overrides")({
  component: Page,
});

function Page() {
  const fetchStaff = useServerFn(listMyStaff);
  const staffQ = useQuery({ queryKey: ["staff"], queryFn: () => fetchStaff() });
  const [staffId, setStaffId] = useState<string>("");

  const selected = (staffQ.data ?? []).find((s: any) => s.id === staffId);

  return (
    <div className="space-y-8">
      <header>
        <h1 className="font-display text-3xl font-bold">Working-hour overrides</h1>
        <p className="text-sm text-muted-foreground">
          One-off date exceptions: holidays, partial days, time off per staff member.
        </p>
      </header>

      <div className="max-w-sm">
        <Label>Staff member</Label>
        <Select value={staffId} onValueChange={setStaffId}>
          <SelectTrigger>
            <SelectValue placeholder="Pick a staff member" />
          </SelectTrigger>
          <SelectContent>
            {(staffQ.data ?? []).map((s: any) => (
              <SelectItem key={s.id} value={s.id}>
                {s.display_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {selected && <OverridesEditor staffId={selected.id} staffName={selected.display_name} />}
    </div>
  );
}

function OverridesEditor({ staffId, staffName }: { staffId: string; staffName: string }) {
  const qc = useQueryClient();
  const list = useServerFn(listStaffOverrides);
  const upsert = useServerFn(upsertStaffOverride);
  const del = useServerFn(deleteStaffOverride);

  const q = useQuery({
    queryKey: ["staff-overrides", staffId],
    queryFn: () => list({ data: { staffId } }),
  });

  const [d, setD] = useState({
    override_date: "",
    is_closed: true,
    start_time: "",
    end_time: "",
    note: "",
  });

  const save = useMutation({
    mutationFn: () =>
      upsert({
        data: {
          staffId,
          ...d,
          start_time: d.start_time || null,
          end_time: d.end_time || null,
          note: d.note || null,
        },
      }),
    onSuccess: () => {
      toast.success("Saved");
      setD({ override_date: "", is_closed: true, start_time: "", end_time: "", note: "" });
      qc.invalidateQueries({ queryKey: ["staff-overrides", staffId] });
    },
    onError: (e: any) => toast.error(e.message ?? "Failed"),
  });

  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["staff-overrides", staffId] }),
  });

  return (
    <Card className="space-y-6 p-6">
      <h2 className="font-display text-lg">{staffName}</h2>

      <div className="grid gap-3 md:grid-cols-6 items-end">
        <div className="md:col-span-2">
          <Label>Date</Label>
          <Input
            type="date"
            value={d.override_date}
            onChange={(e) => setD({ ...d, override_date: e.target.value })}
          />
        </div>
        <div className="flex items-center gap-2 pb-2">
          <input
            type="checkbox"
            id="closed"
            checked={d.is_closed}
            onChange={(e) => setD({ ...d, is_closed: e.target.checked })}
          />
          <Label htmlFor="closed">Closed all day</Label>
        </div>
        <div>
          <Label>Start</Label>
          <Input
            type="time"
            disabled={d.is_closed}
            value={d.start_time}
            onChange={(e) => setD({ ...d, start_time: e.target.value })}
          />
        </div>
        <div>
          <Label>End</Label>
          <Input
            type="time"
            disabled={d.is_closed}
            value={d.end_time}
            onChange={(e) => setD({ ...d, end_time: e.target.value })}
          />
        </div>
        <div className="md:col-span-6">
          <Label>Note</Label>
          <Input
            value={d.note}
            onChange={(e) => setD({ ...d, note: e.target.value })}
            placeholder="Holiday, training, etc."
          />
        </div>
        <div className="md:col-span-6">
          <Button disabled={!d.override_date || save.isPending} onClick={() => save.mutate()}>
            Add override
          </Button>
        </div>
      </div>

      <div className="border-t pt-4">
        {q.isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {(q.data ?? []).length === 0 && (
          <p className="text-sm text-muted-foreground">No overrides yet.</p>
        )}
        <ul className="divide-y">
          {(q.data ?? []).map((o: any) => (
            <li key={o.id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <span className="font-medium">{o.override_date}</span>{" "}
                <span className="text-muted-foreground">
                  {o.is_closed ? "Closed" : `${o.start_time ?? "—"}–${o.end_time ?? "—"}`}
                  {o.note ? ` · ${o.note}` : ""}
                </span>
              </div>
              <Button variant="ghost" size="sm" onClick={() => remove.mutate(o.id)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}
