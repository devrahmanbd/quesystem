import { z } from "zod";

const identifier = z.string().min(1).max(60);
const visibilitySchema = z
  .union([z.object({ questionId: identifier }), z.object({ key: identifier })])
  .and(z.object({ equals: z.union([z.string(), z.number(), z.boolean()]) }))
  .transform((rule) => ({
    questionId: "questionId" in rule ? rule.questionId : rule.key,
    equals: rule.equals,
  }));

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
  .transform((question) => ({
    id: "id" in question ? question.id : question.key,
    label: question.label,
    type: question.type,
    required: question.required,
    ...(question.options && { options: question.options }),
    ...(question.visibleIf && { visibleIf: question.visibleIf }),
  }));

export type BookingQuestion = z.output<typeof bookingQuestionSchema>;

export function readBookingQuestions(value: unknown): BookingQuestion[] {
  return z.array(bookingQuestionSchema).parse(value ?? []);
}

export function isBookingQuestionVisible(
  question: BookingQuestion,
  answers: Record<string, unknown>,
): boolean {
  const rule = question.visibleIf;
  return (
    !rule || (Object.hasOwn(answers, rule.questionId) && answers[rule.questionId] === rule.equals)
  );
}

export function findUnansweredRequiredQuestion(
  questions: BookingQuestion[],
  answers: Record<string, unknown>,
): BookingQuestion | undefined {
  return questions.find((question) => {
    const answer = Object.hasOwn(answers, question.id) ? answers[question.id] : undefined;
    return (
      question.required &&
      isBookingQuestionVisible(question, answers) &&
      (answer === undefined || answer === null || (typeof answer === "string" && !answer.trim()))
    );
  });
}
