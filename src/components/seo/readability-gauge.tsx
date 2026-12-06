import React from "react";
import { type ReadabilityReport } from "@/lib/seo/readability";

export interface ReadabilityGaugeProps {
  report: ReadabilityReport;
}

/**
 * §U6 Readability Diagnostic Gauge (TODO.md step 174 & 175).
 *
 * Implements:
 * - Circular/Linear Flesch Reading Ease gauge with color bands
 * - Key readability metrics: sentence length %, passive voice %, transition %
 * - Diagnostic actionable suggestions list
 */
export function ReadabilityGauge({ report }: ReadabilityGaugeProps) {
  const {
    fleschScore,
    gradeLevel,
    longSentencesPercentage,
    passiveVoicePercentage,
    transitionPercentage,
  } = report.metrics;

  const scoreColor =
    report.score >= 80
      ? "text-emerald-500 stroke-emerald-500"
      : report.score >= 50
        ? "text-amber-500 stroke-amber-500"
        : "text-rose-500 stroke-rose-500";

  const badgeBg =
    report.score >= 80
      ? "bg-emerald-500/15 text-emerald-600"
      : report.score >= 50
        ? "bg-amber-500/15 text-amber-600"
        : "bg-rose-500/15 text-rose-600";

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4 text-left shadow-sm">
      {/* Top summary row: gauge & rating */}
      <div className="flex items-center gap-4 border-b border-border/60 pb-4">
        {/* Score circle */}
        <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
          <svg className="h-full w-full -rotate-90 transform" viewBox="0 0 36 36">
            <path
              className="stroke-muted"
              strokeWidth="3.5"
              fill="none"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
            <path
              className={`${scoreColor} transition-all duration-500 ease-out`}
              strokeDasharray={`${report.score}, 100`}
              strokeLinecap="round"
              strokeWidth="3.5"
              fill="none"
              d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            />
          </svg>
          <div className="absolute flex flex-col items-center justify-center">
            <span className="font-display text-sm font-bold leading-none">{report.score}</span>
            <span className="text-[9px] text-muted-foreground uppercase font-medium">Score</span>
          </div>
        </div>

        {/* Rating text */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-display text-sm font-semibold text-foreground">
              Readability Rating:
            </span>
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${badgeBg}`}
            >
              {report.rating}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Flesch Reading Ease: <strong>{fleschScore}/100</strong> (Approx. Grade {gradeLevel})
          </p>
        </div>
      </div>

      {/* Metric Breakdown Cards */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg border border-border/80 bg-muted/20 p-2.5">
          <div className="font-display text-base font-bold text-foreground">
            {longSentencesPercentage}%
          </div>
          <div className="text-[11px] text-muted-foreground">Long Sentences</div>
          <div className="mt-1 text-[10px] text-muted-foreground font-mono">≤ 25% recommended</div>
        </div>

        <div className="rounded-lg border border-border/80 bg-muted/20 p-2.5">
          <div className="font-display text-base font-bold text-foreground">
            {passiveVoicePercentage}%
          </div>
          <div className="text-[11px] text-muted-foreground">Passive Voice</div>
          <div className="mt-1 text-[10px] text-muted-foreground font-mono">≤ 10% recommended</div>
        </div>

        <div className="rounded-lg border border-border/80 bg-muted/20 p-2.5">
          <div className="font-display text-base font-bold text-foreground">
            {transitionPercentage}%
          </div>
          <div className="text-[11px] text-muted-foreground">Transition Words</div>
          <div className="mt-1 text-[10px] text-muted-foreground font-mono">≥ 30% recommended</div>
        </div>
      </div>

      {/* Actionable suggestions list */}
      <div className="space-y-2 pt-1">
        <h4 className="font-display text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Actionable Suggestions
        </h4>
        {report.issues.length === 0 ? (
          <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-xs text-emerald-600 font-medium">
            ✓ Content meets all readability best practices. Clear, engaging, and accessible!
          </div>
        ) : (
          <ul className="space-y-2">
            {report.issues.map((issue) => (
              <li
                key={issue.id}
                className="rounded-lg border border-border/80 bg-muted/15 p-3 text-xs leading-normal"
              >
                <div className="flex items-center gap-2 font-medium text-foreground">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      issue.severity === "bad" ? "bg-rose-500" : "bg-amber-500"
                    }`}
                  />
                  <span>{issue.message}</span>
                </div>
                <p className="mt-1 pl-4 text-muted-foreground">{issue.fix}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
