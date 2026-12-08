import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ManagerScopePage } from "@/components/manager-scope-page";
import {
  getManagerAvailabilityInputs,
  getManagerDirectory,
} from "@/lib/manager-workspace.functions";
import { formatCompanyWhen } from "@/lib/decision-deck";

export const Route = createFileRoute("/_authenticated/manager_/availability")({
  component: () => (
    <ManagerScopePage title="Availability">
      {(scope) => (
        <Availability
          key={scope.company_id}
          companyId={scope.company_id}
          timezone={scope.timezone ?? "UTC"}
        />
      )}
    </ManagerScopePage>
  ),
});

const weekday = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const panel = "min-w-0 space-y-3 rounded-lg border border-border bg-card p-4";
const time = (value: string | null) => value?.slice(0, 5) ?? "—";
type AvailabilityData = Awaited<ReturnType<typeof getManagerAvailabilityInputs>>;

function Availability({ companyId, timezone }: { companyId: string; timezone: string }) {
  const findTeam = useServerFn(getManagerDirectory);
  const read = useServerFn(getManagerAvailabilityInputs);
  const [professional, setProfessional] = useState("");
  const team = useQuery({
    queryKey: ["manager-directory", companyId],
    queryFn: () => findTeam({ data: { companyId } }),
  });
  const staffId = professional || team.data?.team[0]?.id || "";
  const result = useQuery({
    queryKey: ["manager-availability", companyId, staffId],
    queryFn: () => read({ data: { companyId, staffId } }),
    enabled: Boolean(staffId),
  });
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="grid gap-1 text-sm">
          Professional
          <select
            className="rounded-md border border-border bg-card px-2 py-1"
            value={staffId}
            disabled={!team.data?.team.length}
            onChange={(event) => setProfessional(event.currentTarget.value)}
          >
            {!team.data?.team.length && <option value="">Choose a professional</option>}
            {team.data?.team.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
        </label>
        <p className="text-sm text-muted-foreground">
          Scheduling configuration managed by Owner. Times shown in {timezone}.
        </p>
      </div>
      {(team.isPending || (staffId && result.isPending)) && (
        <p role="status">Loading availability…</p>
      )}
      {(team.isError || result.isError) && (
        <div role="alert">
          <p>Availability could not be loaded.</p>
          <button
            type="button"
            className="workspace-panel__link"
            onClick={() => void (team.isError ? team.refetch() : result.refetch())}
          >
            Try again
          </button>
        </div>
      )}
      {team.isSuccess && !staffId && <p>No professionals are assigned to this scope.</p>}
      {result.data && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Hours title="Regular weekly hours" rows={result.data.weekly} />
          <Hours title="Company operating hours" rows={result.data.companyHours} />
          <section className={panel}>
            <h2 className="font-medium">Date exceptions and time off</h2>
            {!result.data.overrides.length && !result.data.timeOff.length && (
              <p className="text-sm text-muted-foreground">No exceptions in the next 60 days.</p>
            )}
            <ul className="divide-y divide-border">
              {result.data.overrides.map((row) => (
                <li className="py-2 text-sm" key={row.id}>
                  {row.day} · {row.closed ? "Closed" : `${time(row.start)}–${time(row.end)}`}
                </li>
              ))}
              {result.data.timeOff.map((row) => {
                const start = formatCompanyWhen(row.startsAt, timezone);
                const end = formatCompanyWhen(row.endsAt, timezone);
                return (
                  <li className="py-2 text-sm" key={row.id}>
                    Time off · {start.day} {start.time} – {end.day} {end.time}
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      )}
    </>
  );
}

function Hours({ title, rows }: { title: string; rows: AvailabilityData["weekly"] }) {
  return (
    <section className={panel}>
      <h2 className="font-medium">{title}</h2>
      {!rows.length ? (
        <p className="text-sm text-muted-foreground">No hours configured.</p>
      ) : (
        <dl className="divide-y divide-border">
          {rows.map((row) => (
            <div key={row.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
              <dt>{weekday[row.weekday]}</dt>
              <dd>
                {time(row.start)}–{time(row.end)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
