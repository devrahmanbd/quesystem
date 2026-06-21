import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { listMyStaff } from "@/lib/staff.functions";
import {
  listStaffCalendarConnections,
  startGoogleCalendarConnect,
  disconnectGoogleCalendar,
} from "@/lib/calendar.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard/calendar")({
  validateSearch: (s: Record<string, unknown>) => ({ connected: s.connected ? "1" : undefined }),
  component: CalendarPage,
});

function CalendarPage() {
  const search = useSearch({ from: "/_authenticated/dashboard/calendar" }) as { connected?: string };
  const fetchStaff = useServerFn(listMyStaff);
  const fetchConns = useServerFn(listStaffCalendarConnections);
  const startConnect = useServerFn(startGoogleCalendarConnect);
  const disconnect = useServerFn(disconnectGoogleCalendar);

  const staffQ = useQuery({ queryKey: ["staff"], queryFn: () => fetchStaff() });
  const connsQ = useQuery({ queryKey: ["staff-calendar-conns"], queryFn: () => fetchConns() });
  const [busy, setBusy] = useState<string | null>(null);

  const connByStaff = new Map(((connsQ.data ?? []) as any[]).map((c) => [c.staff_id, c]));

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold">Calendar sync</h1>
        <p className="text-muted-foreground text-sm">
          Each staff member connects their own Google Calendar. Confirmed bookings push automatically.
        </p>
        {search.connected === "1" && (
          <div className="mt-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm">
            Calendar connected.
          </div>
        )}
      </header>

      <Card className="divide-y">
        {(staffQ.data ?? []).length === 0 && (
          <div className="p-6 text-sm text-muted-foreground">No staff members yet.</div>
        )}
        {(staffQ.data ?? []).map((s: any) => {
          const c = connByStaff.get(s.id);
          return (
            <div key={s.id} className="flex items-center justify-between p-4">
              <div>
                <div className="font-medium">{s.display_name}</div>
                <div className="text-xs text-muted-foreground">
                  {c ? `Connected: ${c.google_email ?? c.calendar_id}` : "Not connected"}
                </div>
              </div>
              {c ? (
                <Button
                  variant="outline"
                  disabled={busy === s.id}
                  onClick={async () => {
                    setBusy(s.id);
                    try {
                      await disconnect({ data: { staffId: s.id } });
                      toast.success("Disconnected");
                      connsQ.refetch();
                    } catch (e: any) {
                      toast.error(e.message ?? "Failed");
                    } finally {
                      setBusy(null);
                    }
                  }}
                >
                  Disconnect
                </Button>
              ) : (
                <Button
                  disabled={busy === s.id}
                  onClick={async () => {
                    setBusy(s.id);
                    try {
                      const { url } = await startConnect({ data: { staffId: s.id } });
                      window.location.href = url;
                    } catch (e: any) {
                      toast.error(e.message ?? "Failed");
                      setBusy(null);
                    }
                  }}
                >
                  Connect Google
                </Button>
              )}
            </div>
          );
        })}
      </Card>
    </div>
  );
}
