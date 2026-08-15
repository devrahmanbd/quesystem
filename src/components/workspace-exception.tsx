/**
 * QUE Phase 1.3 — Exception surface: "I know what to fix."
 *
 * When an exception reaches the operator — an overdue pending booking, a
 * scheduling conflict, a data-service fault — the product must answer three
 * questions in a single glance, per the emotion map:
 *
 *   1. What is the signal?   → coral for required human attention, amber
 *                              for time risk, never a neutral gray box.
 *   2. What is affected?     → a direct label bound to the affected object
 *                              (booking, workline, pulse counts), never a
 *                              vague "something went wrong".
 *   3. What is the path?     → exactly one resolve action. Two buttons is
 *                              a decision the operator did not ask for.
 *
 * This module also enforces the salience rules from §1.2 by construction:
 *
 *   - ExceptionBlock renders one signal class at a time; the caller decides
 *     the class through the typed `kind` prop, and there is no generic
 *     variant that defaults to "info" (salience is scarce).
 *   - Coral and amber never appear together on the same block: kind
 *     selection is exclusive.
 *   - The block is a live region so assistive technology hears the
 *     exception when it appears, not just when focus happens to land.
 *
 * Integration with the Phase 1.2 error taxonomy happens through
 * `exceptionClassFromFailure`: infrastructure failures map to signal
 * classes on one choke point, so a transient network blip never shows as
 * coral attention and a permission failure never softens into amber risk.
 *
 * Motion is a single fade-and-slide entrance, disabled entirely under
 * prefers-reduced-motion. No looping, no pulse, no attention economy that
 * taxes the operator every second the block remains on screen.
 *
 * @module src/components/workspace-exception
 */

import { useEffect, useState } from "react";
import { AlertTriangle, CircleDot, Clock3, CornerDownRight } from "lucide-react";
import type { WorkspaceErrorClass } from "@/lib/workspace-error.server";
import type { SignalClass } from "@/lib/workspace-signals.server";

/**
 * The exclusive signal kinds an exception block can express. "info" is
 * absent deliberately: informational content belongs to the regular layout,
 * and an ExceptionBlock that is not an exception should not exist.
 */
export type ExceptionKind = "attention" | "risk" | "fault";

export const EXCEPTION_KINDS: readonly ExceptionKind[] = ["attention", "risk", "fault"] as const;

/**
 * Map a classified Phase 1.2 failure into the exception kind an operator
 * should act on. The mapping is opinionated and documented where it is
 * ambiguous — changing it changes what operators see, so it stays here.
 */
export function exceptionClassFromFailure(klass: WorkspaceErrorClass): ExceptionKind {
  switch (klass) {
    case "permission":
    case "quota":
    case "conflict":
      // The operator can do something about authorization or capacity
      // states; they need attention, not reassurance.
      return "attention";
    case "client":
    case "unknown":
      // A malformed request or unmapped failure is a real but unurgent
      // problem; amber risk signals "check this" without alarm.
      return "risk";
    case "timeout":
    case "transient":
      // Infrastructure hiccups are faults to watch, not decisions to make.
      return "fault";
    case "not_found":
      // Gone resources surface as regular content changes, never as alerts.
      return "risk";
    default:
      return "risk";
  }
}

/**
 * Map a signal class from the Phase 1.3 signal taxonomy into an exception
 * kind. Handled and live signals do not belong on an exception surface —
 * this function converts them conservatively to risk so a miswired caller
 * produces a quiet block rather than a wrong one.
 */
export function exceptionKindFromSignal(klass: SignalClass): ExceptionKind {
  if (klass === "attention") return "attention";
  if (klass === "risk") return "risk";
  return "fault";
}

const KIND_META: Record<ExceptionKind, { icon: typeof AlertTriangle; label: string }> = {
  attention: { icon: CircleDot, label: "Needs your decision" },
  risk: { icon: Clock3, label: "At risk" },
  fault: { icon: AlertTriangle, label: "Service fault" },
};

/**
 * The exception block. A direct label (provided by the caller from the
 * approved label set), the affected object, and one resolve path. That is
 * the entire component on purpose: scope creep here is how dashboards
 * become noise.
 *
 * @param kind         The exclusive signal kind; controls color semantics.
 * @param title        Direct label for the exception (max ~80 chars enforced
 *                     client-side; long titles get truncated, never wrap
 *                     into an essay).
 * @param affected     The affected object description, e.g. "3 pending
 *                     bookings past their scheduled window".
 * @param resolveLabel Action label for the single resolve path.
 * @param onResolve    Resolve handler; may be async. The block stays
 *                     functional while it runs (no blocking overlay).
 * @param resolveHref  Optional navigation target that onResolve does not
 *                     cover; rendered as the resolve path link instead of
 *                     the button when present and onResolve is absent.
 */
export function ExceptionBlock({
  kind,
  title,
  affected,
  resolveLabel,
  onResolve,
  resolveHref,
}: {
  kind: ExceptionKind;
  title: string;
  affected: string;
  resolveLabel: string;
  onResolve?: () => void | Promise<void>;
  resolveHref?: string;
}) {
  const meta = KIND_META[kind];
  const Icon = meta.icon;
  // Motion gate: entrance animation only when motion is acceptable.
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (typeof window === "undefined") return;
    let media: MediaQueryList | null = null;
    try {
      media = window.matchMedia("(prefers-reduced-motion: reduce)");
    } catch {
      return;
    }
    const onChange = () => setReducedMotion(media?.matches ?? false);
    if (media.addEventListener) media.addEventListener("change", onChange);
    else media.addListener(onChange);
    return () => {
      if (media?.removeEventListener) media.removeEventListener("change", onChange);
      else media?.removeListener(onChange);
    };
  }, []);

  return (
    <div
      className={`workspace-exception workspace-exception--${kind}${reducedMotion ? "" : " workspace-exception--animate"}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="exception-block"
    >
      <div className="workspace-exception__head">
        <Icon size={16} strokeWidth={2} aria-hidden="true" className="workspace-exception__icon" />
        <p className="workspace-exception__kind">{meta.label}</p>
      </div>
      <p className="workspace-exception__title">{truncate(title, 80)}</p>
      <p className="workspace-exception__affected">{truncate(affected, 140)}</p>
      <div className="workspace-exception__resolve">
        {onResolve ? (
          <button type="button" className="workspace-exception__button" onClick={onResolve}>
            <CornerDownRight size={14} strokeWidth={2} aria-hidden="true" />
            {resolveLabel}
          </button>
        ) : resolveHref ? (
          <a href={resolveHref} className="workspace-exception__button">
            <CornerDownRight size={14} strokeWidth={2} aria-hidden="true" />
            {resolveLabel}
          </a>
        ) : null}
      </div>
    </div>
  );
}

function truncate(value: string, limit: number): string {
  if (typeof value !== "string") return "";
  return value.length > limit ? `${value.slice(0, limit - 1).trim()}…` : value;
}
