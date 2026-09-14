// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  requestCustomDomain,
  verifyCustomDomain,
  getCustomDomainStatus,
} from "@/lib/domain.functions";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard/domain")({
  component: DomainPage,
});

function DomainPage() {
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [domain, setDomain] = useState("");
  const qc = useQueryClient();

  // Fetch the caller's first company.
  useQuery({
    queryKey: ["my-company"],
    queryFn: async () => {
      const { data } = await supabase
        .from("companies")
        .select("id, custom_domain")
        .limit(1)
        .maybeSingle();
      if (data) {
        setCompanyId(data.id);
        setDomain(data.custom_domain ?? "");
      }
      return data;
    },
  });

  const statusFn = useServerFn(getCustomDomainStatus);
  const status = useQuery({
    queryKey: ["domain-status", companyId],
    enabled: !!companyId,
    queryFn: () => statusFn({ data: { companyId: companyId! } }),
  });

  const requestFn = useServerFn(requestCustomDomain);
  const verifyFn = useServerFn(verifyCustomDomain);

  const reqMut = useMutation({
    mutationFn: () => requestFn({ data: { companyId: companyId!, domain } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["domain-status", companyId] }),
  });
  const verMut = useMutation({
    mutationFn: () => verifyFn({ data: { companyId: companyId! } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["domain-status", companyId] }),
  });

  if (!companyId) return <div className="text-sm text-muted-foreground">No company found.</div>;

  const s = status.data;
  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-display">Custom domain</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Add your own domain (e.g. <code>acme.com</code>), verify ownership via DNS, and we'll
          route traffic to your workspace automatically.
        </p>
      </div>

      <div className="rounded-lg border border-border bg-card p-5 space-y-3">
        <label className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Domain
        </label>
        <input
          value={domain}
          onChange={(e) => setDomain(e.target.value.trim().toLowerCase())}
          placeholder="acme.com"
          className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <button
          onClick={() => reqMut.mutate()}
          disabled={!domain || reqMut.isPending}
          className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"
        >
          {reqMut.isPending ? "Saving…" : "Save domain & get DNS records"}
        </button>
      </div>

      {s?.custom_domain && (
        <div className="rounded-lg border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm">
              Status:{" "}
              <span
                className={`font-mono text-xs ${
                  s.custom_domain_status === "verified"
                    ? "text-emerald-600"
                    : s.custom_domain_status === "failed"
                      ? "text-destructive"
                      : "text-amber-600"
                }`}
              >
                {s.custom_domain_status}
              </span>
              {s.custom_domain_verified_at && (
                <span className="ml-2 text-xs text-muted-foreground">
                  (verified {new Date(s.custom_domain_verified_at).toLocaleDateString()})
                </span>
              )}
            </p>
            <button
              onClick={() => verMut.mutate()}
              disabled={verMut.isPending}
              className="rounded-md border border-border px-3 py-1.5 text-xs font-medium hover:bg-accent"
            >
              {verMut.isPending ? "Checking DNS…" : "Re-check DNS"}
            </button>
          </div>

          <div className="space-y-2 text-sm">
            <p className="font-medium">Add these DNS records at your registrar:</p>
            <table className="w-full text-xs">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-1">Type</th>
                  <th>Name</th>
                  <th>Value</th>
                </tr>
              </thead>
              <tbody className="font-mono">
                <tr className="border-t border-border">
                  <td className="py-2">A</td>
                  <td>@</td>
                  <td>185.158.133.1</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="py-2">CNAME</td>
                  <td>www</td>
                  <td>{s.custom_domain}</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="py-2">TXT</td>
                  <td>_lovable.{s.custom_domain}</td>
                  <td className="break-all">{s.custom_domain_verify_token}</td>
                </tr>
              </tbody>
            </table>
            <p className="text-xs text-muted-foreground">
              DNS can take up to 24 hours to propagate. We re-check on demand and SSL is provisioned
              automatically once verified.
            </p>
          </div>

          {verMut.data && !verMut.data.verified && (
            <p className="text-xs text-destructive">
              TXT didn't match. Expected <span className="font-mono">{verMut.data.expected}</span>;
              saw{" "}
              {verMut.data.probe.txt.length
                ? verMut.data.probe.txt.map((f: string, i: number) => (
                    <span key={i} className="font-mono">
                      {f}
                      {i < verMut.data!.probe.txt.length - 1 ? ", " : ""}
                    </span>
                  ))
                : "no records"}
              .
            </p>
          )}
        </div>
      )}
    </div>
  );
}
