import { useEffect, useMemo, type ReactNode } from "react";
import {
  emotionMomentAttributes,
  validateProductMomentExpression,
  type ProductEmotionAuditResult,
  type ProductMoment,
  type ProductMomentExpression,
} from "@/lib/product-emotion";

interface ProductMomentFrameProps {
  expression: ProductMomentExpression;
  children: ReactNode;
  className?: string;
  as?: "div" | "section" | "article";
  announce?: boolean;
  onPolicyViolation?: (result: ProductEmotionAuditResult) => void;
}

/**
 * Applies the closed product-emotion contract to a rendered surface.
 *
 * The component never blocks content when a policy violation is found. It
 * reports the violation in development/telemetry and exposes the moment,
 * feeling, and contract version as stable attributes for CSS and QA tooling.
 */
export function ProductMomentFrame({
  expression,
  children,
  className,
  as = "div",
  announce = false,
  onPolicyViolation,
}: ProductMomentFrameProps) {
  const result = useMemo(() => validateProductMomentExpression(expression), [expression]);
  const Component = as;
  const attributes = emotionMomentAttributes(expression.moment);

  useEffect(() => {
    if (!result.ok) {
      onPolicyViolation?.(result);
      if (import.meta.env.DEV) {
        console.warn("QUE product-emotion policy violation", {
          moment: expression.moment,
          issues: result.issues,
        });
      }
    }
  }, [expression.moment, onPolicyViolation, result]);

  return (
    <Component
      className={["que-product-moment", `que-product-moment--${expression.moment}`, className]
        .filter(Boolean)
        .join(" ")}
      {...attributes}
      data-emotion-valid={result.ok ? "true" : "false"}
      aria-live={announce ? "polite" : undefined}
      aria-atomic={announce ? "true" : undefined}
    >
      {children}
    </Component>
  );
}

interface CalmCompletionProps {
  children: ReactNode;
  label?: string;
  className?: string;
}

/** A settled, non-celebratory completion cue for successful operations. */
export function CalmCompletion({ children, label = "Completed", className }: CalmCompletionProps) {
  return (
    <span
      className={["que-calm-completion", className].filter(Boolean).join(" ")}
      role="status"
      aria-label={label}
    >
      <span className="que-calm-completion__marker" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

interface ExceptionResolutionProps {
  label: string;
  affectedObject: string;
  actionLabel: string;
  onResolve: () => void;
  className?: string;
}

/**
 * A focused exception expression: what happened, what is affected, and one
 * resolution path. The caller owns the actual recovery operation and its
 * loading/error handling.
 */
export function ExceptionResolution({
  label,
  affectedObject,
  actionLabel,
  onResolve,
  className,
}: ExceptionResolutionProps) {
  return (
    <div className={["que-exception-resolution", className].filter(Boolean).join(" ")} role="alert">
      <span className="que-exception-resolution__marker" aria-hidden="true">
        !
      </span>
      <div className="que-exception-resolution__copy">
        <strong>{label}</strong>
        <span>{affectedObject}</span>
      </div>
      <button type="button" className="que-exception-resolution__action" onClick={onResolve}>
        {actionLabel}
      </button>
    </div>
  );
}

interface RoleIdentityCueProps {
  roleLabel: string;
  identityLabel: string;
  className?: string;
}

/** Keeps role and identity visible during context transitions. */
export function RoleIdentityCue({ roleLabel, identityLabel, className }: RoleIdentityCueProps) {
  return (
    <span className={["que-role-identity-cue", className].filter(Boolean).join(" ")}>
      <span className="que-role-identity-cue__role">{roleLabel}</span>
      <span className="que-role-identity-cue__identity">{identityLabel}</span>
    </span>
  );
}
