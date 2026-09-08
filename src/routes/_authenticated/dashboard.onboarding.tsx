import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { createMyCompany } from "@/lib/companies.functions";
import { upsertMyService } from "@/lib/services.functions";
import { upsertMyStaff } from "@/lib/staff.functions";

export const Route = createFileRoute("/_authenticated/dashboard/onboarding")({
  component: OnboardingWizard,
});

const STEPS = ["Workspace", "First service", "First staff", "Embed"] as const;

function OnboardingWizard() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [company, setCompany] = useState({ name: "", slug: "" });
  const [service, setService] = useState({ name: "", duration_minutes: 30, price_cents: 5000 });
  const [staff, setStaff] = useState({ display_name: "", title: "" });

  const createCompanyFn = useServerFn(createMyCompany);
  const createServiceFn = useServerFn(upsertMyService);
  const createStaffFn = useServerFn(upsertMyStaff);

  const makeSlug = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const slug = company.slug || makeSlug(company.name);

  const mCompany = useMutation({
    mutationFn: () => createCompanyFn({ data: { name: company.name, slug, tagline: null } }),
    onSuccess: () => {
      toast.success("Workspace created");
      setStep(1);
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
        } as any,
      }),
    onSuccess: () => {
      toast.success("Service added");
      setStep(2);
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
        } as any,
      }),
    onSuccess: () => {
      toast.success("Staff added");
      setStep(3);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const embedHost = typeof window !== "undefined" ? window.location.origin : "";
  const snippet = `<script src="${embedHost}/api/public/embed/${slug}.js" async></script>`;

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <header>
        <h1 className="font-display text-3xl">Let's get you live</h1>
        <p className="text-sm text-muted-foreground">Five minutes to a working booking page.</p>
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
            <Label>Company name</Label>
            <Input
              value={company.name}
              onChange={(e) => setCompany({ name: e.target.value, slug: makeSlug(e.target.value) })}
            />
          </div>
          <div>
            <Label>URL slug</Label>
            <Input
              value={slug}
              onChange={(e) => setCompany({ ...company, slug: e.target.value })}
            />
          </div>
          <Button disabled={!company.name || mCompany.isPending} onClick={() => mCompany.mutate()}>
            {mCompany.isPending ? "Creating…" : "Continue"}
          </Button>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4 rounded-lg border bg-card p-6">
          <div>
            <Label>Service name</Label>
            <Input
              value={service.name}
              onChange={(e) => setService({ ...service, name: e.target.value })}
              placeholder="30-min consultation"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Duration (min)</Label>
              <Input
                type="number"
                value={service.duration_minutes}
                onChange={(e) =>
                  setService({ ...service, duration_minutes: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <Label>Price (cents)</Label>
              <Input
                type="number"
                value={service.price_cents}
                onChange={(e) => setService({ ...service, price_cents: Number(e.target.value) })}
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setStep(2)}>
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
            <Label>Staff display name</Label>
            <Input
              value={staff.display_name}
              onChange={(e) => setStaff({ ...staff, display_name: e.target.value })}
            />
          </div>
          <div>
            <Label>Title (optional)</Label>
            <Input
              value={staff.title}
              onChange={(e) => setStaff({ ...staff, title: e.target.value })}
            />
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setStep(3)}>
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
            <h2 className="text-xl font-semibold tracking-tight">Your booking page is ready!</h2>
            <p className="text-sm text-muted-foreground">
              Share your direct booking link with clients immediately, or embed the widget into your existing website.
            </p>
          </div>

          <div className="space-y-3 rounded-lg border bg-background/50 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Direct Booking Link (Share on WhatsApp, Bio, SMS)
              </span>
              <span className="rounded bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-400">
                Live Now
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
            <pre className="overflow-x-auto rounded bg-muted/40 p-3 font-mono text-xs text-foreground/90">{snippet}</pre>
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

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button
              variant="default"
              className="bg-primary text-primary-foreground font-medium"
              onClick={() => navigate({ to: "/u/$slug/book" as any, params: { slug } as any })}
            >
              View Live Booking Page →
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate({ to: "/dashboard" as any })}
            >
              Go to Dashboard
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
