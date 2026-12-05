/**
 * Phase 7.1 lazy calendar-integrations panel — the heavy module behind
 * `lazyRouteComponent(() => import("./dashboard.calendar-integrations"), "CalendarIntegrations")`.
 * Google OAuth plumbing, CalDAV credential fields, and the sync/error handling
 * are only needed when the user actually lands on /dashboard/calendar, so
 * this panel loads after the route shell mounts.
 */

import { useSearch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { listMyStaff } from "@/lib/staff.functions";
import {
  listStaffCalendarConnections,
  startGoogleCalendarConnect,
  disconnectGoogleCalendar,
  syncGoogleCalendarNow,
  listExternalFeeds,
  addExternalFeed,
  removeExternalFeed,
  syncExternalFeed,
} from "@/lib/calendar.functions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";

function StatusBadge({ status, error }: { status?: string | null; error?: string | null }) {
  const map: Record<string, string> = {
    ok: "workspace-sync-status workspace-sync-status--ok",
    syncing: "workspace-sync-status workspace-sync-status--syncing",
    error: "workspace-sync-status workspace-sync-status--error",
    idle: "workspace-sync-status workspace-sync-status--idle",
  };
  const s = status ?? "idle";
  return (
    <Badge variant="outline" className={map[s] ?? map.idle} title={error ?? undefined}>
      {s}
    </Badge>
  );
}

function relTime(iso?: string | null) {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function AddFeedForm({
  staff,
  submit,
  onAdded,
}: {
  staff: Awaited<ReturnType<typeof listMyStaff>>;
  submit: (v: {
    staffId: string;
    label: string;
    kind: "ical" | "caldav";
    url: string;
    username?: string;
    password?: string;
    writable?: boolean;
    caldav_home?: string;
  }) => Promise<void>;
  onAdded: () => void;
}) {
  const [staffId, setStaffId] = useState("");
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [kind, setKind] = useState<"ical" | "caldav">("ical");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [writable, setWritable] = useState(false);
  const [caldavHome, setCaldavHome] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <Card className="workspace-settings-card p-4">
      <div className="grid gap-3 md:grid-cols-5">
        <div>
          <Label>Staff</Label>
          <Select value={staffId} onValueChange={setStaffId}>
            <SelectTrigger>
              <SelectValue placeholder="Select" />
            </SelectTrigger>
            <SelectContent>
              {staff.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.display_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>Label</Label>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="My iCloud" />
        </div>
        <div>
          <Label>Type</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as "ical" | "caldav")}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ical">iCal URL</SelectItem>
              <SelectItem value="caldav">CalDAV (Apple, Fastmail, Nextcloud)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="md:col-span-2">
          <Label>URL</Label>
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder={
              kind === "caldav" ? "https://caldav.icloud.com/…/calendars/home/" : "https://… .ics"
            }
          />
        </div>
        {kind === "caldav" && (
          <>
            <div>
              <Label>Username</Label>
              <Input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="apple-id@icloud.com"
              />
            </div>
            <div>
              <Label>App-specific password</Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="md:col-span-2">
              <Label>Write-back collection URL (optional)</Label>
              <Input
                value={caldavHome}
                onChange={(e) => setCaldavHome(e.target.value)}
                placeholder="Defaults to URL above"
              />
            </div>
            <div className="flex items-center gap-2 md:col-span-1 pt-6">
              <input
                id="writable"
                type="checkbox"
                checked={writable}
                onChange={(e) => setWritable(e.target.checked)}
              />
              <Label htmlFor="writable">Push bookings back</Label>
            </div>
          </>
        )}
        <div className="md:col-span-5 flex flex-wrap items-center justify-end gap-3">
          {(!staffId || !label || !url) && (
            <p className="mr-auto text-xs text-muted-foreground">
              Choose a staff member, a label, and a feed URL to add a feed.
            </p>
          )}
          <Button
            // The label must always stay legible: a disabled primary button
            // renders at half opacity as a blank periwinkle rectangle, so
            // an incomplete form gets the outline variant instead.
            variant={saving || !staffId || !label || !url ? "outline" : "default"}
            title={
              saving || !staffId || !label || !url
                ? "Fill in staff, label, and URL to add a feed"
                : undefined
            }
            disabled={saving || !staffId || !label || !url}
            onClick={async () => {
              setSaving(true);
              try {
                await submit({
                  staffId,
                  label,
                  url,
                  kind,
                  username: username || undefined,
                  password: password || undefined,
                  writable: kind === "caldav" ? writable : false,
                  caldav_home: caldavHome || undefined,
                });
                setLabel("");
                setUrl("");
                setUsername("");
                setPassword("");
                setCaldavHome("");
                setWritable(false);
                toast.success("Feed added — click Sync to pull events");
                onAdded();
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Failed");
              } finally {
                setSaving(false);
              }
            }}
          >
            Add feed
          </Button>
        </div>
      </div>
      {kind === "caldav" && (
        <p className="mt-3 text-xs text-muted-foreground">
          iCloud: use an <strong>app-specific password</strong> (appleid.apple.com → Sign-In &
          Security). Write-back puts confirmed bookings into the selected collection.
        </p>
      )}
    </Card>
  );
}

