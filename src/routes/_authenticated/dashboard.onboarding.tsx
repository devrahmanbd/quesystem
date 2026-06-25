import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dashboard/onboarding")({
  component: OnboardingWizard,
});

const STEPS = ["Company", "First service", "First staff", "Embed"] as const;

function OnboardingWizard() {
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [company, setCompany] = useState({ name: "", slug: "", description: "" });
  const [service, setService] = useState({ name: "", duration_min: 30, price_cents: 5000 });
  const [staff, setStaff] = useState({ name: "", email: "" });
  const [companyId, setCompanyId] = useState<string | null>(null);

  const createCompany = useServerFn(
    // lazy dynamic import dance not needed; import directly
    (await import("@/lib/companies.functions")).createMyCompany ?? (() => ({} as any)),
  );

  const createCompanyFn = useMutation({
    mutationFn: async () => {
      const { createMyCompany } = await import("@/lib/companies.functions");
      const fn = createMyCompany as any;
      const res = await fn({ data: company });
      setCompanyId(res.id ?? res.company?.id);
      return res;
    },
    onSuccess: () => { toast.success("Workspace created"); setStep(1); },
    onError: (e: Error) => toast.error(e.message),
  });

  const createServiceFn = useMutation({
    mutationFn: async () => {
      const { createService } = await import("@/lib/services.functions");
      return (createService as any)({ data: { ...service, company_id: companyId } });
    },
    onSuccess: () => { toast.success("Service added"); setStep(2); },
    onError: (e: Error) => toast.error(e.message),
  });

  const inviteStaffFn = useMutation({
    mutationFn: async () => {
      const { inviteStaffMember } = await import("@/lib/staff.functions");
      return (inviteStaffMember as any)({ data: { ...staff, company_id: companyId } });
    },
    onSuccess: () => { toast.success("Invite sent"); setStep(3); },
    onError: (e: Error) => toast.error(e.message),
  });

  const slug = company.slug || company.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const embedHost = typeof window !== "undefined" ? window.location.origin : "";
  const embedSnippet = `<script src="${embedHost}/api/public/embed/${slug}.js" async></script>`;

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-6">
      <header>
        <h1 className="font-display text-3xl">Welcome — let's get you live</h1>
        <p className="text-sm text-muted-foreground">5 minutes to a working booking page.</p>
      </header>

      <ol className="flex gap-2 text-xs">
        {STEPS.map((s, i) => (
          <li key={s} className={`flex-1 rounded border px-3 py-2 text-center ${i === step ? "border-primary bg-primary/5 font-medium" : i < step ? "border-emerald-500/40 text-emerald-700" : "text-muted-foreground"}`}>
            {i + 1}. {s}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <div className="space-y-4 rounded-lg border bg-card p-6">
          <div><Label>Company name</Label><Input value={company.name} onChange={(e) => setCompany({ ...company, name: e.target.value, slug })} /></div>
          <div><Label>URL slug</Label><Input value={slug} onChange={(e) => setCompany({ ...company, slug: e.target.value })} /></div>
          <div><Label>Short description</Label><Textarea rows={3} value={company.description} onChange={(e) => setCompany({ ...company, description: e.target.value })} /></div>
          <Button disabled={!company.name || createCompanyFn.isPending} onClick={() => createCompanyFn.mutate()}>
            {createCompanyFn.isPending ? "Creating…" : "Continue"}
          </Button>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4 rounded-lg border bg-card p-6">
          <div><Label>Service name</Label><Input value={service.name} onChange={(e) => setService({ ...service, name: e.target.value })} placeholder="e.g. 30-min consultation" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label>Duration (min)</Label><Input type="number" value={service.duration_min} onChange={(e) => setService({ ...service, duration_min: Number(e.target.value) })} /></div>
            <div><Label>Price (cents)</Label><Input type="number" value={service.price_cents} onChange={(e) => setService({ ...service, price_cents: Number(e.target.value) })} /></div>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setStep(2)}>Skip</Button>
            <Button disabled={!service.name || createServiceFn.isPending} onClick={() => createServiceFn.mutate()}>Continue</Button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4 rounded-lg border bg-card p-6">
          <div><Label>Staff member name</Label><Input value={staff.name} onChange={(e) => setStaff({ ...staff, name: e.target.value })} /></div>
          <div><Label>Email</Label><Input type="email" value={staff.email} onChange={(e) => setStaff({ ...staff, email: e.target.value })} /></div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setStep(3)}>Skip</Button>
            <Button disabled={!staff.email || inviteStaffFn.isPending} onClick={() => inviteStaffFn.mutate()}>Send invite</Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4 rounded-lg border bg-card p-6">
          <p className="text-sm">Paste this on your existing website to accept bookings:</p>
          <pre className="overflow-x-auto rounded bg-muted p-3 text-xs">{embedSnippet}</pre>
          <Button onClick={() => { navigator.clipboard.writeText(embedSnippet); toast.success("Copied"); }}>Copy snippet</Button>
          <div className="flex gap-2 pt-4">
            <Button variant="outline" onClick={() => navigate({ to: "/u/$slug/book", params: { slug } })}>Preview booking page</Button>
            <Button onClick={() => navigate({ to: "/dashboard" })}>Go to dashboard</Button>
          </div>
        </div>
      )}
    </div>
  );
}
