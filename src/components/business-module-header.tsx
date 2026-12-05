import type { ReactNode } from "react";
import { Plus } from "@/components/icons";
import "./business-modules.css";

export function BusinessModuleHeader({
  title,
  description,
  summary,
  action,
  onAction,
  expanded,
}: {
  title: string;
  description: string;
  summary: ReactNode;
  action?: string;
  onAction: () => void;
  expanded?: boolean;
}) {
  return (
    <header className="business-module-header">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && (
        <button
          type="button"
          className="workspace-button workspace-button--primary"
          onClick={onAction}
          aria-expanded={expanded}
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> {action}
        </button>
      )}
      {summary && <dl className="business-module-summary">{summary}</dl>}
    </header>
  );
}
