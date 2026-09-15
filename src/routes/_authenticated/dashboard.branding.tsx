// @ts-nocheck
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { getMyCompany, updateMyCompany } from "@/lib/companies.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BrandStyle } from "@/components/brand-style";
import { getSeoSettings, saveSeoSettings } from "@/lib/seo.functions";

export const Route = createFileRoute("/_authenticated/dashboard/branding")({
  component: BrandingPage,
});

const TEMPLATES = [
  { key: "editorial", label: "Editorial", hint: "Serif headlines, calm whitespace" },
  { key: "minimal", label: "Minimal", hint: "Quiet sans, tight grid" },
  { key: "bold", label: "Bold", hint: "Large type, strong color" },
] as const;

function BrandingPage() {
  const qc = useQueryClient();
  const getMine = useServerFn(getMyCompany);
  const updateFn = useServerFn(updateMyCompany);
  const { data: company, isLoading } = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getMine(),
  });

  const [form, setForm] = useState({
    accent_color: "#af3003",
    secondary_color: "#1f2937",
    font_heading: "",
    font_body: "",
    custom_css: "",
    custom_domain: "",
    template_key: "editorial" as "editorial" | "minimal" | "bold",
  });

  useEffect(() => {
    if (!company) return;
    setForm((f) => ({
      ...f,
      accent_color: company.accent_color ?? "#af3003",
      secondary_color: (company as any).secondary_color ?? "#1f2937",
      font_heading: (company as any).font_heading ?? "",
      font_body: (company as any).font_body ?? "",
      custom_css: (company as any).custom_css ?? "",
      custom_domain: (company as any).custom_domain ?? "",
      template_key: ((company as any).template_key as any) ?? "editorial",
    }));
  }, [company]);

  const save = useMutation({
    mutationFn: async () =>
      updateFn({
        data: {
          name: company!.name,
          accent_color: form.accent_color,
          secondary_color: form.secondary_color,
          font_heading: form.font_heading || null,
          font_body: form.font_body || null,
          custom_css: form.custom_css || null,
          custom_domain: form.custom_domain || null,
          template_key: form.template_key,
        },
      }),
    onSuccess: () => {
      toast.success("Branding saved");
      qc.invalidateQueries({ queryKey: ["my-company"] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Could not save."),
  });

  if (isLoading) return <p className="text-muted-foreground">Loading…</p>;
  if (!company) {
    return (
      <div className="rounded-xl border border-border bg-card p-8">
        <h1 className="font-display text-2xl">Create a company first</h1>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="lg:col-span-2 space-y-6">
        <div className="rounded-xl border border-border bg-card p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            Branding
          </p>
          <h1 className="mt-2 font-display text-3xl">White-label your profile</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Colors, fonts, custom domain and CSS apply to your public page.
          </p>

          <div className="mt-6 grid gap-5">
            <div>
              <Label>Template</Label>
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                {TEMPLATES.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setForm({ ...form, template_key: t.key })}
                    className={`rounded-lg border p-4 text-left transition ${form.template_key === t.key ? "border-foreground" : "border-border hover:border-foreground/50"}`}
                  >
                    <p className="font-display text-lg">{t.label}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{t.hint}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="accent">Accent color</Label>
                <div className="mt-1 flex items-center gap-2">
                  <Input
                    id="accent"
                    type="color"
                    value={form.accent_color}
                    onChange={(e) => setForm({ ...form, accent_color: e.target.value })}
                    className="h-10 w-16 p-1"
                  />
                  <Input
                    value={form.accent_color}
                    onChange={(e) => setForm({ ...form, accent_color: e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="secondary">Secondary color</Label>
                <div className="mt-1 flex items-center gap-2">
                  <Input
                    id="secondary"
                    type="color"
                    value={form.secondary_color}
                    onChange={(e) => setForm({ ...form, secondary_color: e.target.value })}
                    className="h-10 w-16 p-1"
                  />
                  <Input
                    value={form.secondary_color}
                    onChange={(e) => setForm({ ...form, secondary_color: e.target.value })}
                  />
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="fh">Heading font</Label>
                <Input
                  id="fh"
                  placeholder='e.g. "Playfair Display"'
                  value={form.font_heading}
                  onChange={(e) => setForm({ ...form, font_heading: e.target.value })}
                />
              </div>
              <div>
                <Label htmlFor="fb">Body font</Label>
                <Input
                  id="fb"
                  placeholder='e.g. "Inter"'
                  value={form.font_body}
                  onChange={(e) => setForm({ ...form, font_body: e.target.value })}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="domain">Custom domain</Label>
              <Input
                id="domain"
                placeholder="book.acme.com"
                value={form.custom_domain}
                onChange={(e) =>
                  setForm({ ...form, custom_domain: e.target.value.trim().toLowerCase() })
                }
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Point a CNAME from this domain to your QUE host.
              </p>
            </div>

            <div>
              <Label htmlFor="css">Custom CSS</Label>
              <Textarea
                id="css"
                rows={8}
                className="font-mono text-xs"
                placeholder=".que-brand h1 { letter-spacing: -0.04em; }"
                value={form.custom_css}
                onChange={(e) => setForm({ ...form, custom_css: e.target.value })}
              />
            </div>

            <div>
              <Button onClick={() => save.mutate()} disabled={save.isPending}>
                {save.isPending ? "Saving…" : "Save branding"}
              </Button>
            </div>
          </div>
        </div>

        <SeoDefaultsCard companyId={company.id} />
      </section>

      <aside className="rounded-xl border border-border bg-card p-6">
        <h3 className="font-display text-xl">Live preview</h3>
        <div className="que-brand mt-4 rounded-lg border border-border bg-background p-6">
          <BrandStyle
            accent={form.accent_color}
            secondary={form.secondary_color}
            fontHeading={form.font_heading || null}
            fontBody={form.font_body || null}
            customCss={form.custom_css || null}
          />
          <p
            className="text-xs font-semibold uppercase tracking-[0.2em]"
            style={{ color: form.accent_color }}
          >
            {company.name}
          </p>
          <h2 className="mt-3 font-display text-3xl">Editorial headline</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Body type sample. The accent color is used for tags and CTA hover states.
          </p>
          <div
            className="mt-4 inline-flex rounded-lg px-4 py-2 text-sm font-medium text-white"
            style={{ background: form.accent_color }}
          >
            Book now
          </div>
        </div>
      </aside>
    </div>
  );
}

function SeoDefaultsCard({ companyId }: { companyId: string }) {
  const qc = useQueryClient();
  const getFn = useServerFn(getSeoSettings);
  const saveFn = useServerFn(saveSeoSettings);
  const { data, isLoading } = useQuery({
    queryKey: ["seo-settings", companyId],
    queryFn: () => getFn({ data: { company_id: companyId } }),
  });
  const [form, setForm] = useState({
    site_name: "",
    title_template: "%title% | %site%",
    default_og_image: "",
    twitter_handle: "",
    organization_json: "",
    enable_breadcrumbs: true,
    enable_faq_schema: true,
  });
  useEffect(() => {
    if (!data) return;
    setForm({
      site_name: data.site_name ?? "",
      title_template: data.title_template ?? "%title% | %site%",
      default_og_image: data.default_og_image ?? "",
      twitter_handle: data.twitter_handle ?? "",
      organization_json: data.organization_json
        ? JSON.stringify(data.organization_json, null, 2)
        : "",
      enable_breadcrumbs: data.enable_breadcrumbs ?? true,
      enable_faq_schema: data.enable_faq_schema ?? true,
    });
  }, [data]);
  const save = useMutation({
    mutationFn: async () => {
      let orgJson: any = null;
      if (form.organization_json.trim()) {
        try {
          orgJson = JSON.parse(form.organization_json);
        } catch {
          throw new Error("Organization JSON is invalid");
        }
      }
      return saveFn({
        data: {
          company_id: companyId,
          site_name: form.site_name || null,
          title_template: form.title_template || null,
          default_og_image: form.default_og_image || null,
          twitter_handle: form.twitter_handle || null,
          organization_json: orgJson,
          enable_breadcrumbs: form.enable_breadcrumbs,
          enable_faq_schema: form.enable_faq_schema,
        },
      });
    },
    onSuccess: () => {
      toast.success("SEO defaults saved");
      qc.invalidateQueries({ queryKey: ["seo-settings", companyId] });
    },
    onError: (e: any) => toast.error(e?.message ?? "Could not save"),
  });

  if (isLoading) return null;
  return (
    <div className="rounded-xl border border-border bg-card p-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
        SEO defaults
      </p>
      <h2 className="mt-2 font-display text-2xl">Search engine defaults</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Sitewide values used when a page doesn't set its own.
      </p>
      <div className="mt-6 grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Site name</Label>
            <Input
              value={form.site_name}
              onChange={(e) => setForm({ ...form, site_name: e.target.value })}
              placeholder="Acme Studio"
            />
          </div>
          <div>
            <Label>Title template</Label>
            <Input
              value={form.title_template}
              onChange={(e) => setForm({ ...form, title_template: e.target.value })}
              placeholder="%title% | %site%"
            />
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label>Default share image URL</Label>
            <Input
              value={form.default_og_image}
              onChange={(e) => setForm({ ...form, default_og_image: e.target.value })}
              placeholder="https://…"
            />
          </div>
          <div>
            <Label>Twitter handle</Label>
            <Input
              value={form.twitter_handle}
              onChange={(e) => setForm({ ...form, twitter_handle: e.target.value })}
              placeholder="@acme"
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.enable_breadcrumbs}
              onChange={(e) => setForm({ ...form, enable_breadcrumbs: e.target.checked })}
            />{" "}
            Breadcrumb schema
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.enable_faq_schema}
              onChange={(e) => setForm({ ...form, enable_faq_schema: e.target.checked })}
            />{" "}
            FAQ schema
          </label>
        </div>
        <div>
          <Label>Organization JSON-LD (optional)</Label>
          <Textarea
            rows={6}
            className="font-mono text-xs"
            value={form.organization_json}
            onChange={(e) => setForm({ ...form, organization_json: e.target.value })}
            placeholder='{ "@context":"https://schema.org", "@type":"Organization", "name":"Acme" }'
          />
        </div>
        <div>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save SEO defaults"}
          </Button>
        </div>
      </div>
    </div>
  );
}
