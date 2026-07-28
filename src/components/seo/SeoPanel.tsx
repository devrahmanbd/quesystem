import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getSeoMeta, saveSeoMeta } from "@/lib/seo.functions";
import { analyzeSeo, type SeoReport } from "@/lib/seo/analyzer";
import { toast } from "sonner";

type EntityType =
  | "landing"
  | "marketing_page"
  | "cms_post"
  | "tenant_home"
  | "tenant_page"
  | "service"
  | "event"
  | "location"
  | "blog_post";

interface Props {
  entityType: EntityType;
  entityId: string;
  companyId?: string | null;
  // Live editor signals (so analyzer runs without saving)
  liveTitle?: string;
  liveDescription?: string;
  liveSlug?: string;
  liveContent?: string;
  liveAuthor?: string;
  defaultSchemaType?: string;
}

const SCHEMA_TYPES = [
  "Article",
  "BlogPosting",
  "Product",
  "Service",
  "Event",
  "FAQPage",
  "LocalBusiness",
  "Organization",
  "WebSite",
  "Recipe",
  "HowTo",
  "Review",
];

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
}: Props) {
  const fetchMeta = useServerFn(getSeoMeta);
  const persist = useServerFn(saveSeoMeta);
  const [tab, setTab] = useState<"general" | "social" | "schema" | "advanced" | "analysis">(
    "general",
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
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
    fetchMeta({ data: { entity_type: entityType, entity_id: entityId } })
      .then((row: any) => {
        if (!alive || !row) {
          setLoading(false);
          return;
        }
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
  }, [entityType, entityId]);

  const report: SeoReport = useMemo(
    () =>
      analyzeSeo({
        title: state.title || liveTitle,
        description: state.description || liveDescription,
        focusKeyword: state.focus_keyword,
        slug: liveSlug,
        content: liveContent,
        ogImage: state.og_image,
        canonical: state.canonical,
        schemaType: state.schema_type,
        authorName: liveAuthor,
        robotsIndex: state.robots_index,
      }),
    [state, liveTitle, liveDescription, liveSlug, liveContent, liveAuthor],
  );

  const onSave = async () => {
    setSaving(true);
    try {
      let parsedJson: any = null;
      if (state.schema_json.trim()) {
        try {
          parsedJson = JSON.parse(state.schema_json);
        } catch {
          toast.error("Schema JSON is invalid");
          setSaving(false);
          return;
        }
      }
      await persist({
        data: {
          entity_type: entityType,
          entity_id: entityId,
          company_id: companyId ?? null,
          focus_keyword: state.focus_keyword || null,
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
      toast.success("SEO saved");
    } catch (e: any) {
      toast.error(e?.message ?? "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const scoreColor =
    report.score >= 80 ? "bg-emerald-500" : report.score >= 50 ? "bg-amber-500" : "bg-rose-500";
  const tabs: Array<[typeof tab, string]> = [
    ["general", "General"],
    ["social", "Social"],
    ["schema", "Schema"],
    ["advanced", "Advanced"],
    ["analysis", `Analysis (${report.score})`],
  ];

  if (loading)
    return <div className="rounded-md border p-4 text-sm text-muted-foreground">Loading SEO…</div>;

  return (
    <div className="rounded-md border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="text-sm font-semibold">SEO</div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-32 overflow-hidden rounded-full bg-muted">
              <div className={`h-full ${scoreColor}`} style={{ width: `${report.score}%` }} />
            </div>
            <span className="text-xs text-muted-foreground">{report.score}/100</span>
          </div>
        </div>
        <button
          onClick={onSave}
          disabled={saving}
          className="inline-flex items-center rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save SEO"}
        </button>
      </div>
      <div className="flex gap-1 border-b px-2 pt-2 text-xs">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`rounded-t-md px-3 py-2 ${tab === k ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/50"}`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="p-4 text-sm">
        {tab === "general" && (
          <div className="space-y-3">
            <Field label="Focus keyword">
              <input
                className={inp}
                value={state.focus_keyword}
                onChange={(e) => setState({ ...state, focus_keyword: e.target.value })}
                placeholder="e.g. online booking software"
              />
            </Field>
            <Field label={`SEO title (${state.title.length}/60)`}>
              <input
                className={inp}
                value={state.title}
                onChange={(e) => setState({ ...state, title: e.target.value })}
                placeholder={liveTitle ?? ""}
              />
            </Field>
            <Field label={`Meta description (${state.description.length}/160)`}>
              <textarea
                className={inp + " min-h-[80px]"}
                value={state.description}
                onChange={(e) => setState({ ...state, description: e.target.value })}
                placeholder={liveDescription ?? ""}
              />
            </Field>
            <SnippetPreview
              title={state.title || liveTitle || ""}
              description={state.description || liveDescription || ""}
              slug={liveSlug ?? ""}
            />
          </div>
        )}
        {tab === "social" && (
          <div className="space-y-3">
            <Field label="Open Graph title">
              <input
                className={inp}
                value={state.og_title}
                onChange={(e) => setState({ ...state, og_title: e.target.value })}
              />
            </Field>
            <Field label="Open Graph description">
              <textarea
                className={inp + " min-h-[80px]"}
                value={state.og_description}
                onChange={(e) => setState({ ...state, og_description: e.target.value })}
              />
            </Field>
            <Field label="Social share image URL">
              <input
                className={inp}
                value={state.og_image}
                onChange={(e) => setState({ ...state, og_image: e.target.value })}
                placeholder="https://…"
              />
            </Field>
            <Field label="Twitter card">
              <select
                className={inp}
                value={state.twitter_card}
                onChange={(e) => setState({ ...state, twitter_card: e.target.value })}
              >
                <option value="summary">summary</option>
                <option value="summary_large_image">summary_large_image</option>
              </select>
            </Field>
          </div>
        )}
        {tab === "schema" && (
          <div className="space-y-3">
            <Field label="Schema type">
              <select
                className={inp}
                value={state.schema_type}
                onChange={(e) => setState({ ...state, schema_type: e.target.value })}
              >
                <option value="">— none —</option>
                {SCHEMA_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Custom JSON-LD override (optional)">
              <textarea
                className={inp + " min-h-[160px] font-mono text-xs"}
                value={state.schema_json}
                onChange={(e) => setState({ ...state, schema_json: e.target.value })}
                placeholder='{ "@context":"https://schema.org", "@type":"Article" }'
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              Leave the JSON empty to use the auto-generated schema for the selected type.
            </p>
          </div>
        )}
        {tab === "advanced" && (
          <div className="space-y-3">
            <Field label="Canonical URL">
              <input
                className={inp}
                value={state.canonical}
                onChange={(e) => setState({ ...state, canonical: e.target.value })}
                placeholder="/blog/my-post"
              />
            </Field>
            <Field label="Breadcrumb label">
              <input
                className={inp}
                value={state.breadcrumb_label}
                onChange={(e) => setState({ ...state, breadcrumb_label: e.target.value })}
              />
            </Field>
            <div className="flex items-center gap-6">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={state.robots_index}
                  onChange={(e) => setState({ ...state, robots_index: e.target.checked })}
                />{" "}
                Indexable
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={state.robots_follow}
                  onChange={(e) => setState({ ...state, robots_follow: e.target.checked })}
                />{" "}
                Follow links
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Redirect to (optional)">
                <input
                  className={inp}
                  value={state.redirect_to}
                  onChange={(e) => setState({ ...state, redirect_to: e.target.value })}
                  placeholder="/new-path"
                />
              </Field>
              <Field label="Status">
                <select
                  className={inp}
                  value={state.redirect_code}
                  onChange={(e) => setState({ ...state, redirect_code: Number(e.target.value) })}
                >
                  {[301, 302, 307, 308].map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </div>
        )}
        {tab === "analysis" && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2 rounded-md border bg-muted/30 p-2 text-xs">
              <Stat label="Words" value={report.stats.words} />
              <Stat label="Density" value={`${report.stats.density}%`} />
              <Stat label="Readability" value={report.stats.readability} />
            </div>
            <ul className="divide-y rounded-md border">
              {report.checks.map((c) => (
                <li key={c.id} className="flex items-start gap-3 px-3 py-2 text-xs">
                  <span
                    className={`mt-1 h-2 w-2 shrink-0 rounded-full ${c.severity === "good" ? "bg-emerald-500" : c.severity === "warn" ? "bg-amber-500" : "bg-rose-500"}`}
                  />
                  <div>
                    <div className="font-medium">{c.message}</div>
                    {c.fix && !c.passed && <div className="text-muted-foreground">{c.fix}</div>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

const inp = "w-full rounded-md border bg-background px-3 py-2 text-sm";
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
function Stat({ label, value }: { label: string; value: any }) {
  return (
    <div>
      <div className="text-muted-foreground">{label}</div>
      <div className="font-semibold">{value}</div>
    </div>
  );
}

function SnippetPreview({
  title,
  description,
  slug,
}: {
  title: string;
  description: string;
  slug: string;
}) {
  return (
    <div className="rounded-md border bg-white p-3">
      <div className="text-[11px] text-emerald-700">
        yoursite.com{slug ? `/${slug.replace(/^\/+/, "")}` : ""}
      </div>
      <div className="text-base text-blue-700 line-clamp-1">
        {title || "Page title appears here"}
      </div>
      <div className="text-xs text-slate-600 line-clamp-2">
        {description ||
          "Meta description appears here. Aim for 120–160 characters with the focus keyword."}
      </div>
    </div>
  );
}
