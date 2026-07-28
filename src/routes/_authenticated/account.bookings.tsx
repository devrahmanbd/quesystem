import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listMyCustomerBookings } from "@/lib/customer.functions";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { QueLogo } from "@/components/que-logo";

export const Route = createFileRoute("/_authenticated/account/bookings")({
  component: AccountBookings,
});

const statusStyle: Record<string, string> = {
  pending: "bg-amber-100 text-amber-900",
  confirmed: "bg-blue-100 text-blue-900",
  completed: "bg-emerald-100 text-emerald-900",
  cancelled: "bg-rose-100 text-rose-900",
  no_show: "bg-zinc-200 text-zinc-700",
};

function AccountBookings() {
  const fn = useServerFn(listMyCustomerBookings);
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["account-bookings"],
    queryFn: () => fn(),
  });

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card">
        <div className="container-editorial flex h-16 items-center justify-between">
          <Link to="/" className="flex items-center" aria-label="Que home">
            <QueLogo className="h-8 w-8 text-foreground" />
          </Link>
          <span className="text-sm text-muted-foreground">{email}</span>
        </div>
      </header>
      <main className="container-editorial py-12">
        <h1 className="font-display text-3xl">My bookings</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Appointments you've booked using <strong>{email ?? "your account email"}</strong>.
        </p>

        {isLoading ? (
          <p className="mt-8 text-sm text-muted-foreground">Loading…</p>
        ) : rows.length === 0 ? (
          <div className="mt-10 rounded-lg border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
            No bookings found for {email}. When you book an appointment, make sure to enter this
            email so it shows up here.
          </div>
        ) : (
          <ul className="mt-8 space-y-3">
            {(rows as any[]).map((r) => (
              <li key={r.id} className="rounded-lg border border-border bg-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-display text-lg">
                      {r.service?.name ?? "Appointment"}{" "}
                      <span className="text-sm font-normal text-muted-foreground">
                        at {r.company?.name}
                      </span>
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {new Date(r.scheduled_at).toLocaleString()} · {r.duration_minutes} min
                      {r.staff ? ` · with ${r.staff.display_name}` : ""}
                    </div>
                    {r.notes && <p className="mt-2 text-sm">{r.notes}</p>}
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-medium ${statusStyle[r.status] ?? "bg-muted text-muted-foreground"}`}
                  >
                    {r.status}
                  </span>
                </div>
                {r.company?.slug && (
                  <Link
                    to="/u/$slug"
                    params={{ slug: r.company.slug }}
                    className="mt-3 inline-flex text-xs text-primary hover:underline"
                  >
                    Visit {r.company.name} →
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
