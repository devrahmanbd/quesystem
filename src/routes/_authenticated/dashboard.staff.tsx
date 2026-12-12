import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useDeferredValue, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Save, Trash2 } from "@/components/icons";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { ManagerInvite } from "@/components/manager-invite";
import { listLocations } from "@/lib/locations.functions";
import { listMyServices } from "@/lib/services.functions";
import { Search, X } from "../../components/icons";
import {
  listMyStaff,
  upsertMyStaff,
  deleteMyStaff,
  linkStaffByEmail,
  claimOwnerBookingProfile,
} from "@/lib/staff.functions";
import { getMyCompany } from "@/lib/companies.functions";
import { supabase } from "@/integrations/supabase/client";
import {
  isLocalVisualDashboardFixture,
  LOCAL_VISUAL_COMPANY,
  LOCAL_VISUAL_LOCATIONS,
  LOCAL_VISUAL_SERVICES,
  LOCAL_VISUAL_STAFF,
} from "@/lib/local-visual-dashboard-fixture";

export const Route = createFileRoute("/_authenticated/dashboard/staff")({
  component: Staff,
});

const MAX_AVATAR_BYTES = 4 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

type TeamLocation = { id: string; name: string };

type Row = {
  id?: string;
  display_name: string;
  title: string | null;
  bio: string | null;
  avatar_url: string | null;
  sort_order: number;
  location_id?: string | null;
};

function StaffSkeleton() {
  return (
    <section
      className="workspace-staff-skeleton"
      aria-busy="true"
      aria-label="Loading staff directory"
    >
      <div className="workspace-skeleton h-8 w-40" />
      <div className="workspace-skeleton h-11 w-full" />
      <div className="space-y-3">
        {[0, 1, 2].map((item) => (
          <div key={item} className="workspace-skeleton h-24" />
        ))}
      </div>
    </section>
  );
}

