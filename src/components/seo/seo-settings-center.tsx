import React, { useState, useEffect, useMemo, useRef } from "react";
import { useServerFn } from "@tanstack/react-start";
import { getSeoSettings, saveSeoSettings } from "@/lib/seo.functions";
import { runTenantCrawlAudit, type CrawlAuditResult } from "@/lib/seo/crawl-audit";
import { RedirectsManager } from "@/components/seo/redirects-manager";
import { DEFAULT_SEO_TEMPLATES, interpolateSeoTemplate } from "@/lib/seo/templates";
import { QueIcon } from "@/components/icon";
import { toast } from "sonner";

export interface SeoSettingsCenterProps {
  companyId?: string | null;
  companyName?: string;
  companySlug?: string;
  canManage?: boolean;
}

/**
 * §U6 SEO Settings Center (TODO.md step 183 & step 185).
 *
 * Implements a comprehensive, tabbed admin interface:
 * - Top: Site-wide "SEO Health" scorecard
 * - Tab 1: Titles & Meta (dynamic variable templates per post type + rendered preview)
 * - Tab 2: Social Profiles (Twitter/X handle, default OG image, company metadata)
 * - Tab 3: Sitemaps (enable/disable pages & posts, noindex archives toggle, sitemap link)
 * - Tab 4: Redirects & 404 Monitor (wired via RedirectsManager)
 * - Tab 5: Advanced & AI Crawlers (robots.txt custom disallows, AI scraper bot toggle)
 * - Tab 6: Crawl Audit (self-crawl audit for broken links, duplicate titles, orphan pages, missing metas)
 */
