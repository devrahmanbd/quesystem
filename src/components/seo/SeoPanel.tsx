import React, { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getSeoMeta, saveSeoMeta } from "@/lib/seo.functions";
import { analyzeSeo, type SeoReport } from "@/lib/seo/analyzer";
import { analyzeReadability, type ReadabilityReport } from "@/lib/seo/readability";
import { interpolateSeoTemplate, DEFAULT_SEO_TEMPLATES } from "@/lib/seo/templates";
import { SerpSocialPreview } from "@/components/seo/serp-social-preview";
import { SeoChecklist } from "@/components/seo/seo-checklist";
import { ReadabilityGauge } from "@/components/seo/readability-gauge";
import { SEO_SCHEMA_TYPES } from "@/lib/seo-suite-contract";
import { toast } from "sonner";

export type EntityType =
  | "landing"
  | "marketing_page"
  | "cms_post"
  | "tenant_home"
  | "tenant_page"
  | "service"
  | "event"
  | "location"
  | "blog_post"
  | "post"
  | "page";

// DB enum: the "post"/"page" aliases map to cms_post/tenant_page.
type DbEntityType = Exclude<EntityType, "post" | "page">;

interface Props {
  entityType: EntityType;
  entityId: string;
  companyId?: string | null;
  // Live editor signals
  liveTitle?: string;
  liveDescription?: string;
  liveSlug?: string;
  liveContent?: string;
  liveAuthor?: string;
  defaultSchemaType?: string;
  siteName?: string;
}

