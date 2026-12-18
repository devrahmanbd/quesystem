/** Wave 4: Activity & Audit — unified searchable event browser. */
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { searchActivity } from "@/lib/control-activity.functions";
import type { ActivityEvent } from "@/lib/control-plane/wave4-shared";
import { TablePager } from "@/components/admin/table-pager";
import { btnCls, fmtDate, inputCls } from "./admin-ui";

const SOURCES = [
  "all",
  "audit",
  "security",
  "errors",
  "subscription",
  "promotion",
  "finance",
  "support",
] as const;
const SEVERITIES = ["all", "critical", "high", "medium", "low", "info"] as const;

export function ActivityPanel() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [source, setSource] = useState<(typeof SOURCES)[number]>("all");
  const [severity, setSeverity] = useState<(typeof SEVERITIES)[number]>("all");
  const [category, setCategory] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [actorId, setActorId] = useState("");
  const [correlation, setCorrelation] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [selected, setSelected] = useState<ActivityEvent | null>(null);

  const searchFn = useServerFn(searchActivity);
  const { data, isLoading, isError } = useQuery({
    queryKey: [
      "control-activity",
      page,
      search,
      source,
      severity,
      category,
      companyId,
      actorId,
      correlation,
      from,
      to,
    ],
    queryFn: () =>
      searchFn({
        data: {
          page,
          pageSize: 25,
          search: search || undefined,
          source,
          severity,
          category: category || undefined,
          companyId: companyId || undefined,
          actorId: actorId || undefined,
          correlation: correlation || undefined,
          from: from ? new Date(from).toISOString() : undefined,
          to: to ? new Date(to).toISOString() : undefined,
        },
      }),
  });

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Audit, security, error, subscription, promotion, finance and support events in one browser.
        Membership, role, invitation, tenant, plan and admin actions are in the audit source.
      </p>
      {data && data.unavailableSources.length > 0 && (
        <div className="rounded-lg border border-border bg-card px-3 py-2 text-sm">
          {data.unavailableSources.map((u) => (
            <p key={u.source}>{u.detail}</p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <input
          aria-label="Search activity"
          placeholder="Search action / message / subject"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
        <select
          aria-label="Source filter"
          value={source}
          onChange={(e) => {
            setSource(e.target.value as typeof source);
            setPage(1);
          }}
          className={inputCls}
        >
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All sources" : s}
            </option>
          ))}
        </select>
        <select
          aria-label="Severity filter"
          value={severity}
          onChange={(e) => {
            setSeverity(e.target.value as typeof severity);
            setPage(1);
          }}
          className={inputCls}
        >
          {SEVERITIES.map((s) => (
            <option key={s} value={s}>
              {s === "all" ? "All severities" : s}
            </option>
          ))}
        </select>
        <input
          aria-label="Category filter"
          placeholder="Category (e.g. tenant)"
          value={category}
          onChange={(e) => {
            setCategory(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
        <input
          aria-label="Tenant company ID filter"
          placeholder="Tenant company ID"
          value={companyId}
          onChange={(e) => {
            setCompanyId(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
        <input
          aria-label="Actor user ID filter"
          placeholder="Actor user ID"
          value={actorId}
          onChange={(e) => {
            setActorId(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
        <input
          aria-label="Correlation filter"
          placeholder="Correlation ID"
          value={correlation}
          onChange={(e) => {
            setCorrelation(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
        <input
          aria-label="From date"
          type="date"
          value={from}
          onChange={(e) => {
            setFrom(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
        <input
          aria-label="To date"
          type="date"
          value={to}
          onChange={(e) => {
            setTo(e.target.value);
            setPage(1);
          }}
          className={inputCls}
        />
      </div>

      <div className="rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-3">When</th>
                <th>Source</th>
                <th>Event</th>
                <th>Severity</th>
                <th>Actor / tenant</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {(data?.rows ?? []).map((e) => (
                <tr key={`${e.source}-${e.id}`} className="border-b border-border last:border-0">
                  <td className="p-3 text-muted-foreground">{fmtDate(e.occurredAt)}</td>
                  <td>{e.source}</td>
                  <td className="font-mono text-xs">{e.title}</td>
                  <td>{e.severity}</td>
                  <td className="text-xs text-muted-foreground">
                    {e.actorId ? `actor ${e.actorId.slice(0, 8)}` : ""}
                    {e.companyId ? ` tenant ${e.companyId.slice(0, 8)}` : ""}
                  </td>
                  <td className="p-3">
                    <button className={btnCls} onClick={() => setSelected(e)}>
                      Detail
                    </button>
                  </td>
                </tr>
              ))}
              {!isLoading && (data?.rows.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    {isError
                      ? "Activity could not be loaded (check filter IDs are UUIDs)."
                      : "No events match."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {data && (
          <TablePager
            page={data.page}
            pageCount={data.pageCount}
            total={data.total}
            pageSize={data.pageSize}
            onPageChange={setPage}
            label="events"
          />
        )}
      </div>
      {data && (
        <p className="text-xs text-muted-foreground">
          Each source is capped at the {data.perSourceCap} most recent matching events before
          merging; narrow the date range for older history.
        </p>
      )}

      {selected && (
        <div
          className="rounded-xl border border-border bg-card p-4"
          role="dialog"
          aria-label="Event detail"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg">{selected.title}</h3>
            <button className={btnCls} onClick={() => setSelected(null)}>
              Close
            </button>
          </div>
          <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
            <div>Source: {selected.source}</div>
            <div>When: {fmtDate(selected.occurredAt)}</div>
            <div>Category: {selected.category}</div>
            <div>Severity: {selected.severity}</div>
            <div>Actor: {selected.actorId ?? "—"}</div>
            <div>Tenant: {selected.companyId ?? "—"}</div>
            <div>Correlation: {selected.correlation ?? "—"}</div>
            <div>
              Target: {selected.targetType ?? "—"} {selected.targetId ?? ""}
            </div>
          </dl>
          <pre className="mt-3 max-h-64 overflow-auto rounded bg-muted p-3 text-xs">
            {JSON.stringify(selected.metadata, null, 2)}
          </pre>
        </div>
      )}
    </div>
  );
}