export function CalendarIntegrations() {
  const search = useSearch({ from: "/_authenticated/dashboard/calendar" }) as {
    connected?: string;
  };
  const fetchStaff = useServerFn(listMyStaff);
  const fetchConns = useServerFn(listStaffCalendarConnections);
  const startConnect = useServerFn(startGoogleCalendarConnect);
  const disconnect = useServerFn(disconnectGoogleCalendar);
  const syncGoogle = useServerFn(syncGoogleCalendarNow);
  const fetchFeeds = useServerFn(listExternalFeeds);
  const addFeed = useServerFn(addExternalFeed);
  const removeFeed = useServerFn(removeExternalFeed);
  const syncFeed = useServerFn(syncExternalFeed);

  const staffQ = useQuery({ queryKey: ["staff"], queryFn: () => fetchStaff() });
  const connsQ = useQuery({
    queryKey: ["staff-calendar-conns"],
    queryFn: () => fetchConns(),
    refetchInterval: 15000,
  });
  const feedsQ = useQuery({
    queryKey: ["external-feeds"],
    queryFn: () => fetchFeeds(),
    refetchInterval: 15000,
  });
  const [busy, setBusy] = useState<string | null>(null);

  const connByStaff = new Map((connsQ.data ?? []).map((c) => [c.staff_id, c]));

  return (
    <div className="workspace-settings-page space-y-8">
      <header className="workspace-page-intro">
        <p className="workspace-eyebrow">Operations</p>
        <h1 className="workspace-page-title">Calendar sync</h1>
        <p className="workspace-page-subtitle">
          Two-way Google Calendar plus read-only iCal / CalDAV feeds (Apple, Outlook, Fastmail…) for
          conflict-free booking.
        </p>
        {search.connected === "1" && (
          <div className="mt-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
            Calendar connected.
          </div>
        )}
      </header>

      <section className="workspace-settings-section space-y-3">
        <h2>Google Calendar (two-way)</h2>
        <Card className="workspace-settings-card divide-y">
          {(staffQ.data ?? []).length === 0 && (
            <div className="p-6 text-sm text-muted-foreground">No staff members yet.</div>
          )}
          {(staffQ.data ?? []).map((s) => {
            const c = connByStaff.get(s.id);
            return (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{s.display_name}</span>
                    {c && <StatusBadge status={c.sync_status} error={c.last_sync_error} />}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {c
                      ? `${c.google_email ?? c.calendar_id} · last sync ${relTime(c.last_sync_at)} · ${c.last_sync_event_count ?? 0} events`
                      : "Not connected"}
                  </div>
                  {c?.last_sync_error && (
                    <div className="mt-1 text-xs text-red-600 truncate max-w-md">
                      {c.last_sync_error}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  {c && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy === `sync-${s.id}`}
                      onClick={async () => {
                        setBusy(`sync-${s.id}`);
                        try {
                          const r = await syncGoogle({ data: { staffId: s.id } });
                          toast.success(`Synced ${r.count} events`);
                          connsQ.refetch();
                        } catch (e) {
                          toast.error(e instanceof Error ? e.message : "Sync failed");
                        } finally {
                          setBusy(null);
                        }
                      }}
                    >
                      Sync now
                    </Button>
                  )}
                  {c ? (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busy === s.id}
                      onClick={async () => {
                        setBusy(s.id);
                        try {
                          await disconnect({ data: { staffId: s.id } });
                          toast.success("Disconnected");
                          connsQ.refetch();
                        } catch (e) {
                          toast.error(e instanceof Error ? e.message : "Failed");
                        } finally {
                          setBusy(null);
                        }
                      }}
                    >
                      Disconnect
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      disabled={busy === s.id}
                      onClick={async () => {
                        setBusy(s.id);
                        try {
                          const { url } = await startConnect({ data: { staffId: s.id } });
                          window.location.href = url;
                        } catch (e) {
                          toast.error(e instanceof Error ? e.message : "Failed");
                          setBusy(null);
                        }
                      }}
                    >
                      Connect Google
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </Card>
      </section>

      <section className="workspace-settings-section space-y-3">
        <h2>External calendars (read-only)</h2>
        <p className="text-xs text-muted-foreground">
          Paste an iCal subscription URL (Apple iCloud "Public Calendar", Outlook "Publish",
          Fastmail, etc.). Events block availability but are not modified.
        </p>
        <AddFeedForm
          staff={staffQ.data ?? []}
          onAdded={() => feedsQ.refetch()}
          submit={async (v) => {
            await addFeed({ data: v });
          }}
        />
        <Card className="divide-y">
          {(feedsQ.data ?? []).length === 0 && (
            <div className="p-6 text-sm text-muted-foreground">No feeds yet.</div>
          )}
          {(feedsQ.data ?? []).map((f) => {
            const s = (staffQ.data ?? []).find((x) => x.id === f.staff_id);
            return (
              <div key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{f.label}</span>
                    <Badge variant="outline">{f.kind}</Badge>
                    <StatusBadge status={f.sync_status} error={f.last_sync_error} />
                  </div>
                  <div className="text-xs text-muted-foreground truncate max-w-lg">
                    {s?.display_name ?? "—"} · {f.url}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    last sync {relTime(f.last_sync_at)} · {f.last_event_count} events
                  </div>
                  {f.last_sync_error && (
                    <div className="mt-1 text-xs text-red-600 truncate max-w-lg">
                      {f.last_sync_error}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy === `sf-${f.id}`}
                    onClick={async () => {
                      setBusy(`sf-${f.id}`);
                      try {
                        const r = await syncFeed({ data: { id: f.id } });
                        toast.success(`Pulled ${r.count} events`);
                        feedsQ.refetch();
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Sync failed");
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    Sync
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy === `rm-${f.id}`}
                    onClick={async () => {
                      if (!confirm("Remove this feed?")) return;
                      setBusy(`rm-${f.id}`);
                      try {
                        await removeFeed({ data: { id: f.id } });
                        feedsQ.refetch();
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Failed");
                      } finally {
                        setBusy(null);
                      }
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            );
          })}
        </Card>
      </section>
    </div>
  );
}