export function SeoPanel({
  entityType,
  entityId,
  companyId,
  liveTitle,
  liveDescription,
  liveSlug,
  liveContent,
  liveAuthor,
  defaultSchemaType,
  siteName = "QUE Platform",
}: Props) {
  const fetchMeta = useServerFn(getSeoMeta);
  const persist = useServerFn(saveSeoMeta);

  // Tab Strip per §U6: SEO | Readability | Social | Schema | Advanced
  const [tab, setTab] = useState<"seo" | "readability" | "social" | "schema" | "advanced">("seo");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Focus Keyword Chips
  const [keywords, setKeywords] = useState<string[]>([]);
  const [newKeywordInput, setNewKeywordInput] = useState("");

  const [state, setState] = useState({
    focus_keyword: "",
    title: "",
    description: "",
    og_title: "",
    og_description: "",
    og_image: "",
    twitter_card: "summary_large_image",
    canonical: "",
    schema_type: defaultSchemaType ?? "",
    schema_json: "",
    breadcrumb_label: "",
    redirect_to: "",
    redirect_code: 301,
    robots_index: true,
    robots_follow: true,
  });

  useEffect(() => {
    let alive = true;
    setLoading(true);

    // Map entityType to db allowed enum if needed
    const dbEntityType: DbEntityType =
      entityType === "post" ? "cms_post" : entityType === "page" ? "tenant_page" : entityType;

    fetchMeta({ data: { entity_type: dbEntityType, entity_id: entityId } })
      .then((row) => {
        if (!alive || !row) {
          setLoading(false);
          return;
        }
        const kwList = row.focus_keyword
          ? row.focus_keyword
              .split(",")
              .map((k: string) => k.trim())
              .filter(Boolean)
          : [];

        setKeywords(kwList);
        setState((s) => ({
          ...s,
          focus_keyword: row.focus_keyword ?? "",
          title: row.title ?? "",
          description: row.description ?? "",
          og_title: row.og_title ?? "",
          og_description: row.og_description ?? "",
          og_image: row.og_image ?? "",
          twitter_card: row.twitter_card ?? "summary_large_image",
          canonical: row.canonical ?? "",
          schema_type: row.schema_type ?? defaultSchemaType ?? "",
          schema_json: row.schema_json ? JSON.stringify(row.schema_json, null, 2) : "",
          breadcrumb_label: row.breadcrumb_label ?? "",
          redirect_to: row.redirect_to ?? "",
          redirect_code: row.redirect_code ?? 301,
          robots_index: row.robots_index ?? true,
          robots_follow: row.robots_follow ?? true,
        }));
        setLoading(false);
      })
      .catch(() => setLoading(false));

    return () => {
      alive = false;
    };
  }, [entityType, entityId, defaultSchemaType, fetchMeta]);

  // Update primary focus keyword when chip list changes
  const handleAddKeyword = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = newKeywordInput.trim().toLowerCase();
    if (!trimmed || keywords.includes(trimmed)) return;
    const updated = [...keywords, trimmed];
    setKeywords(updated);
    setState((s) => ({ ...s, focus_keyword: updated.join(", ") }));
    setNewKeywordInput("");
  };

  const handleRemoveKeyword = (kwToRemove: string) => {
    const updated = keywords.filter((k) => k !== kwToRemove);
    setKeywords(updated);
    setState((s) => ({ ...s, focus_keyword: updated.join(", ") }));
  };

  // Primary keyword for SEO checks
  const primaryKeyword = keywords[0] || state.focus_keyword || "";

  // Template interpolation for rendered preview fallbacks
  const effectiveTitle = useMemo(() => {
    if (state.title) return state.title;
    if (liveTitle) {
      return interpolateSeoTemplate("%post_title% %sep% %site_title%", {
        pageTitle: liveTitle,
        siteTitle: siteName,
        focusKeyword: primaryKeyword,
      });
    }
    return "";
  }, [state.title, liveTitle, siteName, primaryKeyword]);

  const effectiveDescription = state.description || liveDescription || "";

  // Dynamic live reports
  const seoReport: SeoReport = useMemo(
    () =>
      analyzeSeo({
        title: effectiveTitle,
        description: effectiveDescription,
        focusKeyword: primaryKeyword,
        slug: liveSlug,
        content: liveContent,
        ogImage: state.og_image,
        canonical: state.canonical,
        schemaType: state.schema_type,
        authorName: liveAuthor,
        robotsIndex: state.robots_index,
      }),
    [
      effectiveTitle,
      effectiveDescription,
      primaryKeyword,
      liveSlug,
      liveContent,
      state.og_image,
      state.canonical,
      state.schema_type,
      liveAuthor,
      state.robots_index,
    ],
  );

  const readabilityReport: ReadabilityReport = useMemo(
    () => analyzeReadability(liveContent || ""),
    [liveContent],
  );

  const onSave = async () => {
    setSaving(true);
    try {
      let parsedJson: unknown = null;
      if (state.schema_json.trim()) {
        try {
          parsedJson = JSON.parse(state.schema_json);
        } catch {
          toast.error("Schema JSON is invalid");
          setSaving(false);
          return;
        }
      }

      const dbEntityType: DbEntityType =
        entityType === "post" ? "cms_post" : entityType === "page" ? "tenant_page" : entityType;

      await persist({
        data: {
          entity_type: dbEntityType,
          entity_id: entityId,
          company_id: companyId ?? null,
          focus_keyword: keywords.join(", ") || null,
          title: state.title || null,
          description: state.description || null,
          canonical: state.canonical || null,
          og_title: state.og_title || null,
          og_description: state.og_description || null,
          og_image: state.og_image || null,
          twitter_card: state.twitter_card,
          robots_index: state.robots_index,
          robots_follow: state.robots_follow,
          schema_type: state.schema_type || null,
          schema_json: parsedJson,
          breadcrumb_label: state.breadcrumb_label || null,
          redirect_to: state.redirect_to || null,
          redirect_code: state.redirect_to ? state.redirect_code : null,
          content: liveContent ?? null,
          slug: liveSlug ?? null,
          author_name: liveAuthor ?? null,
        },
      });
      toast.success("SEO saved successfully");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save SEO settings");
    } finally {
      setSaving(false);
    }
  };

  const scoreColor =
    seoReport.score >= 80
      ? "text-emerald-500 stroke-emerald-500"
      : seoReport.score >= 50
        ? "text-amber-500 stroke-amber-500"
        : "text-rose-500 stroke-rose-500";

  const tabs: Array<[typeof tab, string]> = [
    ["seo", "SEO"],
    ["readability", `Readability (${readabilityReport.score})`],
    ["social", "Social"],
    ["schema", "Schema"],
    ["advanced", "Advanced"],
  ];

  if (loading) {
    return (
      <div className="rounded-xl border border-border p-4 text-xs text-muted-foreground">
        Loading SEO meta…
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-card text-card-foreground shadow-sm">
      {/* Top Header: §U6 Score Circle (0–100) + Action */}
      <div className="flex items-center justify-between gap-3 border-b border-border/80 px-4 py-3">
        <div className="flex items-center gap-3">
          {/* Circular Score Badge */}
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
            <svg className="h-full w-full -rotate-90 transform" viewBox="0 0 36 36">
              <path
                className="stroke-muted"
                strokeWidth="4"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <path
                className={`${scoreColor} transition-all duration-500`}
                strokeDasharray={`${seoReport.score}, 100`}
                strokeLinecap="round"
                strokeWidth="4"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
            </svg>
            <span className="absolute font-display text-[11px] font-bold">{seoReport.score}</span>
          </div>

          <div>
            <div className="font-display text-xs font-bold leading-tight">Rank Math SEO Suite</div>
            <div className="text-[11px] text-muted-foreground">
              {seoReport.score >= 80
                ? "Great SEO Score"
                : seoReport.score >= 50
                  ? "Needs Improvement"
                  : "Critical Fixes Needed"}
            </div>
          </div>
        </div>

        <button
          onClick={onSave}
          disabled={saving}
          className="inline-flex items-center rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save Meta"}
        </button>
      </div>

      {/* Tab Strip: SEO | Readability | Social | Schema | Advanced */}
      <div className="flex overflow-x-auto border-b border-border/60 px-2 pt-2 text-xs scrollbar-none">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`whitespace-nowrap rounded-t-lg px-3 py-2 transition-colors ${
              tab === k
                ? "border-b-2 border-primary bg-muted/40 font-semibold text-foreground"
                : "text-muted-foreground hover:bg-muted/20 hover:text-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="p-4 space-y-4 text-xs">
        {/* TAB: SEO */}
        {tab === "seo" && (
          <div className="space-y-4">
            {/* Focus Keyword Chips Box */}
            <div className="space-y-2">
              <span className="font-medium text-muted-foreground">Focus Keywords</span>
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-background p-2">
                {keywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
                  >
                    {kw}
                    <button
                      type="button"
                      onClick={() => handleRemoveKeyword(kw)}
                      className="ml-0.5 text-primary/70 hover:text-primary"
                    >
                      ×
                    </button>
                  </span>
                ))}
                <form onSubmit={handleAddKeyword} className="flex-1 min-w-[120px]">
                  <input
                    type="text"
                    value={newKeywordInput}
                    onChange={(e) => setNewKeywordInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        handleAddKeyword();
                      }
                    }}
                    placeholder={
                      keywords.length === 0 ? "Add focus keyword and press Enter…" : "Add another…"
                    }
                    className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
                  />
                </form>
              </div>
            </div>

            {/* Title & Description Fields */}
            <div className="space-y-3">
              <Field label="SEO Title (Overrides default template)">
                <input
                  className={inp}
                  value={state.title}
                  onChange={(e) => setState({ ...state, title: e.target.value })}
                  placeholder={effectiveTitle}
                />
              </Field>

              <Field label="Meta Description">
                <textarea
                  className={inp + " min-h-[70px]"}
                  value={state.description}
                  onChange={(e) => setState({ ...state, description: e.target.value })}
                  placeholder={
                    effectiveDescription || "Enter meta description for search snippets…"
                  }
                />
              </Field>
            </div>

            {/* §U6 SERP Preview with Mobile/Desktop toggle and pixel bars */}
            <SerpSocialPreview
              title={state.title || effectiveTitle}
              description={state.description || effectiveDescription}
              slug={liveSlug ?? ""}
              siteName={siteName}
              ogImage={state.og_image}
              twitterCard={state.twitter_card as "summary" | "summary_large_image"}
            />

            {/* §U6 Grouped Checklist */}
            <div className="pt-2">
              <h4 className="mb-2 font-display text-xs font-bold uppercase tracking-wider text-muted-foreground">
                SEO Analysis Checklist
              </h4>
              <SeoChecklist seoReport={seoReport} readabilityReport={readabilityReport} />
            </div>
          </div>
        )}

        {/* TAB: Readability */}
        {tab === "readability" && (
          <div className="space-y-4">
            <ReadabilityGauge report={readabilityReport} />
          </div>
        )}

        {/* TAB: Social */}
        {tab === "social" && (
          <div className="space-y-3">
            <Field label="Open Graph Title (Facebook / LinkedIn)">
              <input
                className={inp}
                value={state.og_title}
                onChange={(e) => setState({ ...state, og_title: e.target.value })}
                placeholder={state.title || effectiveTitle}
              />
            </Field>

            <Field label="Open Graph Description">
              <textarea
                className={inp + " min-h-[70px]"}
                value={state.og_description}
                onChange={(e) => setState({ ...state, og_description: e.target.value })}
                placeholder={state.description || effectiveDescription}
              />
            </Field>

            <Field label="Social Share Image URL">
              <input
                className={inp}
                value={state.og_image}
                onChange={(e) => setState({ ...state, og_image: e.target.value })}
                placeholder="https://domain.com/social-share.jpg"
              />
            </Field>

            <Field label="Twitter / X Card Style">
              <select
                className={inp}
                value={state.twitter_card}
                onChange={(e) => setState({ ...state, twitter_card: e.target.value })}
              >
                <option value="summary_large_image">summary_large_image (Large Hero Card)</option>
                <option value="summary">summary (Compact Square Thumbnail)</option>
              </select>
            </Field>

            {/* Live Social Previews */}
            <SerpSocialPreview
              title={state.og_title || state.title || effectiveTitle}
              description={state.og_description || state.description || effectiveDescription}
              slug={liveSlug ?? ""}
              siteName={siteName}
              ogImage={state.og_image}
              twitterCard={state.twitter_card as "summary" | "summary_large_image"}
              readOnly={true}
            />
          </div>
        )}

        {/* TAB: Schema */}
        {tab === "schema" && (
          <div className="space-y-3">
            <Field label="Structured Data Schema Type (schema.org)">
              <select
                className={inp}
                value={state.schema_type}
                onChange={(e) => setState({ ...state, schema_type: e.target.value })}
              >
                <option value="">— Select Schema Type —</option>
                {SEO_SCHEMA_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Custom JSON-LD Override (Optional)">
              <textarea
                className={inp + " min-h-[140px] font-mono text-[11px]"}
                value={state.schema_json}
                onChange={(e) => setState({ ...state, schema_json: e.target.value })}
                placeholder='{ "@context": "https://schema.org", "@type": "Article" }'
              />
            </Field>
            <p className="text-[11px] text-muted-foreground">
              When empty, QUE automatically renders structured JSON-LD based on the selected schema
              type during SSR.
            </p>
          </div>
        )}

        {/* TAB: Advanced */}
        {tab === "advanced" && (
          <div className="space-y-3">
            <Field label="Canonical URL Override">
              <input
                className={inp}
                value={state.canonical}
                onChange={(e) => setState({ ...state, canonical: e.target.value })}
                placeholder="https://example.com/canonical-source"
              />
            </Field>

            <Field label="Breadcrumb Custom Label">
              <input
                className={inp}
                value={state.breadcrumb_label}
                onChange={(e) => setState({ ...state, breadcrumb_label: e.target.value })}
                placeholder={effectiveTitle}
              />
            </Field>

            <div className="flex items-center gap-6 pt-1">
              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={state.robots_index}
                  onChange={(e) => setState({ ...state, robots_index: e.target.checked })}
                  className="rounded border-border"
                />
                Indexable (robots index)
              </label>

              <label className="flex items-center gap-2 cursor-pointer font-medium">
                <input
                  type="checkbox"
                  checked={state.robots_follow}
                  onChange={(e) => setState({ ...state, robots_follow: e.target.checked })}
                  className="rounded border-border"
                />
                Follow Links (robots follow)
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/60">
              <Field label="301 Redirect Target (Optional)">
                <input
                  className={inp}
                  value={state.redirect_to}
                  onChange={(e) => setState({ ...state, redirect_to: e.target.value })}
                  placeholder="/new-url"
                />
              </Field>

              <Field label="Redirect Status">
                <select
                  className={inp}
                  value={state.redirect_code}
                  onChange={(e) => setState({ ...state, redirect_code: Number(e.target.value) })}
                >
                  <option value={301}>301 (Permanent)</option>
                  <option value={302}>302 (Found / Temporary)</option>
                  <option value={410}>410 (Gone)</option>
                </select>
              </Field>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const inp =
  "w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1 text-left">
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
