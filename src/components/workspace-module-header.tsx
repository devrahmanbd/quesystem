/**
 * Workspace module header — the one header language for workspace modules.
 *
 * Workspace Design contract: eyebrow in Manrope 13/400 sentence case
 * (omitted when it would duplicate the title), Sora 30/700 title, Manrope
 * 14/400 description, mono 14/500 only for the count. One primary action at
 * most; the header answers what this module is and what is in it, never a
 * KPI strip. Modules that predate this language keep their own headers
 * until they are rebuilt — new and touched modules use this one.
 */
import type { ReactNode } from "react";

export function WorkspaceModuleHeader({
  eyebrow,
  title,
  description,
  countLabel,
  actions,
}: {
  /** Optional eyebrow: omit it when it would duplicate the title
   * (e.g. Customers / Customers). No eyebrow renders at all then. */
  eyebrow?: string;
  title: string;
  description?: string;
  /** Mono count, e.g. "12 customers". Rendered only when provided. */
  countLabel?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="workspace-module-header">
      <div className="workspace-module-header__text">
        {eyebrow ? <p className="workspace-module-header__eyebrow">{eyebrow}</p> : null}
        <h1 className="workspace-module-header__title">
          {title}
          {countLabel ? (
            <span className="workspace-module-header__count" aria-label={countLabel}>
              {countLabel}
            </span>
          ) : null}
        </h1>
        {description ? <p className="workspace-module-header__description">{description}</p> : null}
      </div>
      {actions ? <div className="workspace-module-header__actions">{actions}</div> : null}
    </header>
  );
}
