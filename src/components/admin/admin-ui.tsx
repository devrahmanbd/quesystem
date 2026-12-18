/** Wave 4: shared control-plane panel primitives. */
import type { ReactNode } from "react";
import type { Section } from "@/lib/control-plane/wave3-shared";

export const inputCls = "min-h-11 rounded-lg border border-border bg-background px-3 text-sm";
export const btnCls =
  "inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm hover:bg-accent disabled:opacity-50";
export const primaryBtnCls =
  "inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm text-primary-foreground disabled:opacity-50";
export const cardCls = "rounded-xl border border-border bg-card p-4";

export function money(cents: number | null | undefined, currency = "usd"): string {
  if (cents === null || cents === undefined) return "—";
  return `${(cents / 100).toFixed(2)} ${currency.toUpperCase()}`;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString();
}

export function StateBadge({ state }: { state: Section<unknown>["state"] }) {
  const label =
    state === "healthy"
      ? "Measured"
      : state === "degraded"
        ? "Degraded"
        : state === "stale"
          ? "Stale"
          : "Unavailable";
  return (
    <span className="rounded bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
      {label}
    </span>
  );
}

export function SectionCard<T>({
  title,
  section,
  children,
}: {
  title: string;
  section: Section<T> | { state: "unavailable"; data: null; detail: string } | undefined;
  children: (data: T) => ReactNode;
}) {
  return (
    <section className={cardCls} aria-label={title}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-display text-lg">{title}</h3>
        {section && <StateBadge state={section.state} />}
      </div>
      {!section ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : section.state === "unavailable" ? (
        <p className="text-sm text-muted-foreground">{section.detail}</p>
      ) : (
        <>
          {section.detail && <p className="mb-2 text-xs text-muted-foreground">{section.detail}</p>}
          {children(section.data)}
        </>
      )}
    </section>
  );
}

export function Notice({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="status" className="rounded-lg border border-border bg-card px-3 py-2 text-sm">
      {text}
    </p>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
