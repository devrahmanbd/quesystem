export const PUBLIC_LEAD_ATTEMPT_WINDOW_MS = 5 * 60_000;
export const PUBLIC_LEAD_MAX_LOCAL_ATTEMPTS = 3;

/**
 * Treat persisted state as hostile. This function accepts only finite timestamps
 * within the current window and returns a safe, bounded list for the UI guard.
 */
export function activePublicLeadAttempts(
  raw: unknown,
  now: number,
  windowMs = PUBLIC_LEAD_ATTEMPT_WINDOW_MS,
): number[] {
  if (!Array.isArray(raw) || !Number.isFinite(now) || windowMs <= 0) return [];
  return raw
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
    .filter((timestamp) => timestamp <= now && now - timestamp < windowMs)
    .slice(-PUBLIC_LEAD_MAX_LOCAL_ATTEMPTS);
}

export function canSubmitPublicLead(
  raw: unknown,
  now: number,
  maxAttempts = PUBLIC_LEAD_MAX_LOCAL_ATTEMPTS,
): boolean {
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) return false;
  return activePublicLeadAttempts(raw, now).length < maxAttempts;
}

export function nextPublicLeadAttempts(raw: unknown, now: number): number[] {
  if (!Number.isFinite(now)) return activePublicLeadAttempts(raw, Date.now());
  return [...activePublicLeadAttempts(raw, now), now].slice(-PUBLIC_LEAD_MAX_LOCAL_ATTEMPTS);
}

/** Header input is untrusted. Keep client wait messages finite and meaningful. */
export function safePublicLeadRetryAfter(value: string | null, fallbackSeconds = 60): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallbackSeconds;
  return Math.min(3_600, Math.max(1, Math.floor(parsed)));
}
