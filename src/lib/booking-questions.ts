/**
 * Booking-question identity (G6 fix).
 *
 * The Services form stores each question with a `key` (see `questionSchema`
 * in services.functions.ts: `key` is required and unique, and `visibleIf`
 * references another question by `key`). The public page and the server-side
 * validator historically read `id` / `visibleIf.questionId` instead, so a
 * stored question was invisible to both: the page never rendered it, while
 * the server rejected any booking for its unanswered required question.
 *
 * The stored `key` is canonical. `id` is accepted as a legacy fallback so
 * rows written with the old shape keep working. No migration: the data never
 * changes, only the read path normalizes.
 */
export type StoredBookingQuestion = {
  key?: string;
  id?: string;
  label: string;
  required?: boolean;
  type?: string;
  options?: string[];
  visibleIf?: { key?: string; questionId?: string; equals: unknown };
};

/** The answer key for a question: its stored `key`, falling back to legacy `id`. */
export function bookingQuestionKey(q: StoredBookingQuestion): string | undefined {
  return q.key ?? q.id;
}

/**
 * Whether a question is visible given the answers so far. The conditional
 * reference is by `key` (legacy `questionId`). A condition that names no
 * reference is treated as visible (fail-closed: a required question must not
 * be silently skippable because its condition is malformed).
 */
export function bookingQuestionVisible(
  q: StoredBookingQuestion,
  answers: Record<string, unknown>,
): boolean {
  if (!q.visibleIf) return true;
  const refKey = q.visibleIf.key ?? q.visibleIf.questionId;
  if (refKey === undefined) return true;
  return answers[refKey] === q.visibleIf.equals;
}

function isAnswered(value: unknown): boolean {
  return value !== undefined && value !== "" && value !== null;
}

/**
 * Labels, in definition order, of visible required questions with no answer.
 * Questions with neither `key` nor `id` are skipped: they cannot be
 * answered or identified, and must not block booking.
 */
export function missingRequiredQuestionLabels(
  questions: unknown,
  answers: Record<string, unknown>,
): string[] {
  if (!Array.isArray(questions)) return [];
  const missing: string[] = [];
  for (const raw of questions as StoredBookingQuestion[]) {
    if (!raw || typeof raw !== "object") continue;
    const key = bookingQuestionKey(raw);
    if (!key) continue;
    if (raw.required && bookingQuestionVisible(raw, answers) && !isAnswered(answers[key])) {
      missing.push(raw.label);
    }
  }
  return missing;
}
