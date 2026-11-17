/**
 * Property tests for the RLHF reward function (computeFeedbackReward).
 * The function maps thumbs/rating feedback to a reward in [-1, 1]; these
 * properties pin its bounds, precedence, monotonicity, clamping, and
 * symmetry against randomly generated inputs (seeded, reproducible).
 */
import { describe, expect, it } from "vitest";
import { computeFeedbackReward } from "@/lib/ai/conversation-handlers.server";
import {
  checkProperty,
  genBool,
  genFloat,
  genOptional,
} from "./property-harness";

const feedbackGen = (rand: () => number) => ({
  thumbs: genOptional(genBool)(rand),
  rating: genOptional(genFloat(-10, 10))(rand),
});

describe("computeFeedbackReward properties", () => {
  it("stays within [-1, 1] for any input", () => {
    checkProperty("reward-bounded", feedbackGen, 500, 42, ({ thumbs, rating }) => {
      const reward = computeFeedbackReward(thumbs, rating);
      expect(reward).toBeGreaterThanOrEqual(-1);
      expect(reward).toBeLessThanOrEqual(1);
    });
  });

  it("lets thumbs take precedence over any rating", () => {
    checkProperty(
      "thumbs-precedence",
      (rand) => ({ thumbs: genBool(rand), rating: genFloat(-10, 10)(rand) }),
      300,
      7,
      ({ thumbs, rating }) => {
        expect(computeFeedbackReward(thumbs, rating)).toBe(thumbs ? 1.0 : -1.0);
      },
    );
  });

  it("is non-decreasing in rating when no thumbs are given", () => {
    checkProperty(
      "rating-monotone",
      (rand) => {
        const a = genFloat(-10, 10)(rand);
        const b = genFloat(-10, 10)(rand);
        return { low: Math.min(a, b), high: Math.max(a, b) };
      },
      300,
      11,
      ({ low, high }) => {
        expect(computeFeedbackReward(undefined, low)).toBeLessThanOrEqual(
          computeFeedbackReward(undefined, high),
        );
      },
    );
  });

  it("clamps ratings outside [1, 5] to the endpoints", () => {
    checkProperty(
      "rating-clamp",
      (rand) => ({ high: genFloat(5, 50)(rand), low: genFloat(-50, 1)(rand) }),
      200,
      13,
      ({ high, low }) => {
        expect(computeFeedbackReward(undefined, high)).toBe(
          computeFeedbackReward(undefined, 5),
        );
        expect(computeFeedbackReward(undefined, low)).toBe(
          computeFeedbackReward(undefined, 1),
        );
      },
    );
  });

  it("is symmetric around rating 3", () => {
    checkProperty(
      "rating-symmetry",
      (rand) => ({ rating: genFloat(1, 5)(rand) }),
      300,
      17,
      ({ rating }) => {
        expect(computeFeedbackReward(undefined, rating)).toBeCloseTo(
          -computeFeedbackReward(undefined, 6 - rating),
          12,
        );
      },
    );
  });

  it("pins the neutral and extreme points", () => {
    expect(computeFeedbackReward(undefined, undefined)).toBe(0.0);
    expect(computeFeedbackReward(undefined, 3)).toBe(0.0);
    expect(computeFeedbackReward(undefined, 1)).toBe(-1.0);
    expect(computeFeedbackReward(undefined, 5)).toBe(1.0);
    expect(computeFeedbackReward(true, 1)).toBe(1.0);
    expect(computeFeedbackReward(false, 5)).toBe(-1.0);
  });
});
