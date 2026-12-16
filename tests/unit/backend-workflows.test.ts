/**
 * QUE backend workflows audit — fixes (2026-11-24).
 *
 * Pins for audit findings F1–F6, F8–F17 (F7 is the onboarding outcome
 * the F5/F17 fns unblock; the wizard UI itself is Codex's). Pure-function
 * tests where possible; the createServerFn handlers are not unit
 * runnable, so source probes pin the exact authz check, scoping,
 * validation, and call order. They never touch a live database.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { serviceInput } from "@/lib/services.functions";
import { assertTimeRange, timeToMinutes, windowsOverlap } from "@/lib/time-window";
import { validateOverrideTimes } from "@/lib/staff-overrides.functions";
import { assertTimeOffRange } from "@/lib/staff-time-off.functions";
import { classifyCompanyInsertError, isValidTimezone } from "@/lib/companies.functions";

const ROOT = resolve(import.meta.dirname, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");
const bookingAdmission = read(
  "supabase/migrations/20261215170000_booking_assignment_admission.sql",
);

/** Existing Ops functions continue to resolve their original authority. */
const BACKEND_FILES = [
  "src/lib/locations.functions.ts",
  "src/lib/staff-overrides.functions.ts",
  "src/lib/staff-availability.functions.ts",
  "src/lib/staff-time-off.functions.ts",
  "src/lib/staff-portal.functions.ts",
  "src/lib/permissions.functions.ts",
  "src/lib/services.functions.ts",
  "src/lib/staff.functions.ts",
  "src/lib/companies.functions.ts",
  "src/lib/quota-shared.ts",
  "src/lib/time-window.ts",
  "src/lib/booking.functions.ts",
  "supabase/migrations/20261125000000_locations_owner_only_policies.sql",
  "supabase/migrations/20261125010000_single_mode_team_enforcement.sql",
  "supabase/migrations/20261125020000_staff_members_unique_link.sql",
  "supabase/migrations/20261125030000_plans_max_services.sql",
];

describe("backend workflows — scoped Manager isolation", () => {
  it("existing generic backend workflows do not treat Manager as an existing capability role", () => {
    for (const file of BACKEND_FILES) {
      const source = read(file);
      expect(source).not.toMatch(/manager_role|ManagerRole|role:\s*"manager"|"manager"/);
    }
  });

  it("generic company resolution excludes location-scoped Manager memberships", () => {
    const source = read("src/lib/company-access.ts");
    expect(source.match(/String\(member.role\) !== "manager"/g)).toHaveLength(2);
  });
});

describe("F1/F3/F4 — locations authz (owner-only writes, server-resolved reads)", () => {
  const src = () => read("src/lib/locations.functions.ts");

  it("listLocations resolves the caller's company server-side and never trusts a client companyId", () => {
    const source = src();
    expect(source).toContain("resolveCallerCompanyId(context.supabase, context.userId)");
    expect(source).not.toContain('.eq("company_id", data.companyId)');
    expect(source).not.toContain("requireCompanyAccess");
  });

  it("upsertLocation and deleteLocation resolve the owned company and scope by it", () => {
    const source = src();
    expect(source).toContain("resolveOwnedCompanyId(context.supabase, context.userId)");
    expect(source).toContain('.eq("company_id", companyId)');
    expect(source).not.toContain("requireCompanyAccess");
  });

  it("upsertLocation returns the row on insert and update", () => {
    const source = src();
    expect(source).toContain("insert(row).select().single()");
    expect(source).toContain("return result;");
  });

  it("the migration tightens the three member-write policies to owner-only", () => {
    const sql = read("supabase/migrations/20261125000000_locations_owner_only_policies.sql");
    expect(sql).toContain('DROP POLICY IF EXISTS "Company members can insert locations"');
    expect(sql).toContain('CREATE POLICY "Company owners can insert locations"');
    expect(sql).toContain('CREATE POLICY "Company owners can update locations"');
    expect(sql).toContain('CREATE POLICY "Company owners can delete locations"');
    expect(sql).not.toContain('CREATE POLICY "Company members can');
    expect(sql).toContain("c.owner_id = auth.uid()");
  });
});

