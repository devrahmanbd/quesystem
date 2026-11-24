/**
 * Pure HH:MM helpers shared by availability / override validation.
 * No server imports here, so unit tests can exercise the rules directly
 * and every server fn applies the same check.
 */
export const TIME_RE = /^\d{2}:\d{2}(:\d{2})?$/;

/** Minutes since midnight. Throws a clear error for a malformed value. */
export function timeToMinutes(value: string): number {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(value);
  if (!m) throw new Error(`Invalid time "${value}". Use HH:MM.`);
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  const seconds = m[3] === undefined ? 0 : Number(m[3]);
  if (hours > 23 || minutes > 59 || seconds > 59) {
    throw new Error(`Invalid time "${value}". Use HH:MM.`);
  }
  return hours * 60 + minutes;
}

/** Throws unless both times are HH:MM and end is strictly after start. */
export function assertTimeRange(start: string, end: string, label = "Time range"): void {
  if (!TIME_RE.test(start) || !TIME_RE.test(end)) {
    throw new Error(`${label} times must be HH:MM.`);
  }
  if (timeToMinutes(end) <= timeToMinutes(start)) {
    throw new Error(`${label} end time must be after start time.`);
  }
}

/** True when two half-open [start, end) windows share any minute. */
export function windowsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  return timeToMinutes(aStart) < timeToMinutes(bEnd) && timeToMinutes(bStart) < timeToMinutes(aEnd);
}