export function SeoSettingsCenter({
  companyId,
  companyName = "QUE MedSpa",
  companySlug = "demo",
  canManage = true,
}: SeoSettingsCenterProps) {
  const fetchSettings = useServerFn(getSeoSettings);
  const persistSettings = useServerFn(saveSeoSettings);
  const executeAudit = useServerFn(runTenantCrawlAudit);

  const [activeTab, setActiveTab] = useState<
    "titles" | "social" | "sitemaps" | "redirects" | "advanced" | "audit"
  >("titles");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [runningAudit, setRunningAudit] = useState(false);
  const [auditResult, setAuditResult] = useState<CrawlAuditResult | null>(null);

  const [formData, setFormData] = useState({
    site_name: "",
    title_template: DEFAULT_SEO_TEMPLATES.post.title as string,
    page_title_template: DEFAULT_SEO_TEMPLATES.page.title as string,
    default_og_image: "",
    twitter_handle: "",
    enable_breadcrumbs: true,
    enable_faq_schema: true,
    noindex_archives: false,
    auto_internal_links: true,
    allow_ai_bots: true,
    disallow_paths: [] as string[],
  });

  const [disallowPathInput, setDisallowPathInput] = useState("");

  const loadSettings = async () => {
    setLoading(true);
    try {
      const row = await fetchSettings({ data: { company_id: companyId ?? null } });
      if (row) {
        // page_title_template is in no migration and not in the generated
        // seo_settings Row; select(*) never carries it today, so this
        // always falls back to the default — the read is kept so a future
        // column would be picked up.
        const pageTitleTemplate = (row as typeof row & { page_title_template?: string | null })
          .page_title_template;
        setFormData({
          site_name: row.site_name || companyName,
          title_template: row.title_template || DEFAULT_SEO_TEMPLATES.post.title,
          page_title_template: pageTitleTemplate || DEFAULT_SEO_TEMPLATES.page.title,
          default_og_image: row.default_og_image || "",
          twitter_handle: row.twitter_handle || "",
          enable_breadcrumbs: row.enable_breadcrumbs !== false,
          enable_faq_schema: row.enable_faq_schema !== false,
          noindex_archives: !!row.noindex_archives,
          auto_internal_links: row.auto_internal_links !== false,
          allow_ai_bots: row.allow_ai_bots !== false,
          disallow_paths: row.disallow_paths || [],
        });
      } else {
        setFormData((prev) => ({ ...prev, site_name: companyName }));
      }
    } catch {
      // Non-blocking
    } finally {
      setLoading(false);
    }
  };

  // The load effect keeps its companyId trigger; the loader is read
  // through a ref so its per-render identity can't re-trigger it.
  const loadSettingsRef = useRef(loadSettings);
  loadSettingsRef.current = loadSettings;

  useEffect(() => {
    loadSettingsRef.current();
  }, [companyId]);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSaving(true);
    try {
      await persistSettings({
        data: {
          company_id: companyId ?? null,
          site_name: formData.site_name || null,
          title_template: formData.title_template || null,
          default_og_image: formData.default_og_image || null,
          twitter_handle: formData.twitter_handle || null,
          enable_breadcrumbs: formData.enable_breadcrumbs,
          enable_faq_schema: formData.enable_faq_schema,
          noindex_archives: formData.noindex_archives,
          auto_internal_links: formData.auto_internal_links,
          allow_ai_bots: formData.allow_ai_bots,
          disallow_paths: formData.disallow_paths,
        },
      });
      toast.success("SEO settings saved successfully");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to save SEO settings");
    } finally {
      setSaving(false);
    }
  };

  const handleAddDisallowPath = () => {
    const trimmed = disallowPathInput.trim();
    if (!trimmed) return;
    const cleanPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
    if (!formData.disallow_paths.includes(cleanPath)) {
      setFormData((prev) => ({
        ...prev,
        disallow_paths: [...prev.disallow_paths, cleanPath],
      }));
    }
    setDisallowPathInput("");
  };

  const handleRemoveDisallowPath = (pathToRemove: string) => {
    setFormData((prev) => ({
      ...prev,
      disallow_paths: prev.disallow_paths.filter((p) => p !== pathToRemove),
    }));
  };

  // Live rendered template previews
  const previewPostTitle = useMemo(
    () =>
      interpolateSeoTemplate(formData.title_template, {
        pageTitle: "Sample Skincare Consultation",
        siteTitle: formData.site_name || companyName,
      }),
    [formData.title_template, formData.site_name, companyName],
  );

  const previewPageTitle = useMemo(
    () =>
      interpolateSeoTemplate(formData.page_title_template, {
        pageTitle: "Services & Pricing",
        siteTitle: formData.site_name || companyName,
      }),
    [formData.page_title_template, formData.site_name, companyName],
  );

  // SEO Health Score Calculation
  const healthScore = useMemo(() => {
    let score = 50; // baseline
    if (formData.site_name) score += 10;
    if (formData.default_og_image) score += 15;
    if (formData.enable_breadcrumbs) score += 10;
    if (formData.enable_faq_schema) score += 10;
    if (formData.twitter_handle) score += 5;
    return Math.min(100, score);
  }, [formData]);

  const healthColor =
    healthScore >= 80 ? "text-emerald-500" : healthScore >= 60 ? "text-amber-500" : "text-rose-500";

  if (loading) {
    return (
      <div className="p-8 text-center text-xs text-muted-foreground">
        Loading SEO settings center…
      </div>
    );
  }

  return (
    <div className="space-y-6 text-left">
      {/* Top Banner: Site-wide "SEO Health" Score Card */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-gradient-to-r from-card to-muted/20 p-5 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <svg className="h-full w-full -rotate-90 transform" viewBox="0 0 36 36">
              <path
                className="stroke-muted"
                strokeWidth="3.5"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <path
                className={`${healthColor} stroke-current transition-all duration-500`}
                strokeDasharray={`${healthScore}, 100`}
                strokeLinecap="round"
                strokeWidth="3.5"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
            </svg>
            <span className="absolute font-display text-sm font-bold">{healthScore}%</span>
          </div>

          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-bold text-foreground">
                Global SEO Health
              </h2>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  healthScore >= 80
                    ? "bg-emerald-500/15 text-emerald-600"
                    : "bg-amber-500/15 text-amber-600"
                }`}
              >
                {healthScore >= 80 ? "Optimal" : "Recommendations Available"}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Site identity, title templates, Open Graph social images, sitemaps, and robots
              configuration.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleSave()}
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50"
        >
          <QueIcon name="save" size={14} />
          {saving ? "Saving…" : "Save Changes"}
        </button>
      </div>

      {/* Main Tab Strip */}
      <div className="flex overflow-x-auto border-b border-border text-xs font-medium scrollbar-none">
        {[
          { id: "titles", label: "Titles & Meta Templates" },
          { id: "social", label: "Social Profiles" },
          { id: "sitemaps", label: "Sitemaps" },
          { id: "redirects", label: "Redirects & 404 Monitor" },
          { id: "advanced", label: "Robots & AI Crawlers" },
          { id: "audit", label: "Crawl Audit" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() =>
              setActiveTab(
                t.id as "titles" | "social" | "sitemaps" | "redirects" | "advanced" | "audit",
              )
            }
            className={`whitespace-nowrap border-b-2 px-4 py-2.5 transition-colors ${
              activeTab === t.id
                ? "border-primary font-semibold text-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Titles & Meta */}
      {activeTab === "titles" && (
        <div className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-sm">
          <div className="max-w-xl space-y-4 text-xs">
            <Field label="Website / Brand Name">
              <input
                type="text"
                value={formData.site_name}
                onChange={(e) => setFormData({ ...formData, site_name: e.target.value })}
                className={inp}
                placeholder="e.g. Aura MedSpa"
              />
            </Field>

            <Field label="Blog Post Title Template">
              <input
                type="text"
                value={formData.title_template}
                onChange={(e) => setFormData({ ...formData, title_template: e.target.value })}
                className={inp + " font-mono"}
              />
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span>Preview:</span>
                <span className="font-semibold text-foreground">{previewPostTitle}</span>
              </div>
            </Field>

            <Field label="Standard Page Title Template">
              <input
                type="text"
                value={formData.page_title_template}
                onChange={(e) => setFormData({ ...formData, page_title_template: e.target.value })}
                className={inp + " font-mono"}
              />
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span>Preview:</span>
                <span className="font-semibold text-foreground">{previewPageTitle}</span>
              </div>
            </Field>

            <div className="rounded-lg border border-border/80 bg-muted/20 p-3 text-[11px] text-muted-foreground">
              <span className="font-semibold text-foreground">Available dynamic variables: </span>
              <code className="mx-0.5 rounded bg-muted px-1 text-foreground">%page_title%</code>
              <code className="mx-0.5 rounded bg-muted px-1 text-foreground">%site_title%</code>
              <code className="mx-0.5 rounded bg-muted px-1 text-foreground">%sep%</code>
              <code className="mx-0.5 rounded bg-muted px-1 text-foreground">%current_year%</code>
              <code className="mx-0.5 rounded bg-muted px-1 text-foreground">%category%</code>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Social Profiles */}
      {activeTab === "social" && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm text-xs max-w-xl">
          <Field label="Twitter / X Creator Handle">
            <input
              type="text"
              value={formData.twitter_handle}
              onChange={(e) => setFormData({ ...formData, twitter_handle: e.target.value })}
              className={inp}
              placeholder="@auramedspa"
            />
          </Field>

          <Field label="Default Fallback Open Graph Image URL">
            <input
              type="text"
              value={formData.default_og_image}
              onChange={(e) => setFormData({ ...formData, default_og_image: e.target.value })}
              className={inp}
              placeholder="https://yourdomain.com/og-default.jpg"
            />
          </Field>
          <p className="text-[11px] text-muted-foreground">
            Used as the fallback social preview graphic when an individual page or post lacks a
            featured image.
          </p>
        </div>
      )}

      {/* TAB 3: Sitemaps */}
      {activeTab === "sitemaps" && (
        <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-sm text-xs max-w-xl">
          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <div className="font-medium text-foreground">Public Dynamic Sitemap</div>
              <div className="text-[11px] text-muted-foreground">
                Automatically updated XML sitemap covering all published pages and posts.
              </div>
            </div>
            <a
              href={`/api/public/tenant-sitemap/${companySlug}.xml`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted/80"
            >
              View XML
              <QueIcon name="external-link" size={12} />
            </a>
          </div>

          <div className="space-y-3 pt-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.noindex_archives}
                onChange={(e) => setFormData({ ...formData, noindex_archives: e.target.checked })}
                className="rounded border-border"
              />
              <span className="font-medium text-foreground">
                Noindex Taxonomy &amp; Date Archives
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.enable_breadcrumbs}
                onChange={(e) => setFormData({ ...formData, enable_breadcrumbs: e.target.checked })}
                className="rounded border-border"
              />
              <span className="font-medium text-foreground">
                Enable Structured BreadcrumbList JSON-LD
              </span>
            </label>
          </div>
        </div>
      )}

      {/* TAB 4: Redirects & 404 Monitor */}
      {activeTab === "redirects" && (
        <div>
          <RedirectsManager companyId={companyId} />
        </div>
      )}

      {/* TAB 5: Advanced & AI Crawlers */}
      {activeTab === "advanced" && (
        <div className="space-y-5 rounded-xl border border-border bg-card p-5 shadow-sm text-xs max-w-xl">
          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div>
              <div className="font-medium text-foreground">Public robots.txt Directive</div>
              <div className="text-[11px] text-muted-foreground">
                Delivers crawler directives with safe defaults and links to your sitemap.
              </div>
            </div>
            <a
              href={`/api/public/tenant-robots/${companySlug}.txt`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted/80"
            >
              View robots.txt
              <QueIcon name="external-link" size={12} />
            </a>
          </div>

          <div className="space-y-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={formData.allow_ai_bots}
                onChange={(e) => setFormData({ ...formData, allow_ai_bots: e.target.checked })}
                className="rounded border-border"
              />
              <span className="font-medium text-foreground">
                Allow AI Crawlers (GPTBot, CCBot, Google-Extended, Anthropic-AI)
              </span>
            </label>

            <div className="space-y-2 pt-2 border-t border-border/60">
              <span className="font-medium text-muted-foreground">Custom Disallowed Paths</span>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={disallowPathInput}
                  onChange={(e) => setDisallowPathInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddDisallowPath();
                    }
                  }}
                  placeholder="/secret-folder"
                  className={inp}
                />
                <button
                  type="button"
                  onClick={handleAddDisallowPath}
                  className="rounded-lg bg-muted px-3 py-1.5 font-medium hover:bg-muted/80"
                >
                  Add
                </button>
              </div>

              {formData.disallow_paths.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {formData.disallow_paths.map((p) => (
                    <span
                      key={p}
                      className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 font-mono text-[11px]"
                    >
                      {p}
                      <button
                        type="button"
                        onClick={() => handleRemoveDisallowPath(p)}
                        className="text-muted-foreground hover:text-foreground"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: Crawl Audit */}
      {activeTab === "audit" && (
        <div className="space-y-6 rounded-xl border border-border bg-card p-6 shadow-sm text-xs">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-base font-semibold text-foreground">
                Site-wide SEO Crawl Audit Runbook
              </h3>
              <p className="text-muted-foreground">
                Simulate search crawler indexing to detect broken internal links, orphan pages,
                duplicate titles, and missing metadata.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunAudit}
              disabled={runningAudit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-sm hover:opacity-90 disabled:opacity-50"
            >
              <QueIcon name="refresh" size={14} className={runningAudit ? "animate-spin" : ""} />
              {runningAudit ? "Crawling Site…" : "Run Crawl Audit"}
            </button>
          </div>

          {auditResult && (
            <div className="space-y-6 pt-2">
              {/* Metric badges */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                <div className="rounded-lg border border-border bg-background p-3 text-center">
                  <div className="font-display text-xl font-bold text-foreground">
                    {auditResult.healthScore}%
                  </div>
                  <div className="text-[10px] text-muted-foreground">Audit Score</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-3 text-center">
                  <div className="font-display text-xl font-bold text-foreground">
                    {auditResult.scannedCount}
                  </div>
                  <div className="text-[10px] text-muted-foreground">Items Scanned</div>
                </div>
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-center">
                  <div className="font-display text-xl font-bold text-destructive">
                    {auditResult.summary.criticalErrors}
                  </div>
                  <div className="text-[10px] text-muted-foreground">Critical Errors</div>
                </div>
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-center">
                  <div className="font-display text-xl font-bold text-amber-500">
                    {auditResult.summary.warnings}
                  </div>
                  <div className="text-[10px] text-muted-foreground">Warnings</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-3 text-center">
                  <div className="font-display text-xl font-bold text-foreground">
                    {auditResult.summary.brokenLinks}
                  </div>
                  <div className="text-[10px] text-muted-foreground">Broken Links</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-3 text-center">
                  <div className="font-display text-xl font-bold text-foreground">
                    {auditResult.summary.orphanPages}
                  </div>
                  <div className="text-[10px] text-muted-foreground">Orphan Pages</div>
                </div>
              </div>

              {/* Issues list */}
              <div className="space-y-3">
                <h4 className="font-semibold text-foreground">
                  Audit Findings ({auditResult.issues.length})
                </h4>

                {auditResult.issues.length === 0 ? (
                  <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-4 text-emerald-600 dark:text-emerald-400">
                    ✓ Clean audit! No missing titles, duplicate tags, or broken links detected.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                    {auditResult.issues.map((issue) => (
                      <div
                        key={issue.id}
                        className={`rounded-lg border p-3 ${
                          issue.severity === "error"
                            ? "border-destructive/30 bg-destructive/5"
                            : issue.severity === "warning"
                              ? "border-amber-500/30 bg-amber-500/5"
                              : "border-border bg-background"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                                  issue.severity === "error"
                                    ? "bg-destructive/20 text-destructive"
                                    : issue.severity === "warning"
                                      ? "bg-amber-500/20 text-amber-700 dark:text-amber-400"
                                      : "bg-muted text-muted-foreground"
                                }`}
                              >
                                {issue.severity}
                              </span>
                              <span className="font-semibold text-foreground font-mono text-[11px]">
                                {issue.code}
                              </span>
                              <span className="text-muted-foreground truncate max-w-xs">
                                {issue.url}
                              </span>
                            </div>
                            <p className="text-xs text-foreground font-medium">{issue.message}</p>
                            {issue.suggestion && (
                              <p className="text-[11px] text-muted-foreground">
                                💡 {issue.suggestion}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const inp =
  "w-full rounded-lg border border-border bg-background px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