function Staff() {
  const isLocalVisualFixture = isLocalVisualDashboardFixture();
  const list = useServerFn(listMyStaff);
  const readLocations = useServerFn(listLocations);
  const readServices = useServerFn(listMyServices);
  const upsert = useServerFn(upsertMyStaff);
  const del = useServerFn(deleteMyStaff);
  const getMine = useServerFn(getMyCompany);
  const qc = useQueryClient();
  const {
    data: queriedRows = [],
    error: queryError,
    isLoading: queryLoading,
  } = useQuery({
    queryKey: ["my-staff"],
    queryFn: () => list(),
    enabled: !isLocalVisualFixture,
    staleTime: 30_000,
    retry: 1,
  });
  const { data: queriedCompany, error: queriedCompanyError } = useQuery({
    queryKey: ["my-company"],
    queryFn: () => getMine(),
    enabled: !isLocalVisualFixture,
    staleTime: 60_000,
    retry: 1,
  });
  // DEV-only fixture: populated team specimen; mutations stay disabled.
  const rows = isLocalVisualFixture ? LOCAL_VISUAL_STAFF : queriedRows;
  const company = isLocalVisualFixture ? LOCAL_VISUAL_COMPANY : queriedCompany;
  const error = isLocalVisualFixture ? null : queryError;
  const companyError = isLocalVisualFixture ? null : queriedCompanyError;
  const isLoading = isLocalVisualFixture ? false : queryLoading;

  const [draft, setDraft] = useState<Row>({
    display_name: "",
    title: "",
    bio: "",
    avatar_url: "",
    sort_order: 0,
  });
  const [isCreating, setIsCreating] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [accessFilter, setAccessFilter] = useState<"all" | "linked" | "unlinked">("all");
  const [isUploading, setIsUploading] = useState(false);
  const deferredSearchQuery = useDeferredValue(searchQuery.trim().toLowerCase());

  const save = useMutation({
    mutationFn: (row: Row) => upsert({ data: row }),
    onSuccess: (result, row) => {
      if (row.location_id !== undefined && result.location_id !== row.location_id) {
        toast.error("The location assignment could not be verified.");
        void qc.invalidateQueries({ queryKey: ["my-staff"] });
        return;
      }
      void qc.invalidateQueries({ queryKey: ["operator-booking-options"] });
      toast.success(row.id ? "Staff profile updated" : "Staff profile created");
      void qc.invalidateQueries({ queryKey: ["my-staff"] });
      if (!row.id) {
        setDraft({ display_name: "", title: "", bio: "", avatar_url: "", sort_order: 0 });
        setIsCreating(false);
      }
    },
    onError: () => toast.error("We couldn’t save that staff profile. Please try again."),
  });
  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Staff profile removed");
      void qc.invalidateQueries({ queryKey: ["my-staff"] });
    },
    onError: () => toast.error("We couldn’t remove that staff profile. Please try again."),
  });

  async function upload(file: File, onPath: (p: string) => void) {
    if (!company) {
      toast.error("Your business context is unavailable. Please refresh and try again.");
      return;
    }
    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      toast.error("Choose a JPG, PNG, or WebP image.");
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error("Avatar images must be 4 MB or smaller.");
      return;
    }
    setIsUploading(true);
    try {
      const extension =
        file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `companies/${company.id}/staff-${crypto.randomUUID()}.${extension}`;
      const { error: uploadError } = await supabase.storage
        .from("media")
        .upload(path, file, { upsert: false, contentType: file.type });
      if (uploadError) throw uploadError;
      onPath(path);
      toast.success("Avatar uploaded");
    } catch {
      toast.error("We couldn’t upload that avatar. Please try again.");
    } finally {
      setIsUploading(false);
    }
  }

  const locationsQuery = useQuery({
    queryKey: ["team-location-summary"],
    queryFn: () => readLocations({ data: {} }),
    enabled: !isLocalVisualFixture,
  });
  const servicesQuery = useQuery({
    queryKey: ["my-services"],
    queryFn: () => readServices(),
    enabled: !isLocalVisualFixture,
  });
  const locations = isLocalVisualFixture ? { data: LOCAL_VISUAL_LOCATIONS } : locationsQuery;
  const services = isLocalVisualFixture ? { data: LOCAL_VISUAL_SERVICES } : servicesQuery;

  const filteredRows = useMemo(
    () =>
      (rows as Array<Row & { user_id?: string | null }>).filter((staff) => {
        if (accessFilter === "linked" && !staff.user_id) return false;
        if (accessFilter === "unlinked" && staff.user_id) return false;
        if (!deferredSearchQuery) return true;
        return [staff.display_name, staff.title, staff.bio]
          .filter(Boolean)
          .join(" ")
          .toLowerCase()
          .includes(deferredSearchQuery);
      }),
    [rows, accessFilter, deferredSearchQuery],
  );

  if (error || companyError) throw error || companyError;
  if (isLoading) return <StaffSkeleton />;

  return (
    <div className="workspace-staff business-module space-y-6">
      <header className="workspace-page-header">
        <div>
          <h1 className="workspace-page-title">Team</h1>
          <p className="workspace-page-subtitle">
            {rows.length} team members · Roles, location assignments, and bookable services
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {company && !isLocalVisualFixture && <ManagerInvite />}
          <button
            type="button"
            className="workspace-button workspace-button--primary"
            onClick={() => setIsCreating(true)}
            disabled={isLocalVisualFixture}
          >
            Invite member
          </button>
        </div>
      </header>
      {company && (
        <div className="space-y-2">
          <Link className="workspace-panel__link" to="/dashboard/availability">
            Manage staff availability
          </Link>
          <p className="text-sm text-muted-foreground">
            Set weekly hours for new team members before they can take bookings.
          </p>
        </div>
      )}
      <section className="workspace-staff-controls" aria-label="Find staff">
        <label className="workspace-booking-search">
          <Search size={17} strokeWidth={1.9} aria-hidden="true" />
          <span className="sr-only">Search staff</span>
          <input
            type="search"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder="Search name, title, or bio"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear staff search"
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          )}
        </label>
        <div className="workspace-filter-chips" role="group" aria-label="Staff access filter">
          {(["all", "linked", "unlinked"] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setAccessFilter(filter)}
              aria-pressed={accessFilter === filter}
              className={`workspace-filter-chip ${accessFilter === filter ? "is-active" : ""}`}
            >
              {filter === "all"
                ? "All access"
                : filter === "linked"
                  ? "Portal linked"
                  : "Not linked"}
            </button>
          ))}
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
            <SheetTitle>Add team member</SheetTitle>
            <SheetDescription>
              Manage the public profile and the linked QUE account.
            </SheetDescription>
          </SheetHeader>
          <StaffForm
            locations={locations.data}
            value={draft}
            onChange={setDraft}
            isUploading={isUploading}
            onUpload={(file) =>
              upload(file, (path) => setDraft((current) => ({ ...current, avatar_url: path })))
            }
          />
          <div className="workspace-staff-editor__actions">
            <button
              type="button"
              onClick={() => save.mutate(draft)}
              disabled={save.isPending || isUploading || !draft.display_name.trim()}
              className="workspace-button workspace-button--primary"
            >
              <Save className="h-4 w-4" aria-hidden="true" />{" "}
              {save.isPending && !save.variables?.id ? "Creating…" : "Create profile"}
            </button>
            <button
              type="button"
              onClick={() => {
                setDraft({ display_name: "", title: "", bio: "", avatar_url: "", sort_order: 0 });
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
        <section className="workspace-bookings-empty" aria-labelledby="staff-empty-title">
          <Plus className="h-5 w-5" aria-hidden="true" />
          <div>
            <h2 id="staff-empty-title">No staff profiles yet</h2>
            <p>Add your first team member to assign services and publish their booking profile.</p>
          </div>
          <button
            type="button"
            onClick={() => setIsCreating(true)}
            className="workspace-button workspace-button--secondary"
          >
            Add staff
          </button>
        </section>
      )}
      {rows.length > 0 && filteredRows.length === 0 && (
        <section className="workspace-bookings-empty" aria-labelledby="staff-filter-empty-title">
          <Search className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          <div>
            <h2 id="staff-filter-empty-title">No staff match these filters</h2>
            <p>Adjust the search or access filter to continue.</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              setAccessFilter("all");
            }}
            className="workspace-button workspace-button--secondary"
          >
            Clear filters
          </button>
        </section>
      )}
      <div
        className={
          filteredRows.length
            ? "workspace-directory-card overflow-hidden rounded-lg border border-border bg-card"
            : undefined
        }
      >
        {!!filteredRows.length && (
          <div
            className="hidden grid-cols-[minmax(10rem,2fr)_minmax(6rem,1fr)_minmax(5rem,1fr)_minmax(6rem,1fr)_minmax(4rem,1fr)] gap-3 workspace-directory-head border-b border-border bg-muted px-4 py-2 text-xs text-muted-foreground md:grid"
            aria-hidden="true"
          >
            <span>Member</span>
            <span>Workspace role</span>
            <span>Access</span>
            <span>Location</span>
            <span>Services</span>
          </div>
        )}
        {filteredRows.map((staff) => (
          <EditableRow
            key={staff.id}
            row={staff}
            locations={locations.data}
            locationName={
              locations.data?.find((location) => location.id === staff.location_id)?.name ??
              (staff.location_id ? "Unavailable" : "Unassigned")
            }
            serviceCount={
              services.data?.filter(
                (service) =>
                  service.is_active &&
                  (service.assigned_staff_ids.length === 0 ||
                    (staff.id !== undefined && service.assigned_staff_ids.includes(staff.id))),
              ).length
            }
            isOwnerProfile={Boolean(company && staff.user_id === company.owner_id)}
            canClaimOwnerProfile={Boolean(
              company &&
              !staff.user_id &&
              !rows.some((profile) => profile.user_id === company.owner_id),
            )}
            onSave={save.mutate}
            onDelete={(id) => remove.mutate(id)}
            saving={save.isPending && save.variables?.id === staff.id}
            deleting={remove.isPending && remove.variables === staff.id}
            isUploading={isUploading}
            onUpload={(file, setPath) => upload(file, setPath)}
          />
        ))}
      </div>
    </div>
  );
}

