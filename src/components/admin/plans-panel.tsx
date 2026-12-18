/** Wave 2 extraction from root.tsx (behaviour preserved): plans panel + editor. */
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  deletePlanAdmin,
  listPlansAdmin,
  setPlanAvailability,
  upsertPlanAdmin,
} from "@/lib/control-plans.functions";
import { Notice, SectionCard, fmtDate, money } from "./admin-ui";

type PlanRow = {
  id?: string;
  code: string;
  name: string;
  description?: string | null;
  price_cents: number;
  currency: string;
  is_active: boolean;
  highlight: boolean;
  sort_order: number;
  max_bookings_per_month: number | null;
  max_staff: number | null;
  max_forms: number | null;
  max_submissions_per_month: number | null;
  max_pages: number | null;
  max_locations: number | null;
  max_customers: number | null;
  max_branches: number | null;
  max_blog_posts: number | null;
  max_newsletter_subscribers: number | null;
  media_storage_mb: number | null;
  allow_remove_branding: boolean;
  allow_custom_domain: boolean;
  allow_white_label: boolean;
  allow_priority_support: boolean;
  billing_interval: "month" | "year" | "week" | "one_time";
  trial_days: number;
  stripe_price_id?: string | null;
  features: Record<string, boolean | string | number>;
};

const blankPlan = (): PlanRow => ({
  code: "",
  name: "",
  description: "",
  price_cents: 0,
  currency: "usd",
  is_active: true,
  highlight: false,
  sort_order: 0,
  max_bookings_per_month: null,
  max_staff: null,
  max_forms: null,
  max_submissions_per_month: null,
  max_pages: null,
  max_locations: null,
  max_customers: null,
  max_branches: null,
  max_blog_posts: null,
  max_newsletter_subscribers: null,
  media_storage_mb: null,
  allow_remove_branding: false,
  allow_custom_domain: false,
  allow_white_label: false,
  allow_priority_support: false,
  billing_interval: "month",
  trial_days: 0,
  stripe_price_id: "",
  features: {},
});