describe("F2/F12/F15 — staff overrides authz + time validation", () => {
  const src = () => read("src/lib/staff-overrides.functions.ts");

  it("the override update is scoped by staff_id as well as id", () => {
    const source = src();
    expect(source).toContain('.eq("staff_id", data.staffId)');
  });

  it("deleteStaffOverride resolves the row's staff member and runs the owner check", () => {
    const source = src();
    expect(source).toContain("companyForStaff(context.supabase, context.userId, row.staff_id)");
    expect(source).toContain('.eq("staff_id", row.staff_id)');
  });

  it("an open override with null times is rejected, not silently closed", () => {
    expect(() =>
      validateOverrideTimes({ is_closed: false, start_time: null, end_time: "10:00" }),
    ).toThrow("An open override needs both a start time and an end time.");
    expect(() =>
      validateOverrideTimes({ is_closed: false, start_time: "09:00", end_time: null }),
    ).toThrow("An open override needs both a start time and an end time.");
  });

  it("an open override with inverted times is rejected; a closed one needs no times", () => {
    expect(() =>
      validateOverrideTimes({ is_closed: false, start_time: "10:00", end_time: "09:00" }),
    ).toThrow("Override end time must be after start time.");
    expect(() =>
      validateOverrideTimes({ is_closed: true, start_time: null, end_time: null }),
    ).not.toThrow();
    expect(() =>
      validateOverrideTimes({ is_closed: false, start_time: "09:00", end_time: "10:00" }),
    ).not.toThrow();
  });

  it("malformed override times are rejected at the validator", () => {
    expect(() =>
      validateOverrideTimes({ is_closed: false, start_time: "9:00", end_time: "10:00" }),
    ).toThrow("HH:MM");
  });
});

describe("F13 — custom-role fns are owner-gated with real validators", () => {
  const src = () => read("src/lib/permissions.functions.ts");

  it("set/delete/assign resolve the role's company and require its owner", () => {
    const source = src();
    expect(source).toContain(
      "requireCustomRoleOwner(context.supabase, context.userId, data.custom_role_id)",
    );
    expect(source).toContain("requireCustomRoleOwner(context.supabase, context.userId, data.id)");
    expect(source).toContain("requireCompanyOwner(supabase, userId, role.company_id)");
  });

  it("listCustomRoles requires the owner of the company being listed", () => {
    const source = src();
    const start = source.indexOf("export const listCustomRoles");
    const slice = source.slice(start, source.indexOf("export const createCustomRole"));
    expect(slice).toContain(
      "requireCompanyOwner(context.supabase, context.userId, data.company_id)",
    );
  });

  it("no custom-role fn is left with a pass-through input validator", () => {
    const source = src();
    expect(source).not.toContain("inputValidator((d: { custom_role_id");
    expect(source).not.toContain("inputValidator((d: { id: string })");
    expect(source).not.toContain("inputValidator((d: { company_id: string })");
    expect(source).not.toContain("inputValidator((d: { user_id: string;");
  });

  it("setRolePermission has a real zod validator (role enum, key, granted)", () => {
    const source = src();
    const start = source.indexOf("export const setRolePermission");
    const slice = source.slice(start, source.indexOf("// Custom roles"));
    expect(slice).toContain('role: z.enum(["owner", "staff"])');
    expect(slice).toContain("permission_key: z.string().min(1)");
    expect(slice).toContain("granted: z.boolean()");
    expect(slice).not.toContain("=> d)");
  });
});

