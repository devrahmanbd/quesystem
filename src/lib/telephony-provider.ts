/**
 * QUE Phase 15 — Telephony provider slot contract.
 *
 * TELEPHONY_PROVIDER_CONTRACT_VERSION 1.0.0 — this file is the single source
 * of truth for the voice-carrier vocabulary. It pins a closed set of call
 * intents, call states, and a provider interface so the separate, future
 * qbx.qubickle.com voice integration (user-designated; out of scope today)
 * can plug in as one more registered adapter without any schema migration
 * and without the rest of QUE ever importing a telephony vendor directly.
 *
 * The honest architecture decision behind this file, stated once so every
 * later consumer sees it:
 *
 *   1. QUE can self-host every layer above the telephone network — the PBX
 *      software, the media bridge, the AI agent, the STT/TTS engines. It
 *      cannot self-host the last mile to a real phone: PSTN connectivity
 *      must come from a carrier (a SIP trunk, or qbx.qubickle.com acting as
 *      the voice carrier service). So the carrier is modelled as a
 *      hot-swappable adapter behind a versioned interface, never as an
 *      import path into product code. Product modules accept a
 *      TelephonyProvider; the registry resolves one from configuration.
 *
 *   2. Today the registry ships with exactly one real adapter slot
 *      (`qbx`) and a `none` provider that reports itself unsupported. No
 *      telephony runtime (Asterisk, FreeSWITCH, voice agent) exists in the
 *      QUE fleet today, and no code dispatches calls. `scheduleVoiceCall`
 *      persists an idempotent schedule into `voice_call_schedules`; the
 *      future qbx worker reads that table on its own cadence. This keeps
 *      Phase 15 deployable with zero telephony containers while the data
 *      surface the future integration needs already exists.
 *
 *   3. Call intents and states are closed enumerations. Adding a new state
 *      requires a contract version bump, a SYSTEM.md note, and a TODO.md
 *      delivery row — exactly like every other QUE contract.
 */

export const TELEPHONY_PROVIDER_CONTRACT_VERSION = "1.0.0" as const;

/**
 * The outcome an outbound confirmation call is trying to resolve. Closed set.
 */
export type CallIntent =
  | "appointment_confirmation"
  | "appointment_reminder"
  | "noshow_recovery"
  | "general";

/**
 * Lifecycle states a scheduled call moves through. Closed set.
 *
 *   scheduled → dispatched → answered | no_answer | failed
 *                    (retries climb attempts until max_attempts,
 *                     then status lands on no_answer or failed)
 */
export type CallStatus =
  | "scheduled"
  | "dispatched"
  | "answered"
  | "no_answer"
  | "failed"
  | "cancelled";

/**
 * Who the outbound call addresses. Closed set. The appointee branch exists
 * because the person accompanying a booking is as likely to cause a no-show
 * as the customer who made it; the future agent confirms with both.
 */
export type CallRole = "customer" | "appointee";

export const CALL_STATUSES: readonly CallStatus[] = [
  "scheduled",
  "dispatched",
  "answered",
  "no_answer",
  "failed",
  "cancelled",
] as const;

export const CALL_INTENTS: readonly CallIntent[] = [
  "appointment_confirmation",
  "appointment_reminder",
  "noshow_recovery",
  "general",
] as const;

/**
 * Canonical E.164 error taxonomy. Closed set.
 */
export type TelephonyErrorReason =
  | "unsupported_provider"
  | "invalid_e164"
  | "no_route_to_number"
  | "provider_unavailable"
  | "carrier_rejected"
  | "rate_limited"
  | "media_failure"
  | "configuration_missing";

export class TelephonyError extends Error {
  readonly reason: TelephonyErrorReason;
  readonly isRetryable: boolean;
  constructor(reason: TelephonyErrorReason, message: string, opts?: { cause?: unknown }) {
    super(message, opts);
    this.name = "TelephonyError";
    this.reason = reason;
    // Transient network/carrier failures retry; configuration and number
    // failures never will, so we fail fast and burn no attempt budget.
    this.isRetryable =
      reason === "provider_unavailable" ||
      reason === "carrier_rejected" ||
      reason === "rate_limited" ||
      reason === "media_failure";
  }
}

/**
 * A validated E.164 number. Opaque type: the only way in is
 * `normalizeE164`, which guarantees the string invariant and never
 * throws — it returns a typed failure instead, so callers can downgrade to
 * the next channel (email) without try/catch gymnastics.
 */
