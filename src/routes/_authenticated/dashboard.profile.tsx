// @ts-nocheck
import { BusinessAvailabilitySettings } from "@/components/availability-settings";
import { PERSONA_AUTHORITY_QUERY_KEY } from "@/hooks/use-persona";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getMyCompany, updateMyCompany } from "@/lib/companies.functions";
import { usePermissions } from "@/hooks/use-permissions";
import { hasCapabilityRequirement, routePolicyForPath } from "@/lib/capability-registry";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/dashboard/profile")({
  component: Profile,
});

function Profile() {
  const access = usePermissions();
  const records = [
    { to: "/dashboard/billing", label: "Subscription" },
    { to: "/dashboard/coupons", label: "Coupons" },
    { to: "/dashboard/wallet", label: "Wallet and payout records" },
  ].filter((item) => {
    const policy = routePolicyForPath(item.to);
    return (
      !access.loading &&
      !access.error &&
      policy?.kind === "capability" &&
      (access.isSuperAdmin ||
        hasCapabilityRequirement(access.permissions, policy.requirement, policy.mode))
    );
  });
  const getMine = useServerFn(getMyCompany);
  const update = useServerFn(updateMyCompany);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: company, isLoading } = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getMine(),
  });

  const [form, setForm] = useState({
    name: "",
    tagline: "",
    description: "",
    accent_color: "#4f46e5",
    phone: "",
    email: "",
    address: "",
    logo_url: "",
    hero_image_url: "",
    is_published: false,
  });

  useEffect(() => {
    if (!company) return;
    setForm({
      name: company.name ?? "",
      tagline: company.tagline ?? "",
      description: company.description ?? "",
      accent_color: company.accent_color ?? "#4f46e5",
      phone: company.phone ?? "",
      email: company.email ?? "",
      address: company.address ?? "",
      logo_url: company.logo_url ?? "",
      hero_image_url: company.hero_image_url ?? "",
      is_published: !!company.is_published,
    });
  }, [company]);

  const save = useMutation({
    mutationFn: () =>
      update({
        data: {
          name: form.name,
          tagline: form.tagline || null,
          description: form.description || null,
          accent_color: form.accent_color || null,
          phone: form.phone || null,
          email: form.email || null,
          address: form.address || null,
          logo_url: form.logo_url || null,
          hero_image_url: form.hero_image_url || null,
          is_published: form.is_published,
        },
      }),
    onSuccess: () => {
      toast.success("Profile saved");
      qc.invalidateQueries({ queryKey: ["my-company"] });
      qc.invalidateQueries({ queryKey: [PERSONA_AUTHORITY_QUERY_KEY] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function uploadImage(field: "logo_url" | "hero_image_url", file: File) {
    if (!company) return;
    const ext = file.name.split(".").pop() || "jpg";
    const path = `companies/${company.id}/${field}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from("media")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (error) {
      toast.error(error.message);
      return;
    }
    setForm((f) => ({ ...f, [field]: path }));
    toast.success("Uploaded — remember to save");
  }

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!company) {
    navigate({ to: "/dashboard" });
    return null;
  }

  return (
    <>
      <form
        className="grid gap-6 lg:grid-cols-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <div className="lg:col-span-2 space-y-6 rounded-xl border border-border bg-card p-8">
          <h2 className="font-display text-2xl">Business profile</h2>

          <Field label="Business name">
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Tagline">
            <input
              maxLength={200}
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className={inputCls}
            />
          </Field>
          <Field label="Description">
            <textarea
              rows={4}
              maxLength={2000}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={inputCls}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone">
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={inputCls}
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
              />
            </Field>
          </div>
          <Field label="Address">
            <input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className={inputCls}
            />
          </Field>

          <Field label="Accent color">
            <div className="flex items-center gap-3">
              <input
                type="color"
                value={form.accent_color}
                onChange={(e) => setForm({ ...form, accent_color: e.target.value })}
                className="h-10 w-14 cursor-pointer rounded border border-input"
              />
              <input
                value={form.accent_color}
                onChange={(e) => setForm({ ...form, accent_color: e.target.value })}
                className={inputCls}
              />
            </div>
          </Field>
        </div>

        <aside className="space-y-6 rounded-xl border border-border bg-card p-8">
          <h3 className="font-display text-xl">Media</h3>
          <Uploader
            label="Logo"
            current={form.logo_url}
            onPick={(f) => uploadImage("logo_url", f)}
          />
          <Uploader
            label="Hero image"
            current={form.hero_image_url}
            onPick={(f) => uploadImage("hero_image_url", f)}
          />

          <div className="flex items-center justify-between rounded-md border border-border p-3">
            <span className="text-sm">Published</span>
            <input
              type="checkbox"
              checked={form.is_published}
              onChange={(e) => setForm({ ...form, is_published: e.target.checked })}
              className="h-5 w-5"
            />
          </div>

          <button
            type="submit"
            disabled={save.isPending}
            className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
          >
            {save.isPending ? "Saving…" : "Save changes"}
          </button>
        </aside>
      </form>
      {records.length > 0 && (
        <section className="my-8 space-y-3" aria-labelledby="workspace-records-heading">
          <h2 id="workspace-records-heading" className="font-display text-lg font-bold">
            Financial records
          </h2>
          <p className="text-sm text-muted-foreground">
            Review existing records. Payment collection and settlement reporting are unavailable.
          </p>
          <ul className="flex flex-wrap gap-4">
            {records.map((item) => (
              <li key={item.to}>
                <Link to={item.to} className="workspace-panel__link">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <BusinessAvailabilitySettings />

      {/* Workspace setup: the live destinations the restrained rail no longer
        lists. The rail stays the MVP six; these pages are reachable from the
        settings surface that owns them, so none of them is orphaned behind
        a direct URL. */}
      <section
        aria-labelledby="workspace-setup-heading"
        className="mt-6 rounded-xl border border-border bg-card p-8"
      >
        <h2 id="workspace-setup-heading" className="font-display text-2xl">
          Workspace setup
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          The rest of the workspace, outside the daily rail: services and team, locations, content,
          payments, integrations, and insights. Content sub-routes (posts, pages, forms, newsletter,
          booking embed) live behind the Content hub, which states each one&apos;s release posture;
          the gated ones are not linked directly from here.
        </p>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {[
            {
              to: "/dashboard/services",
              label: "Services",
              note: "What you sell, and how long it takes",
            },
            { to: "/dashboard/staff", label: "Team", note: "Staff, availability, and assignments" },
            { to: "/dashboard/locations", label: "Locations", note: "Where the business operates" },
            {
              to: "/dashboard/content",
              label: "Content",
              note: "Posts, pages, forms, and embeds in one place",
            },
            { to: "/dashboard/payments", label: "Payments", note: "Paused while Stripe is parked" },
            {
              to: "/dashboard/integrations",
              label: "Integrations",
              note: "Calendars, feeds, and credentials",
            },
            {
              to: "/dashboard/analytics",
              label: "Insights",
              note: "Traffic and checkout funnel, from real data",
            },
          ].map((entry) => (
            <li key={entry.to}>
              <Link
                to={entry.to as "/dashboard"}
                className="block rounded-lg border border-border p-4 hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--que-action)]"
              >
                <span className="block text-sm font-semibold">{entry.label}</span>
                <span className="mt-0.5 block text-sm text-muted-foreground">{entry.note}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

const inputCls =
  "mt-1 w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm focus:border-primary focus:outline-none";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs uppercase tracking-widest text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
function Uploader({
  label,
  current,
  onPick,
}: {
  label: string;
  current: string;
  onPick: (f: File) => void;
}) {
  return (
    <div className="rounded-md border border-dashed border-border p-4">
      <p className="text-xs uppercase tracking-widest text-muted-foreground">{label}</p>
      {current && (
        <p className="mt-1 break-all text-[10px] font-mono text-muted-foreground">{current}</p>
      )}
      <input
        type="file"
        accept="image/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
        }}
        className="mt-2 text-xs"
      />
    </div>
  );
}
