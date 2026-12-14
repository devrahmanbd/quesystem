/**
 * Phase 15 — Reminders, productivity, and telephony readiness contract tests.
 *
 * Covers the pure, I/O-free surfaces of the six Phase 15 contract modules:
 *   telephony-provider.ts   — normalizeE164, closed status/intent sets
 *   sms-gateway.ts          — selectSmsAdapter, checkSmsConsent, template set
 *   phone-registry.ts       — assertOwnerType, normalizeForRegistry
 *   reminder-orchestration.ts — waves/roles/channels closed sets,
 *                               renderReminderBody, offset arithmetic
 *   noshow-risk.ts          — computeNoShowRisk, bucketForScore, clamping
 *   followup-tasks.ts       — kinds/statuses closed sets, assertTaskKind,
 *                               taskUniqKey, priority/due-offset policy
 *   ops-briefing.ts         — briefingWindow shape
 *
 * Anything here must remain pure: no Supabase calls, no env reads. The
 * async orchestration (planReminderWaves / dispatchDueReminders) is
 * exercised live by the fleet probes, not here.
 */
import { describe, it, expect } from "vitest";
import {
  normalizeE164,
  TELEPHONY_PROVIDER_CONTRACT_VERSION,
  CALL_STATUSES,
  CALL_INTENTS,
} from "@/lib/telephony-provider";
import {
  selectSmsAdapter,
  checkSmsConsent,
  SMS_TEMPLATE_VARIABLES,
  SMS_GATEWAY_CONTRACT_VERSION,
} from "@/lib/sms-gateway";
import {
  assertOwnerType,
  normalizeForRegistry,
  PHONE_OWNER_TYPES,
  PhoneRegistryError,
  PHONE_REGISTRY_CONTRACT_VERSION,
} from "@/lib/phone-registry";
import {
  REMINDER_WAVES,
  REMINDER_ROLES,
  REMINDER_CHANNELS,
  DEFAULT_WAVE_OFFSETS_MS,
  MAX_SMS_PER_MINUTE,
  renderReminderBody,
  REMINDER_ORCHESTRATION_CONTRACT_VERSION,
} from "@/lib/reminder-orchestration";
import {
  computeNoShowRisk,
  bucketForScore,
  RISK_BUCKETS,
  NOSHOW_RISK_CONTRACT_VERSION,
} from "@/lib/noshow-risk";
import {
  FOLLOWUP_TASK_KINDS,
  FOLLOWUP_TASK_STATUSES,
  assertTaskKind,
  taskUniqKey,
  DEFAULT_KIND_PRIORITY,
  DEFAULT_KIND_DUE_OFFSET_MS,
  FollowUpTasksError,
  FOLLOWUP_TASKS_CONTRACT_VERSION,
} from "@/lib/followup-tasks";
import { briefingWindow, OPS_BRIEFING_CONTRACT_VERSION } from "@/lib/ops-briefing";

describe("telephony-provider contract", () => {
  it("normalizes +prefixed E.164", () => {
    expect(normalizeE164("+12125550134")?.raw).toBe("+12125550134");
    expect(normalizeE164(" +44 7911 123456 ")?.raw).toBe("+447911123456");
    expect(normalizeE164("+8801712345678")?.raw).toBe("+8801712345678");
  });

  it("normalizes 00 international prefix", () => {
    expect(normalizeE164("00447911123456")?.raw).toBe("+447911123456");
  });

  it("applies the default country code and strips trunk zero", () => {
    expect(normalizeE164("07911123456", "+44")?.raw).toBe("+447911123456");
    expect(normalizeE164("2125550134", "+1")?.raw).toBe("+12125550134");
    expect(normalizeE164("01712345678", "+880")?.raw).toBe("+8801712345678");
  });

  it("returns null on empty / garbage / bare national numbers", () => {
    expect(normalizeE164(null)).toBeNull();
    expect(normalizeE164("")).toBeNull();
    expect(normalizeE164("   ")).toBeNull();
    expect(normalizeE164("abc-def")).toBeNull();
    expect(normalizeE164("07911123456")).toBeNull(); // no default, no prefix
    expect(normalizeE164("+")).toBeNull();
    expect(normalizeE164("00")).toBeNull();
  });

  it("rejects malformed + numbers", () => {
    expect(normalizeE164("+1")).toBeNull(); // too short
    expect(normalizeE164("+abc")).toBeNull();
    expect(normalizeE164("++12125550134")).toBeNull();
  });

  it("guards against a default country without + prefix", () => {
    expect(normalizeE164("7911123456", "44")).toBeNull();
  });

  it("has a pinned contract version and closed call sets", () => {
    expect(TELEPHONY_PROVIDER_CONTRACT_VERSION).toBe("1.0.0");
    expect(new Set(CALL_STATUSES).size).toBe(CALL_STATUSES.length);
    expect(new Set(CALL_INTENTS).size).toBe(CALL_INTENTS.length);
    expect(CALL_STATUSES).toContain("answered");
    expect(CALL_STATUSES).toContain("no_answer");
    expect(CALL_STATUSES).toContain("cancelled");
    expect(CALL_STATUSES).toContain("failed");
    expect(CALL_INTENTS).toContain("appointment_confirmation");
  });
});

