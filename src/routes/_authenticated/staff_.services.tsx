import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { TeamShell } from "@/components/team-shell";
import { listMyAssignedServices } from "@/lib/staff-portal.functions";

export const Route = createFileRoute("/_authenticated/staff_/services")({
  component: StaffServicesPage,
  head: () => ({ meta: [{ title: "My Services | QUE" }] }),
});

function StaffServicesPage() {
  const list = useServerFn(listMyAssignedServices);
  const query = useQuery({
    queryKey: ["my-assigned-services"],
    queryFn: () => list(),
  });

  return (
    <TeamShell>
      <section aria-labelledby="assigned-services-title" className="min-w-0 space-y-4">
        <header className="flex flex-wrap items-baseline gap-x-3 border-b border-border pb-3">
          <h1 id="assigned-services-title" className="workspace-page-title">
            My Services
          </h1>
          {query.data && (
            <p className="text-sm text-muted-foreground">
              {query.data.services.length}{" "}
              {query.data.services.length === 1 ? "service" : "services"} for{" "}
              {query.data.professionalName}
            </p>
          )}
        </header>
        {query.isPending ? (
          <p role="status">Loading your services…</p>
        ) : query.isError ? (
          <div role="alert">
            <p>Your assigned services could not be loaded.</p>
            <button
              className="workspace-button workspace-button--secondary"
              type="button"
              onClick={() => void query.refetch()}
            >
              Try again
            </button>
          </div>
        ) : !query.data ? (
          <p>This page requires a linked staff profile.</p>
        ) : query.data.services.length === 0 ? (
          <p>No services are assigned to your staff profile yet.</p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {query.data.services.map((service) => {
              const buffer = service.buffer_before_min + service.buffer_after_min;
              const price = new Intl.NumberFormat(undefined, {
                style: "currency",
                currency: service.currency,
              }).format(service.price_cents / 100);

              return (
                <li
                  key={service.id}
                  className="min-w-0 space-y-3 rounded-lg border border-border bg-card p-5 [overflow-wrap:anywhere]"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-medium">{service.name}</h2>
                    <span className="text-xs text-muted-foreground">
                      {service.is_active ? "Active" : "Inactive"}
                    </span>
                  </div>
                  {service.description && (
                    <p className="text-sm text-muted-foreground">{service.description}</p>
                  )}
                  <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 border-t border-border pt-3 text-sm">
                    <dt className="text-muted-foreground">Duration</dt>
                    <dd className="text-end tabular-nums">
                      {service.duration_minutes} min{buffer > 0 && ` (+${buffer} min buffer)`}
                    </dd>
                    <dt className="text-muted-foreground">Price</dt>
                    <dd className="text-end tabular-nums">{price}</dd>
                    <dt className="text-muted-foreground">Listed location</dt>
                    <dd className="text-end">{service.locationName ?? "No location listed"}</dd>
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </TeamShell>
  );
}
