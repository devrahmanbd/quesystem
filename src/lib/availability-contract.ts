import { z } from "zod";

/**
 * A calendar-day input is deliberately distinct from an instant. Availability
 * evaluates this date in the workspace timezone inside the database authority.
 */
export const CompanyLocalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a YYYY-MM-DD calendar date.")
  .refine((value) => {
    const parsed = new Date(`${value}T12:00:00.000Z`);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Use a real calendar date.");

export function isCompanyLocalDate(value: string): boolean {
  return CompanyLocalDateSchema.safeParse(value).success;
}

export type AvailabilityEnvelope = {
  slots: string[];
  scheduleVersion: number | null;
};
