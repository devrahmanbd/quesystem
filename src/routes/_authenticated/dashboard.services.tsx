import type { BookingQuestion } from "@/lib/booking-questions";
import { getMyCompany } from "@/lib/companies.functions";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { Trash2, Plus, Save } from "@/components/icons";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ArrowDown, ArrowUp, ChevronDown, Search, X } from "../../components/icons";
import { listMyServices, upsertMyService, deleteMyService } from "@/lib/services.functions";
import { formatServiceMoney, serviceDepositLabel } from "@/lib/service-deposit";
import { listMyStaff } from "@/lib/staff.functions";
import { SeoPanel } from "@/components/seo/SeoPanel";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_COMPANY,
  LOCAL_VISUAL_SERVICES,
} from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated/dashboard/services")({
  component: Services,
});

type Row = {
  id?: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price_cents: number;
  is_active: boolean;
  sort_order: number;
  buffer_before_min: number;
  buffer_after_min: number;
  capacity: number;
  is_recurring: boolean;
  recurrence_rule: string | null;
  cancellation_window_hours: number;
  min_notice_minutes: number;
  booking_window_days: number;
  is_event: boolean;
  event_start_at: string | null;
  event_end_at: string | null;
  allow_group: boolean;
  max_party_size: number;
  assignment_mode: "single" | "round_robin" | "collective";
  assigned_staff_ids: string[];
  daily_booking_cap: number;
  weekly_booking_cap: number;
  booking_questions: BookingQuestion[];
  // Persisted deposit rule (services.deposit_amount_cents /
  // deposit_percent). Display-only: no editor writes these yet —
  // deposits are deferred — so they read 0/"None" for real services.
  deposit_amount_cents: number;
  deposit_percent: number;
};

function getServiceValidationErrors(service: Row) {
  const errors: string[] = [];
  if (!service.name.trim()) errors.push("Add a service name before saving.");
  if (
    !Number.isFinite(service.duration_minutes) ||
    service.duration_minutes < 5 ||
    service.duration_minutes > 480
  )
    errors.push("Duration must be between 5 and 480 minutes.");
  if (!Number.isFinite(service.price_cents) || service.price_cents < 0)
    errors.push("Price cannot be negative.");
  if (!Number.isFinite(service.capacity) || service.capacity < 1)
    errors.push("Capacity must be at least one.");
  if (service.is_event && (!service.event_start_at || !service.event_end_at))
    errors.push("Add a start and end time for an event service.");
  if (
    service.is_event &&
    service.event_start_at &&
    service.event_end_at &&
    new Date(service.event_end_at) <= new Date(service.event_start_at)
  )
    errors.push("Event end time must be after the start time.");
  const questionIds = service.booking_questions
    .map((question) => question.id.trim())
    .filter(Boolean);
  if (service.booking_questions.some((question) => !question.id.trim() || !question.label.trim()))
    errors.push("Each booking question needs both a key and customer-facing label.");
  if (new Set(questionIds).size !== questionIds.length)
    errors.push("Booking question keys must be unique.");
  if (
    service.booking_questions.some(
      (question) => question.type === "select" && !(question.options ?? []).length,
    )
  )
    errors.push("Select booking questions need at least one option.");
  if (
    service.booking_questions.some(
      (question) =>
        question.visibleIf?.questionId && !questionIds.includes(question.visibleIf.questionId),
    )
  )
    errors.push("Conditional questions must reference an existing question key.");
  return errors;
}

const emptyRow: Row = {
  name: "",
  description: "",
  duration_minutes: 30,
  price_cents: 0,
  is_active: true,
  sort_order: 0,
  buffer_before_min: 0,
  buffer_after_min: 0,
  capacity: 1,
  is_recurring: false,
  recurrence_rule: null,
  cancellation_window_hours: 24,
  min_notice_minutes: 0,
  booking_window_days: 60,
  is_event: false,
  event_start_at: null,
  event_end_at: null,
  allow_group: false,
  max_party_size: 1,
  assignment_mode: "single",
  assigned_staff_ids: [],
  daily_booking_cap: 0,
  weekly_booking_cap: 0,
  booking_questions: [],
  deposit_amount_cents: 0,
  deposit_percent: 0,
};