describe("F5/F6 — owner availability + time off exist and are owner-gated", () => {
  it("owner availability fns exist and run the companyForStaff gate", () => {
    const source = read("src/lib/staff-availability.functions.ts");
    for (const name of [
      "listStaffAvailabilityForOwner",
      "upsertStaffAvailabilityForOwner",
      "deleteStaffAvailabilityForOwner",
    ]) {
      expect(source).toContain(name);
    }
    expect(source).toContain("companyForStaff(context.supabase, context.userId, data.staffId)");
    expect(source).toContain("assertNoAvailabilityOverlap");
  });

  it("time-off fns exist for owners and for linked staff self-service", () => {
    const source = read("src/lib/staff-time-off.functions.ts");
    for (const name of [
      "listStaffTimeOff",
      "upsertStaffTimeOff",
      "deleteStaffTimeOff",
      "listMyTimeOff",
      "upsertMyTimeOff",
      "deleteMyTimeOff",
    ]) {
      expect(source).toContain(name);
    }
    expect(source).toContain("companyForStaff(context.supabase, context.userId, data.staffId)");
    expect(source).toContain('eq("user_id", userId)');
  });

  it("time-off ranges must be valid ISO datetimes with end after start", () => {
    expect(() => assertTimeOffRange("not-a-date", "2026-12-01T10:00:00Z")).toThrow(
      "valid start and end",
    );
    expect(() => assertTimeOffRange("2026-12-01T10:00:00Z", "2026-12-01T09:00:00Z")).toThrow(
      "must end after it starts",
    );
    expect(() => assertTimeOffRange("2026-12-01T09:00:00Z", "2026-12-01T09:00:00Z")).toThrow(
      "must end after it starts",
    );
    expect(() => assertTimeOffRange("2026-12-01T09:00:00Z", "2026-12-03T17:00:00Z")).not.toThrow();
  });
});

describe("F15 — time-window rules (shared by availability + overrides)", () => {
  it("timeToMinutes parses HH:MM and HH:MM:SS, and rejects bad values", () => {
    expect(timeToMinutes("09:00")).toBe(540);
    expect(timeToMinutes("09:30:00")).toBe(570);
    expect(timeToMinutes("23:59")).toBe(1439);
    expect(() => timeToMinutes("9:00")).toThrow("Use HH:MM");
    expect(() => timeToMinutes("24:00")).toThrow("Use HH:MM");
  });

  it("assertTimeRange requires end strictly after start, with a clear message", () => {
    expect(() => assertTimeRange("10:00", "09:00", "Availability")).toThrow(
      "Availability end time must be after start time.",
    );
    expect(() => assertTimeRange("09:00", "09:00", "Availability")).toThrow(
      "Availability end time must be after start time.",
    );
    expect(() => assertTimeRange("09:00", "10:00", "Availability")).not.toThrow();
  });

  it("windowsOverlap is half-open: touching windows do not overlap", () => {
    expect(windowsOverlap("09:00", "10:00", "10:00", "11:00")).toBe(false);
    expect(windowsOverlap("09:00", "10:00", "09:30", "11:00")).toBe(true);
    expect(windowsOverlap("09:00", "12:00", "10:00", "11:00")).toBe(true);
    expect(windowsOverlap("09:00", "10:00", "08:00", "09:00")).toBe(false);
  });

  it("self-service availability validates end > start and checks overlaps", () => {
    const source = read("src/lib/staff-portal.functions.ts");
    expect(source).toContain('assertTimeRange(data.start_time, data.end_time, "Availability")');
    expect(source).toContain("assertNoAvailabilityOverlap(");
  });
});

