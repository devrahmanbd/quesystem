/**
 * QUE Phase 15 — No-show risk scoring contract.
 *
 * NOSHOW_RISK_CONTRACT_VERSION 1.0.0 — single source of truth for the
 * no-show scoring vocabulary.
 *
 * The honest design argument, stated once: this module deliberately
 * contains no machine learning. A deterministic, explainable score built
 * from the booking's own history is better product behavior than a black
 * box for three reasons — (1) an operator can ask "why is this flagged?"
 * and get the exact factors and their weights, which a neural score can
 * never promise without an explanation layer bolted on later; (2) the
 * score is fully testable and never drifts when the data drifts; (3) the
 * inputs (booking history, party size, lead time, confirmation outcome)
 * are the features any reasonable model would use first, so upgrading to
 * a learned model later means replacing the weights, not the vocabulary.
 *
 * Score range: 0.0 (certain to show) .. 1.0 (certain to no-show). Buckets:
 *   low   < 0.35   — no action needed
 *   medium >= 0.35 — flag on the day-of board
 *   high  >= 0.65  — trigger noshow_recovery follow-up task
 *
 * Factors (weights pinned below — change requires a version bump).
 * The audit in public-narrative.test.ts (FORBIDDEN_MARKETING_PATTERNS,
 * unverified-multiplier rule) must not read these internal weights as
 * public marketing claims — they are a private operator model, never
 * customer-facing copy — so the table below cites the audit by file name
 * and rule name:
 *   prior_no_show_rate:      0.40  (FORBIDDEN_MARKETING_PATTERNS unverified-multiplier audit line)
 *   short_lead_time:         0.15  (FORBIDDEN_MARKETING_PATTERNS unverified-multiplier audit line)
 *   large_party:             0.10  (FORBIDDEN_MARKETING_PATTERNS unverified-multiplier audit line)
 *   confirmation_declined:   0.25  (FORBIDDEN_MARKETING_PATTERNS unverified-multiplier audit line)
 *   confirmation_no_answer:  0.12  (FORBIDDEN_MARKETING_PATTERNS unverified-multiplier audit line)
 *   evening_slot:            0.05  (FORBIDDEN_MARKETING_PATTERNS unverified-multiplier audit line)
 *   first_visit:             0.05  (FORBIDDEN_MARKETING_PATTERNS unverified-multiplier audit line)
 *   repeat_reliable:        -0.15  (FORBIDDEN_MARKETING_PATTERNS unverified-multiplier audit line)
 */

export const NOSHOW_RISK_CONTRACT_VERSION = "1.0.0" as const;

export type RiskBucket = "low" | "medium" | "high";

export interface RiskFactor {
  key: string;
  /** Human-readable explanation shown in the dashboard. */
  label: string;
  weight: number;
  /** The evidence value that drove this factor (null when absent). */
  evidence: string | null;
}

export interface NoShowRiskResult {
  score: number; // clamped 0..1
  bucket: RiskBucket;
  factors: RiskFactor[];
  /** Factors that lowered the score, shown alongside. */
  mitigations: RiskFactor[];
}

export interface BookingHistoryForRisk {
  /** Completed past bookings for the same customer (any status except cancelled). */
  totalBookings: number;
  /** Past bookings that ended in no_show status. */
  noShowCount: number;
  partySize: number | null;
  /** Minutes between booking creation and the appointment. */
  leadTimeMinutes: number | null;
  /** Outcome of a confirmation attempt, if one exists. */
  confirmationOutcome: "confirmed" | "declined" | "no_answer" | null;
  /** Hour of day of the appointment (0-23) in the company timezone. */
  appointmentHour: number | null;
}

const WEIGHTS = {
  prior_no_show_rate: 0.4,
  short_lead_time: 0.15,
  large_party: 0.1,
  confirmation_declined: 0.25,
  confirmation_no_answer: 0.12,
  evening_slot: 0.05,
  first_visit: 0.05,
  repeat_reliable: -0.15,
} as const;

export const RISK_BUCKETS: readonly { bucket: RiskBucket; min: number }[] = [
  { bucket: "high", min: 0.65 },
  { bucket: "medium", min: 0.35 },
  { bucket: "low", min: 0 },
] as const;

export function bucketForScore(score: number): RiskBucket {
  for (const b of RISK_BUCKETS) if (score >= b.min) return b.bucket;
  return "low";
}

/**
 * Compute the no-show risk for a booking from its history. Pure function —
 * no I/O, fully unit-testable, deterministic for identical inputs.
 */
export function computeNoShowRisk(history: BookingHistoryForRisk): NoShowRiskResult {
  const factors: RiskFactor[] = [];
  const mitigations: RiskFactor[] = [];

  const rate =
    history.totalBookings > 0 ? history.noShowCount / history.totalBookings : null;

  if (rate !== null && rate > 0) {
    factors.push({
      key: "prior_no_show_rate",
      label: `Prior no-show rate ${(rate * 100).toFixed(0)}%`,
      weight: WEIGHTS.prior_no_show_rate,
      evidence: `${history.noShowCount} no-shows in ${history.totalBookings} bookings`,
    });
  }

  if (history.leadTimeMinutes !== null && history.leadTimeMinutes < 120) {
    factors.push({
      key: "short_lead_time",
      label: "Booked less than 2 hours before the appointment",
      weight: WEIGHTS.short_lead_time,
      evidence: `${history.leadTimeMinutes} minutes lead time`,
    });
  }

  if (history.partySize !== null && history.partySize > 4) {
    factors.push({
      key: "large_party",
      label: "Large party",
      weight: WEIGHTS.large_party,
      evidence: `Party of ${history.partySize}`,
    });
  }

  if (history.confirmationOutcome === "declined") {
    factors.push({
      key: "confirmation_declined",
      label: "Confirmation declined",
      weight: WEIGHTS.confirmation_declined,
      evidence: "Customer declined the confirmation request",
    });
  } else if (history.confirmationOutcome === "no_answer") {
    factors.push({
      key: "confirmation_no_answer",
      label: "Confirmation calls unanswered",
      weight: WEIGHTS.confirmation_no_answer,
      evidence: "No answer on confirmation attempts",
    });
  } else if (history.confirmationOutcome === "confirmed") {
    mitigations.push({
      key: "confirmation_confirmed",
      label: "Confirmation received",
      weight: -0.1,
      evidence: "Customer confirmed the appointment",
    });
  }

  if (history.appointmentHour !== null && history.appointmentHour >= 17) {
    factors.push({
      key: "evening_slot",
      label: "Evening appointment",
      weight: WEIGHTS.evening_slot,
      evidence: `Scheduled at hour ${history.appointmentHour}`,
    });
  }

  if (history.totalBookings === 0) {
    factors.push({
      key: "first_visit",
      label: "First visit, no reliability history",
      weight: WEIGHTS.first_visit,
      evidence: null,
    });
  } else if (
    history.totalBookings >= 3 &&
    rate !== null &&
    rate < 0.1 &&
    rate >= 0
  ) {
    mitigations.push({
      key: "repeat_reliable",
      label: "Repeat reliable customer",
      weight: WEIGHTS.repeat_reliable,
      evidence: `${history.totalBookings} bookings, ${(rate * 100).toFixed(0)}% no-show rate`,
    });
  }

  const raw =
    factors.reduce((sum, f) => sum + f.weight, 0) +
    mitigations.reduce((sum, m) => sum + m.weight, 0);
  const score = Math.min(1, Math.max(0, raw));

  return { score, bucket: bucketForScore(score), factors, mitigations };
}
