import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  getMyCompany,
  updateMyCompany,
  getMyCompanySecrets,
  updateMyCompanySecrets,
} from "@/lib/companies.functions";
import {
  listMyTemplates,
  listMyNotificationLog,
  upsertMyTemplate,
} from "@/lib/notifications.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export const Route = createFileRoute("/_authenticated/dashboard/notifications")({
  component: NotificationsPage,
});

const EVENTS = [
  { key: "booking_confirmed", label: "Booking confirmed" },
  { key: "booking_reminder", label: "Booking reminder" },
  { key: "booking_cancelled", label: "Booking cancelled" },
  { key: "staff_notify", label: "Staff notification" },
] as const;
const CHANNELS = ["email", "sms", "whatsapp"] as const;

function NotificationsPage() {
  const qc = useQueryClient();
  const getMine = useServerFn(getMyCompany);
  const listTpl = useServerFn(listMyTemplates);
  const listLog = useServerFn(listMyNotificationLog);
  const updateFn = useServerFn(updateMyCompany);
  const upsertFn = useServerFn(upsertMyTemplate);
  const getSecretsFn = useServerFn(getMyCompanySecrets);
  const updateSecretsFn = useServerFn(updateMyCompanySecrets);

  const { data: company } = useQuery({ queryKey: ["my-company"], queryFn: () => getMine() });
  const { data: templates } = useQuery({ queryKey: ["notif-templates"], queryFn: () => listTpl() });
  const { data: log } = useQuery({ queryKey: ["notif-log"], queryFn: () => listLog() });
  const { data: secrets } = useQuery({
    queryKey: ["my-company-secrets"],
    queryFn: () => getSecretsFn(),
  });

  const [form, setForm] = useState<any>({});
  useEffect(() => {
    if (company) setForm({ ...company, ...(secrets ?? {}) });
  }, [company, secrets]);

  const save = useMutation({
    mutationFn: async (patch: any) =>
      updateFn({ data: { name: form.name ?? company?.name, ...patch } }),
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["my-company"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Save failed"),
  });
  const saveSecrets = useMutation({
    mutationFn: async (patch: any) => updateSecretsFn({ data: patch }),
    onSuccess: () => {
      toast.success("Credentials saved");
      qc.invalidateQueries({ queryKey: ["my-company-secrets"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Save failed"),
  });

  const saveTpl = useMutation({
    mutationFn: (data: any) => upsertFn({ data }),
    onSuccess: () => {
      toast.success("Template saved");
      qc.invalidateQueries({ queryKey: ["notif-templates"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Failed"),
  });

  if (!company) return <div>Loading…</div>;

  const t = (event: string, channel: string) =>
    (templates ?? []).find((x: any) => x.event_key === event && x.channel === channel);

  return (
    <div className="space-y-10">
      <header>
        <h1 className="font-display text-3xl font-bold">Notifications</h1>
        <p className="text-muted-foreground">Configure providers and per-event templates.</p>
      </header>

      <section className="space-y-6 rounded-lg border border-border bg-card p-6">
        <h2 className="font-display text-xl font-semibold">Channels</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {(["email", "sms", "whatsapp"] as const).map((ch) => {
            const key = `notify_${ch}_enabled`;
            return (
              <label
                key={ch}
                className="flex items-center justify-between rounded border border-border p-3"
              >
                <span className="capitalize">{ch}</span>
                <Switch
                  checked={Boolean(form[key])}
                  onCheckedChange={(v) => {
                    setForm({ ...form, [key]: v });
                    save.mutate({ [key]: v });
                  }}
                />
              </label>
            );
          })}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label="From name"
            value={form.notify_from_name}
            onChange={(v) => setForm({ ...form, notify_from_name: v })}
          />
          <Field
            label="From email"
            value={form.notify_from_email}
            onChange={(v) => setForm({ ...form, notify_from_email: v })}
          />
          <Field
            label="Resend API key"
            value={form.resend_api_key}
            onChange={(v) => setForm({ ...form, resend_api_key: v })}
            type="password"
          />
          <Field
            label="Twilio Account SID"
            value={form.twilio_account_sid}
            onChange={(v) => setForm({ ...form, twilio_account_sid: v })}
          />
          <Field
            label="Twilio Auth Token"
            value={form.twilio_auth_token}
            onChange={(v) => setForm({ ...form, twilio_auth_token: v })}
            type="password"
          />
          <Field
            label="Twilio From Number"
            value={form.twilio_from_number}
            onChange={(v) => setForm({ ...form, twilio_from_number: v })}
          />
          <Field
            label="UltraMsg Instance ID"
            value={form.ultramsg_instance_id}
            onChange={(v) => setForm({ ...form, ultramsg_instance_id: v })}
          />
          <Field
            label="UltraMsg Token"
            value={form.ultramsg_token}
            onChange={(v) => setForm({ ...form, ultramsg_token: v })}
            type="password"
          />
          <div>
            <Label>Reminder hours before</Label>
            <Input
              type="number"
              min={1}
              max={168}
              value={form.reminder_hours_before ?? 24}
              onChange={(e) => setForm({ ...form, reminder_hours_before: Number(e.target.value) })}
            />
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() =>
              save.mutate({
                notify_from_name: form.notify_from_name,
                notify_from_email: form.notify_from_email,
                reminder_hours_before: form.reminder_hours_before,
              })
            }
          >
            Save channel settings
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              saveSecrets.mutate({
                resend_api_key: form.resend_api_key,
                twilio_account_sid: form.twilio_account_sid,
                twilio_auth_token: form.twilio_auth_token,
                twilio_from_number: form.twilio_from_number,
                ultramsg_instance_id: form.ultramsg_instance_id,
                ultramsg_token: form.ultramsg_token,
              })
            }
          >
            Save credentials
          </Button>
        </div>
      </section>

      <section className="space-y-6">
        <h2 className="font-display text-xl font-semibold">Templates</h2>
        <p className="text-sm text-muted-foreground">
          Placeholders: <code>{"{{customer_name}}"}</code>, <code>{"{{company_name}}"}</code>,{" "}
          <code>{"{{service_name}}"}</code>, <code>{"{{staff_name}}"}</code>,{" "}
          <code>{"{{scheduled_at_local}}"}</code>, <code>{"{{notes}}"}</code>.
        </p>
        {EVENTS.map((e) => (
          <div key={e.key} className="rounded-lg border border-border bg-card p-6">
            <h3 className="mb-4 font-semibold">{e.label}</h3>
            <div className="grid gap-4 md:grid-cols-3">
              {CHANNELS.map((ch) => {
                const cur = t(e.key, ch) ?? { subject: "", body: "", enabled: true };
                return (
                  <TemplateEditor
                    key={ch}
                    channel={ch}
                    initial={cur}
                    onSave={(payload) =>
                      saveTpl.mutate({ event_key: e.key, channel: ch, ...payload })
                    }
                  />
                );
              })}
            </div>
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold">Recent activity</h2>
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="p-3">When</th>
                <th className="p-3">Event</th>
                <th className="p-3">Channel</th>
                <th className="p-3">Recipient</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {(log ?? []).map((row: any) => (
                <tr key={row.id} className="border-t border-border">
                  <td className="p-3 text-muted-foreground">
                    {new Date(row.created_at).toLocaleString()}
                  </td>
                  <td className="p-3">{row.event_key}</td>
                  <td className="p-3">{row.channel}</td>
                  <td className="p-3">{row.recipient}</td>
                  <td className="p-3">
                    {row.status}
                    {row.error ? <span className="ml-2 text-destructive">{row.error}</span> : null}
                  </td>
                </tr>
              ))}
              {(!log || log.length === 0) && (
                <tr>
                  <td className="p-6 text-center text-muted-foreground" colSpan={5}>
                    No notifications sent yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: any;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <Input type={type} value={value ?? ""} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

function TemplateEditor({
  channel,
  initial,
  onSave,
}: {
  channel: string;
  initial: any;
  onSave: (p: { subject?: string | null; body: string; enabled: boolean }) => void;
}) {
  const [body, setBody] = useState<string>(initial.body ?? "");
  const [subject, setSubject] = useState<string>(initial.subject ?? "");
  const [enabled, setEnabled] = useState<boolean>(initial.enabled ?? true);
  return (
    <div className="space-y-2 rounded border border-border p-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium capitalize">{channel}</span>
        <Switch checked={enabled} onCheckedChange={setEnabled} />
      </div>
      {channel === "email" && (
        <Input placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
      )}
      <Textarea
        rows={5}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Message body"
      />
      <Button
        size="sm"
        variant="outline"
        onClick={() => onSave({ subject: channel === "email" ? subject : null, body, enabled })}
      >
        Save
      </Button>
    </div>
  );
}
