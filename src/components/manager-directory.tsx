import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { TeamShell } from "@/components/team-shell";
import { getManagerDirectory, getMyManagerScopes } from "@/lib/manager-workspace.functions";

type Directory = Awaited<ReturnType<typeof getManagerDirectory>>;

export function ManagerDirectory({ services }: { services: boolean }) {
  const readScopes = useServerFn(getMyManagerScopes);
  const readDirectory = useServerFn(getManagerDirectory);
  const scopes = useQuery({ queryKey: ["manager-scopes"], queryFn: () => readScopes() });
  const [company, setCompany] = useState("");
  const selected = scopes.data?.find((item) => item.company_id === company) ?? scopes.data?.[0];
  const read = useQuery({
    queryKey: ["manager-directory", selected?.company_id],
    queryFn: () => readDirectory({ data: { companyId: selected!.company_id } }),
    enabled: Boolean(selected),
  });

  return (
    <TeamShell>
      <section className="min-w-0 space-y-4">
        <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-3">
          <div>
            <h1 className="text-2xl font-light">{services ? "Services" : "Team"}</h1>
            {selected && (
              <p className="text-sm text-muted-foreground">
                {selected.location_name ?? selected.company_name}
              </p>
            )}
          </div>
          {(scopes.data?.length ?? 0) > 1 && (
            <label className="grid gap-1 text-sm">
              Workspace
              <select
                className="rounded-md border border-border bg-card px-2 py-1"
                value={selected?.company_id}
                onChange={(event) => setCompany(event.currentTarget.value)}
              >
                {scopes.data?.map((item) => (
                  <option key={item.company_id} value={item.company_id}>
                    {item.company_name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </header>
        {(scopes.isPending || (selected && read.isPending)) && (
          <p role="status">Loading directory…</p>
        )}
        {(scopes.isError || read.isError) && (
          <div role="alert">
            <p>The directory could not be loaded.</p>
            <button
              type="button"
              className="workspace-panel__link"
              onClick={() => void (scopes.isError ? scopes.refetch() : read.refetch())}
            >
              Try again
            </button>
          </div>
        )}
        {scopes.isSuccess && !selected && (
          <p>There is no active Manager assignment on this account.</p>
        )}
        {read.data && (
          <DirectoryRows key={selected?.company_id} data={read.data} services={services} />
        )}
      </section>
    </TeamShell>
  );
}

function DirectoryRows({ data, services }: { data: Directory; services: boolean }) {
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const term = query.trim().toLowerCase();
  const matches = services
    ? data.services.filter((row) => row.name.toLowerCase().includes(term))
    : data.team.filter((row) => row.name.toLowerCase().includes(term));
  const selected = matches.find((row) => row.id === selectedId);
  const activeService = services ? data.services.find((row) => row.id === selected?.id) : undefined;
  const activeTeam = services ? undefined : data.team.find((row) => row.id === selected?.id);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid gap-1 text-sm">
          {services ? "Search services" : "Search team"}
          <input
            type="search"
            className="rounded-md border border-border bg-card px-3 py-2"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
        <p className="text-sm text-muted-foreground">Configuration managed by Owner</p>
      </div>
      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-lg border border-border bg-card">
          {!matches.length && (
            <p className="p-4 text-sm text-muted-foreground">No matching records in this scope.</p>
          )}
          <ul className="divide-y divide-border">
            {matches.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  aria-pressed={selected?.id === row.id}
                  className="grid w-full min-w-0 gap-1 px-4 py-3 text-left text-sm hover:bg-muted aria-pressed:bg-muted sm:grid-cols-3"
                  onClick={() => setSelectedId(row.id)}
                >
                  <span className="font-medium [overflow-wrap:anywhere]">{row.name}</span>
                  {"duration_minutes" in row ? (
                    <>
                      <span>{row.duration_minutes} min</span>
                      <span>{row.is_active ? "Active" : "Inactive"}</span>
                    </>
                  ) : (
                    <>
                      <span>{row.owner ? "Owner" : "Professional"}</span>
                      <span>{row.title || "—"}</span>
                    </>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-4">
          <h2 className="font-medium">
            {selected?.name ?? (services ? "Service details" : "Team details")}
          </h2>
          {!selected && (
            <p className="text-sm text-muted-foreground">Select a record to view its details.</p>
          )}
          {activeService && (
            <>
              {activeService.description && <p className="text-sm">{activeService.description}</p>}
              <dl className="grid grid-cols-2 gap-2 text-sm">
                <dt>Duration</dt>
                <dd>{activeService.duration_minutes} min</dd>
                <dt>Price</dt>
                <dd>
                  {new Intl.NumberFormat(undefined, {
                    style: "currency",
                    currency: activeService.currency,
                  }).format(activeService.price_cents / 100)}
                </dd>
                <dt>Assigned professionals</dt>
                <dd>{activeService.professionals}</dd>
                <dt>Status</dt>
                <dd>{activeService.is_active ? "Active" : "Inactive"}</dd>
              </dl>
            </>
          )}
          {activeTeam && (
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <dt>Role</dt>
              <dd>{activeTeam.owner ? "Owner" : "Professional"}</dd>
              <dt>Title</dt>
              <dd>{activeTeam.title ?? "—"}</dd>
            </dl>
          )}
        </section>
      </div>
    </>
  );
}