function ServicesSkeleton() {
  return (
    <section
      className="workspace-services-skeleton"
      aria-busy="true"
      aria-label="Loading service catalogue"
    >
      <div className="workspace-skeleton h-8 w-44" />
      <div className="workspace-skeleton h-11 w-full" />
      <div className="space-y-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="workspace-skeleton h-24" />
        ))}
      </div>
    </section>
  );
}

function Services() {
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const router = useRouter();
  const list = useServerFn(listMyServices);
  const getCompany = useServerFn(getMyCompany);
  const { data: queriedCompany } = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getCompany(),
    enabled: !isLocalVisualFixture,
    staleTime: 60_000,
  });
  const company = isLocalVisualFixture ? LOCAL_VISUAL_COMPANY : queriedCompany;
  const currency = company?.default_currency?.toUpperCase();
  const upsert = useServerFn(upsertMyService);
  const del = useServerFn(deleteMyService);
  const qc = useQueryClient();
  const {
    data: queriedRows = [],
    error: queryError,
    isLoading: queryLoading,
    refetch: refetchServices,
  } = useQuery({
    queryKey: ["my-services"],
    queryFn: () => list(),
    enabled: !isLocalVisualFixture,
    staleTime: 30_000,
    retry: 1,
  });
  // DEV-only fixture: populated catalogue specimen; mutations stay disabled.
  const rows = isLocalVisualFixture ? LOCAL_VISUAL_SERVICES : queriedRows;
  const error = isLocalVisualFixture ? null : queryError;
  const isLoading = isLocalVisualFixture ? false : queryLoading;

  const [draft, setDraft] = useState<Row>(emptyRow);
  const [isCreating, setIsCreating] = useState(false);
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const deferredSearchQuery = useDeferredValue(searchQuery.trim().toLowerCase());

  async function refreshServiceViews() {
    const [catalog] = await Promise.all([
      refetchServices(),
      qc.invalidateQueries({ queryKey: ["slots"] }),
      qc.invalidateQueries({ queryKey: ["operator-reschedule-slots"] }),
      router.invalidate(),
    ]);
    return catalog;
  }

  const save = useMutation({
    mutationFn: (row: Row) => upsert({ data: row }),
    onSuccess: async (result, row) => {
      const catalog = await refreshServiceViews();
      const stored = catalog.data?.find((service) => service.id === result.id);
      if (
        catalog.isError ||
        !stored ||
        stored.name !== result.name ||
        stored.is_active !== result.is_active ||
        stored.duration_minutes !== result.duration_minutes ||
        stored.price_cents !== result.price_cents
      ) {
        toast.error(
          "Could not verify the saved service. Reload the catalogue before trying again.",
        );
      } else {
        toast.success(row.id ? "Service updated" : "Service created");
      }
      if (!row.id) {
        setDraft(emptyRow);
        setIsCreating(false);
      }
    },
    onError: (error) => {
      const quota = error instanceof Error && /Plan limit reached for services/.test(error.message);
      toast.error(
        quota
          ? "Your plan’s service limit has been reached."
          : "We couldn’t save that service. Please try again.",
      );
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: async (_, id) => {
      const catalog = await refreshServiceViews();
      if (catalog.isError || catalog.data?.some((service) => service.id === id)) {
        toast.error("Could not verify deletion. Reload the catalogue before trying again.");
      } else {
        toast.success("Service deleted");
      }
    },
    onError: () => toast.error("We couldn’t delete that service. Please try again."),
  });

  const draftErrors = getServiceValidationErrors(draft);
  const filteredRows = useMemo(
    () =>
      (rows as unknown as Row[]).filter((service) => {
        if (statusFilter === "active" && !service.is_active) return false;
        if (statusFilter === "inactive" && service.is_active) return false;
        if (!deferredSearchQuery) return true;
        return [service.name, service.description]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(deferredSearchQuery);
      }),
    [rows, statusFilter, deferredSearchQuery],
  );

  if (error) throw error;
  if (isLoading) return <ServicesSkeleton />;

  return (
    <div className="workspace-services business-module ws-services-page">
      {/* Stitch directory header: title, active-count subtitle, and the
          end-aligned Add service action. */}
      <header className="workspace-page-header ws-services-header">
        <div className="ws-services-header__title">
          <h1 className="workspace-page-title">Services</h1>
          <p className="ws-services-subtitle">
            {rows.filter((row) => row.is_active).length} active bookable{" "}
            {rows.filter((row) => row.is_active).length === 1 ? "service" : "services"} · Duration,
            buffer, and deposit rules
          </p>
        </div>
        <button
          type="button"
          className="workspace-button workspace-button--primary"
          onClick={() => setIsCreating(true)}
          disabled={isLocalVisualFixture}
        >
          Add service
        </button>
      </header>

      {/* Filter card: the reference has none, but search + status
          filtering are real catalogue functions, so they stay in the
          same 66px directory filter card as Bookings/Customers. */}
      <section
        className="workspace-service-controls ws-services-filters"
        aria-label="Find services"
      >
        <div className="ws-services-filters__row">
          <label className="ws-services-search">
            <Search size={16} strokeWidth={1.8} aria-hidden="true" />
            <span className="sr-only">Search services</span>
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search service name or description"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear service search"
              >
                <X size={16} strokeWidth={2} aria-hidden="true" />
              </button>
            )}
          </label>
          <div className="workspace-filter-chips" role="group" aria-label="Service status filter">
            {(["all", "active", "inactive"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                aria-pressed={statusFilter === status}
                className={`workspace-filter-chip ${statusFilter === status ? "is-active" : ""}`}
              >
                {status === "all" ? "All" : status === "active" ? "Active" : "Paused"}
              </button>
            ))}
          </div>
          <span className="ws-services-filters__showing">
            Showing {filteredRows.length} of {rows.length}
          </span>
        </div>
      </section>

      <Sheet
        open={isCreating}
        onOpenChange={(value) => {
          if (!save.isPending) setIsCreating(value);
        }}
      >
        <SheetContent className="business-module-editor">
          <SheetHeader>
            <SheetTitle>New service</SheetTitle>
            <SheetDescription>
              Configure pricing, scheduling, staff assignments and booking questions.
            </SheetDescription>
          </SheetHeader>
          <ServiceForm value={draft} onChange={setDraft} errors={draftErrors} />
          <div className="workspace-service-editor__actions">
            <button
              type="button"
              onClick={() => save.mutate(draft)}
              disabled={save.isPending || draftErrors.length > 0}
              className="workspace-button workspace-button--primary"
            >
              <Save className="h-4 w-4" aria-hidden="true" />{" "}
              {save.isPending && !save.variables?.id ? "Creating…" : "Create service"}
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft(emptyRow);
                setIsCreating(false);
              }}
              className="workspace-button workspace-button--secondary"
            >
              Cancel
            </button>
          </div>
        </SheetContent>
      </Sheet>

      {rows.length === 0 && !isCreating && (
        <section className="workspace-bookings-empty" aria-labelledby="service-empty-title">
          <Plus className="h-5 w-5" aria-hidden="true" />
          <div>
            <h2 id="service-empty-title">No services yet</h2>
            <p>Create your first service to make it available on your public booking page.</p>
          </div>
          <button
            type="button"
            onClick={() => setIsCreating(true)}
            className="workspace-button workspace-button--secondary"
          >
            Create service
          </button>
        </section>
      )}
      {rows.length > 0 && filteredRows.length === 0 && (
        <section className="workspace-bookings-empty" aria-labelledby="service-filter-empty-title">
          <Search className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          <div>
            <h2 id="service-filter-empty-title">No services match these filters</h2>
            <p>Adjust your search or service status filter to continue.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setStatusFilter("all");
            }}
            className="workspace-button workspace-button--secondary"
          >
            Clear filters
          </button>
        </section>
      )}
      {/* Directory ledger: Service, Duration, Buffer, Price, Deposit,
          Assigned staff, Status, Edit. The reference Code column is
          omitted — services has no persisted code/SKU field, and a
          derived code would be invented data. Deposit restates the
          persisted deposit_amount_cents / deposit_percent. */}
      {filteredRows.length > 0 && (
        <section className="ws-services-directory" aria-label="Service catalogue">
          <table>
            <thead>
              <tr>
                <th scope="col">Service</th>
                <th scope="col">Duration</th>
                <th scope="col">Buffer</th>
                <th scope="col">Price</th>
                <th scope="col">Deposit</th>
                <th scope="col">Assigned staff</th>
                <th scope="col">Status</th>
                <th scope="col" className="ws-services-edit-head">
                  Edit
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((service) => (
                <ServiceRow
                  key={service.id}
                  row={service}
                  currency={currency}
                  onSave={save.mutate}
                  onDelete={(id) => remove.mutate(id)}
                  saving={save.isPending && save.variables?.id === service.id}
                  deleting={remove.isPending && remove.variables === service.id}
                />
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

function ServiceRow({
  row,
  currency,
  onSave,
  onDelete,
  saving,
  deleting,
}: {
  row: Row;
  currency?: string;
  onSave: (r: Row) => void;
  onDelete: (id: string) => void;
  saving: boolean;
  deleting: boolean;
}) {
  const [v, setV] = useState<Row>(row);
  const [isExpanded, setIsExpanded] = useState(false);
  const [showSeo, setShowSeo] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const validationErrors = getServiceValidationErrors(v);
  const editorId = `service-editor-${row.id}`;
  const price = formatServiceMoney(row.price_cents, currency);
  const deposit = serviceDepositLabel(row, currency);
  const openEditor = () => {
    setV(row);
    setIsConfirmingDelete(false);
    setIsExpanded(true);
  };

  return (
    <>
      <tr data-service-row onClick={openEditor}>
        <td className="ws-services-service">
          <span className="ws-services-name">{row.name || "Untitled service"}</span>
          {row.description && <span className="ws-services-description">{row.description}</span>}
        </td>
        <td className="ws-services-duration">
          <span className="ws-services-mobile-label">Duration</span>
          {row.duration_minutes} min
        </td>
        <td className="ws-services-buffer">
          <span className="ws-services-mobile-label">Buffer</span>
          {row.buffer_before_min + row.buffer_after_min} min
        </td>
        <td className="ws-services-price">
          <span className="ws-services-mobile-label">Price</span>
          {price}
        </td>
        <td className={deposit === "None" ? "ws-services-deposit is-none" : "ws-services-deposit"}>
          <span className="ws-services-mobile-label">Deposit</span>
          {deposit}
        </td>
        <td className="ws-services-staff">
          <span className="ws-services-mobile-label">Assigned staff</span>
          {row.assigned_staff_ids.length
            ? `${row.assigned_staff_ids.length} staff`
            : "All eligible"}
        </td>
        <td className="ws-services-status-cell">
          <span className={`ws-services-status ${row.is_active ? "is-active" : "is-paused"}`}>
            {row.is_active ? "Active" : "Paused"}
          </span>
        </td>
        <td className="ws-services-edit-cell">
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              openEditor();
            }}
            aria-label={`Edit ${row.name || "untitled service"}`}
            aria-expanded={isExpanded}
            aria-controls={editorId}
            className="ws-services-edit"
          >
            Edit
          </button>
        </td>
      </tr>

      <Sheet
        open={isExpanded}
        onOpenChange={(value) => {
          if (!saving && !deleting) setIsExpanded(value);
        }}
      >
        <SheetContent id={editorId} className="business-module-editor">
          <SheetHeader>
            <SheetTitle>Edit service</SheetTitle>
            <SheetDescription>
              Configure pricing, scheduling, staff assignments and booking questions.
            </SheetDescription>
          </SheetHeader>
          <ServiceForm value={v} onChange={setV} errors={validationErrors} />
          <div className="workspace-service-card__actions">
            <button
              type="button"
              onClick={() => onSave(v)}
              disabled={saving || validationErrors.length > 0 || isLocalVisualDashboardFixture()}
              className="workspace-button workspace-button--primary"
            >
              <Save className="h-4 w-4" aria-hidden="true" /> {saving ? "Saving…" : "Save changes"}
            </button>
            {!isConfirmingDelete ? (
              <button
                type="button"
                onClick={() => setIsConfirmingDelete(true)}
                className="workspace-button workspace-button--danger"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Delete
              </button>
            ) : (
              <div className="workspace-service-card__delete-confirm" role="alert">
                <span>Delete this service permanently?</span>
                <button
                  type="button"
                  onClick={() => v.id && onDelete(v.id)}
                  disabled={deleting || isLocalVisualDashboardFixture()}
                  className="workspace-button workspace-button--danger"
                >
                  {deleting ? "Deleting…" : "Delete service"}
                </button>
                <button
                  type="button"
                  onClick={() => setIsConfirmingDelete(false)}
                  disabled={deleting || isLocalVisualDashboardFixture()}
                  className="workspace-button workspace-button--secondary"
                >
                  Cancel
                </button>
              </div>
            )}
            {v.id && (
              <button
                type="button"
                onClick={() => setShowSeo((current) => !current)}
                aria-expanded={showSeo}
                className="workspace-button workspace-button--secondary ml-auto"
              >
                {showSeo ? "Hide SEO" : "SEO details"}
              </button>
            )}
          </div>
          {showSeo && v.id && (
            <div className="workspace-service-card__seo">
              <SeoPanel
                entityType="service"
                entityId={v.id}
                liveTitle={v.name}
                liveDescription={v.description ?? ""}
                liveSlug={v.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}
                liveContent={v.description ?? ""}
                defaultSchemaType="Service"
              />
            </div>
          )}
        </SheetContent>
      </Sheet>
    </>
  );
}

const inp =
  "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none";
function ServiceForm({
  value,
  onChange,
  errors = [],
}: {
  value: Row;
  onChange: (r: Row) => void;
  errors?: string[];
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {errors.length > 0 && (
        <div className="service-form-validation sm:col-span-2" role="alert">
          <strong>Review service settings</strong>
          <ul>
            {errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}
      <h3 className="font-semibold sm:col-span-2">Service identity</h3>
      <label className="sm:col-span-2">
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Name</span>
        <input
          className={inp}
          aria-invalid={errors.some((error) => error.includes("service name")) || undefined}
          value={value.name}
          onChange={(e) => onChange({ ...value, name: e.target.value })}
        />
      </label>
      <label className="sm:col-span-2">
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Description</span>
        <textarea
          rows={2}
          className={inp}
          value={value.description ?? ""}
          onChange={(e) => onChange({ ...value, description: e.target.value })}
        />
      </label>
      <h3 className="border-t border-border pt-4 font-semibold sm:col-span-2">
        Price and duration
      </h3>
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">
          Duration (min)
        </span>
        <input
          type="number"
          min={5}
          max={480}
          className={inp}
          aria-invalid={errors.some((error) => error.includes("Duration")) || undefined}
          value={value.duration_minutes}
          onChange={(e) => onChange({ ...value, duration_minutes: Number(e.target.value) })}
        />
      </label>
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Price</span>
        <input
          type="number"
          min={0}
          step="0.01"
          inputMode="decimal"
          className={inp}
          aria-invalid={errors.some((error) => error.includes("Price")) || undefined}
          value={value.price_cents / 100}
          onChange={(e) =>
            onChange({ ...value, price_cents: Math.round(Number(e.target.value) * 100) })
          }
        />
      </label>
      <h3 className="border-t border-border pt-4 font-semibold sm:col-span-2">
        Visibility and order
      </h3>
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Sort</span>
        <input
          type="number"
          min={0}
          className={inp}
          value={value.sort_order}
          onChange={(e) => onChange({ ...value, sort_order: Number(e.target.value) })}
        />
      </label>
      <label className="flex items-center gap-2 self-end pb-2">
        <input
          type="checkbox"
          checked={value.is_active}
          onChange={(e) => onChange({ ...value, is_active: e.target.checked })}
          className="h-4 w-4"
        />
        <span className="text-sm">Active</span>
      </label>

      <details className="service-form-section sm:col-span-2">
        <summary>
          <span>
            <strong>Advanced scheduling</strong>
            <small>Buffers, capacity, recurrence, group bookings, and events</small>
          </span>
          <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" />
        </summary>
        <div className="service-form-section__body grid gap-4 sm:grid-cols-2">
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Buffer before (min)
            </span>
            <input
              type="number"
              min={0}
              max={240}
              className={inp}
              value={value.buffer_before_min}
              onChange={(e) => onChange({ ...value, buffer_before_min: Number(e.target.value) })}
            />
          </label>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Buffer after (min)
            </span>
            <input
              type="number"
              min={0}
              max={240}
              className={inp}
              value={value.buffer_after_min}
              onChange={(e) => onChange({ ...value, buffer_after_min: Number(e.target.value) })}
            />
          </label>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Capacity (group size)
            </span>
            <input
              type="number"
              min={1}
              max={500}
              className={inp}
              value={value.capacity}
              onChange={(e) => onChange({ ...value, capacity: Number(e.target.value) })}
            />
          </label>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Cancellation window (hours)
            </span>
            <input
              type="number"
              min={0}
              max={720}
              className={inp}
              value={value.cancellation_window_hours}
              onChange={(e) =>
                onChange({ ...value, cancellation_window_hours: Number(e.target.value) })
              }
            />
          </label>
          <label className="sm:col-span-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={value.is_recurring}
              onChange={(e) => onChange({ ...value, is_recurring: e.target.checked })}
              className="h-4 w-4"
            />
            <span className="text-sm">Recurring service</span>
          </label>
          {value.is_recurring && (
            <label className="sm:col-span-2">
              <span className="text-xs uppercase tracking-widest text-muted-foreground">
                Recurrence rule (RRULE / human)
              </span>
              <input
                className={inp}
                placeholder="e.g. FREQ=WEEKLY;BYDAY=MO,WE,FR"
                value={value.recurrence_rule ?? ""}
                onChange={(e) => onChange({ ...value, recurrence_rule: e.target.value || null })}
              />
            </label>
          )}

          <label className="sm:col-span-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={value.allow_group}
              onChange={(e) => onChange({ ...value, allow_group: e.target.checked })}
              className="h-4 w-4"
            />
            <span className="text-sm">Allow group bookings (party size &gt; 1)</span>
          </label>
          {value.allow_group && (
            <label>
              <span className="text-xs uppercase tracking-widest text-muted-foreground">
                Max party size
              </span>
              <input
                type="number"
                min={1}
                max={500}
                className={inp}
                value={value.max_party_size}
                onChange={(e) => onChange({ ...value, max_party_size: Number(e.target.value) })}
              />
            </label>
          )}

          <label className="sm:col-span-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={value.is_event}
              onChange={(e) => onChange({ ...value, is_event: e.target.checked })}
              className="h-4 w-4"
            />
            <span className="text-sm">Event (fixed date/time, ticketed capacity)</span>
          </label>
          {value.is_event && (
            <>
              <label>
                <span className="text-xs uppercase tracking-widest text-muted-foreground">
                  Event starts
                </span>
                <input
                  type="datetime-local"
                  className={inp}
                  value={value.event_start_at?.slice(0, 16) ?? ""}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      event_start_at: e.target.value
                        ? new Date(e.target.value).toISOString()
                        : null,
                    })
                  }
                />
              </label>
              <label>
                <span className="text-xs uppercase tracking-widest text-muted-foreground">
                  Event ends
                </span>
                <input
                  type="datetime-local"
                  className={inp}
                  value={value.event_end_at?.slice(0, 16) ?? ""}
                  onChange={(e) =>
                    onChange({
                      ...value,
                      event_end_at: e.target.value ? new Date(e.target.value).toISOString() : null,
                    })
                  }
                />
              </label>
            </>
          )}
        </div>
      </details>

      <div className="sm:col-span-2 border-t pt-4 mt-2">
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
          Scheduling guardrails
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Minimum notice (min)
            </span>
            <input
              type="number"
              min={0}
              max={20160}
              className={inp}
              value={value.min_notice_minutes}
              onChange={(e) => onChange({ ...value, min_notice_minutes: Number(e.target.value) })}
            />
          </label>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Booking window (days ahead)
            </span>
            <input
              type="number"
              min={1}
              max={365}
              className={inp}
              value={value.booking_window_days}
              onChange={(e) => onChange({ ...value, booking_window_days: Number(e.target.value) })}
            />
          </label>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Daily booking cap (0 = no cap)
            </span>
            <input
              type="number"
              min={0}
              className={inp}
              value={value.daily_booking_cap}
              onChange={(e) => onChange({ ...value, daily_booking_cap: Number(e.target.value) })}
            />
          </label>
          <label>
            <span className="text-xs uppercase tracking-widest text-muted-foreground">
              Weekly booking cap (0 = no cap)
            </span>
            <input
              type="number"
              min={0}
              className={inp}
              value={value.weekly_booking_cap}
              onChange={(e) => onChange({ ...value, weekly_booking_cap: Number(e.target.value) })}
            />
          </label>
        </div>
      </div>

      <div className="sm:col-span-2 border-t pt-4">
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
          Team assignment
        </p>
        <label>
          <span className="text-xs uppercase tracking-widest text-muted-foreground">
            Assignment mode
          </span>
          <select
            className={inp}
            value={value.assignment_mode}
            onChange={(e) =>
              onChange({ ...value, assignment_mode: e.target.value as Row["assignment_mode"] })
            }
          >
            <option value="single">Single (booker picks staff)</option>
            <option value="round_robin">Round-robin (least busy)</option>
            <option value="collective">Collective (whole team required)</option>
          </select>
        </label>
        <TeamSelector
          value={value.assigned_staff_ids}
          onChange={(ids) => onChange({ ...value, assigned_staff_ids: ids })}
        />
      </div>

      <div className="sm:col-span-2 border-t pt-4">
        <p className="text-xs uppercase tracking-widest text-muted-foreground mb-3">
          Booking questions
        </p>
        <QuestionsBuilder
          value={value.booking_questions}
          onChange={(q) => onChange({ ...value, booking_questions: q })}
        />
      </div>
    </div>
  );
}

function TeamSelector({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const fetchStaff = useServerFn(listMyStaff);
  const q = useQuery({
    queryKey: ["staff"],
    queryFn: () => fetchStaff(),
    staleTime: 60_000,
    retry: 1,
  });
  const staff = (q.data ?? []) as Array<{ id: string; display_name: string }>;
  if (q.isLoading)
    return (
      <div className="workspace-team-selector__pending" aria-busy="true">
        <span className="workspace-skeleton h-9 w-full" />
        <span className="workspace-skeleton h-9 w-full" />
      </div>
    );
  if (q.error)
    return (
      <div className="workspace-team-selector__error" role="alert">
        <span>We couldn’t load your team members.</span>
        <button
          type="button"
          onClick={() => void q.refetch()}
          className="workspace-button workspace-button--secondary"
        >
          Try again
        </button>
      </div>
    );
  if (!staff.length)
    return <p className="mt-2 text-xs text-muted-foreground">Add staff first to assign teams.</p>;
  return (
    <div className="mt-3 grid gap-2 sm:grid-cols-2">
      {staff.map((s) => {
        const on = value.includes(s.id);
        return (
          <label
            key={s.id}
            className="flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
          >
            <input
              type="checkbox"
              checked={on}
              onChange={(e) =>
                onChange(e.target.checked ? [...value, s.id] : value.filter((x) => x !== s.id))
              }
            />
            {s.display_name}
          </label>
        );
      })}
    </div>
  );
}

function QuestionsBuilder({
  value,
  onChange,
}: {
  value: BookingQuestion[];
  onChange: (q: BookingQuestion[]) => void;
}) {
  const questionErrors = useMemo(() => {
    const keys = value.map((question) => question.id.trim()).filter(Boolean);
    return {
      duplicates: new Set(keys).size !== keys.length,
      incomplete: value.some((question) => !question.id.trim() || !question.label.trim()),
      invalidSelect: value.some(
        (question) => question.type === "select" && !(question.options ?? []).length,
      ),
    };
  }, [value]);
  const add = () => {
    const suffix = value.length + 1;
    onChange([
      ...value,
      { id: `question_${suffix}`, label: "New question", type: "text", required: false },
    ]);
  };
  const update = (index: number, patch: Partial<BookingQuestion>) =>
    onChange(
      value.map((question, current) => (current === index ? { ...question, ...patch } : question)),
    );
  const remove = (index: number) => onChange(value.filter((_, current) => current !== index));
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= value.length) return;
    const next = [...value];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  return (
    <section className="question-builder" aria-labelledby="booking-questions-title">
      <header className="question-builder__header">
        <div>
          <p className="workspace-eyebrow">Booking questions</p>
          <h3 id="booking-questions-title">Ask only what you need</h3>
          <p>Questions appear on the public booking form in this order.</p>
        </div>
        <button
          type="button"
          onClick={add}
          className="workspace-button workspace-button--secondary"
        >
          Add question
        </button>
      </header>
      {(questionErrors.duplicates || questionErrors.incomplete || questionErrors.invalidSelect) && (
        <div className="service-form-validation" role="alert">
          <strong>Review booking questions</strong>
          <ul>
            {questionErrors.incomplete && (
              <li>Every question needs a unique key and customer-facing label.</li>
            )}
            {questionErrors.duplicates && <li>Question keys must be unique.</li>}
            {questionErrors.invalidSelect && <li>Select questions need one or more options.</li>}
          </ul>
        </div>
      )}
      {value.length === 0 ? (
        <div className="question-builder__empty">
          <p>No extra booking questions yet.</p>
          <button
            type="button"
            onClick={add}
            className="workspace-button workspace-button--secondary"
          >
            Add your first question
          </button>
        </div>
      ) : (
        <ol className="question-builder__list">
          {value.map((question, index) => {
            const questionId = `booking-question-${index}`;
            return (
              <li key={`${question.id}-${index}`} className="question-builder__item">
                <details open={index === 0} className="question-builder__details">
                  <summary>
                    <span className="question-builder__number">{index + 1}</span>
                    <span className="min-w-0 flex-1">
                      <strong>{question.label || "Untitled question"}</strong>
                      <small>
                        {question.type}
                        {question.required ? " · required" : " · optional"}
                      </small>
                    </span>
                    <ChevronDown size={16} strokeWidth={1.8} aria-hidden="true" />
                  </summary>
                  <div id={questionId} className="question-builder__body">
                    <div className="grid gap-3 sm:grid-cols-4">
                      <label>
                        <span>Key</span>
                        <input
                          className={inp}
                          aria-invalid={
                            !question.id.trim() || questionErrors.duplicates || undefined
                          }
                          value={question.id}
                          onChange={(event) =>
                            update(index, {
                              id: event.target.value.replace(/[^a-zA-Z0-9_]/g, "_"),
                            })
                          }
                        />
                      </label>
                      <label className="sm:col-span-2">
                        <span>Question shown to customers</span>
                        <input
                          className={inp}
                          aria-invalid={!question.label.trim() || undefined}
                          value={question.label}
                          onChange={(event) => update(index, { label: event.target.value })}
                        />
                      </label>
                      <label>
                        <span>Answer type</span>
                        <select
                          className={inp}
                          value={question.type}
                          onChange={(event) =>
                            update(index, {
                              type: event.target.value as BookingQuestion["type"],
                              options:
                                event.target.value === "select" ? question.options : undefined,
                            })
                          }
                        >
                          <option value="text">Short text</option>
                          <option value="textarea">Long text</option>
                          <option value="select">Select list</option>
                          <option value="checkbox">Checkbox</option>
                          <option value="number">Number</option>
                        </select>
                      </label>
                    </div>
                    {question.type === "select" && (
                      <label className="question-builder__field">
                        <span>Options</span>
                        <input
                          className={inp}
                          aria-invalid={!(question.options ?? []).length || undefined}
                          placeholder="For example: Red, Blue, Green"
                          value={(question.options ?? []).join(", ")}
                          onChange={(event) =>
                            update(index, {
                              options: event.target.value
                                .split(",")
                                .map((item) => item.trim())
                                .filter(Boolean),
                            })
                          }
                        />
                        <small>Separate options with commas.</small>
                      </label>
                    )}
                    <div className="question-builder__advanced">
                      <label>
                        <input
                          type="checkbox"
                          checked={question.required}
                          onChange={(event) => update(index, { required: event.target.checked })}
                        />{" "}
                        Required answer
                      </label>
                      <details>
                        <summary>Show conditionally</summary>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <label>
                            <span>Show when question key</span>
                            <input
                              className={inp}
                              placeholder="question_key"
                              value={question.visibleIf?.questionId ?? ""}
                              onChange={(event) =>
                                update(index, {
                                  visibleIf: event.target.value
                                    ? {
                                        questionId: event.target.value,
                                        equals: question.visibleIf?.equals ?? "",
                                      }
                                    : undefined,
                                })
                              }
                            />
                          </label>
                          <label>
                            <span>Equals this value</span>
                            <input
                              className={inp}
                              placeholder="Value"
                              value={String(question.visibleIf?.equals ?? "")}
                              onChange={(event) =>
                                update(index, {
                                  visibleIf: question.visibleIf?.questionId
                                    ? {
                                        questionId: question.visibleIf.questionId,
                                        equals: event.target.value,
                                      }
                                    : undefined,
                                })
                              }
                            />
                          </label>
                        </div>
                      </details>
                    </div>
                    <div className="question-builder__actions">
                      <button
                        type="button"
                        onClick={() => move(index, -1)}
                        disabled={index === 0}
                        className="workspace-button workspace-button--secondary"
                      >
                        <ArrowUp size={15} aria-hidden="true" /> Move up
                      </button>
                      <button
                        type="button"
                        onClick={() => move(index, 1)}
                        disabled={index === value.length - 1}
                        className="workspace-button workspace-button--secondary"
                      >
                        <ArrowDown size={15} aria-hidden="true" /> Move down
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="workspace-button workspace-button--danger ml-auto"
                      >
                        Remove question
                      </button>
                    </div>
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