describe("F8 — single mode means only the assigned staff", () => {
  it("the live slot evaluator rejects a professional outside a non-empty single-mode team", () => {
    const evaluatorEnd = bookingAdmission.indexOf(
      "CREATE OR REPLACE FUNCTION public.create_public_booking_serialized_internal",
    );
    const evaluator = bookingAdmission.slice(0, evaluatorEnd);

    expect(evaluator).toContain(
      "CREATE OR REPLACE FUNCTION public.availability_slots_authoritative_excluding",
    );
    expect(evaluator).toContain("COALESCE(assignment_mode, 'single') AS assignment_mode");
    expect(evaluator).toContain("NOT (_staff_id = ANY(s.assigned_staff_ids))");
    expect(bookingAdmission).toContain("public.is_offered_slot_authoritative(");
    expect(read("src/lib/booking.functions.ts")).toContain("queryAuthoritativeSlots");
  });

  it("the evaluator migration enforces the same rule in SQL", () => {
    const sql = read("supabase/migrations/20261125010000_single_mode_team_enforcement.sql");
    expect(sql).toContain("availability_slots_authoritative");
    expect(sql).toContain("COALESCE(assignment_mode, 'single') AS assignment_mode");
    expect(sql).toContain("cardinality(s.assigned_staff_ids) > 0");
    expect(sql).toContain("NOT (_staff_id = ANY(s.assigned_staff_ids))");
  });
});

describe("F9 — delete guards for services and staff", () => {
  it("deleteMyService blocks while future non-cancelled bookings reference it", () => {
    const source = read("src/lib/services.functions.ts");
    const start = source.indexOf("export const deleteMyService");
    const slice = source.slice(start);
    expect(slice).toContain('.eq("service_id", data.id)');
    expect(slice).toContain('.neq("status", "cancelled")');
    expect(slice).toContain('.gte("scheduled_at", new Date().toISOString())');
    expect(slice).toContain("Cancel or move them before deleting the service.");
    expect(slice).not.toContain("force");
  });

  it("deleteMyStaff blocks the same way and cleans up the company_members row", () => {
    const source = read("src/lib/staff.functions.ts");
    const start = source.indexOf("export const deleteMyStaff");
    const slice = source.slice(start, source.indexOf("export const linkStaffByEmail"));
    expect(slice).toContain('.eq("staff_id", data.id)');
    expect(slice).toContain('.neq("status", "cancelled")');
    expect(slice).toContain("Cancel or reassign them before deleting the staff member.");
    expect(slice).toContain("stillLinked");
    expect(slice).toContain('.from("company_members")');
    expect(slice).not.toContain("force");
  });
});

describe("F10/F11 — staff link guards and pagination", () => {
  const src = () => read("src/lib/staff.functions.ts");

  it("linkStaffByEmail pages listUsers until a match or exhaustion", () => {
    const source = src();
    expect(source).toContain("perPage: 200");
    expect(source).toContain("page += 1");
    expect(source).toContain("if (list.users.length < 200) break;");
  });

  it("linkStaffByEmail refuses a second staff row for the same login", () => {
    const source = src();
    expect(source).toContain(
      "This person is already linked to another staff member in this workspace.",
    );
    expect(source).toContain('.eq("user_id", userId)');
    expect(source).toContain('.neq("id", data.id)');
  });

  it("the partial unique index backstops the guard at the DB layer", () => {
    const sql = read("supabase/migrations/20261125020000_staff_members_unique_link.sql");
    expect(sql).toContain("staff_members_company_user_unique");
    expect(sql).toContain("ON public.staff_members (company_id, user_id)");
    expect(sql).toContain("WHERE user_id IS NOT NULL");
  });
});

