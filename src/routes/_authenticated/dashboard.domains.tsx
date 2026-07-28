import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  addTenantDomain,
  getTenantDomainQuota,
  listTenantDomains,
  removeTenantDomain,
  requestTenantDomainVerification,
} from "@/lib/tenant-domains.functions";
import { buyDomain, registrarStatus, searchDomains } from "@/lib/registrar.functions";

export const Route = createFileRoute("/_authenticated/dashboard/domains")({
  component: DomainsPage,
  head: () => ({
    meta: [
      { title: "Custom Domains — QUE" },
      { name: "description", content: "Connect and verify custom domains for your tenant." },
    ],
  }),
});

type Row = {
  id: string;
  hostname: string;
  status: string;
  cert_status: string | null;
  verification_method: "txt" | "http" | "cname";
  verification_token: string;
  last_checked_at: string | null;
  check_attempts: number | null;
};

function DomainsPage() {
  const qc = useQueryClient();
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [hostname, setHostname] = useState("");
  const [method, setMethod] = useState<"txt" | "http" | "cname">("txt");

  useQuery({
    queryKey: ["my-company-id"],
    queryFn: async () => {
      const { data } = await supabase.from("companies").select("id").limit(1).maybeSingle();
      if (data) setCompanyId(data.id);
      return data;
    },
  });

  const listFn = useServerFn(listTenantDomains);
  const addFn = useServerFn(addTenantDomain);
  const removeFn = useServerFn(removeTenantDomain);
  const verifyFn = useServerFn(requestTenantDomainVerification);
  const quotaFn = useServerFn(getTenantDomainQuota);

  const quotaQ = useQuery({
    queryKey: ["tenant-domain-quota", companyId],
    enabled: !!companyId,
    queryFn: () => quotaFn({ data: { companyId: companyId! } }),
  });
  const quota = quotaQ.data;
  const atLimit =
    !!quota &&
    (!quota.allowed ||
      (quota.addonPriceCents === 0 && quota.included > 0 && quota.used >= quota.included));

  const listQ = useQuery({
    queryKey: ["tenant-domains", companyId],
    enabled: !!companyId,
    queryFn: () => listFn({ data: { companyId: companyId! } }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["tenant-domains", companyId] });
    qc.invalidateQueries({ queryKey: ["tenant-domain-quota", companyId] });
  };

  const addM = useMutation({
    mutationFn: () => addFn({ data: { companyId: companyId!, hostname, method } }),
    onSuccess: () => {
      setHostname("");
      invalidate();
    },
  });
  const rmM = useMutation({
    mutationFn: (id: string) => removeFn({ data: { id } }),
    onSuccess: invalidate,
  });
  const vM = useMutation({
    mutationFn: (id: string) => verifyFn({ data: { id } }),
    onSuccess: invalidate,
  });

  const rows = (listQ.data ?? []) as Row[];

  const [search, setSearch] = useState("");
  const registrarFn = useServerFn(registrarStatus);
  const searchFn = useServerFn(searchDomains);
  const buyFn = useServerFn(buyDomain);
  const registrarQ = useQuery({ queryKey: ["registrar-status"], queryFn: () => registrarFn({}) });
  const searchM = useMutation({
    mutationFn: () => searchFn({ data: { query: search.trim() } }),
  });
  const buyM = useMutation({
    mutationFn: (domain: string) => buyFn({ data: { companyId: companyId!, domain, years: 1 } }),
    onSuccess: () => {
      searchM.reset();
      invalidate();
    },
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-semibold">Custom Domains</h1>
        <p className="text-sm text-muted-foreground">
          Connect one or more hostnames to your tenant. Traffic will be served with
          on-demand TLS once DNS is verified.
        </p>
      </header>

      <section className="rounded-lg border p-4 space-y-3">
        <h2 className="font-medium">Add domain</h2>
        {quota && (
          <p className="text-xs text-muted-foreground">
            {quota.allowed
              ? `${quota.used} of ${quota.included} included domain${quota.included === 1 ? "" : "s"} used` +
                (quota.addonPriceCents > 0
                  ? ` — extras billed at $${(quota.addonPriceCents / 100).toFixed(2)}/mo`
                  : "")
              : "Custom domains are not included in your current plan."}
            {atLimit && (
              <>
                {" "}
                <a className="underline" href="/pricing">
                  Upgrade
                </a>
              </>
            )}
          </p>
        )}
        <div className="flex gap-2 flex-wrap">
          <input
            className="flex-1 min-w-[220px] rounded border bg-background px-3 py-2 text-sm"
            placeholder="acme.com or www.acme.com"
            value={hostname}
            onChange={(e) => setHostname(e.target.value)}
          />
          <select
            className="rounded border bg-background px-3 py-2 text-sm"
            value={method}
            onChange={(e) => setMethod(e.target.value as "txt" | "http" | "cname")}
          >
            <option value="txt">TXT</option>
            <option value="cname">CNAME</option>
            <option value="http">HTTP</option>
          </select>
          <button
            className="rounded bg-primary text-primary-foreground px-4 py-2 text-sm disabled:opacity-50"
            onClick={() => addM.mutate()}
            disabled={!companyId || !hostname || addM.isPending || atLimit}
          >
            {addM.isPending ? "Adding…" : "Add"}
          </button>
        </div>
        {addM.error ? (
          <p className="text-sm text-destructive">{(addM.error as Error).message}</p>
        ) : null}
      </section>

      {registrarQ.data?.enabled && (
        <section className="rounded-lg border p-4 space-y-3">
          <h2 className="font-medium">Buy a domain</h2>
          <p className="text-xs text-muted-foreground">
            Purchased through {registrarQ.data.provider}; DNS is pointed at our edge
            automatically.
          </p>
          <div className="flex gap-2 flex-wrap">
            <input
              className="flex-1 min-w-[220px] rounded border bg-background px-3 py-2 text-sm"
              placeholder="yourbrand"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              className="rounded border px-4 py-2 text-sm disabled:opacity-50"
              onClick={() => searchM.mutate()}
              disabled={search.trim().length < 2 || searchM.isPending}
            >
              {searchM.isPending ? "Searching…" : "Search"}
            </button>
          </div>
          {(searchM.data ?? []).length > 0 && (
            <ul className="divide-y rounded border">
              {(searchM.data ?? []).map((d) => (
                <li key={d.domain} className="flex items-center justify-between gap-3 p-3 text-sm">
                  <span className="font-mono">{d.domain}</span>
                  <span className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      {d.available ? "Available" : "Taken"}
                      {d.priceCents != null && ` — $${(d.priceCents / 100).toFixed(2)}/yr`}
                    </span>
                    <button
                      className="rounded bg-primary text-primary-foreground px-3 py-1.5 text-xs disabled:opacity-50"
                      onClick={() => buyM.mutate(d.domain)}
                      disabled={!d.available || !companyId || atLimit || buyM.isPending}
                    >
                      Buy
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          {searchM.error || buyM.error ? (
            <p className="text-sm text-destructive">
              {((searchM.error ?? buyM.error) as Error).message}
            </p>
          ) : null}
        </section>
      )}

      <section className="rounded-lg border">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left">
            <tr>
              <th className="p-3">Hostname</th>
              <th className="p-3">Status</th>
              <th className="p-3">TLS</th>
              <th className="p-3">Verify</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="p-6 text-center text-muted-foreground">
                  No domains connected yet.
                </td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-b last:border-0 align-top">
                <td className="p-3 font-mono">{r.hostname}</td>
                <td className="p-3">
                  <StatusBadge status={r.status} />
                  {r.last_checked_at && (
                    <div className="text-xs text-muted-foreground mt-1">
                      checked {new Date(r.last_checked_at).toLocaleString()}
                    </div>
                  )}
                </td>
                <td className="p-3">{r.cert_status ?? "—"}</td>
                <td className="p-3 text-xs">
                  {r.verification_method === "txt" && (
                    <>
                      <div>Add TXT record:</div>
                      <div className="font-mono">
                        _que-verify.{r.hostname} = {r.verification_token}
                      </div>
                      <div className="mt-1">And A record → 185.158.133.1</div>
                    </>
                  )}
                  {r.verification_method === "cname" && (
                    <>
                      <div>CNAME {r.hostname} → edge.que.app</div>
                    </>
                  )}
                  {r.verification_method === "http" && (
                    <>
                      <div>Serve at</div>
                      <div className="font-mono">
                        /.well-known/que-verify/{r.verification_token}
                      </div>
                    </>
                  )}
                </td>
                <td className="p-3 space-x-2 whitespace-nowrap">
                  <button
                    className="rounded border px-2 py-1 text-xs"
                    onClick={() => vM.mutate(r.id)}
                    disabled={vM.isPending}
                  >
                    Re-check
                  </button>
                  <button
                    className="rounded border px-2 py-1 text-xs text-destructive"
                    onClick={() => rmM.mutate(r.id)}
                    disabled={rmM.isPending}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const color =
    status === "verified" || status === "active"
      ? "bg-green-500/15 text-green-600 dark:text-green-400"
      : status === "failed"
        ? "bg-destructive/15 text-destructive"
        : "bg-muted text-muted-foreground";
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${color}`}>
      {status}
    </span>
  );
}
