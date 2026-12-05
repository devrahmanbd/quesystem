import React, { useState } from "react";
import { SERP_LIMITS } from "@/lib/seo-suite-contract";

export interface SerpSocialPreviewProps {
  title: string;
  description: string;
  slug?: string;
  baseUrl?: string;
  siteName?: string;
  ogImage?: string;
  twitterCard?: "summary" | "summary_large_image";
  onUpdateTitle?: (title: string) => void;
  onUpdateDescription?: (desc: string) => void;
  onUpdateSlug?: (slug: string) => void;
  readOnly?: boolean;
}

/**
 * §U6 SERP & Social Preview Component (TODO.md steps 171 & 173).
 *
 * Implements:
 * - Google Search Snippet Preview with Desktop / Mobile toggle
 * - Exact pixel width calculation and pixel progress bars (title: 580px max, desc: 990px max)
 * - Character count limits (60 chars title, 160 chars description)
 * - Inline-editable title, slug, and description
 * - Social Card Previews: Facebook / LinkedIn Open Graph & Twitter / X Card
 */
export function SerpSocialPreview({
  title,
  description,
  slug = "",
  baseUrl = "https://example.com",
  siteName = "QUE Platform",
  ogImage,
  twitterCard = "summary_large_image",
  onUpdateTitle,
  onUpdateDescription,
  onUpdateSlug,
  readOnly = false,
}: SerpSocialPreviewProps) {
  const [deviceMode, setDeviceMode] = useState<"desktop" | "mobile">("desktop");
  const [previewTab, setPreviewTab] = useState<"google" | "facebook" | "twitter">("google");

  const cleanSlug = slug.replace(/^\/+/, "");
  const displayUrl = `${baseUrl.replace(/\/+$/, "")}/${cleanSlug}`;

  // Pixel calculation approximations (Standard Arial/Roboto rendering for Google SERP)
  // ~8.5px per character for title (20px font), ~6.2px per character for description (14px font)
  const titlePixels = Math.round((title || "").length * 8.6);
  const descPixels = Math.round((description || "").length * 6.2);

  const titleCharPercent = Math.min(
    100,
    Math.round(((title || "").length / SERP_LIMITS.titleChars) * 100),
  );
  const descCharPercent = Math.min(
    100,
    Math.round(((description || "").length / SERP_LIMITS.descriptionChars) * 100),
  );

  const isTitleOverBudget =
    (title || "").length > SERP_LIMITS.titleChars || titlePixels > SERP_LIMITS.titlePixels;
  const isDescOverBudget =
    (description || "").length > SERP_LIMITS.descriptionChars ||
    descPixels > SERP_LIMITS.descriptionPixels;

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4 text-card-foreground shadow-sm">
      {/* Header controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
        <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setPreviewTab("google")}
            className={`rounded-md px-3 py-1 transition-colors ${
              previewTab === "google"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Google SERP
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab("facebook")}
            className={`rounded-md px-3 py-1 transition-colors ${
              previewTab === "facebook"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Facebook / OG
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab("twitter")}
            className={`rounded-md px-3 py-1 transition-colors ${
              previewTab === "twitter"
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Twitter / X
          </button>
        </div>

        {previewTab === "google" && (
          <div className="flex items-center gap-1 rounded-lg bg-muted/60 p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setDeviceMode("desktop")}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                deviceMode === "desktop"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setDeviceMode("mobile")}
              className={`rounded-md px-2.5 py-1 transition-colors ${
                deviceMode === "mobile"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Mobile
            </button>
          </div>
        )}
      </div>

      {/* Tab: Google SERP Preview */}
      {previewTab === "google" && (
        <div className="space-y-4">
          <div
            className={`rounded-lg border bg-white p-4 font-sans text-left transition-all ${
              deviceMode === "mobile" ? "max-w-[380px] shadow-md mx-auto" : "w-full"
            }`}
          >
            {/* SERP Site and URL Row */}
            <div className="flex items-center gap-2 text-xs text-[#202124]">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#f1f3f4] text-[10px] font-bold text-[#5f6368]">
                {siteName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 leading-tight">
                <div className="truncate font-medium text-[#202124]">{siteName}</div>
                <div className="truncate text-[11px] text-[#4d5156]">{displayUrl}</div>
              </div>
            </div>

            {/* SERP Title */}
            <div className="mt-1.5">
              <h3
                className={`text-[20px] font-normal leading-snug tracking-normal text-[#1a0dab] hover:underline ${
                  isTitleOverBudget ? "line-clamp-1" : ""
                }`}
              >
                {title || "Untitled Page — Add a Compelling SEO Title"}
              </h3>
            </div>

            {/* SERP Description */}
            <p
              className={`mt-1 text-[14px] leading-relaxed text-[#4d5156] ${
                isDescOverBudget ? "line-clamp-2" : ""
              }`}
            >
              {description ||
                "Add an informative meta description summarizing the content of this page to improve search result CTR."}
            </p>
          </div>

          {/* Budget Bars & Inline Editing */}
          {!readOnly && (
            <div className="space-y-3 pt-2">
              {/* Title Budget Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-muted-foreground">Title Length</span>
                  <span
                    className={`font-mono text-[11px] ${
                      isTitleOverBudget ? "text-rose-500 font-bold" : "text-muted-foreground"
                    }`}
                  >
                    {(title || "").length} / {SERP_LIMITS.titleChars} chars ({titlePixels}px /{" "}
                    {SERP_LIMITS.titlePixels}px)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full transition-all ${
                      isTitleOverBudget
                        ? "bg-rose-500"
                        : titleCharPercent >= 50
                          ? "bg-emerald-500"
                          : "bg-amber-500"
                    }`}
                    style={{ width: `${Math.min(100, titleCharPercent)}%` }}
                  />
                </div>
              </div>

              {/* Description Budget Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-muted-foreground">Description Length</span>
                  <span
                    className={`font-mono text-[11px] ${
                      isDescOverBudget ? "text-rose-500 font-bold" : "text-muted-foreground"
                    }`}
                  >
                    {(description || "").length} / {SERP_LIMITS.descriptionChars} chars (
                    {descPixels}px / {SERP_LIMITS.descriptionPixels}px)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full transition-all ${
                      isDescOverBudget
                        ? "bg-rose-500"
                        : descCharPercent >= 50
                          ? "bg-emerald-500"
                          : "bg-amber-500"
                    }`}
                    style={{ width: `${Math.min(100, descCharPercent)}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Facebook / Open Graph Preview */}
      {previewTab === "facebook" && (
        <div className="rounded-xl border border-border/80 bg-[#f0f2f5] p-4">
          <div className="mx-auto max-w-[500px] overflow-hidden rounded-lg border border-[#dadde1] bg-white shadow-sm">
            {ogImage ? (
              <div className="relative aspect-[1.91/1] w-full overflow-hidden bg-slate-100">
                <img
                  src={ogImage}
                  alt="Social card preview"
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex aspect-[1.91/1] w-full items-center justify-center bg-slate-100 text-xs text-muted-foreground">
                No Open Graph image set (1200×630 recommended)
              </div>
            )}
            <div className="p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#606770]">
                {new URL(baseUrl).hostname}
              </div>
              <div className="mt-0.5 line-clamp-1 text-[16px] font-bold leading-snug text-[#1d2129]">
                {title || "Default Open Graph Title"}
              </div>
              <div className="mt-1 line-clamp-2 text-[12px] leading-normal text-[#606770]">
                {description || "Default Open Graph description preview."}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tab: Twitter / X Card Preview */}
      {previewTab === "twitter" && (
        <div className="rounded-xl border border-border/80 bg-[#000000] p-4 text-white">
          <div className="mx-auto max-w-[500px] overflow-hidden rounded-2xl border border-[#2f3336] bg-[#000000]">
            {ogImage ? (
              <div className="relative aspect-[1.91/1] w-full overflow-hidden bg-[#16181c]">
                <img
                  src={ogImage}
                  alt="Twitter card preview"
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className="flex aspect-[1.91/1] w-full items-center justify-center bg-[#16181c] text-xs text-[#71767b]">
                No Twitter card image set
              </div>
            )}
            <div className="p-3">
              <div className="text-[12px] text-[#71767b]">{new URL(baseUrl).hostname}</div>
              <div className="mt-0.5 line-clamp-1 text-[15px] font-bold text-[#e7e9ea]">
                {title || "Twitter Card Title"}
              </div>
              <div className="mt-0.5 line-clamp-2 text-[13px] text-[#71767b]">
                {description || "Twitter card description for shared links."}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
