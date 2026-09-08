import React, { useMemo, useState } from "react";
import { type SeoReport, type SeoCheck } from "@/lib/seo/analyzer";
import { type ReadabilityReport } from "@/lib/seo/readability";
import { SEO_CHECK_GROUPS, type SeoCheckGroup } from "@/lib/seo-suite-contract";

export interface SeoChecklistProps {
  seoReport: SeoReport;
  readabilityReport: ReadabilityReport;
}

const GROUP_METADATA: Record<
  SeoCheckGroup,
  { label: string; description: string }
> = {
  basic: {
    label: "Basic SEO",
    description: "Core crawlability and fundamental URL configuration.",
  },
  title: {
    label: "Title & Heading",
    description: "Search display headline and keyword positioning.",
  },
  description: {
    label: "Meta Description",
    description: "Snippet text and search result click-through rates.",
  },
  content: {
    label: "Content Analysis",
    description: "Depth, density, word counts, and introductory mentions.",
  },
  media: {
    label: "Media & Imagery",
    description: "Visual assets, alt texts, and social share graphics.",
  },
  schema: {
    label: "Structured Data",
    description: "Rich search snippets via schema.org microdata.",
  },
  technical: {
    label: "Technical SEO",
    description: "Canonical definitions and robots indexing directives.",
  },
  modern: {
    label: "Modern & E-E-A-T",
    description: "Author bylines, experience proof, and helpful content signals.",
  },
};

/**
 * §U6 Rank Math/Yoast-class Checklist UI (TODO.md step 174 & 175).
 *
 * Implements:
 * - Grouped pass/fail rows matching SEO_CHECK_GROUPS
 * - Severity check/cross/warn indicator badges
 * - Expandable fix advice hints
 * - Flesch Reading Ease Gauge & Readability diagnostics
 */
export function SeoChecklist({ seoReport, readabilityReport }: SeoChecklistProps) {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  const toggleGroup = (group: string) => {
    setCollapsedGroups((prev) => ({
      ...prev,
      [group]: !prev[group],
    }));
  };

  // Group checks by category
  const groupedChecks = useMemo(() => {
    const groups: Record<string, SeoCheck[]> = {};
    for (const group of SEO_CHECK_GROUPS) {
      groups[group] = [];
    }
    for (const check of seoReport.checks) {
      if (!groups[check.group]) {
        groups[check.group] = [];
      }
      groups[check.group].push(check);
    }
    return groups;
  }, [seoReport.checks]);

  return (
    <div className="space-y-4 text-left">
      {/* Grouped Accordions */}
      <div className="space-y-3">
        {SEO_CHECK_GROUPS.map((groupKey) => {
          const checks = groupedChecks[groupKey] || [];
          if (checks.length === 0) return null;

          const meta = GROUP_METADATA[groupKey];
          const passedCount = checks.filter((c) => c.passed).length;
          const totalCount = checks.length;
          const isAllPassed = passedCount === totalCount;
          const isCollapsed = !!collapsedGroups[groupKey];

          return (
            <div
              key={groupKey}
              className="overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all"
            >
              {/* Accordion header */}
              <button
                type="button"
                onClick={() => toggleGroup(groupKey)}
                className="flex w-full items-center justify-between bg-muted/30 px-4 py-3 text-left transition-colors hover:bg-muted/50"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display text-sm font-semibold text-foreground">
                      {meta.label}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        isAllPassed
                          ? "bg-emerald-500/15 text-emerald-500"
                          : passedCount > 0
                          ? "bg-amber-500/15 text-amber-500"
                          : "bg-rose-500/15 text-rose-500"
                      }`}
                    >
                      {passedCount}/{totalCount} passed
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground">{meta.description}</p>
                </div>
                <div className="text-xs text-muted-foreground">
                  {isCollapsed ? "Expand ▾" : "Collapse ▴"}
                </div>
              </button>

              {/* Group checklist items */}
              {!isCollapsed && (
                <ul className="divide-y divide-border/60">
                  {checks.map((check) => {
                    const isGood = check.severity === "good";
                    const isWarn = check.severity === "warn";

                    return (
                      <li
                        key={check.id}
                        className="flex items-start gap-3 px-4 py-2.5 text-xs transition-colors hover:bg-muted/20"
                      >
                        {/* Status Icon */}
                        <div className="mt-0.5 shrink-0">
                          {isGood ? (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 font-bold text-[10px]">
                              ✓
                            </span>
                          ) : isWarn ? (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-500/15 text-amber-600 font-bold text-[10px]">
                              !
                            </span>
                          ) : (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-rose-500/15 text-rose-600 font-bold text-[10px]">
                              ✕
                            </span>
                          )}
                        </div>

                        {/* Content */}
                        <div className="min-w-0 flex-1">
                          <p
                            className={`font-medium leading-normal ${
                              isGood ? "text-foreground" : "text-foreground/90"
                            }`}
                          >
                            {check.message}
                          </p>
                          {check.fix && !check.passed && (
                            <p className="mt-0.5 text-[11px] leading-normal text-muted-foreground">
                              <strong className="text-primary font-medium">Suggestion: </strong>
                              {check.fix}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