describe("F14/F15 — services quota, validation, and server-generated ids", () => {
  it("quota-shared wires a services key to plans.max_services", () => {
    const source = read("src/lib/quota-shared.ts");
    expect(source).toContain('services: { table: "services", scope: "company" }');
    expect(source).toContain('services: "max_services"');
  });

  it("upsertMyService enforces the services quota on insert", () => {
    const source = read("src/lib/services.functions.ts");
    expect(source).toContain('enforceQuota(context.supabase, companyId, "services")');
  });

  it("upsertMyService validates every assigned staff id against this company", () => {
    const source = read("src/lib/services.functions.ts");
    expect(source).toContain('.from("staff_members")');
    expect(source).toContain('.in("id", data.assigned_staff_ids)');
    expect(source).toContain(
      "Assigned staff includes members who do not belong to this workspace.",
    );
  });

  it("event dates are parsed as ISO dates and end must be after start", () => {
    const base = {
      name: "Cut",
      duration_minutes: 30,
      price_cents: 5000,
    };
    expect(serviceInput.safeParse(base).success).toBe(true);
    expect(
      serviceInput.safeParse({
        ...base,
        event_start_at: "2026-12-01T10:00:00Z",
        event_end_at: "2026-12-01T09:00:00Z",
      }).success,
    ).toBe(false);
    expect(serviceInput.safeParse({ ...base, event_start_at: "not-a-date" }).success).toBe(false);
    expect(
      serviceInput.safeParse({
        ...base,
        event_start_at: "2026-12-01T09:00:00Z",
        event_end_at: "2026-12-01T10:00:00Z",
      }).success,
    ).toBe(true);
  });

  it("D3 correction — inserted rows never carry the client-supplied id (updates require the row to exist; see D3 pins below)", () => {
    for (const file of ["src/lib/services.functions.ts", "src/lib/staff.functions.ts"]) {
      const source = read(file);
      expect(source).toContain("const { id, ...fields } = data;");
      expect(source).toContain("const row = { ...fields, company_id: companyId };");
    }
    // Locations already built its row explicitly without the id.
    expect(read("src/lib/locations.functions.ts")).not.toContain("...data");
  });
});

describe("F16 — staff-readable lists honour the services.view / staff.view seeds", () => {
  it("listServicesForStaff resolves the caller's company and returns a safe projection", () => {
    const source = read("src/lib/services.functions.ts");
    const start = source.indexOf("export const listServicesForStaff");
    const slice = source.slice(start, source.indexOf("const questionSchema"));
    expect(slice).toContain("resolveCallerCompanyId(context.supabase, context.userId)");
    expect(slice).toContain(
      '"id, name, description, duration_minutes, price_cents, is_active, sort_order"',
    );
    expect(slice).not.toContain("assigned_staff_ids");
    expect(slice).not.toContain("daily_booking_cap");
  });

  it("listStaffForStaff resolves the caller's company and never returns user_id", () => {
    const source = read("src/lib/staff.functions.ts");
    const start = source.indexOf("export const listStaffForStaff");
    const slice = source.slice(start, source.indexOf("const staffInput"));
    expect(slice).toContain("resolveCallerCompanyId(context.supabase, context.userId)");
    expect(slice).toContain('"id, display_name, title, bio, avatar_url, sort_order"');
    expect(slice).not.toContain("user_id");
  });
});

