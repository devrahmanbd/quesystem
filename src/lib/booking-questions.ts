import { z } from "zod";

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

const identifier = z.string().min(1).max(60);
const visibilitySchema = z
  .union([z.object({ questionId: identifier }), z.object({ key: identifier })])
  .and(z.object({ equals: z.union([z.string(), z.number(), z.boolean()]) }))
  .transform((rule) => {
    const ref = "questionId" in rule ? rule.questionId : rule.key;
    // Emit both spellings: `key` is canonical (main/PR #47), `questionId`
    // is the normalized alias the operator form reads.
    return { questionId: ref, key: ref, equals: rule.equals };
  });

export const bookingQuestionSchema = z
  .union([z.object({ id: identifier }), z.object({ key: identifier })])
  .and(
    z.object({
      label: z.string().min(1).max(200),
      type: z.enum(["text", "textarea", "select", "checkbox", "number"]).default("text"),
      required: z.boolean().default(false),
      options: z.array(z.string()).optional(),
      visibleIf: visibilitySchema.optional(),
    }),
  )
  .transform((question) => {
    // Stored `key` is canonical; when both are present `key` wins (PR #47).
    const key = "key" in question ? question.key : question.id;
    return {
      id: key,
      key,
      label: question.label,
      type: question.type,
      required: question.required,
      ...(question.options && { options: question.options }),
      ...(question.visibleIf && { visibleIf: question.visibleIf }),
    };
  });

// `key` is always present after normalization; optional in the type so
// builder UIs can construct a question by `id` before it is stored.
export type BookingQuestion = Omit<z.output<typeof bookingQuestionSchema>, "key" | "visibleIf"> & {
  key?: string;
  visibleIf?: {
    questionId: string;
    key?: string;
    equals: string | number | boolean;
  };
};

/**
 * Normalized questions for operator/services surfaces. Malformed entries
 * (no usable key/id, bad label) are dropped rather than throwing, so a
 * broken stored question can never brick booking config (PR #47 intent).
 */
export function readBookingQuestions(value: unknown): BookingQuestion[] {
  if (!Array.isArray(value)) return [];
  const out: BookingQuestion[] = [];
  for (const entry of value) {
    const parsed = bookingQuestionSchema.safeParse(entry);
    if (parsed.success) out.push(parsed.data);
  }
  return out;
}

export function isBookingQuestionVisible(
  question: BookingQuestion,
  answers: Record<string, unknown>,
): boolean {
  return bookingQuestionVisible(question, answers);
}

export function findUnansweredRequiredQuestion(
  questions: BookingQuestion[],
  answers: Record<string, unknown>,
): BookingQuestion | undefined {
  return questions.find((question) => {
    const answerKey = question.key ?? question.id;
    const answer = Object.hasOwn(answers, answerKey) ? answers[answerKey] : undefined;
    return (
      question.required &&
      isBookingQuestionVisible(question, answers) &&
      (answer === undefined ||
        answer === null ||
        (typeof answer === "string" && !answer.trim()) ||
        (Array.isArray(answer) && answer.length === 0))
    );
  });
}