export interface E164Number {
  readonly raw: string; // always `+` followed by 7–15 digits
}

const E164_PATTERN = /^\+[1-9]\d{6,14}$/;

/**
 * Normalize an arbitrary phone string to E.164. Accepts common user input
 * shapes: `+44 7911 123456`, `00447911123456`, `(212) 555-0134`,
 * `2125550134` (US default country code applied when a defaultCountry is
 * given and the input has no international prefix). Returns null on input
 * that cannot be unambiguously normalized — callers treat null as "this
 * contact is unreachable by phone" and fall back to email/in-app.
 */
export function normalizeE164(input: string | null | undefined, defaultCountry?: string): E164Number | null {
  if (!input) return null;
  let digits = input.trim().replace(/[\s().-]/g, "");
  if (!digits) return null;
  if (digits.startsWith("+")) {
    // already international — validate the numeric suffix
    if (!E164_PATTERN.test(digits)) return null;
    return { raw: digits };
  }
  if (digits.startsWith("00")) {
    const intl = "+" + digits.slice(2);
    if (!E164_PATTERN.test(intl)) return null;
    return { raw: intl };
  }
  // No international prefix: apply the default country code if supplied.
  if (defaultCountry && !defaultCountry.startsWith("+")) return null; // misuse guard
  if (defaultCountry) {
    // Strip the leading trunk zero that many national formats carry
    // (e.g. UK 07911 → +447911), matching carrier expectations.
    if (digits.startsWith("0")) digits = digits.slice(1);
    const intl = defaultCountry + digits;
    if (!E164_PATTERN.test(intl)) return null;
    return { raw: intl };
  }
  return null;
}

/**
 * The provider interface. Stable; versioned. The future qbx.qubickle.com
 * adapter implements exactly this and registers itself with the registry.
 *
 * Note what this interface deliberately does NOT contain: any PSTN dialing
 * primitives inside QUE. All call origination happens at the carrier side;
 * QUE's contract layer only schedules and observes. That is the entire
 * point of the slot — QUE never learns how a carrier dials a number.
 */
export interface TelephonyProvider {
  readonly id: string; // e.g. "qbx"
  readonly name: string;
  /** True when the provider is configured and ready to accept calls. */
  isAvailable(): boolean;
  /**
   * Request an outbound call. Returns immediately after acceptance; the
   * carrier reports results asynchronously through the schedule table
   * (future integration) or the provider's own webhook. Implementations
   * MUST validate e164 with normalizeE164 semantics and throw TelephonyError.
   */
  initiateCall(params: {
    e164: E164Number;
    intent: CallIntent;
    context?: string; // human-readable appointment context for the agent
    referenceId: string; // idempotent reference (booking id + role suffix)
  }): Promise<{ accepted: boolean; externalRef?: string }>;
  /** Look up the current state of a previously initiated call. */
  getCallState(referenceId: string): Promise<CallStatus | null>;
}

/**
 * The none provider: the honest default. It advertises exactly what it is
 * — no telephony capability — so higher layers can decide to skip voice
 * channels instead of failing loudly on every booking.
 */
class NoneTelephonyProvider implements TelephonyProvider {
  readonly id = "none";
  readonly name = "No telephony provider";
  isAvailable(): boolean {
    return false;
  }
  async initiateCall(): Promise<{ accepted: boolean; externalRef?: string }> {
    throw new TelephonyError("unsupported_provider", "No telephony provider is configured");
  }
  async getCallState(): Promise<null> {
    return null;
  }
}

const NONE_PROVIDER = new NoneTelephonyProvider();

let _registry: Map<string, TelephonyProvider> = new Map([["none", NONE_PROVIDER]]);

/** Register a provider adapter. Idempotent by id; last writer wins is
 *  intentional during tests; production boot registers exactly once. */
export function registerTelephonyProvider(provider: TelephonyProvider): void {
  if (!provider || !provider.id) return;
  _registry.set(provider.id, provider);
}

/** Get the provider for the configured voice carrier. Today always `none`
 *  until qbx.qubickle.com is wired as an adapter. */
export function getTelephonyProvider(providerId?: string | null): TelephonyProvider {
  if (!providerId) return NONE_PROVIDER;
  return _registry.get(providerId) ?? NONE_PROVIDER;
}

/** Test seam: reset the registry between unit runs. */
export function __resetTelephonyRegistry(): void {
  _registry = new Map([["none", NONE_PROVIDER]]);
}