function EditableRow({
  row,
  locations,
  locationName,
  serviceCount,
  isOwnerProfile,
  canClaimOwnerProfile,
  onSave,
  onDelete,
  saving,
  deleting,
  isUploading,
  onUpload,
}: {
  locations?: TeamLocation[];
  locationName: string;
  serviceCount?: number;
  row: Row & { user_id?: string | null };
  isOwnerProfile: boolean;
  canClaimOwnerProfile: boolean;
  onSave: (r: Row) => void;
  onDelete: (id: string) => void;
  saving: boolean;
  deleting: boolean;
  isUploading: boolean;
  onUpload: (file: File, setPath: (path: string) => void) => void;
}) {
  const [v, setV] = useState<Row>(row);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const link = useServerFn(linkStaffByEmail);
  const claim = useServerFn(claimOwnerBookingProfile);
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const linked = Boolean(row.user_id);
  const editorId = `staff-editor-${row.id}`;
  const initials =
    v.display_name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "?";
  const linkMut = useMutation({
    mutationFn: (nextEmail: string | null) => link({ data: { id: row.id!, email: nextEmail } }),
    onSuccess: async (result, nextEmail) => {
      await qc.invalidateQueries({ queryKey: ["my-staff"] });
      const stored = qc
        .getQueryData<Array<Row & { user_id?: string | null }>>(["my-staff"])
        ?.find((profile) => profile.id === row.id);
      if (
        qc.getQueryState(["my-staff"])?.status !== "success" ||
        !stored ||
        stored.user_id !== result.user_id ||
        Boolean(stored.user_id) !== Boolean(nextEmail)
      ) {
        toast.error("Could not verify the account link. Reload Team before trying again.");
        return;
      }
      toast.success(
        isOwnerProfile
          ? "Owner profile unlinked"
          : nextEmail
            ? "Portal access linked"
            : "Portal access unlinked",
      );
      setEmail("");
    },
    onError: (error) => {
      void qc.invalidateQueries({ queryKey: ["my-staff"] });
      const message = error instanceof Error ? error.message : "";
      toast.error(
        message.includes("already linked to another staff member")
          ? "This account is already linked to another team member."
          : "Could not verify the account access change. Reload Team before trying again.",
      );
    },
  });

  const claimMut = useMutation({
    mutationFn: (id: string) => claim({ data: { id } }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ["my-staff"] });
      toast.success(
        "Owner profile linked. Set working hours and service assignments to take bookings.",
      );
    },
  });

  return (
    <article className="border-b border-border last:border-b-0">
      <button
        type="button"
        onClick={() => {
          setV(row);
          setIsConfirmingDelete(false);
          setIsExpanded(true);
        }}
        aria-label={`Edit ${row.display_name || "team member"}`}
        aria-expanded={isExpanded}
        aria-controls={editorId}
        className="grid w-full min-w-0 grid-cols-2 items-center gap-3 px-4 py-3 text-left text-sm hover:bg-muted md:grid-cols-[minmax(10rem,2fr)_minmax(6rem,1fr)_minmax(5rem,1fr)_minmax(6rem,1fr)_minmax(4rem,1fr)]"
      >
        <span className="col-span-2 flex min-w-0 items-center gap-2 md:col-span-1">
          <span className="workspace-staff-card__avatar shrink-0" aria-hidden="true">
            {initials}
          </span>
          <span className="min-w-0 [overflow-wrap:anywhere]">
            <strong className="block font-medium">
              {row.display_name || "Unnamed staff member"}
            </strong>
            {row.title && <span className="block text-xs text-muted-foreground">{row.title}</span>}
          </span>
        </span>
        <span>{isOwnerProfile ? "Owner" : linked ? "Staff" : "No account role"}</span>
        <span className="text-sm">
          {isOwnerProfile ? "Owner profile" : linked ? "Portal linked" : "Not linked"}
        </span>
        <span className="[overflow-wrap:anywhere]">{locationName}</span>
        <span>
          {serviceCount ?? "Unavailable"}
          <span className="ml-1 text-xs text-muted-foreground md:hidden">services</span>
        </span>
      </button>
      <Sheet
        open={isExpanded}
        onOpenChange={(value) => {
          if (!saving && !deleting) setIsExpanded(value);
        }}
      >
        <SheetContent id={editorId} className="business-module-editor">
          <SheetHeader>
            <SheetTitle>Edit team member</SheetTitle>
            <SheetDescription>
              Manage the public profile and the linked QUE account.
            </SheetDescription>
          </SheetHeader>
          <StaffForm
            locations={locations}
            value={v}
            onChange={setV}
            isUploading={isUploading}
            onUpload={(file) =>
              onUpload(file, (path) => setV((current) => ({ ...current, avatar_url: path })))
            }
          />
          <div className="workspace-staff-card__actions">
            <button
              type="button"
              onClick={() => onSave(v)}
              disabled={
                saving || isUploading || !v.display_name.trim() || isLocalVisualDashboardFixture()
              }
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
                <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
              </button>
            ) : (
              <div className="workspace-service-card__delete-confirm" role="alert">
                <span>Remove this staff profile permanently?</span>
                <button
                  type="button"
                  onClick={() => v.id && onDelete(v.id)}
                  disabled={deleting || isLocalVisualDashboardFixture()}
                  className="workspace-button workspace-button--danger"
                >
                  {deleting ? "Removing…" : "Remove profile"}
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
          </div>
          <section className="workspace-staff-access" aria-labelledby={`staff-access-${row.id}`}>
            <header>
              <p className="workspace-eyebrow">Staff portal</p>
              <h3 id={`staff-access-${row.id}`}>Workspace access</h3>
            </header>
            {linked ? (
              <div className="workspace-staff-access__linked">
                <span>
                  {isOwnerProfile
                    ? "Linked to your owner account"
                    : "Linked to an existing QUE user"}
                </span>
                <button
                  type="button"
                  onClick={() => linkMut.mutate(null)}
                  disabled={linkMut.isPending}
                  className="workspace-button workspace-button--secondary"
                >
                  {linkMut.isPending ? "Unlinking…" : "Unlink user"}
                </button>
              </div>
            ) : (
              <div className="workspace-staff-access__form">
                <label>
                  <span className="sr-only">Existing QUE account email</span>
                  <input
                    type="email"
                    autoComplete="email"
                    placeholder="staff@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => email && linkMut.mutate(email)}
                  disabled={!email || linkMut.isPending || claimMut.isPending}
                  className="workspace-button workspace-button--secondary"
                >
                  {linkMut.isPending ? "Linking…" : "Link user"}
                </button>
              </div>
            )}
            {canClaimOwnerProfile && row.id && (
              <>
                <button
                  type="button"
                  className="workspace-button workspace-button--secondary"
                  disabled={claimMut.isPending || linkMut.isPending}
                  onClick={() => row.id && claimMut.mutate(row.id)}
                >
                  {claimMut.isPending
                    ? "Linking owner profile…"
                    : "Use as my owner booking profile"}
                </button>
                {claimMut.error && <p role="alert">{claimMut.error.message}</p>}
              </>
            )}
            <p>
              {isOwnerProfile
                ? "Your existing account keeps its owner access. This profile uses the same hours and service assignments as other professionals."
                : "Link a staff account to grant access to the staff workspace."}
            </p>
          </section>
        </SheetContent>
      </Sheet>
    </article>
  );
}