describe("sms-gateway contract", () => {
  it("prefers twilio for sms when configured", () => {
    expect(selectSmsAdapter({ channel: "sms", secrets: { twilio_account_sid: "ACx" } })).toBe(
      "twilio",
    );
  });

  it("never selects ultramsg, even with only ultramsg credentials (2026-11-20 decision)", () => {
    expect(
      selectSmsAdapter({ channel: "sms", secrets: { ultramsg_instance_id: "inst" } }),
    ).toBeNull();
    expect(
      selectSmsAdapter({ channel: "whatsapp", secrets: { ultramsg_instance_id: "inst" } }),
    ).toBeNull();
    expect(selectSmsAdapter({ channel: "sms", secrets: {} })).toBeNull();
    expect(selectSmsAdapter({ channel: "whatsapp", secrets: {} })).toBeNull();
    // whatsapp channel does NOT inherit a twilio-only config.
    expect(
      selectSmsAdapter({ channel: "whatsapp", secrets: { twilio_account_sid: "ACx" } }),
    ).toBeNull();
    // whatsapp resolves to Meta when Meta credentials exist.
    expect(
      selectSmsAdapter({
        channel: "whatsapp",
        secrets: { meta_whatsapp_phone_number_id: "12345", ultramsg_instance_id: "inst" },
      }),
    ).toBe("meta_whatsapp");
  });

  it("only allows SMS with consent AND company enablement", () => {
    expect(checkSmsConsent({ companySmsEnabled: true, contactConsent: true }).allowed).toBe(true);
    expect(checkSmsConsent({ companySmsEnabled: false, contactConsent: true }).allowed).toBe(false);
    expect(checkSmsConsent({ companySmsEnabled: true, contactConsent: false }).allowed).toBe(false);
    expect(checkSmsConsent({ companySmsEnabled: null, contactConsent: true }).allowed).toBe(false);
    expect(checkSmsConsent({ companySmsEnabled: true, contactConsent: null })).toEqual({
      allowed: false,
      reason: "consent_missing",
    });
    expect(checkSmsConsent({ companySmsEnabled: false, contactConsent: false })).toEqual({
      allowed: false,
      reason: "no_gateway_configured",
    });
  });

  it("publishes the closed template variable set", () => {
    expect(SMS_TEMPLATE_VARIABLES).toContain("customer_name");
    expect(SMS_TEMPLATE_VARIABLES).toContain("scheduled_at_local");
    expect(SMS_TEMPLATE_VARIABLES).toContain("cancel_url");
    expect(SMS_TEMPLATE_VARIABLES).toHaveLength(8);
    expect(SMS_GATEWAY_CONTRACT_VERSION).toBe("2.0.0");
  });
});

describe("phone-registry contract", () => {
  it("accepts the closed owner types and rejects unknown ones", () => {
    for (const t of PHONE_OWNER_TYPES) expect(assertOwnerType(t)).toBe(t);
    expect(() => assertOwnerType("dog")).toThrow(PhoneRegistryError);
    expect(() => assertOwnerType("dog")).toThrow(/Unknown phone owner type/);
  });

  it("delegates registry normalization to E.164 semantics", () => {
    expect(normalizeForRegistry("+12125550134")?.e164).toBe("+12125550134");
    expect(normalizeForRegistry("07911123456", "+44")?.e164).toBe("+447911123456");
    expect(normalizeForRegistry("garbage")).toBeNull();
    expect(normalizeForRegistry(null, "+1")).toBeNull();
  });

  it("has a pinned contract version", () => {
    expect(PHONE_REGISTRY_CONTRACT_VERSION).toBe("1.0.0");
  });
});

