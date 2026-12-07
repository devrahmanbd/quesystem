import { describe, expect, it } from "vitest";
import {
  bookingQuestionSchema,
  findUnansweredRequiredQuestion,
  isBookingQuestionVisible,
  readBookingQuestions,
} from "../../src/lib/booking-questions";

describe("service booking questions", () => {
  const legacy = {
    key: "access",
    label: "Describe your access requirements",
    type: "textarea",
    required: true,
    visibleIf: { key: "needs_access", equals: "yes" },
  };

  it("preserves legacy keys as canonical identifiers through storage and configuration", () => {
    const canonical = bookingQuestionSchema.parse(legacy);
    expect(canonical).toEqual({
      id: "access",
      label: legacy.label,
      type: "textarea",
      required: true,
      visibleIf: { questionId: "needs_access", equals: "yes" },
    });
    expect(readBookingQuestions([legacy])).toEqual([canonical]);
    expect(readBookingQuestions(JSON.parse(JSON.stringify([canonical])))).toEqual([canonical]);
  });

  it("requires answers only when the configured question is visible", () => {
    const [question] = readBookingQuestions([legacy]);
    expect(isBookingQuestionVisible(question, { needs_access: "no" })).toBe(false);
    expect(findUnansweredRequiredQuestion([question], { needs_access: "no" })).toBeUndefined();
    expect(findUnansweredRequiredQuestion([question], { needs_access: "yes", access: "  " })).toBe(
      question,
    );
    expect(
      findUnansweredRequiredQuestion([question], { needs_access: "yes", access: "Ramp" }),
    ).toBeUndefined();
  });

  it("accepts explicit false and zero answers and ignores inherited properties", () => {
    const [question] = readBookingQuestions([{ id: "answer", label: "Answer", required: true }]);
    expect(findUnansweredRequiredQuestion([question], { answer: false })).toBeUndefined();
    expect(findUnansweredRequiredQuestion([question], { answer: 0 })).toBeUndefined();
    expect(findUnansweredRequiredQuestion([question], Object.create({ answer: true }))).toBe(
      question,
    );
  });
});
