import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import "./-dashboard.locations.css";
import { toast } from "sonner";
import { BusinessModuleHeader } from "@/components/business-module-header";
import { LocationBusinessHoursSettings } from "@/components/availability-settings";
import { Input } from "@/components/ui/input";
import { ChevronRight } from "@/components/icons";
import { useRoles } from "@/hooks/use-roles";
import { isValidTimezone } from "@/lib/companies.functions";
import {
  listLocations,
  upsertLocation,
  deleteLocation,
  listLocationAssignments,
} from "@/lib/locations.functions";

export const Route = createFileRoute("/_authenticated/dashboard/locations")({
  component: LocationsPage,
});

const emptyLocation = { name: "", address: "", phone: "", timezone: "", isActive: true };
type LocationDraft = typeof emptyLocation & { id?: string; updatedAt?: string };
type Location = Awaited<ReturnType<typeof listLocations>>[number];
const locationsKey = ["workspace-locations"];

function LocationsPage() {
  const list = useServerFn(listLocations);
  const readAssignments = useServerFn(listLocationAssignments);
  const save = useServerFn(upsertLocation);
  const remove = useServerFn(deleteLocation);
  const {
    isOwner,
    loading: roleLoading,
    error: roleError,
    accessUnavailable,
    retry: retryRoles,
  } = useRoles();
  const canManage = isOwner && !roleLoading && !roleError && !accessUnavailable;
  const queryClient = useQueryClient();
  const readLocations = () => list({ data: {} });
  const query = useQuery({ queryKey: locationsKey, queryFn: readLocations });
  const [draft, setDraft] = useState<LocationDraft | null>(null);
  const editorHeading = useRef<HTMLHeadingElement>(null);
  const locationId = draft?.id;
  const assignments = useQuery({
    queryKey: ["workspace-location-assignments", locationId],
    enabled: canManage && Boolean(locationId),
    queryFn: () => {
      if (!locationId) throw new Error("Select a location first.");
      return readAssignments({ data: { id: locationId } });
    },
  });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const refresh = () =>
    Promise.all(
      [
        locationsKey,
        ["team-location-summary"],
        ["staff-availability-locations"],
        ["booking-filter-locations"],
        ["my-locations"],
        ["manager-invite-locations"],
        ["calendar-locations"],
        ["my-company-timezone"],
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    );

  async function checkCurrentLocation(input: LocationDraft) {
    if (!input.id) return;
    // The upsert contract creates a new row if its supplied ID no longer exists.
    // Check the current directory before treating a stale editor as an update.
    const latest = await queryClient.fetchQuery({
      queryKey: locationsKey,
      queryFn: readLocations,
      staleTime: 0,
    });
    const row = latest.find((location) => location.id === input.id);
    if (!row) {
      throw new Error("This location was removed. Close the editor to return to the current list.");
    }
    if (row.updated_at !== input.updatedAt) {
      throw new Error(
        "This location changed. Close the editor and reopen it to see the latest details.",
      );
    }
  }

  const saved = useMutation({
    mutationFn: async (input: LocationDraft) => {
      await checkCurrentLocation(input);
      return save({
        data: {
          id: input.id,
          name: input.name.trim(),
          address: input.address.trim() || null,
          phone: input.phone.trim() || null,
          timezone: input.timezone.trim() || null,
          isActive: input.isActive,
        },
      });
    },
    onSuccess: async (result, input) => {
      await refresh();
      setDraft(null);
      if (input.id && result.id !== input.id) {
        toast.error(
          "A new location was added after the original was removed. Review the current list.",
        );
        return;
      }
      toast.success(input.id ? "Location updated" : "Location added");
    },
  });
  const deleted = useMutation({
    mutationFn: async (input: LocationDraft & { id: string }) => {
      await checkCurrentLocation(input);
      return remove({ data: { id: input.id } });
    },
    onSuccess: async () => {
      await refresh();
      setDraft(null);
      toast.success("Location removed");
    },
  });
  const pending = saved.isPending || deleted.isPending;
  const timezone = draft?.timezone.trim();
  const invalidTimezone = Boolean(timezone && !isValidTimezone(timezone));
  const open = (row?: Location) => {
    saved.reset();
    deleted.reset();
    setConfirmDelete(false);
    setDraft(
      row
        ? {
            id: row.id,
            updatedAt: row.updated_at,
            name: row.name,
            address: row.address ?? "",
            phone: row.phone ?? "",
            timezone: row.timezone ?? "",
            isActive: row.is_active,
          }
        : { ...emptyLocation },
    );
    requestAnimationFrame(() => editorHeading.current?.focus());
  };
  const rows = query.data ?? [];
  const active = rows.filter((row) => row.is_active).length;
  const filtered = rows.filter(
    (row) =>
      (status === "all" || row.is_active === (status === "active")) &&
      [row.name, row.address, row.phone, row.timezone].some((value) =>
        value?.toLowerCase().includes(search.trim().toLowerCase()),
      ),
  );

  return (
    <div className="business-module que-locations space-y-4">
      <BusinessModuleHeader
        title="Locations"
        description={
          query.isSuccess ? `${active} active ${active === 1 ? "branch" : "branches"}` : ""
        }
        action={canManage && !pending ? "Add location" : undefined}
        onAction={() => open()}
        summary={null}
      />
      {roleError || accessUnavailable ? (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p>Location permissions could not be verified.</p>
          <button
            type="button"
            className="workspace-button workspace-button--secondary"
            onClick={() => void retryRoles()}
          >
            Retry permissions
          </button>
        </div>
      ) : (
        !roleLoading &&
        !canManage && (
          <p className="text-sm text-muted-foreground">
            Only the workspace owner can change locations.
          </p>
        )
      )}
      {rows.length > 0 && (
        <div className="business-location-toolbar">
          <Input
            aria-label="Search locations"
            placeholder="Search locations"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <select
            aria-label="Location status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      )}
      <div className="que-locations__panes">
        <div className="min-w-0">
          {query.isPending ? (
            <p role="status">Loading locations…</p>
          ) : query.isError ? (
            <section className="business-module-empty" role="alert">
              <h2>Locations could not be loaded</h2>
              <button
                type="button"
                className="workspace-button workspace-button--secondary"
                onClick={() => void query.refetch()}
              >
                Try again
              </button>
            </section>
          ) : !filtered.length ? (
            <section className="business-module-empty">
              <h2>{rows.length ? "No matching locations" : "No locations yet"}</h2>
              <p>
                {rows.length
                  ? "Try another search or status."
                  : "Added locations will appear here with their contact details and local time zone."}
              </p>
            </section>
          ) : (
            <div className="business-location-directory">
              {filtered.map((row) => {
                const details = (
                  <>
                    <span>
                      <strong>{row.name}</strong>
                      <small>{row.address || "Address not set"}</small>
                    </span>
                    <span>
                      <small>{row.timezone || "Workspace time zone"}</small>
                      {row.phone && <small>{row.phone}</small>}
                    </span>
                    <span className="business-location-state">
                      {row.is_active ? "Active" : "Inactive"}
                      {canManage && <ChevronRight size={16} />}
                    </span>
                  </>
                );
                return canManage ? (
                  <button
                    key={row.id}
                    type="button"
                    className="business-location-row"
                    onClick={() => open(row)}
                    aria-pressed={draft?.id === row.id}
                    disabled={pending}
                  >
                    {details}
                  </button>
                ) : (
                  <div key={row.id} className="business-location-row">
                    {details}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        {canManage && (draft || rows.length > 0) && (
          <section aria-labelledby="location-editor-heading" className="que-locations__editor">
            <h2 ref={editorHeading} id="location-editor-heading" tabIndex={-1}>
              {draft?.id ? "Edit location" : draft ? "Add location" : "Location details"}
            </h2>
            {!draft && (
              <p className="text-sm text-muted-foreground">
                Select a location to edit its details.
              </p>
            )}
            {draft && (
              <form
                className="business-location-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (
                    !pending &&
                    !confirmDelete &&
                    canManage &&
                    draft.name.trim() &&
                    !invalidTimezone
                  )
                    saved.mutate(draft);
                }}
              >
                <label>
                  Location name
                  <Input
                    required
                    disabled={pending}
                    maxLength={120}
                    value={draft.name}
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  />
                </label>
                <label>
                  Street address
                  <Input
                    disabled={pending}
                    maxLength={500}
                    value={draft.address}
                    onChange={(event) => setDraft({ ...draft, address: event.target.value })}
                  />
                </label>
                <label>
                  Phone
                  <Input
                    type="tel"
                    disabled={pending}
                    maxLength={60}
                    value={draft.phone}
                    onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
                  />
                </label>
                <label>
                  Time zone
                  <Input
                    disabled={pending}
                    maxLength={80}
                    placeholder="Use workspace time zone"
                    value={draft.timezone}
                    aria-invalid={invalidTimezone || undefined}
                    aria-describedby={invalidTimezone ? "location-timezone-error" : undefined}
                    onChange={(event) => setDraft({ ...draft, timezone: event.target.value })}
                  />
                  {invalidTimezone && (
                    <small id="location-timezone-error">
                      Enter a valid time zone, such as Asia/Dhaka.
                    </small>
                  )}
                </label>
                <label className="business-location-active">
                  <input
                    type="checkbox"
                    disabled={pending}
                    checked={draft.isActive}
                    onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
                  />{" "}
                  Active location
                </label>
                <p className="que-locations__scope">
                  Operating hours follow the workspace schedule.
                </p>
                {draft.id && (
                  <div className="que-locations__assignments">
                    {assignments.isPending ? (
                      <p role="status">Loading location assignments…</p>
                    ) : assignments.isError ? (
                      <p role="alert">
                        Location assignments could not be loaded.{" "}
                        <button type="button" onClick={() => void assignments.refetch()}>
                          Retry
                        </button>
                      </p>
                    ) : (
                      <dl>
                        <dt>Assigned professionals</dt>
                        <dd>
                          {assignments.data.professionals
                            .map((person) => person.display_name)
                            .join(", ") || "No professionals assigned to this location"}
                        </dd>
                        <dt>Listed services</dt>
                        <dd>
                          {assignments.data.services.map((service) => service.name).join(", ") ||
                            "No services listed at this location"}
                        </dd>
                      </dl>
                    )}
                  </div>
                )}
                {(saved.error || deleted.error) && (
                  <p role="alert">{(saved.error ?? deleted.error)?.message}</p>
                )}
                <div className="business-location-actions">
                  <button
                    className="workspace-button workspace-button--primary"
                    type="submit"
                    disabled={pending || confirmDelete || !draft.name.trim() || invalidTimezone}
                  >
                    {saved.isPending ? "Saving…" : "Save location"}
                  </button>
                  <button
                    className="workspace-button workspace-button--secondary"
                    type="button"
                    disabled={pending}
                    onClick={() => setDraft(null)}
                  >
                    Cancel
                  </button>
                  {draft.id && !confirmDelete && (
                    <button
                      className="workspace-button workspace-button--danger"
                      type="button"
                      disabled={pending}
                      onClick={() => setConfirmDelete(true)}
                    >
                      Remove location
                    </button>
                  )}
                </div>
                {confirmDelete && draft.id && (
                  <div role="group" aria-label="Confirm removal">
                    <p>Remove {draft.name}?</p>
                    <button
                      className="workspace-button workspace-button--danger"
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        if (draft.id) deleted.mutate({ ...draft, id: draft.id });
                      }}
                    >
                      Confirm removal
                    </button>
                    <button
                      className="workspace-button workspace-button--secondary"
                      type="button"
                      disabled={pending}
                      onClick={() => setConfirmDelete(false)}
                    >
                      Keep location
                    </button>
                  </div>
                )}
              </form>
            )}
            {locationId && (
              <LocationBusinessHoursSettings key={locationId} locationId={locationId} />
            )}
          </section>
        )}
      </div>
    </div>
  );
}