export function PlansPanel() {
  const qc = useQueryClient();
  const listAll = useServerFn(listPlansAdmin);
  const upFn = useServerFn(upsertPlanAdmin);
  const delFn = useServerFn(deletePlanAdmin);
  const availFn = useServerFn(setPlanAvailability);
  const { data } = useQuery({ queryKey: ["all-plans"], queryFn: () => listAll() });
  const plans = data?.plans;
  const [editing, setEditing] = useState<PlanRow | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const invalidate = () => qc.invalidateQueries({ queryKey: ["all-plans"] });

  const save = useMutation({
    mutationFn: (p: PlanRow & { reason?: string; confirmPricingChange?: boolean }) =>
      upFn({ data: p }),
    onSuccess: (r) => {
      invalidate();
      setEditing(null);
      setNotice(
        r.pricingChanged
          ? `Pricing changed. ${r.affected} active subscription(s) keep their previous price snapshot (grandfathered).${
              r.versioning.versioned
                ? ` New plan version ${r.versioning.version} recorded.`
                : ` ${r.versioning.detail ?? "Version snapshot unavailable."}`
            }`
          : "Plan saved and audited.",
      );
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : "Save failed"),
  });
  const del = useMutation({
    mutationFn: (id: string) => {
      const reason = prompt("Reason (audited). Referenced plans are archived, not deleted:") ?? "";
      return delFn({ data: { planId: id, reason } });
    },
    onSuccess: (r) => {
      invalidate();
      setNotice(
        r.action === "archived" ? `Archived instead of deleted: ${r.detail}` : "Plan deleted.",
      );
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : "Delete failed"),
  });
  const avail = useMutation({
    mutationFn: (v: { planId: string; action: "activate" | "deactivate" | "archive" }) => {
      const reason = prompt(`Reason to ${v.action} this plan (audited):`) ?? "";
      return availFn({ data: { ...v, reason } });
    },
    onSuccess: () => {
      invalidate();
      setNotice("Plan availability updated and audited.");
    },
    onError: (e) => setNotice(e instanceof Error ? e.message : "Update failed"),
  });

  return (
    <div className="space-y-4">
      <Notice text={notice} />
      <p className="text-sm text-muted-foreground">
        Pricing changes create a new plan version; existing subscriptions keep their price snapshot.
        Public pricing reads these same active plans.
      </p>
      <div className="flex justify-end">
        <button
          onClick={() => setEditing(blankPlan())}
          className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground"
        >
          New plan
        </button>
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {plans?.map((p) => (
          <div
            key={p.id}
            className={`rounded-xl border bg-card p-5 ${p.highlight ? "border-primary" : "border-border"}`}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs uppercase text-muted-foreground">{p.code}</p>
                <h3 className="mt-1 font-display text-xl">{p.name}</h3>
              </div>
              {!p.is_active && <span className="rounded bg-muted px-2 py-0.5 text-xs">Hidden</span>}
            </div>
            <p className="mt-2 text-2xl font-semibold">
              ${(p.price_cents / 100).toFixed(0)}
              <span className="text-sm font-normal text-muted-foreground">
                /{p.billing_interval ?? "month"}
              </span>
              {p.trial_days !== null && p.trial_days > 0 && (
                <span className="ml-2 text-xs text-primary">· {p.trial_days}d trial</span>
              )}
            </p>
            {p.description && <p className="mt-1 text-xs text-muted-foreground">{p.description}</p>}
            <ul className="mt-4 space-y-1 text-xs text-muted-foreground">
              <li>Bookings/mo: {p.max_bookings_per_month ?? "∞"}</li>
              <li>
                Staff: {p.max_staff ?? "∞"} · Branches: {p.max_branches ?? "∞"}
              </li>
              <li>
                Customers: {p.max_customers ?? "∞"} · Locations: {p.max_locations ?? "∞"}
              </li>
              <li>
                Pages: {p.max_pages ?? "∞"} · Blog: {p.max_blog_posts ?? "∞"}
              </li>
              <li>
                Forms: {p.max_forms ?? "∞"} · Submissions/mo: {p.max_submissions_per_month ?? "∞"}
              </li>
              <li>Newsletter subs: {p.max_newsletter_subscribers ?? "∞"}</li>
              <li>Media storage: {p.media_storage_mb ? `${p.media_storage_mb} MB` : "∞"}</li>
              <li className="pt-1 text-foreground/70">
                {p.allow_remove_branding ? "✓" : "·"} Remove branding{"  "}
                {p.allow_custom_domain ? "✓" : "·"} Custom domain{"  "}
                {p.allow_white_label ? "✓" : "·"} White-label{"  "}
                {p.allow_priority_support ? "✓" : "·"} Priority support
              </li>
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              {p.activeSubscriptionCount} active / {p.subscriptionCount} total subscription(s)
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {/* listAllPlans returns the plans Row (billing_interval:
                  string, features: Json, trial_days nullable); PlanRow is
                  the editor's mirror of the same row — the column only
                  ever holds the four enum values and the record features
                  the upsert writes. */}
              <button
                onClick={() => setEditing(p as unknown as PlanRow)}
                className="text-xs underline"
              >
                Edit
              </button>
              {p.is_active ? (
                <>
                  <button
                    onClick={() => avail.mutate({ planId: p.id, action: "deactivate" })}
                    className="text-xs underline"
                  >
                    Deactivate
                  </button>
                  <button
                    onClick={() => avail.mutate({ planId: p.id, action: "archive" })}
                    className="text-xs underline"
                  >
                    Archive
                  </button>
                </>
              ) : (
                <button
                  onClick={() => avail.mutate({ planId: p.id, action: "activate" })}
                  className="text-xs underline"
                >
                  Activate
                </button>
              )}
              <button
                onClick={() =>
                  confirm(`Delete plan "${p.name}"? Referenced plans will be archived instead.`) &&
                  del.mutate(p.id)
                }
                className="text-xs text-destructive underline"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>

      <SectionCard title="Plan version history" section={data?.versions}>
        {(versions) =>
          versions.length === 0 ? (
            <p className="text-sm text-muted-foreground">No plan versions recorded yet.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {versions.map((v) => (
                <li key={v.id}>
                  {plans?.find((p) => p.id === v.plan_id)?.name ?? v.plan_id.slice(0, 8)} · v
                  {v.version} · {money(v.price_cents, v.currency)} / {v.billing_interval ?? "?"} ·
                  trial {v.trial_days ?? 0}d · effective {fmtDate(v.effective_from)}
                  {v.effective_to ? ` → ${fmtDate(v.effective_to)}` : " (current)"}
                  {v.created_by ? ` · by ${v.created_by.slice(0, 8)} (reason in audit log)` : ""}
                </li>
              ))}
            </ul>
          )
        }
      </SectionCard>

      {editing && (
        <PlanEditor
          plan={editing}
          onClose={() => setEditing(null)}
          onSave={(p) => save.mutate(p)}
          saving={save.isPending}
        />
      )}
    </div>
  );
}

function PlanEditor({
  plan,
  onClose,
  onSave,
  saving,
}: {
  plan: PlanRow;
  onClose: () => void;
  onSave: (p: PlanRow & { reason?: string; confirmPricingChange?: boolean }) => void;
  saving: boolean;
}) {
  const [p, setP] = useState<PlanRow>(plan);
  const [reason, setReason] = useState("");
  const [confirmPricing, setConfirmPricing] = useState(false);
  const pricingChanged =
    !!plan.id &&
    (p.price_cents !== plan.price_cents ||
      p.currency.toLowerCase() !== plan.currency.toLowerCase() ||
      p.billing_interval !== plan.billing_interval ||
      p.trial_days !== plan.trial_days);
  const set = <K extends keyof PlanRow>(k: K, v: PlanRow[K]) => setP({ ...p, [k]: v });
  const num = (v: string): number | null => (v === "" ? null : Math.max(0, parseInt(v, 10) || 0));
  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {p.id ? "Edit plan" : "New plan"}
          </DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <L label="Code">
            <input
              className="i"
              value={p.code}
              onChange={(e) =>
                set("code", e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))
              }
            />
          </L>
          <L label="Name">
            <input className="i" value={p.name} onChange={(e) => set("name", e.target.value)} />
          </L>
          <L label="Price (cents)">
            <input
              type="number"
              className="i"
              value={p.price_cents}
              onChange={(e) => set("price_cents", parseInt(e.target.value || "0", 10))}
            />
          </L>
          <L label="Currency">
            <input
              className="i"
              value={p.currency}
              onChange={(e) => set("currency", e.target.value.toLowerCase())}
              maxLength={3}
            />
          </L>
          <L label="Sort order">
            <input
              type="number"
              className="i"
              value={p.sort_order}
              onChange={(e) => set("sort_order", parseInt(e.target.value || "0", 10))}
            />
          </L>
          <L label="Description" full>
            <textarea
              className="i h-20"
              value={p.description ?? ""}
              onChange={(e) => set("description", e.target.value)}
            />
          </L>
          <L label="Max bookings/mo">
            <input
              className="i"
              placeholder="∞"
              value={p.max_bookings_per_month ?? ""}
              onChange={(e) => set("max_bookings_per_month", num(e.target.value))}
            />
          </L>
          <L label="Max staff">
            <input
              className="i"
              placeholder="∞"
              value={p.max_staff ?? ""}
              onChange={(e) => set("max_staff", num(e.target.value))}
            />
          </L>
          <L label="Max forms">
            <input
              className="i"
              placeholder="∞"
              value={p.max_forms ?? ""}
              onChange={(e) => set("max_forms", num(e.target.value))}
            />
          </L>
          <L label="Max submissions/mo">
            <input
              className="i"
              placeholder="∞"
              value={p.max_submissions_per_month ?? ""}
              onChange={(e) => set("max_submissions_per_month", num(e.target.value))}
            />
          </L>
          <L label="Max pages">
            <input
              className="i"
              placeholder="∞"
              value={p.max_pages ?? ""}
              onChange={(e) => set("max_pages", num(e.target.value))}
            />
          </L>
          <L label="Max locations">
            <input
              className="i"
              placeholder="∞"
              value={p.max_locations ?? ""}
              onChange={(e) => set("max_locations", num(e.target.value))}
            />
          </L>
          <L label="Max customers">
            <input
              className="i"
              placeholder="∞"
              value={p.max_customers ?? ""}
              onChange={(e) => set("max_customers", num(e.target.value))}
            />
          </L>
          <L label="Max branches">
            <input
              className="i"
              placeholder="∞"
              value={p.max_branches ?? ""}
              onChange={(e) => set("max_branches", num(e.target.value))}
            />
          </L>
          <L label="Max blog posts">
            <input
              className="i"
              placeholder="∞"
              value={p.max_blog_posts ?? ""}
              onChange={(e) => set("max_blog_posts", num(e.target.value))}
            />
          </L>
          <L label="Max newsletter subscribers">
            <input
              className="i"
              placeholder="∞"
              value={p.max_newsletter_subscribers ?? ""}
              onChange={(e) => set("max_newsletter_subscribers", num(e.target.value))}
            />
          </L>
          <L label="Media storage (MB)">
            <input
              className="i"
              placeholder="∞"
              value={p.media_storage_mb ?? ""}
              onChange={(e) => set("media_storage_mb", num(e.target.value))}
            />
          </L>
          <L label="Billing interval">
            <select
              className="i"
              value={p.billing_interval}
              onChange={(e) =>
                set("billing_interval", e.target.value as PlanRow["billing_interval"])
              }
            >
              <option value="month">Monthly</option>
              <option value="year">Yearly</option>
              <option value="week">Weekly</option>
              <option value="one_time">One-time</option>
            </select>
          </L>
          <L label="Trial days">
            <input
              type="number"
              className="i"
              value={p.trial_days}
              onChange={(e) => set("trial_days", parseInt(e.target.value || "0", 10))}
            />
          </L>
          <L label="Stripe price ID" full>
            <input
              className="i"
              placeholder="price_xxx"
              value={p.stripe_price_id ?? ""}
              onChange={(e) => set("stripe_price_id", e.target.value)}
            />
          </L>
          <div className="sm:col-span-2 grid grid-cols-2 gap-2 rounded border border-border p-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={p.allow_remove_branding}
                onChange={(e) => set("allow_remove_branding", e.target.checked)}
              />
              Allow remove branding
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={p.allow_custom_domain}
                onChange={(e) => set("allow_custom_domain", e.target.checked)}
              />
              Allow custom domain
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={p.allow_white_label}
                onChange={(e) => set("allow_white_label", e.target.checked)}
              />
              White-label
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={p.allow_priority_support}
                onChange={(e) => set("allow_priority_support", e.target.checked)}
              />
              Priority support
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={p.is_active}
              onChange={(e) => set("is_active", e.target.checked)}
            />
            Active
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={p.highlight}
              onChange={(e) => set("highlight", e.target.checked)}
            />
            Featured
          </label>

          <L label="Feature flags JSON" full>
            <textarea
              className="i h-24 font-mono text-xs"
              defaultValue={JSON.stringify(p.features ?? {}, null, 2)}
              onBlur={(e) => {
                try {
                  set("features", JSON.parse(e.target.value || "{}"));
                } catch {
                  /* ignore */
                }
              }}
            />
          </L>
        </div>
        {pricingChanged && (
          <div className="mt-4 space-y-2 rounded border border-border p-3 text-sm">
            <p className="font-medium">Pricing change</p>
            <p className="text-muted-foreground">
              Existing subscriptions keep their current price snapshot; only new subscriptions get
              the new terms. A new plan version is recorded with who/why/when.
            </p>
            <label className="block">
              <span className="mb-1 block text-xs text-muted-foreground">Reason (required)</span>
              <input className="i" value={reason} onChange={(e) => setReason(e.target.value)} />
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={confirmPricing}
                onChange={(e) => setConfirmPricing(e.target.checked)}
              />
              I confirm this pricing change and grandfathering of existing subscriptions.
            </label>
          </div>
        )}
        <DialogFooter className="mt-5">
          <button onClick={onClose} className="rounded border border-border px-4 py-2 text-sm">
            Cancel
          </button>
          <button
            onClick={() =>
              onSave({ ...p, reason: reason || undefined, confirmPricingChange: confirmPricing })
            }
            disabled={saving}
            className="rounded bg-primary px-4 py-2 text-sm text-primary-foreground"
          >
            {saving ? "Saving…" : "Save plan"}
          </button>
        </DialogFooter>
        <style>{`.i{width:100%;border:1px solid hsl(var(--border));background:hsl(var(--background));padding:0.4rem 0.6rem;border-radius:.375rem;font-size:.875rem}`}</style>
      </DialogContent>
    </Dialog>
  );
}

function L({ label, full, children }: { label: string; full?: boolean; children: ReactNode }) {
  return (
    <label className={`block ${full ? "sm:col-span-2" : ""}`}>
      <span className="mb-1 block text-xs text-muted-foreground">{label}</span>
      {children}
    </label>
  );
}
