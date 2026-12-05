import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { createMyCompany, getMyCompany } from "@/lib/companies.functions";
import { listMyServices, upsertMyService } from "@/lib/services.functions";
import { listMyStaff, upsertMyStaff } from "@/lib/staff.functions";

export const Route = createFileRoute("/_authenticated/dashboard/onboarding")({
  component: OnboardingWizard,
});

const STEPS = ["Workspace", "First service", "First staff", "Booking setup"] as const;

function OnboardingWizard() {
  const navigate = useNavigate({ from: "/dashboard/onboarding" });
  const [skipService, setSkipService] = useState(false);
  const [skipStaff, setSkipStaff] = useState(false);
  const [company, setCompany] = useState({ name: "", slug: "" });
  const [service, setService] = useState({ name: "", duration_minutes: 30, price_cents: 5000 });
  const [staff, setStaff] = useState({ display_name: "", title: "" });

  const getCompany = useServerFn(getMyCompany);
  const getServices = useServerFn(listMyServices);
  const getStaff = useServerFn(listMyStaff);
  const workspace = useQuery({ queryKey: ["my-company"], queryFn: () => getCompany() });
  const services = useQuery({
    queryKey: ["my-services"],
    queryFn: () => getServices(),
    enabled: Boolean(workspace.data?.id),
  });
  const roster = useQuery({
    queryKey: ["my-staff"],
    queryFn: () => getStaff(),
    enabled: Boolean(workspace.data?.id),
  });
  const existing = workspace.data;
  const activeService = services.data?.some((row) => row.is_active) ?? false;
  const hasStaff = Boolean(roster.data?.length);
  const step = !existing ? 0 : !activeService && !skipService ? 1 : !hasStaff && !skipStaff ? 2 : 3;

  const createCompanyFn = useServerFn(createMyCompany);
  const createServiceFn = useServerFn(upsertMyService);
  const createStaffFn = useServerFn(upsertMyStaff);

  const makeSlug = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const slug = existing?.slug ?? (company.slug || makeSlug(company.name));

  const mCompany = useMutation({
    mutationFn: () => createCompanyFn({ data: { name: company.name, slug, tagline: null } }),
    onSuccess: async () => {
      const saved = await workspace.refetch();
      if (saved.isSuccess && saved.data?.slug === slug) toast.success("Workspace created");
      else toast.error("Could not verify the workspace. Reload to resume setup.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const mService = useMutation({
    mutationFn: () =>
      createServiceFn({
        data: {
          ...service,
          is_active: true,
          sort_order: 0,
          buffer_before_min: 0,
          buffer_after_min: 0,
          capacity: 1,
          is_recurring: false,
          cancellation_window_hours: 24,
          is_event: false,
          allow_group: false,
          max_party_size: 1,
        },
      }),
    onSuccess: async (result) => {
      const saved = await services.refetch();
      if (saved.isSuccess && saved.data?.some((row) => row.id === result.id && row.is_active)) {
        toast.success("Service added");
      } else toast.error("Could not verify the service. Reload to resume setup.");
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const mStaff = useMutation({
    mutationFn: () =>
      createStaffFn({
        data: {
          display_name: staff.display_name,
          title: staff.title || null,
          sort_order: 0,
        },
      }),
    onSuccess: async (result) => {
      const saved = await roster.refetch();
      if (saved.isSuccess && saved.data?.some((row) => row.id === result.id))
        toast.success("Staff added");
      else toast.error("Could not verify the team member. Reload to resume setup.");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const failed = workspace.isError
    ? workspace
    : services.isError
      ? services
      : roster.isError
        ? roster
        : null;
  if (failed) {
    return (
      <section className="space-y-3 p-6">
        <h1 className="font-display text-3xl">Setup unavailable</h1>
        <p role="alert">Your saved setup could not be loaded.</p>
        <Button type="button" onClick={() => void failed.refetch()}>
          Retry setup
        </Button>
      </section>
    );
  }
  if (workspace.isPending || (existing && (services.isPending || roster.isPending))) {
    return (
      <p className="p-6" role="status">
        Loading your saved setup…
      </p>
    );
  }

  const embedHost = typeof window !== "undefined" ? window.location.origin : "";
  const snippet = `<script src="${embedHost}/api/public/embed/${slug}.js" async></script>`;

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <header>
        <h1 className="font-display text-3xl">Let's get you live</h1>
        <p className="text-sm text-muted-foreground">
          Set up the services and staff your customers can book.
        </p>
      </header>

      <ol className="flex gap-2 text-xs">
        {STEPS.map((s, i) => (
          <li
            key={s}
            className={`flex-1 rounded border px-3 py-2 text-center ${i === step ? "border-primary bg-primary/5 font-medium" : i < step ? "border-emerald-500/40 text-emerald-300" : "text-muted-foreground"}`}
          >
            {i + 1}. {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="space-y-4 rounded-lg border bg-card p-6">
          <div>
            <Label htmlFor="setup-company">Company name</Label>
            <Input
              id="setup-company"
              value={company.name}
              onChange={(e) => setCompany({ name: e.target.value, slug: makeSlug(e.target.value) })}
            />
          </div>
          <div>
            <Label htmlFor="setup-slug">URL slug</Label>
            <Input
              id="setup-slug"
              value={slug}
              onChange={(e) => setCompany({ ...company, slug: e.target.value })}
            />
          </div>
          <Button
            disabled={
              !company.name.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || mCompany.isPending
            }
            onClick={() => mCompany.mutate()}
          >
            {mCompany.isPending ? "Creating…" : "Continue"}
          </Button>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4 rounded-lg border bg-card p-6">
          <div>
            <Label htmlFor="setup-service">Service name</Label>
            <Input
              id="setup-service"
              value={service.name}
              onChange={(e) => setService({ ...service, name: e.target.value })}
              placeholder="30-min consultation"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="setup-duration">Duration (min)</Label>
              <Input
                id="setup-duration"
                type="number"
                value={service.duration_minutes}
                onChange={(e) =>
                  setService({ ...service, duration_minutes: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <Label htmlFor="setup-price">Price (cents)</Label>
              <Input
                id="setup-price"
                type="number"
                value={service.price_cents}
                onChange={(e) => setService({ ...service, price_cents: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setSkipService(true)}>
              Skip
            </Button>
            <Button
              disabled={!service.name || mService.isPending}
              onClick={() => mService.mutate()}
            >
              Continue
            </Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 rounded-lg border bg-card p-6">
          <div>
            <Label htmlFor="setup-staff">Staff display name</Label>
            <Input
              id="setup-staff"
              value={staff.display_name}
              onChange={(e) => setStaff({ ...staff, display_name: e.target.value })}
            />
          </div>
          <div>
            <Label htmlFor="setup-title">Title (optional)</Label>
            <Input
              id="setup-title"
              value={staff.title}
              onChange={(e) => setStaff({ ...staff, title: e.target.value })}
            />
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setSkipStaff(true)}>
              Skip
            </Button>
            <Button
              disabled={!staff.display_name || mStaff.isPending}
              onClick={() => mStaff.mutate()}
            >
              Continue
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-6 rounded-lg border bg-card p-6">
          <div className="space-y-2">
            <h2 className="text-xl font-semibold tracking-tight">Review your booking setup</h2>
            <p className="text-sm text-muted-foreground">
              Add weekly staff hours and check that your booking page offers times before sharing
              the link.
            </p>
          </div>

          <div className="space-y-3 rounded-lg border bg-background/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Direct Booking Link (Share on WhatsApp, Bio, SMS)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={`${embedHost}/u/${slug}/book`}
                className="font-mono text-xs bg-muted/30"
              />
              <Button
                size="sm"
                onClick={() => {
                  navigator.clipboard.writeText(`${embedHost}/u/${slug}/book`);
                  toast.success("Booking link copied to clipboard!");
                }}
              >
                Copy Link
              </Button>
            </div>
          </div>

          <div className="space-y-3 rounded-lg border bg-background/50 p-4">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Embed on Existing Website (HTML Snippet)
            </span>
            <pre className="overflow-x-auto rounded bg-muted/40 p-3 font-mono text-xs text-foreground/90">
              {snippet}
            </pre>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(snippet);
                toast.success("Embed snippet copied to clipboard!");
              }}
            >
              Copy Embed Code
            </Button>
          </div>

          <nav className="flex flex-wrap gap-4 text-sm" aria-label="Booking setup">
            <Link className="workspace-panel__link" to="/dashboard/services">
              Manage services
            </Link>
            <Link className="workspace-panel__link" to="/dashboard/staff-overrides">
              Set staff availability
            </Link>
            <Link className="workspace-panel__link" to="/dashboard/locations">
              Manage locations
            </Link>
          </nav>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              variant="default"
              className="bg-primary text-primary-foreground font-medium"
              onClick={() =>
                navigate({
                  to: "/u/$slug/book",
                  params: { slug },
                  search: { embed: undefined, publication: undefined },
                })
              }
            >
              Check booking page
            </Button>
            <Button variant="outline" onClick={() => navigate({ to: "/dashboard" })}>
              Go to Dashboard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
