import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { downloadCsv } from "@/lib/download-csv";
import { getOwnerBookingReport } from "@/lib/reporting.functions";

export const Route = createFileRoute("/_authenticated/dashboard/reports")({
  component: ReportsPage,
  head: () => ({ meta: [{ title: "Reports | QUE" }] }),
});

type BookingReport = Awaited<ReturnType<typeof getOwnerBookingReport>>;

function exportReport(report: BookingReport) {
  const data = [
    ["Breakdown", "Name", "Bookings"],
    ...report.bookings.daily.map(({ date, total }) => ["Date", date, total]),
    ...Object.entries(report.bookings.byStatus).map(([status, total]) => ["Status", status, total]),
    ...report.services.map(({ name, total }) => ["Service", name, total]),
    ...report.professionals.map(({ name, total }) => ["Primary professional", name, total]),
    ...report.locationTotals.map(({ name, total }) => ["Location", name, total]),
  ];
  downloadCsv(`que-bookings-${report.bookings.startDate}-${report.bookings.endDate}.csv`, data);
}

function ReportsPage() {
  const read = useServerFn(getOwnerBookingReport);
  const [days, setDays] = useState<7 | 30>(30);
  const [locationId, setLocationId] = useState("");
  const query = useQuery({
    queryKey: ["owner-booking-report", days, locationId],
    queryFn: () => read({ data: { days, locationId: locationId || undefined } }),
    placeholderData: (previous) => previous,
  });
  const report = query.data;
  const inFlight = query.isFetching || query.isPlaceholderData;
  const statusRows = report
    ? Object.entries(report.bookings.byStatus).map(([id, total]) => ({
        id,
        name: id.replaceAll("_", " "),
        total,
      }))
    : [];

  return (
    <section aria-labelledby="reports-title" className="min-w-0 bg-[#f8f9fb]">
      <header className="space-y-3 border-b border-[#e5e7eb] bg-white px-7 pb-3.5 pt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1
              id="reports-title"
              className="text-[28px]/9 font-light tracking-tight text-[#202b3a]"
            >
              Reports
            </h1>
            <span className="text-xs text-[#667085]">
              Operational booking performance · Last {days} days
            </span>
          </div>
          <button
            type="button"
            className="rounded-lg border border-[#e5e7eb] bg-white px-3 py-1.5 text-xs text-[#202b3a] disabled:opacity-50"
            disabled={!report || query.isError || inFlight}
            onClick={() => report && exportReport(report)}
          >
            Export CSV
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="text-[#667085]">Filters</span>
          <label className="flex items-center gap-1">
            Date range
            <select
              className="bg-transparent py-1 text-xs"
              value={days}
              onChange={(event) => setDays(event.currentTarget.value === "7" ? 7 : 30)}
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
            </select>
          </label>
          <label className="flex min-w-0 max-w-full items-center gap-1">
            Location
            <select
              className="max-w-48 truncate bg-transparent py-1 text-xs"
              value={locationId}
              onChange={(event) => setLocationId(event.currentTarget.value)}
            >
              <option value="">All locations</option>
              {report?.locations.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <div className="p-6" aria-busy={inFlight || undefined}>
        {query.isError ? (
          <div role="alert">
            <p>{query.error.message}</p>
            <button
              type="button"
              onClick={() => void query.refetch()}
              className="workspace-button workspace-button--secondary"
            >
              Try again
            </button>
          </div>
        ) : !report ? (
          <p role="status">Loading booking report…</p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-7">
                <VolumeChart daily={report.bookings.daily} total={report.bookings.total} />
              </div>
              <div className="min-w-0 lg:col-span-5">
                <Breakdown title="Status distribution & attendance" rows={statusRows} />
              </div>
            </div>
            <div className="grid gap-4 lg:grid-cols-3">
              <Breakdown title="Bookings by service" rows={report.services} />
              <Breakdown title="Bookings by professional" rows={report.professionals} />
              <Breakdown title="Location comparison" rows={report.locationTotals} />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function VolumeChart({
  daily,
  total,
}: {
  daily: BookingReport["bookings"]["daily"];
  total: number;
}) {
  const step = Math.max(1, Math.ceil(Math.max(0, ...daily.map((row) => row.total)) / 2));
  const x = (index: number) => 42 + (456 * index) / Math.max(1, daily.length - 1);
  const y = (value: number) => 108 - (92 * value) / (2 * step);
  const last = daily.at(-1);
  const dateFormat = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
  return (
    <section className="h-full min-w-0 space-y-3 rounded-[10px] border border-[#e5e7eb] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-normal text-[#202b3a]">Booking volume over time</h2>
        <span className="rounded-full bg-[#f1f3f5] px-2.5 text-xs text-[#667085]">
          {total} total bookings
        </span>
      </div>
      {last && (
        <svg viewBox="0 0 520 140" className="w-full" role="img" aria-label="Daily booking volume">
          {[0, step, 2 * step].map((value) => (
            <g key={value}>
              <line x1="28" x2="508" y1={y(value)} y2={y(value)} stroke="#e5e7eb" />
              <text x="22" y={y(value) + 4} textAnchor="end" fill="#667085" fontSize="10">
                {value}
              </text>
            </g>
          ))}
          <polyline
            points={daily.map((row, index) => `${x(index)},${y(row.total)}`).join(" ")}
            fill="none"
            stroke="#0e6367"
            strokeWidth="1.75"
          />
          <circle cx={x(daily.length - 1)} cy={y(last.total)} r="3" fill="#0e6367" />
          {[...new Set([0, Math.floor(daily.length / 2), daily.length - 1])].map((index) => (
            <text key={index} x={x(index)} y="128" textAnchor="middle" fill="#667085" fontSize="10">
              {dateFormat.format(new Date(`${daily[index].date}T00:00:00Z`))}
            </text>
          ))}
        </svg>
      )}
    </section>
  );
}

function Breakdown({
  title,
  rows,
}: {
  title: string;
  rows: readonly { id: string | null; name: string; total: number }[];
}) {
  const maximum = Math.max(1, ...rows.map(({ total }) => total));

  return (
    <section
      aria-label={title}
      className="h-full min-w-0 space-y-3 rounded-[10px] border border-[#e5e7eb] bg-white p-5"
    >
      <h2 className="text-sm font-normal text-[#202b3a]">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No bookings in this range.</p>
      ) : (
        <ul className="max-h-72 space-y-2 overflow-auto">
          {rows.map(({ id, name, total }) => (
            <li
              key={id ?? "unassigned"}
              className="grid grid-cols-[minmax(0,1fr)_minmax(3rem,1fr)_auto] items-center gap-3 text-sm"
            >
              <span className="[overflow-wrap:anywhere]">{name}</span>
              <meter className="w-full" min={0} max={maximum} value={total} aria-label={name} />
              <span className="tabular-nums">{total}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
