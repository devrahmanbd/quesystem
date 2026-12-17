/**
 * Public location + opening-hours projection for the tenant home page.
 *
 * Sources are already public-safe: active locations of published companies
 * and business hours of published companies are anon-readable by RLS
 * (locations policy "Active locations of published companies are viewable";
 * company/location business-hours SELECT policies). Only name, address,
 * phone, timezone and weekday windows cross this boundary — never ids of
 * staff, internal notes, or unpublished rows (the queries filter those).
 *
 * Weekday convention matches availability-settings: 0 = Sunday … 6 =
 * Saturday. A location with no location-specific rows falls back to the
 * company hours; a weekday with no row is simply not listed (unconstrained
 * in the booking engine), never invented as "Closed" unless a location row
 * explicitly says is_closed.
 */

export type PublicTenantLocation = {
  id: string;
  name: string;
  address: string | null;
  phone: string | null;
  timezone: string | null;
};

export type PublicLocationHoursRow = {
  location_id: string;
  weekday: number;
  is_closed: boolean;
  start_time: string | null;
  end_time: string | null;
};

export type PublicCompanyHoursRow = {
  weekday: number;
  start_time: string;
  end_time: string;
};

export type PublicHoursLine = { weekday: number; label: string };

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

/** "09:00:00" / "09:00" -> "09:00"; anything else is dropped, not guessed. */
export function formatHoursTime(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(value.trim());
  return match ? `${match[1]}:${match[2]}` : null;
}

export function publicHoursLines(
  locationId: string,
  locationHours: PublicLocationHoursRow[],
  companyHours: PublicCompanyHoursRow[],
): PublicHoursLine[] {
  const own = locationHours.filter((row) => row.location_id === locationId);
  const lines: PublicHoursLine[] = [];
  if (own.length > 0) {
    for (const row of [...own].sort((a, b) => a.weekday - b.weekday)) {
      const day = WEEKDAYS[row.weekday];
      if (!day) continue;
      if (row.is_closed) {
        lines.push({ weekday: row.weekday, label: `${day} · Closed` });
        continue;
      }
      const start = formatHoursTime(row.start_time);
      const end = formatHoursTime(row.end_time);
      if (start && end) lines.push({ weekday: row.weekday, label: `${day} · ${start}–${end}` });
    }
    return lines;
  }
  for (const row of [...companyHours].sort((a, b) => a.weekday - b.weekday)) {
    const day = WEEKDAYS[row.weekday];
    const start = formatHoursTime(row.start_time);
    const end = formatHoursTime(row.end_time);
    if (day && start && end) {
      lines.push({ weekday: row.weekday, label: `${day} · ${start}–${end}` });
    }
  }
  return lines;
}

/** Company-level hours lines for businesses with no location rows at all. */
export function publicCompanyHoursLines(companyHours: PublicCompanyHoursRow[]): PublicHoursLine[] {
  return publicHoursLines("", [], companyHours);
}
