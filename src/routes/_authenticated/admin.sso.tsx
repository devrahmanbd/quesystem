import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { DashboardShell } from "@/components/dashboard-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { getSsoConfig, setSsoConfig, generateScimToken } from "@/lib/sso-scim.functions";
import { useRoles } from "@/hooks/use-roles";

export const Route = createFileRoute("/_authenticated/admin/sso")({ component: SsoPage });

function SsoPage() {
  const { isSuperAdmin, loading } = useRoles();
  const list = useServerFn(getSsoConfig);
  const save = useServerFn(setSsoConfig);
  const gen = useServerFn(generateScimToken);
  const qc = useQueryClient();
  const [revealed, setRevealed] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["sso-config"],
    queryFn: () => list(),
    enabled: isSuperAdmin,
  });

  const mSave = useMutation({
    mutationFn: (input: { key: string; value: string }) => save({ data: input }),
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["sso-config"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Failed"),
  });

  const mGen = useMutation({
    mutationFn: () => gen(),
    onSuccess: (r) => {
      setRevealed(r.token);
      qc.invalidateQueries({ queryKey: ["sso-config"] });
      toast.success("New SCIM token generated — copy it now");
    },
  });

  if (loading)
    return (
      <DashboardShell>
        <p className="text-sm text-muted-foreground">Loading…</p>
      </DashboardShell>
    );
  if (!isSuperAdmin)
    return (
      <DashboardShell>
        <div className="rounded-xl border border-border bg-card p-10 text-center">
          <h1 className="font-display text-2xl">Restricted</h1>
          <p className="mt-2 text-sm text-muted-foreground">Super admin only.</p>
        </div>
      </DashboardShell>
    );

  return (
    <DashboardShell>
      <div className="space-y-6">
        <header>
          <h1 className="font-display text-2xl">SSO &amp; SCIM</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Configure SAML single sign-on and SCIM 2.0 provisioning for enterprise tenants.
          </p>
        </header>

        <section className="rounded-xl border border-border bg-card p-5">
          <h2 className="font-display text-lg">SAML 2.0</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Paste your IdP metadata URL and the email domains to route through SAML. After saving,
            enable the provider once in <strong>Cloud → Auth → SAML</strong> using the same metadata
            URL.
          </p>
          <div className="mt-4 space-y-3">
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              data
                ?.filter((r) => r.key.startsWith("SAML_"))
                .map((row) => (
                  <Field
                    key={row.key}
                    row={row}
                    onSave={(v) => mSave.mutate({ key: row.key, value: v })}
                  />
                ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg">SCIM 2.0 provisioning</h2>
            <Button size="sm" variant="outline" onClick={() => mGen.mutate()}>
              Generate token
            </Button>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Endpoint:{" "}
            <code className="rounded bg-muted px-1.5 py-0.5">/api/public/scim/v2/Users</code>. IdP
            authenticates with a Bearer token. Supported ops: list/get/create/update (active)
            /delete.
          </p>
          {revealed && (
            <div className="mt-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
              <p className="font-medium">Copy this token now — it will be masked after refresh:</p>
              <code className="mt-1 block break-all">{revealed}</code>
            </div>
          )}
          <div className="mt-4 space-y-3">
            {data
              ?.filter((r) => r.key.startsWith("SCIM_"))
              .map((row) => (
                <Field
                  key={row.key}
                  row={row}
                  onSave={(v) => mSave.mutate({ key: row.key, value: v })}
                />
              ))}
          </div>
        </section>
      </div>
    </DashboardShell>
  );
}

function Field({
  row,
  onSave,
}: {
  row: Awaited<ReturnType<typeof getSsoConfig>>[number];
  onSave: (v: string) => void;
}) {
  const [v, setV] = useState("");
  return (
    <div className="grid gap-1.5">
      <Label className="text-xs font-medium">{row.key}</Label>
      <p className="text-[11px] text-muted-foreground">{row.description}</p>
      <div className="flex gap-2">
        <Input
          value={v}
          placeholder={row.has_value ? row.value : "Not set"}
          onChange={(e) => setV(e.target.value)}
        />
        <Button
          size="sm"
          onClick={() => {
            onSave(v);
            setV("");
          }}
          disabled={!v}
        >
          Save
        </Button>
      </div>
    </div>
  );
}
