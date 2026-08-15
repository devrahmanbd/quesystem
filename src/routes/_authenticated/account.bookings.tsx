import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { listMyCustomerBookings } from "@/lib/customer.functions";
import { supabase } from "@/integrations/supabase/client";
import { useEffect, useState } from "react";
import { CustomerShell } from "@/components/customer-shell";
import { reportLovableError } from "@/lib/lovable-error-reporting";
import { AlertTriangle, RefreshCw } from "../../components/icons";

export const Route = createFileRoute("/_authenticated/account/bookings")({
  component: AccountBookings,
  pendingComponent: AccountBookingsPending,
  pendingMs: 180,
  errorComponent: ({ error, reset }) => <AccountBookingsError error={error} reset={reset} />,
  head: () => ({
    meta: [
      { title: "My appointments — Que" },
      {
        name: "description",
        content: "View personal booking history and upcoming appointments in Que.",
      },
      { name: "robots", content: "noindex, nofollow, noarchive" },
    ],
  }),
});

const statusStyle: Record<string, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  confirmed: "border-blue-200 bg-blue-50 text-blue-800",
  completed: "border-emerald-200 bg-emerald-50 text-emerald-800",
  cancelled: "border-rose-200 bg-rose-50 text-rose-800",
  no_show: "border-slate-200 bg-slate-100 text-slate-700",
};

function AccountBookingsPending() {
  return (
    <CustomerShell>
      <section
        className="max-w-3xl"
        aria-busy="true"
        aria-live="polite"
        aria-label="Loading appointments"
      >
        <div className="h-3 w-32 animate-pulse rounded bg-stone-200" />
        <div className="mt-4 h-10 w-64 animate-pulse rounded bg-stone-200" />
        <div className="mt-3 h-5 w-[min(30rem,90vw)] animate-pulse rounded bg-stone-100" />
        <AppointmentsSkeleton />
      </section>
    </CustomerShell>
  );
}

function AccountBookingsError({ error, reset }: { error: Error; reset: () => void }) {
  const router = useRouter();
  useEffect(() => {
    try {
      reportLovableError(error, { boundary: "account_bookings_route_error_component" });
    } catch {
      // Error reporting must not block the account recovery path.
    }
  }, [error]);

  async function retry() {
    await router.invalidate();
    reset();
  }

  return (
    <CustomerShell>
      <section
        className="mx-auto mt-8 max-w-xl rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm sm:p-8"
        role="alert"
        aria-labelledby="account-bookings-error-title"
      >
        <span
          className="mx-auto grid h-11 w-11 place-items-center rounded-xl bg-amber-50 text-amber-700"
          aria-hidden="true"
        >
          <AlertTriangle size={22} strokeWidth={1.8} />
        </span>
        <p className="mt-4 text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
          Appointments unavailable
        </p>
        <h1
          id="account-bookings-error-title"
          className="mt-2 text-2xl font-semibold tracking-tight text-slate-950"
        >
          We couldn’t load your appointments
        </h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">
          Your booking information is safe. Try again, or return to your workspace.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => void retry()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <RefreshCw size={16} strokeWidth={1.9} aria-hidden="true" /> Try again
          </button>
          <Link
            to="/dashboard"
            className="inline-flex min-h-11 items-center rounded-xl border border-stone-300 px-4 text-sm font-semibold text-slate-700 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            Back to workspace
          </Link>
        </div>
      </section>
    </CustomerShell>
  );
}

function AppointmentsSkeleton() {
  return (
    <div className="mt-10 space-y-3" role="status" aria-label="Loading appointment list">
      {[0, 1, 2].map((item) => (
        <div
          key={item}
          className="h-28 animate-pulse rounded-xl border border-stone-200 bg-white"
        />
      ))}
    </div>
  );
}

function AccountBookings() {
  const fn = useServerFn(listMyCustomerBookings);
  const [email, setEmail] = useState<string | null>(null);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);
  const {
    data: rows = [],
    error,
    isLoading,
  } = useQuery({
    queryKey: ["account-bookings"],
    queryFn: () => fn(),
    staleTime: 30_000,
    retry: 1,
  });
  if (error) throw error;

  return (
    <CustomerShell>
      <section className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
          Personal appointment wallet
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">My appointments</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Your bookings are linked to{" "}
          <strong className="font-medium text-slate-900">{email ?? "your account email"}</strong>.
        </p>

        {isLoading ? (
          <AppointmentsSkeleton />
        ) : rows.length === 0 ? (
          <div className="mt-10 rounded-xl border border-dashed border-stone-300 bg-white p-8 sm:p-12">
            <h2 className="text-lg font-semibold">No appointments yet</h2>
            <p className="mt-2 max-w-lg text-sm leading-6 text-slate-600">
              When you book with this email address, your appointment details and eligible reviews
              will appear here.
            </p>
            <Link
              to="/"
              className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-slate-950 px-4 text-sm font-medium text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              Find a business to book
            </Link>
          </div>
        ) : (
          <ul className="mt-10 space-y-3" aria-label="Appointments">
            {(rows as any[]).map((row) => (
              <li
                key={row.id}
                className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <p className="text-lg font-semibold tracking-tight">
                      {row.service?.name ?? "Appointment"}
                      <span className="ml-2 text-sm font-normal text-slate-500">
                        at {row.company?.name}
                      </span>
                    </p>
                    <p className="mt-2 text-sm text-slate-600">
                      {new Date(row.scheduled_at).toLocaleString()} · {row.duration_minutes} min
                      {row.staff ? ` · with ${row.staff.display_name}` : ""}
                    </p>
                    {row.notes && (
                      <p className="mt-3 text-sm leading-6 text-slate-700">{row.notes}</p>
                    )}
                  </div>
                  <span
                    className={`rounded-full border px-3 py-1 text-xs font-semibold capitalize ${statusStyle[row.status] ?? "border-stone-200 bg-stone-100 text-slate-600"}`}
                  >
                    {row.status}
                  </span>
                </div>
                {row.company?.slug && (
                  <Link
                    to="/u/$slug"
                    params={{ slug: row.company.slug }}
                    className="mt-5 inline-flex min-h-10 items-center text-sm font-medium text-blue-700 hover:text-blue-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    Visit {row.company.name}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </CustomerShell>
  );
}