describe("reminder-orchestration contract", () => {
  it("has closed waves, roles, and channels", () => {
    expect(new Set(REMINDER_WAVES).size).toBe(REMINDER_WAVES.length);
    expect(new Set(REMINDER_ROLES).size).toBe(REMINDER_ROLES.length);
    expect(new Set(REMINDER_CHANNELS).size).toBe(REMINDER_CHANNELS.length);
    expect(REMINDER_CHANNELS).toContain("sms");
    expect(REMINDER_CHANNELS).toContain("voice"); // forward-compat slot for qbx
    expect(REMINDER_CHANNELS).toContain("in_app");
    expect(REMINDER_WAVES).toContain("booking_created");
    expect(REMINDER_WAVES).toContain("day_before");
    expect(REMINDER_WAVES).toContain("two_hours");
  });

  it("defines deterministic wave offsets", () => {
    expect(DEFAULT_WAVE_OFFSETS_MS.day_before).toBe(24 * 3_600_000);
    expect(DEFAULT_WAVE_OFFSETS_MS.two_hours).toBe(2 * 3_600_000);
    expect(MAX_SMS_PER_MINUTE).toBe(20);
    // Phase 2.2 bumped the contract to 1.1.0 (confirm_request /
    // confirm_nudge / release_notice / waitlist_offer waves). The new
    // waves are asserted in tests/unit/confirm-release-waitlist.test.ts.
    expect(REMINDER_ORCHESTRATION_CONTRACT_VERSION).toBe("1.1.0");
  });

  it("renders the shared template grammar and swallows unknown variables", () => {
    expect(
      renderReminderBody("Hi {{ customer_name }}, see you at {{company_name}} ({{unknown_var}}).", {
        customer_name: "Ria",
        company_name: "Cut Co",
      }),
    ).toBe("Hi Ria, see you at Cut Co ().");
  });

  it("leaves a template untouched when nothing matches", () => {
    expect(renderReminderBody("plain text", {})).toBe("plain text");
  });

  it("renders undefined context values as empty strings", () => {
    expect(renderReminderBody("{{customer_name}} is here", {})).toBe(" is here");
  });
});

describe("noshow-risk contract", () => {
  it("scores a fresh first-time booking as low-medium", () => {
    const result = computeNoShowRisk({
      totalBookings: 0,
      noShowCount: 0,
      partySize: 1,
      leadTimeMinutes: 24 * 60,
      confirmationOutcome: null,
      appointmentHour: 10,
    });
    // first_visit alone (0.05) lands in the `low` bucket — the medium bar
    // (0.35) exists so a single mild signal never alarms the ops board.
    expect(result.bucket).toBe("low");
    expect(result.score).toBeCloseTo(0.05, 5);
    expect(result.factors.some((f) => f.key === "first_visit")).toBe(true);
  });

  it("scores a serial no-shower as high", () => {
    const result = computeNoShowRisk({
      totalBookings: 5,
      noShowCount: 3,
      partySize: 1,
      leadTimeMinutes: 60,
      confirmationOutcome: "declined",
      appointmentHour: 19,
    });
    // 0.4*0.6 + 0.15 + 0.25 + 0.12(no_answer not added — declined wins)
    //   + 0.05 = 0.85 → high. (Declined and no_answer are mutually exclusive;
    //   declined applies.)
    expect(result.score).toBeCloseTo(0.85, 5);
    expect(result.bucket).toBe("high");
    expect(result.factors.some((f) => f.key === "confirmation_declined")).toBe(true);
  });

  it("rewards repeat-reliable customers", () => {
    const result = computeNoShowRisk({
      totalBookings: 8,
      noShowCount: 0,
      partySize: 1,
      leadTimeMinutes: 3 * 24 * 60,
      confirmationOutcome: "confirmed",
      appointmentHour: 9,
    });
    // 0.1 mitigation (confirmed) − 0.15 (repeat_reliable) → raw = -0.25 → clamped 0
    expect(result.score).toBe(0);
    expect(result.bucket).toBe("low");
    expect(result.mitigations.some((m) => m.key === "repeat_reliable")).toBe(true);
  });

  it("clamps the score to [0, 1]", () => {
    const stacked = computeNoShowRisk({
      totalBookings: 2,
      noShowCount: 2,
      partySize: 6,
      leadTimeMinutes: 30,
      confirmationOutcome: "declined",
      appointmentHour: 22,
    });
    // 0.4 + 0.15 + 0.1 + 0.25 + 0.05 + 0.05 = 1.0 exactly; verify no overflow
    expect(stacked.score).toBeLessThanOrEqual(1);
    expect(stacked.score).toBeGreaterThanOrEqual(0);
  });

  it("does not penalize unknown-history gaps", () => {
    const unknown = computeNoShowRisk({
      totalBookings: 0,
      noShowCount: 0,
      partySize: null,
      leadTimeMinutes: null,
      confirmationOutcome: null,
      appointmentHour: null,
    });
    expect(unknown.factors.some((f) => f.key === "short_lead_time")).toBe(false);
    // Only first_visit (0.05) fires against a blank history — low bucket.
    expect(unknown.bucket).toBe("low");
    expect(unknown.factors.some((f) => f.key === "first_visit")).toBe(true);
  });

  it("buckets at the documented thresholds", () => {
    expect(bucketForScore(0.65)).toBe("high");
    expect(bucketForScore(0.64)).toBe("medium");
    expect(bucketForScore(0.35)).toBe("medium");
    expect(bucketForScore(0.34)).toBe("low");
    expect(bucketForScore(-1)).toBe("low");
    expect(bucketForScore(2)).toBe("high");
    expect(RISK_BUCKETS[0].bucket).toBe("high");
    expect(NOSHOW_RISK_CONTRACT_VERSION).toBe("1.0.0");
  });

  it("is deterministic for identical inputs", () => {
    const a = computeNoShowRisk({
      totalBookings: 3,
      noShowCount: 1,
      partySize: 2,
      leadTimeMinutes: 480,
      confirmationOutcome: "no_answer",
      appointmentHour: 12,
    });
    const b = computeNoShowRisk({
      totalBookings: 3,
      noShowCount: 1,
      partySize: 2,
      leadTimeMinutes: 480,
      confirmationOutcome: "no_answer",
      appointmentHour: 12,
    });
    expect(a.score).toBe(b.score);
    expect(a.factors.map((f) => f.key)).toEqual(b.factors.map((f) => f.key));
  });
});

