import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { getOwnerBookingReport } from "@/lib/reporting.functions";

export const Route = createFileRoute("/_authenticated/dashboard/reports")({
  component: ReportsPage,
  head: () => ({ meta: [{ title: "Reports | QUE" }] }),
});

type BookingReport = Awaited<ReturnType<typeof getOwnerBookingReport>>;

function csvCell(value: string | number): string {
  const text = String(value);
  const safe = typeof value === "string" && /^[ \t\r\n]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function exportReport(report: BookingReport) {
  const data = [
    ["Breakdown", "Name", "Bookings"],
    ...report.bookings.daily.map(({ date, total }) => ["Date", date, total]),
    ...Object.entries(report.bookings.byStatus).map(([status, total]) => ["Status", status, total]),
    ...report.services.map(({ name, total }) => ["Service", name, total]),
    ...report.professionals.map(({ name, total }) => ["Primary professional", name, total]),
    ...report.locationTotals.map(({ name, total }) => ["Location", name, total]),
  ];
  const body = data.map((row) => row.map(csvCell).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([body], { type: "text/csv;charset=utf-8" }));
  const download = document.createElement("a");
  download.href = url;
  download.download = `que-bookings-${report.bookings.startDate}-${report.bookings.endDate}.csv`;
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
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
    <section aria-labelledby="reports-title" className="min-w-0 space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <h1 id="reports-title" className="text-2xl font-light">
          Reports
        </h1>
        <button
          type="button"
          className="workspace-button workspace-button--primary"
          disabled={!report || query.isError || inFlight}
          onClick={() => report && exportReport(report)}
        >
          Export CSV
        </button>
      </header>
      <div className="flex flex-wrap gap-3">
        <label className="grid gap-1 text-sm">
          Date range
          <select
            className="min-h-10 rounded-md border border-border bg-card px-2"
            value={days}
            onChange={(event) => setDays(event.currentTarget.value === "7" ? 7 : 30)}
          >
            <option value={7}>Last 7 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </label>
        <label className="grid min-w-0 max-w-full gap-1 text-sm">
          Location
          <select
            className="min-h-10 w-full max-w-64 truncate rounded-md border border-border bg-card px-2"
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
      ) : !report || inFlight ? (
        <p role="status">Loading booking report…</p>
      ) : (
        <div className="grid min-w-0 items-start gap-4 lg:grid-cols-2">
          <Breakdown
            title="Booking volume over time"
            rows={report.bookings.daily.map(({ date, total }) => ({ id: date, name: date, total }))}
          />
          <Breakdown title="Status distribution and attendance" rows={statusRows} />
          <Breakdown title="Bookings by service" rows={report.services} />
          <Breakdown title="Bookings by primary professional" rows={report.professionals} />
          <Breakdown title="Location comparison" rows={report.locationTotals} />
        </div>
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
      className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-5"
    >
      <h2 className="font-medium">{title}</h2>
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
