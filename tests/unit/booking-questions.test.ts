/**
 * Booking-question identity (G6 fix): the Services form stores each question
 * with a `key`; the public page and the server validator historically read
 * `id`. These tests pin the normalization: stored `key` wins, legacy `id`
 * still works, conditional visibility resolves by `key`, and questions with
 * no usable key never block booking.
 */
import { describe, expect, it } from "vitest";
import {
  bookingQuestionKey,
  bookingQuestionVisible,
  missingRequiredQuestionLabels,
} from "@/lib/booking-questions";

describe("bookingQuestionKey", () => {
  it("prefers the stored key over a legacy id", () => {
    expect(bookingQuestionKey({ key: "allergies", id: "q1", label: "Allergies?" })).toBe(
      "allergies",
    );
  });

  it("falls back to a legacy id when no key was stored", () => {
    expect(bookingQuestionKey({ id: "q1", label: "Allergies?" })).toBe("q1");
  });

  it("returns undefined when neither key nor id exists", () => {
    expect(bookingQuestionKey({ label: "Allergies?" })).toBeUndefined();
  });
});

describe("bookingQuestionVisible", () => {
  it("is visible with no condition", () => {
    expect(bookingQuestionVisible({ key: "a", label: "A" }, {})).toBe(true);
  });

  it("resolves a key-shaped conditional reference", () => {
    const q = {
      key: "b",
      label: "B",
      visibleIf: { key: "a", equals: "yes" },
    };
    expect(bookingQuestionVisible(q, { a: "yes" })).toBe(true);
    expect(bookingQuestionVisible(q, { a: "no" })).toBe(false);
    expect(bookingQuestionVisible(q, {})).toBe(false);
  });

  it("resolves a legacy questionId conditional reference", () => {
    const q = {
      id: "b",
      label: "B",
      visibleIf: { questionId: "a", equals: "yes" },
    };
    expect(bookingQuestionVisible(q, { a: "yes" })).toBe(true);
    expect(bookingQuestionVisible(q, { a: "no" })).toBe(false);
  });
});

describe("missingRequiredQuestionLabels", () => {
  const requiredKey = { key: "allergies", label: "Any allergies?", required: true };
  const requiredLegacy = { id: "q1", label: "Any allergies?", required: true };

  it("flags a key-shaped required question with no answer", () => {
    expect(missingRequiredQuestionLabels([requiredKey], {})).toEqual(["Any allergies?"]);
  });

  it("accepts a key-shaped required question once answered", () => {
    expect(missingRequiredQuestionLabels([requiredKey], { allergies: "None" })).toEqual([]);
  });

  it("flags a legacy id-shaped required question with no answer", () => {
    expect(missingRequiredQuestionLabels([requiredLegacy], {})).toEqual(["Any allergies?"]);
  });

  it("accepts a legacy id-shaped required question once answered by id", () => {
    expect(missingRequiredQuestionLabels([requiredLegacy], { q1: "None" })).toEqual([]);
  });

  it("never flags an optional question", () => {
    const optional = { key: "notes", label: "Anything else?", required: false };
    expect(missingRequiredQuestionLabels([optional], {})).toEqual([]);
  });

  it("does not flag a required question hidden by its condition", () => {
    const conditional = {
      key: "b",
      label: "Details?",
      required: true,
      visibleIf: { key: "a", equals: "yes" },
    };
    expect(missingRequiredQuestionLabels([conditional], { a: "no" })).toEqual([]);
    expect(missingRequiredQuestionLabels([conditional], { a: "yes" })).toEqual(["Details?"]);
  });

  it("skips a question with neither key nor id instead of blocking booking", () => {
    const malformed = { label: "Broken?", required: true };
    expect(missingRequiredQuestionLabels([malformed], {})).toEqual([]);
  });

  it("returns no missing labels when there are no questions", () => {
    expect(missingRequiredQuestionLabels([], {})).toEqual([]);
    expect(missingRequiredQuestionLabels(undefined, {})).toEqual([]);
  });

  it("reports missing labels in definition order", () => {
    const questions = [
      { key: "a", label: "First?", required: true },
      { key: "b", label: "Second?", required: true },
    ];
    expect(missingRequiredQuestionLabels(questions, { b: "x" })).toEqual(["First?"]);
  });
});