describe("F17 — onboarding duplicates, timezone, readiness, bootstrap repair", () => {
  it("isValidTimezone accepts real IANA zones and rejects invented ones", () => {
    expect(isValidTimezone("America/Toronto")).toBe(true);
    expect(isValidTimezone("UTC")).toBe(true);
    expect(isValidTimezone("Mars/Olympus")).toBe(false);
    expect(isValidTimezone("")).toBe(false);
  });

  it("classifyCompanyInsertError maps the two unique violations to friendly errors", () => {
    expect(
      classifyCompanyInsertError({
        code: "23505",
        message: 'duplicate key value violates unique constraint "companies_owner_id_key"',
      }),
    ).toBe("You already have a workspace.");
    expect(
      classifyCompanyInsertError({
        code: "23505",
        message: 'duplicate key value violates unique constraint "companies_slug_key"',
      }),
    ).toBe("That URL is taken.");
    expect(classifyCompanyInsertError({ code: "42501", message: "denied" })).toBeNull();
    expect(classifyCompanyInsertError({ code: "23505", message: "other" })).toBe(
      "A workspace with these details already exists.",
    );
  });

  it("createMyCompany accepts a timezone and throws friendly duplicate errors", () => {
    const source = read("src/lib/companies.functions.ts");
    expect(source).toContain("timezone: z");
    expect(source).toContain("isValidTimezone(tz)");
    expect(source).toContain("classifyCompanyInsertError(error)");
    expect(source).toContain("You already have a workspace.");
    expect(source).toContain("That URL is taken.");
  });

  it("getMyCompany self-heals a missing owner membership and repair is retryable", () => {
    const source = read("src/lib/companies.functions.ts");
    expect(source).toContain("bootstrapOwnerAccess(context.userId, data.id)");
    expect(source).toContain("export const repairMyCompanyAccess");
    const repair = source.slice(source.indexOf("export const repairMyCompanyAccess"));
    expect(repair).toContain("await bootstrapOwnerAccess(context.userId, data.id);");
  });

  it("getOnboardingReadiness reports the five readiness signals", () => {
    const source = read("src/lib/companies.functions.ts");
    const start = source.indexOf("export const getOnboardingReadiness");
    const slice = source.slice(start, source.indexOf("export const createMyCompany"));
    for (const field of [
      "hasCompany",
      "hasService",
      "hasStaff",
      "hasAvailability",
      "isPublished",
    ]) {
      expect(slice).toContain(field);
    }
    expect(slice).toContain('.from("staff_availability")');
  });
});

describe("D1/D2/D-AV1 — availability + time-off + business-hours/holiday fns are registered via the staff-portal re-export", () => {
  const PORTAL = "src/lib/staff-portal.functions.ts";

  it("staff-portal re-exports all three owner availability fns", () => {
    const source = read(PORTAL);
    for (const name of [
      "listStaffAvailabilityForOwner",
      "upsertStaffAvailabilityForOwner",
      "deleteStaffAvailabilityForOwner",
    ]) {
      expect(source).toContain(name);
    }
    expect(source).toContain('} from "./staff-availability.functions";');
  });

  it("staff-portal re-exports all six time-off fns", () => {
    const source = read(PORTAL);
    for (const name of [
      "listStaffTimeOff",
      "upsertStaffTimeOff",
      "deleteStaffTimeOff",
      "listMyTimeOff",
      "upsertMyTimeOff",
      "deleteMyTimeOff",
    ]) {
      expect(source).toContain(name);
    }
    expect(source).toContain('} from "./staff-time-off.functions";');
  });

  it("staff-portal re-exports all six business-hours/holiday fns (D-AV1)", () => {
    const source = read(PORTAL);
    for (const name of [
      "listBusinessHours",
      "upsertBusinessHours",
      "deleteBusinessHours",
      "listCompanyHolidays",
      "createCompanyHoliday",
      "deleteCompanyHoliday",
    ]) {
      expect(source).toContain(name);
    }
    expect(source).toContain('} from "./business-hours.functions";');
    expect(source).toContain('} from "./company-holidays.functions";');
  });

  it("the re-export is the registration path: the four modules have no route/component importer of their own", () => {
    // TanStack Start only registers a createServerFn imported by
    // client-reachable code. staff-portal is imported by the staff route;
    // removing this re-export unregisters all fifteen fns again (the built
    // registry grep in the evidence file is the live proof).
    expect(read(PORTAL)).toContain("D1/D2/D-AV1 — server-function registration re-export.");
    expect(read("src/lib/staff-availability.functions.ts")).not.toContain("export {");
  });
});