describe("followup-tasks contract", () => {
  it("keeps the kinds and statuses closed", () => {
    expect(FOLLOWUP_TASK_KINDS).toEqual([
      "noshow_recovery",
      "rebook_declined",
      "first_visit_welcome",
      "confirm_pending",
      "review_request",
      "general",
    ]);
    expect(FOLLOWUP_TASK_STATUSES).toEqual(["open", "in_progress", "closed", "cancelled"]);
    expect(new Set(FOLLOWUP_TASK_KINDS).size).toBe(FOLLOWUP_TASK_KINDS.length);
    expect(new Set(FOLLOWUP_TASK_STATUSES).size).toBe(FOLLOWUP_TASK_STATUSES.length);
  });

  it("rejects unknown kinds loudly", () => {
    expect(assertTaskKind("noshow_recovery")).toBe("noshow_recovery");
    expect(() => assertTaskKind("voodoo")).toThrow(FollowUpTasksError);
    expect(() => assertTaskKind("voodoo")).toThrow(/Unknown follow-up task kind/);
  });

  it("keys tasks deterministically by (company, kind, booking)", () => {
    expect(taskUniqKey("c1", "noshow_recovery", "b1")).toBe("c1|noshow_recovery|b1");
    expect(taskUniqKey("c1", "noshow_recovery", null)).toBe("c1|noshow_recovery|general");
    expect(taskUniqKey("c1", "general", null)).toBe("c1|general|general");
  });

  it("prioritizes recovery work ahead of goodwill", () => {
    expect(DEFAULT_KIND_PRIORITY.noshow_recovery).toBeLessThan(
      DEFAULT_KIND_PRIORITY.rebook_declined,
    );
    expect(DEFAULT_KIND_PRIORITY.rebook_declined).toBeLessThan(
      DEFAULT_KIND_PRIORITY.review_request,
    );
    expect(DEFAULT_KIND_PRIORITY.first_visit_welcome).toBe(3);
  });

  it("dues recovery the same day", () => {
    expect(DEFAULT_KIND_DUE_OFFSET_MS.noshow_recovery).toBe(0);
    expect(DEFAULT_KIND_DUE_OFFSET_MS.first_visit_welcome).toBe(2 * 3_600_000);
    expect(DEFAULT_KIND_DUE_OFFSET_MS.rebook_declined).toBe(24 * 3_600_000);
    expect(FOLLOWUP_TASKS_CONTRACT_VERSION).toBe("1.0.0");
  });
});

describe("ops-briefing contract", () => {
  it("anchors the window to today (UTC) with tomorrow's company-day end", () => {
    // Follow-up-3: the window is company-day bounds, so the ends are the
    // next local midnights (exclusive), not 23:59:59.999Z. The no-argument
    // form keeps the UTC fallback.
    const w = briefingWindow();
    expect(w.todayDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(w.todayStart).toBe(`${w.todayDate}T00:00:00.000Z`);
    const dayAfter = new Date(`${w.todayDate}T00:00:00.000Z`);
    dayAfter.setUTCDate(dayAfter.getUTCDate() + 1);
    expect(w.todayEnd).toBe(dayAfter.toISOString());
    const twoDays = new Date(`${w.todayDate}T00:00:00.000Z`);
    twoDays.setUTCDate(twoDays.getUTCDate() + 2);
    expect(w.nextEnd).toBe(twoDays.toISOString());
    expect(OPS_BRIEFING_CONTRACT_VERSION).toBe("1.1.0");
  });
});
