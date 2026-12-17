import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { BusinessAvailabilitySettings } from "@/components/availability-settings";
import { Input } from "@/components/ui/input";
import { getMyCompany, updateMyCompany } from "@/lib/companies.functions";
import { getConfirmReleaseConfig } from "@/lib/confirm-release-config";

export const Route = createFileRoute("/_authenticated/dashboard/settings")({
  validateSearch: (search: Record<string, unknown>) => ({
    companyId: typeof search.companyId === "string" ? search.companyId : undefined,
  }),
  component: SettingsEntry,
  head: () => ({ meta: [{ title: "Business settings | QUE" }] }),
});

const companyQueryKey = ["my-company"];
type Company = NonNullable<Awaited<ReturnType<typeof getMyCompany>>>;

function SettingsEntry() {
  const { companyId } = Route.useSearch();
  if (companyId !== undefined) {
    return (
      <section role="alert">
        <h1>403 · You don't have access to these workspace settings</h1>
        <Link to="/dashboard/settings" search={{ companyId: undefined }}>
          Open my workspace settings
        </Link>
      </section>
    );
  }
  return <BusinessSettingsPage />;
}

function BusinessSettingsPage() {
  const read = useServerFn(getMyCompany);
  const company = useQuery({ queryKey: companyQueryKey, queryFn: () => read() });

  return (
    <section className="min-w-0 space-y-4" aria-labelledby="business-settings-title">
      <h1 id="business-settings-title" className="border-b border-border pb-3 text-2xl font-light">
        Settings
      </h1>
      {company.isPending ? (
        <p role="status">Loading business settings…</p>
      ) : company.isError ? (
        <div role="alert">
          <p>Business settings could not be loaded.</p>
          <button
            type="button"
            onClick={() => void company.refetch()}
            className="workspace-button workspace-button--secondary"
          >
            Try again
          </button>
        </div>
      ) : company.data ? (
        <BusinessSettings company={company.data} key={company.data.id} />
      ) : (
        <p>Business settings are available to the workspace owner.</p>
      )}
    </section>
  );
}

function BusinessSettings({ company }: { company: Company }) {
  const save = useServerFn(updateMyCompany);
  const { confirmDeadlineHours } = getConfirmReleaseConfig(company);
  const queryClient = useQueryClient();
  const [name, setName] = useState(company.name);
  const [email, setEmail] = useState(company.email ?? "");
  const [timezone, setTimezone] = useState(company.timezone ?? "UTC");
  const dirty =
    company.name !== name.trim() ||
    (company.email ?? "") !== email.trim() ||
    (company.timezone ?? "UTC") !== timezone;
  const update = useMutation({
    mutationFn: () => save({ data: { name: name.trim(), email: email.trim() || null, timezone } }),
    onSuccess: async (updated) => {
      setName(updated.name);
      setEmail(updated.email ?? "");
      setTimezone(updated.timezone ?? "UTC");
      // Booking/availability surfaces key off the company timezone.
      await queryClient.invalidateQueries({ queryKey: ["my-company-timezone"] });
      queryClient.setQueryData(companyQueryKey, updated);
      await queryClient.invalidateQueries({ queryKey: companyQueryKey });
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (dirty && name.trim() && !update.isPending) update.mutate();
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-[12rem_minmax(0,1fr)]">
      <nav
        aria-label="Business settings sections"
        className="flex flex-wrap gap-3 text-sm lg:flex-col lg:gap-2"
      >
        <a className="underline-offset-4 hover:underline" href="#business-profile">
          Business profile
        </a>
        <a className="underline-offset-4 hover:underline" href="#booking-configuration-title">
          Booking configuration
        </a>
        <a className="underline-offset-4 hover:underline" href="#operating-hours">
          Operating hours
        </a>
      </nav>
      <div className="mx-auto grid w-full min-w-0 max-w-5xl gap-4">
        <form
          onSubmit={submit}
          className="grid min-w-0 gap-4 rounded-lg border border-border bg-card p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
            <h2 id="business-profile" className="scroll-mt-20 font-medium">
              Business profile
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                className="workspace-button workspace-button--secondary"
                type="button"
                disabled={!dirty || update.isPending}
                onClick={() => {
                  setName(company.name);
                  setEmail(company.email ?? "");
                  setTimezone(company.timezone ?? "UTC");
                  update.reset();
                }}
              >
                Discard
              </button>
              <button
                className="workspace-button workspace-button--primary"
                type="submit"
                disabled={!dirty || !name.trim() || update.isPending}
              >
                {update.isPending ? "Saving…" : "Save changes"}
              </button>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="grid gap-1 text-sm">
              Business name
              <Input
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                disabled={update.isPending}
                required
                maxLength={120}
              />
            </label>
            <label className="grid gap-1 text-sm">
              Business contact email
              <Input
                value={email}
                onChange={(event) => setEmail(event.currentTarget.value)}
                disabled={update.isPending}
                type="email"
              />
            </label>
          </div>
          <div className="grid gap-3 border-t border-border pt-3 text-sm sm:grid-cols-2">
            <label className="grid gap-1">
              Primary timezone
              <select
                value={timezone}
                disabled={update.isPending}
                onChange={(event) => setTimezone(event.currentTarget.value)}
                className="min-h-11 rounded-lg border border-input bg-background px-3 py-2"
              >
                {(typeof Intl.supportedValuesOf === "function"
                  ? Intl.supportedValuesOf("timeZone")
                  : [timezone]
                ).map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>
              <span className="text-muted-foreground">
                Booking times across the workspace use this timezone.
              </span>
            </label>
            <div>
              <p>Default currency</p>
              <p className="text-muted-foreground">
                {company.default_currency?.toUpperCase() ?? "No currency set"}
              </p>
            </div>
          </div>
          {update.isError && <p role="alert">Business settings could not be saved. Try again.</p>}
          {update.isSuccess && !dirty && <p role="status">Business settings saved.</p>}
        </form>

        <section
          className="space-y-3 rounded-lg border border-border bg-card p-5"
          aria-labelledby="booking-configuration-title"
        >
          <h2 id="booking-configuration-title" className="scroll-mt-20 font-medium">
            Booking configuration
          </h2>
          <p className="text-sm text-muted-foreground">
            Lead times, advance windows, cutoffs and buffers are set per service. Availability is
            checked for each assigned professional when a booking is created.
          </p>
          <Link to="/dashboard/services" className="workspace-button workspace-button--secondary">
            Manage services
          </Link>
        </section>

        <div
          id="operating-hours"
          className="scroll-mt-20 rounded-lg border border-border bg-card px-5"
        >
          <BusinessAvailabilitySettings />
        </div>
      </div>
    </div>
  );
}
