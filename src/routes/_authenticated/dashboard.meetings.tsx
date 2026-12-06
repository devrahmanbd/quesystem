import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { listMeetings, createMeeting, cancelMeeting } from "@/lib/meetings.functions";
import { listMyStaff } from "@/lib/staff.functions";
import { listStaffCalendarConnections } from "@/lib/calendar.functions";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard/meetings")({
  component: MeetingsPage,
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

function MeetingsPage() {
  const qc = useQueryClient();
  const list = useServerFn(listMeetings);
  const staff = useServerFn(listMyStaff);
  const conns = useServerFn(listStaffCalendarConnections);
  const create = useServerFn(createMeeting);
  const cancel = useServerFn(cancelMeeting);

  const { data: meetings = [] } = useQuery({ queryKey: ["meetings"], queryFn: () => list() });
  const { data: staffList = [] } = useQuery({ queryKey: ["my-staff"], queryFn: () => staff() });
  const { data: connections = [] } = useQuery({ queryKey: ["cal-conns"], queryFn: () => conns() });

  const connectedIds = new Set(connections.map((c) => c.staff_id));

  const [form, setForm] = useState({
    title: "",
    description: "",
    scheduledAt: "",
    durationMinutes: 30,
    provider: "google_meet" as "google_meet" | "zoom" | "manual",
    hostStaffId: "",
    joinUrl: "",
    attendeesText: "",
  });

  const createMut = useMutation({
    mutationFn: () => {
      const attendees = form.attendeesText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((email) => ({ email }));
      return create({
        data: {
          title: form.title,
          description: form.description || null,
          scheduledAt: new Date(form.scheduledAt).toISOString(),
          durationMinutes: Number(form.durationMinutes),
          provider: form.provider,
          hostStaffId: form.hostStaffId || null,
          joinUrl: form.provider === "manual" ? form.joinUrl || null : null,
          attendees,
        },
      });
    },
    onSuccess: () => {
      toast.success("Meeting created");
      setForm({
        ...form,
        title: "",
        description: "",
        scheduledAt: "",
        joinUrl: "",
        attendeesText: "",
      });
      qc.invalidateQueries({ queryKey: ["meetings"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const cancelMut = useMutation({
    mutationFn: (id: string) => cancel({ data: { id } }),
    onSuccess: () => {
      toast.success("Cancelled");
      qc.invalidateQueries({ queryKey: ["meetings"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  return (
    <DashboardShell>
      <div className="space-y-10">
        <header>
          <h1 className="font-display text-3xl">Meetings</h1>
          <p className="text-muted-foreground mt-1">
            Create ad-hoc meetings with auto-generated Google Meet or Zoom links.
          </p>
        </header>

        <section className="rounded-lg border border-border bg-card p-6">
          <h2 className="font-display text-xl mb-4">New meeting</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createMut.mutate();
            }}
            className="grid gap-4 md:grid-cols-2"
          >
            <div className="md:col-span-2">
              <Label>Title</Label>
              <Input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div>
              <Label>Start</Label>
              <Input
                type="datetime-local"
                required
                value={form.scheduledAt}
                onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })}
              />
            </div>
            <div>
              <Label>Duration (minutes)</Label>
              <Input
                type="number"
                min={5}
                max={480}
                value={form.durationMinutes}
                onChange={(e) => setForm({ ...form, durationMinutes: Number(e.target.value) })}
              />
            </div>
            <div>
              <Label>Provider</Label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={form.provider}
                onChange={(e) =>
                  setForm({
                    ...form,
                    provider: e.target.value as "google_meet" | "zoom" | "manual",
                  })
                }
              >
                <option value="google_meet">Google Meet (auto-link)</option>
                <option value="zoom">Zoom (auto-link)</option>
                <option value="manual">Manual URL</option>
              </select>
            </div>
            <div>
              <Label>
                Host{" "}
                {form.provider === "google_meet" && <span className="text-destructive">*</span>}
              </Label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={form.hostStaffId}
                onChange={(e) => setForm({ ...form, hostStaffId: e.target.value })}
              >
                <option value="">— Select host —</option>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.display_name} {connectedIds.has(s.id) ? "· Google ✓" : ""}
                  </option>
                ))}
              </select>
              {form.provider === "google_meet" &&
                form.hostStaffId &&
                !connectedIds.has(form.hostStaffId) && (
                  <p className="text-xs text-destructive mt-1">
                    Host has no Google Calendar connection. Connect from /dashboard/calendar.
                  </p>
                )}
            </div>
            {form.provider === "manual" && (
              <div className="md:col-span-2">
                <Label>Join URL</Label>
                <Input
                  type="url"
                  placeholder="https://..."
                  value={form.joinUrl}
                  onChange={(e) => setForm({ ...form, joinUrl: e.target.value })}
                />
              </div>
            )}
            <div className="md:col-span-2">
              <Label>Attendee emails (comma or newline separated)</Label>
              <Textarea
                rows={2}
                value={form.attendeesText}
                onChange={(e) => setForm({ ...form, attendeesText: e.target.value })}
              />
            </div>
            <div className="md:col-span-2">
              <Label>Description / agenda</Label>
              <Textarea
                rows={3}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" disabled={createMut.isPending}>
                {createMut.isPending ? "Creating…" : "Create meeting"}
              </Button>
            </div>
          </form>
        </section>

        <section>
          <h2 className="font-display text-xl mb-4">Scheduled & past</h2>
          <div className="space-y-3">
            {meetings.length === 0 && <p className="text-muted-foreground">No meetings yet.</p>}
            {meetings.map((m) => (
              <div
                key={m.id}
                className="rounded-lg border border-border bg-card p-4 flex items-start justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="font-medium truncate">{m.title}</h3>
                    <span className="text-xs uppercase rounded bg-muted px-2 py-0.5">
                      {m.provider.replace("_", " ")}
                    </span>
                    {m.status === "cancelled" && (
                      <span className="text-xs uppercase rounded bg-destructive/10 text-destructive px-2 py-0.5">
                        cancelled
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted-foreground">
                    {new Date(m.scheduled_at).toLocaleString()} · {m.duration_minutes} min
                    {m.host?.display_name ? ` · ${m.host.display_name}` : ""}
                  </p>
                  {m.join_url && (
                    <a
                      href={m.join_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-primary underline break-all"
                    >
                      {m.join_url}
                    </a>
                  )}
                </div>
                {m.status !== "cancelled" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => cancelMut.mutate(m.id)}
                    disabled={cancelMut.isPending}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}
