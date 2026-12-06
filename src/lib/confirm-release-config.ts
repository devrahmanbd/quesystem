/**
 * Phase 2.2 — confirm / release / waitlist configuration.
 *
 * Pure helpers (no DB access). The only environment read is the public
 * base URL for customer-facing links, passed explicitly where testable.
 *
 * D2 defaults (user-settled): a pending booking must be confirmed 24h
 * before the appointment; a waitlist offer holds the slot for 15 min.
 * Both are per-company overrides (companies.confirm_deadline_hours /
 * waitlist_hold_minutes); NULL means "use the default". Out-of-range
 * stored values fall back to the default rather than failing.
 */

/** Default: confirm 24h before the appointment. */
export const DEFAULT_CONFIRM_DEADLINE_HOURS = 24;
/** Default: a waitlist offer is valid for 15 minutes. The offer does NOT
 *  reserve the slot (F6): a direct booking can take it while the offer
 *  is outstanding, and acceptance re-validates capacity at admission. */
export const DEFAULT_WAITLIST_HOLD_MINUTES = 15;
/** A booking made inside the deadline window still gets this long to confirm. */
export const CONFIRM_GRACE_MINUTES = 60;
/** Admission hardening (A10): an idempotency key replays only within this
 * long of the original booking's creation. The admission RPC enforces the
 * same 24h window in SQL; keep the two in sync (see admission-hardening
 * unit test). An expired key raises 'Idempotency key expired.' */
export const IDEMPOTENCY_KEY_TTL_HOURS = 24;
/** The confirm nudge goes out this long before the deadline. */
export const CONFIRM_NUDGE_LEAD_MINUTES = 120;

export function getConfirmReleaseConfig(
  row:
    | {
        confirm_deadline_hours?: number | null;
        waitlist_hold_minutes?: number | null;
      }
    | null
    | undefined,
): { confirmDeadlineHours: number; waitlistHoldMinutes: number } {
  const hours = row?.confirm_deadline_hours;
  const minutes = row?.waitlist_hold_minutes;
  return {
    confirmDeadlineHours:
      typeof hours === "number" && Number.isFinite(hours) && hours >= 1 && hours <= 72
        ? hours
        : DEFAULT_CONFIRM_DEADLINE_HOURS,
    waitlistHoldMinutes:
      typeof minutes === "number" && Number.isFinite(minutes) && minutes >= 5 && minutes <= 120
        ? minutes
        : DEFAULT_WAITLIST_HOLD_MINUTES,
  };
}

/**
 * Confirm deadline = scheduled_at minus the deadline hours, but never
 * sooner than now + the grace floor. Without the floor, a booking made
 * inside the window (e.g. 2h before the appointment with a 24h rule)
 * would be released the instant it was created.
 */
export function computeConfirmDeadline(
  scheduledAt: string | Date,
  deadlineHours: number,
  now: Date = new Date(),
): Date {
  const scheduled = new Date(scheduledAt).getTime();
  const byRule = scheduled - deadlineHours * 3_600_000;
  const floor = now.getTime() + CONFIRM_GRACE_MINUTES * 60_000;
  return new Date(Math.max(byRule, floor));
}

export function computeOfferExpiry(now: Date, holdMinutes: number): Date {
  return new Date(now.getTime() + holdMinutes * 60_000);
}

export function computeNudgeAt(deadline: string | Date, now: Date = new Date()): Date {
  const nudge = new Date(deadline).getTime() - CONFIRM_NUDGE_LEAD_MINUTES * 60_000;
  return new Date(Math.max(nudge, now.getTime()));
}

export function isOfferLive(
  offerExpiresAt: string | Date | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!offerExpiresAt) return false;
  return new Date(offerExpiresAt).getTime() > now.getTime();
}

export function isReleaseDue(
  confirmDeadline: string | Date | null | undefined,
  status: string,
  now: Date = new Date(),
): boolean {
  if (status !== "pending" || !confirmDeadline) return false;
  return new Date(confirmDeadline).getTime() <= now.getTime();
}

/**
 * Public base URL for links sent to customers (SMS/email). Staging MUST
 * set PUBLIC_SITE_URL (or SITE_URL / PUBLIC_APP_URL) to the staging host,
 * or confirm links point at production.
 */
export function resolvePublicBaseUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  const raw = env.PUBLIC_SITE_URL ?? env.SITE_URL ?? env.PUBLIC_APP_URL ?? "";
  const base = raw.trim().replace(/\/+$/, "");
  return base || "https://que.qubickle.com";
}

export function manageBookingUrl(baseUrl: string, slug: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/u/${encodeURIComponent(slug)}/booking/${encodeURIComponent(token)}`;
}

export function waitlistOfferUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/waitlist/${encodeURIComponent(token)}`;
}