describe("D3 — a supplied id inserts when the row does not exist", () => {
  const UPSERTS: Array<{ file: string; start: string; end: string; table: string }> = [
    {
      file: "src/lib/services.functions.ts",
      start: "export const upsertMyService",
      end: "export const deleteMyService",
      table: '"services"',
    },
    {
      file: "src/lib/staff.functions.ts",
      start: "export const upsertMyStaff",
      end: "export const deleteMyStaff",
      table: '"staff_members"',
    },
    {
      file: "src/lib/locations.functions.ts",
      start: "export const upsertLocation",
      end: "export const deleteLocation",
      table: '"locations"',
    },
    {
      file: "src/lib/staff-availability.functions.ts",
      start: "export const upsertStaffAvailabilityForOwner",
      end: "export const deleteStaffAvailabilityForOwner",
      table: '"staff_availability"',
    },
    {
      file: "src/lib/staff-time-off.functions.ts",
      start: "export const upsertStaffTimeOff",
      end: "export const deleteStaffTimeOff",
      table: '"staff_time_off"',
    },
    {
      file: "src/lib/staff-time-off.functions.ts",
      start: "export const upsertMyTimeOff",
      end: "export const deleteMyTimeOff",
      table: '"staff_time_off"',
    },
    {
      file: "src/lib/staff-portal.functions.ts",
      start: "export const upsertMyAvailability",
      end: "export const deleteMyAvailability",
      table: '"staff_availability"',
    },
    {
      file: "src/lib/staff-overrides.functions.ts",
      start: "export const upsertStaffOverride",
      end: "export const deleteStaffOverride",
      table: '"staff_hour_overrides"',
    },
    {
      file: "src/lib/gallery.functions.ts",
      start: "export const upsertMyGalleryItem",
      end: "export const deleteMyGalleryItem",
      table: '"gallery_items"',
    },
  ];

  it("every id-taking upsert looks the row up first and branches on existence, not on id presence", () => {
    for (const u of UPSERTS) {
      const source = read(u.file);
      const slice = source.slice(source.indexOf(u.start), source.indexOf(u.end));
      expect(slice).toContain("let existingId: string | null = null;");
      expect(slice).toContain(".maybeSingle()");
      expect(slice).toContain(`.from(${u.table})`);
      expect(slice).toContain('.eq("id", existingId)');
      expect(slice).not.toContain("const { data: result, error } = data.id");
      expect(slice).not.toContain("const { data: result, error } = id");
    }
  });

  it("the quota gate keys on insert, not on id absence", () => {
    for (const file of [
      "src/lib/services.functions.ts",
      "src/lib/staff.functions.ts",
      "src/lib/locations.functions.ts",
    ]) {
      const source = read(file);
      expect(source).toContain("if (!existingId) {");
      expect(source).not.toContain("if (!data.id) {");
    }
  });
});

describe("D4 — services quota column migration", () => {
  it("a new migration adds plans.max_services with the exact declared definition", () => {
    const sql = read("supabase/migrations/20261125030000_plans_max_services.sql");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS max_services integer NOT NULL DEFAULT 3");
    expect(sql).toContain("20260728092319");
    expect(sql).not.toMatch(/DROP COLUMN/);
  });

  it("the old migration declaring max_services is untouched", () => {
    const sql = read("supabase/migrations/20260728092319_9c79296e-dace-4807-8efa-5ae79a221e5e.sql");
    expect(sql).toContain("max_services integer NOT NULL DEFAULT 3,");
  });

  it("enforceQuota is a documented no-op without a subscription — no fake enforcement", () => {
    // enforceQuota returns silently when the company has no subscriptions
    // row or the plan sets no limit. Acme has no subscription, so the
    // services quota cannot bite for Acme until one exists — the
    // migration adds the column, it does not invent a limit.
    const source = read("src/lib/quota-enforce.ts");
    expect(source).toContain('.from("subscriptions")');
    expect(source).toContain("if (limit == null) return;");
  });

  it("upsertMyService still calls enforceQuota on the insert path", () => {
    const source = read("src/lib/services.functions.ts");
    const slice = source.slice(
      source.indexOf("export const upsertMyService"),
      source.indexOf("export const deleteMyService"),
    );
    expect(slice).toContain('enforceQuota(context.supabase, companyId, "services")');
    expect(slice).toContain("if (!existingId) {");
  });
});