const inp =
  "mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none";
function StaffForm({
  locations,
  value,
  onChange,
  onUpload,
  isUploading,
}: {
  locations?: TeamLocation[];
  value: Row;
  onChange: (r: Row) => void;
  onUpload: (f: File) => void;
  isUploading: boolean;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">
          Display name
        </span>
        <input
          className={inp}
          value={value.display_name}
          onChange={(e) => onChange({ ...value, display_name: e.target.value })}
        />
      </label>
      <label>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Title</span>
        <input
          className={inp}
          value={value.title ?? ""}
          onChange={(e) => onChange({ ...value, title: e.target.value })}
        />
      </label>
      <label className="sm:col-span-2">
        <span className="text-sm">Location</span>
        <select
          className={inp}
          aria-label="Location"
          value={value.location_id ?? ""}
          disabled={!locations}
          onChange={(event) =>
            onChange({ ...value, location_id: event.currentTarget.value || null })
          }
        >
          <option value="">{locations ? "Unassigned" : "Locations unavailable"}</option>
          {locations?.map((location) => (
            <option key={location.id} value={location.id}>
              {location.name}
            </option>
          ))}
        </select>
      </label>
      <label className="sm:col-span-2">
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Bio</span>
        <textarea
          rows={3}
          className={inp}
          value={value.bio ?? ""}
          onChange={(e) => onChange({ ...value, bio: e.target.value })}
        />
      </label>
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
      <div>
        <span className="text-xs uppercase tracking-widest text-muted-foreground">Avatar</span>
        {value.avatar_url && (
          <p className="mt-1 break-all text-[10px] font-mono text-muted-foreground">
            {value.avatar_url}
          </p>
        )}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={isUploading}
          aria-busy={isUploading || undefined}
          className="mt-2 text-xs"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onUpload(f);
          }}
        />
        <p className="mt-1 text-[10px] text-muted-foreground">
          {isUploading ? "Uploading avatar…" : "JPG, PNG, or WebP · 4 MB maximum"}
        </p>
      </div>
    </div>
  );
}
