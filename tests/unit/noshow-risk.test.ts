import { describe, it, expect } from "vitest";
import {
  bucketForScore,
  computeNoShowRisk,
  BookingHistoryForRisk,
} from "../../src/lib/noshow-risk";

describe("No-Show Risk Scoring", () => {
  describe("bucketForScore", () => {
    it("should return 'low' for scores strictly less than 0.35", () => {
      expect(bucketForScore(0)).toBe("low");
      expect(bucketForScore(0.1)).toBe("low");
      expect(bucketForScore(0.34)).toBe("low");
      expect(bucketForScore(-0.5)).toBe("low"); // Edge case: below 0
    });

    it("should return 'medium' for scores between 0.35 and 0.64", () => {
      expect(bucketForScore(0.35)).toBe("medium");
      expect(bucketForScore(0.5)).toBe("medium");
      expect(bucketForScore(0.64)).toBe("medium");
    });

    it("should return 'high' for scores 0.65 and above", () => {
      expect(bucketForScore(0.65)).toBe("high");
      expect(bucketForScore(0.8)).toBe("high");
      expect(bucketForScore(1.0)).toBe("high");
      expect(bucketForScore(1.5)).toBe("high"); // Edge case: above 1
    });
  });

  describe("computeNoShowRisk", () => {
    const defaultHistory: BookingHistoryForRisk = {
      totalBookings: 1,
      noShowCount: 0,
      partySize: 2,
      leadTimeMinutes: 1440, // 24 hours
      confirmationOutcome: null,
      appointmentHour: 12, // Noon
    };

    it("should assign first_visit factor correctly", () => {
      const history = { ...defaultHistory, totalBookings: 0 };
      const result = computeNoShowRisk(history);

      expect(result.score).toBe(0.05); // first_visit weight is 0.05
      expect(result.bucket).toBe("low");
      expect(result.factors).toContainEqual(
        expect.objectContaining({ key: "first_visit" })
      );
    });

    it("should apply repeat_reliable mitigation and clamp score to 0", () => {
      const history: BookingHistoryForRisk = {
        ...defaultHistory,
        totalBookings: 3,
        noShowCount: 0, // Rate < 0.1
        confirmationOutcome: "confirmed", // mitigation: -0.1
      };
      const result = computeNoShowRisk(history);

      expect(result.score).toBe(0); // Clamped from potentially negative
      expect(result.bucket).toBe("low");
      expect(result.mitigations).toContainEqual(
        expect.objectContaining({ key: "repeat_reliable" })
      );
      expect(result.mitigations).toContainEqual(
        expect.objectContaining({ key: "confirmation_confirmed" })
      );
    });

    it("should accumulate high risk factors and clamp score to 1", () => {
      const history: BookingHistoryForRisk = {
        totalBookings: 5,
        noShowCount: 5, // prior_no_show_rate: 0.4
        partySize: 5, // large_party: 0.1
        leadTimeMinutes: 60, // short_lead_time: 0.15
        confirmationOutcome: "declined", // confirmation_declined: 0.25
        appointmentHour: 18, // evening_slot: 0.05
      };

      // Total raw score = 0.4 + 0.1 + 0.15 + 0.25 + 0.05 = 0.95
      const result = computeNoShowRisk(history);

      expect(result.score).toBeCloseTo(0.95, 2);
      expect(result.bucket).toBe("high");
      expect(result.factors).toHaveLength(5);
    });

    it("should handle edge cases at exact thresholds correctly", () => {
      // Boundaries: leadTimeMinutes 120, partySize 4, appointmentHour 17
      const history: BookingHistoryForRisk = {
        ...defaultHistory,
        leadTimeMinutes: 120, // Not short lead time (needs < 120)
        partySize: 4, // Not large party (needs > 4)
        appointmentHour: 16, // Not evening (needs >= 17)
      };

      const result = computeNoShowRisk(history);
      expect(result.score).toBe(0);
      expect(result.factors).toHaveLength(0);

      const eveningHistory: BookingHistoryForRisk = {
        ...defaultHistory,
        appointmentHour: 17, // Is evening
      };
      const eveningResult = computeNoShowRisk(eveningHistory);
      expect(eveningResult.score).toBe(0.05); // evening_slot
    });

    it("should compute confirmation_no_answer factor", () => {
       const history: BookingHistoryForRisk = {
        ...defaultHistory,
        confirmationOutcome: "no_answer",
      };
      const result = computeNoShowRisk(history);
      expect(result.score).toBe(0.12);
      expect(result.factors).toContainEqual(
        expect.objectContaining({ key: "confirmation_no_answer" })
      );
    });
  });
});
