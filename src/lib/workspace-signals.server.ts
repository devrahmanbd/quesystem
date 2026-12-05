/**
 * QUE Phase 1.3 — Workspace signal taxonomy and bounded signal window.
 *
 * The brand emotion map (TODO.md §1.3) commits the product to four feelings
 * that must be produced through concrete interface expression rather than
 * decoration:
 *
 *   - "I know what matters"       → a single dominant decision cluster, quiet rest
 *   - "That is handled"           → a brief, tactile acknowledgement after commit
 *   - "I know what to fix"        → coral/amber signal + direct label + one path
 *   - "I am in the right role"    → role cues, never blended authorities (shell layer)
 *
 * This module owns the first three by answering four questions that a
 * decorative approach never answers:
 *
 *   1. What signal classes exist, and what do they semantically mean?
 *      (SignalClass taxonomy — stable, exhaustive, no one-off hex codes)
 *   2. Which objects/events produce which class? (objectSignal rules)
 *   3. What is safe to send the client, without leaking booking content?
 *      (shapeSignal — client payload contains ids and classes only)
 *   4. What gets logged, and what must never reach a log? (boundary rules)
 *
 * Salience discipline from §1.2 is enforced by construction: the window caps
 * visible signals at SIGNAL_WINDOW_CAPACITY, and `coalesceSignals` guarantees
 * that a `handled` signal always collapses any overlapping `attention`
 * signal for the same object — a resolved item must never keep asking for
 * attention, because that is the difference between an operator tool and
 * notification spam.
 *
 * Nothing in this module stores customer names, notes, or contact content.
 * Shape payloads carry object ids and static labels only.
 *
 * @module src/lib/workspace-signals.server
 */

import type { WorkspaceErrorClass } from "@/lib/workspace-error.server";

/**
 * Stable signal classes. The palette is deliberate and closed: coral is
 * human attention, amber is time risk, green is completion, aqua is live
 * state. There is no "info" class on purpose — neutral information is layout,
 * not signal, and giving everything a signal color is the rainbow-dashboard
 * anti-pattern §1.2 rejects.
 */
export type SignalClass = "attention" | "risk" | "handled" | "live";

export const SIGNAL_CLASSES = ["attention", "risk", "handled", "live"] as const;

/**
 * Object kinds the signal system can attach to. Kept as a static allowlist so
 * the window can never be poisoned by an arbitrary string from a client.
 */
export type SignalObjectKind = "booking" | "staff" | "service" | "pulse" | "workline";

export const SIGNAL_OBJECT_KINDS = ["booking", "staff", "service", "pulse", "workline"] as const;

export interface SignalShape {
  /** Stable class from SIGNAL_CLASSES. */
  readonly klass: SignalClass;
  /** Object kind from SIGNAL_OBJECT_KINDS. */
  readonly kind: SignalObjectKind;
  /** Object id (opaque string; never a customer name). */
  readonly objectId: string;
  /**
   * Static, template-driven label key. The client maps this to localized,
   * brand-approved copy. Server must never compose free text into labels —
   * free text is where personal data and injection sneak in.
   */
  readonly label:
    | "booking.needs.confirmation"
    | "booking.overdue.pending"
    | "booking.confirmed"
    | "booking.completed"
    | "booking.cancelled"
    | "pulse.attention.items"
    | "workline.at.risk"
    | "signal.handled.generic";
  /** Epoch ms when the signal was produced. */
  readonly at: number;
  /**
   * Optional advisory: a hint that the acknowledgement animation should
   * play for this signal (only for user-initiated commit actions).
   */
  readonly acknowledge: boolean;
}

/**
 * Valid signal label keys. This type doubles as the allowlist used by
 * validateSignal so no other label key can ever enter the window.
 */
const VALID_LABELS: ReadonlySet<SignalShape["label"]> = new Set([
  "booking.needs.confirmation",
  "booking.overdue.pending",
  "booking.confirmed",
  "booking.completed",
  "booking.cancelled",
  "pulse.attention.items",
  "workline.at.risk",
  "signal.handled.generic",
]);

/**
 * Maximum size of the bounded signal window. Salience is scarce: when the
 * window is full, the oldest signals yield — the operator always sees the
 * freshest state, never a backlog of stale alerts.
 */
export const SIGNAL_WINDOW_CAPACITY = 24;

/** Window length in ms. Signals older than this fall out of relevance. */
export const SIGNAL_WINDOW_MS = 5 * 60 * 1000;

const window: SignalShape[] = [];

/**
 * Validate a candidate shape strictly. Returns the normalized shape when
 * valid, null otherwise. Validation failures are logged (boundary strings
 * only) so a broken producer is observable instead of silently producing
 * a half-formed signal.
 */
export function validateSignal(input: unknown): SignalShape | null {
  if (!input || typeof input !== "object") {
    logSignalValidationFailure("input-not-object");
    return null;
  }
  const value = input as Record<string, unknown>;
  const klass = typeof value.klass === "string" && isSignalClass(value.klass) ? value.klass : null;
  if (!klass) {
    logSignalValidationFailure("invalid-class");
    return null;
  }
  const kind = typeof value.kind === "string" && isObjectKind(value.kind) ? value.kind : null;
  if (!kind) {
    logSignalValidationFailure("invalid-kind");
    return null;
  }
  const objectId =
    typeof value.objectId === "string" && value.objectId.length > 0 && value.objectId.length <= 64
      ? value.objectId
      : null;
  if (!objectId) {
    logSignalValidationFailure("invalid-object-id");
    return null;
  }
  const label =
    typeof value.label === "string" && VALID_LABELS.has(value.label as SignalShape["label"])
      ? (value.label as SignalShape["label"])
      : null;
  if (!label) {
    logSignalValidationFailure("invalid-label");
    return null;
  }
  const at =
    typeof value.at === "number" && Number.isFinite(value.at) ? Math.round(value.at) : Date.now();
  const acknowledge = value.acknowledge === true;
  return { klass, kind, objectId, label, at, acknowledge };
}

function isSignalClass(value: string): value is SignalClass {
  return (SIGNAL_CLASSES as readonly string[]).includes(value);
}

function isObjectKind(value: string): value is SignalObjectKind {
  return (SIGNAL_OBJECT_KINDS as readonly string[]).includes(value);
}

/**
 * Insert a validated shape into the bounded window with coalescing rules:
 *
 *   - A `handled` signal for the same object collapses any open `attention`
 *     or `risk` signal for that object, and the settled signal replaces it.
 *     This is the mechanical enforcement of "that is handled" — resolution
 *     must visibly retire its own alert.
 *   - A newer signal of the same class for the same object replaces the old
 *     one (idempotent producer semantics: double-firing a commit action
 *     must not stack duplicates).
 *   - Anything else appends; overflow drops the oldest entry.
 *
 * Returns true when the insertion changed the window.
 */
export function registerSignal(shape: SignalShape): boolean {
  try {
    pruneWindow(Date.now());
    // handled-coalesce: retire open signals this resolution supersedes.
    if (shape.klass === "handled") {
      const before = window.length;
      for (let i = window.length - 1; i >= 0; i -= 1) {
        const existing = window[i];
        const sameObject = existing.objectId === shape.objectId && existing.kind === shape.kind;
        if (sameObject && existing.klass !== "handled") {
          window.splice(i, 1);
        }
      }
      if (before - window.length > 1) {
        logSignalEvent("coalesced", shape);
      }
    } else {
      // Replace same-class duplicates for the same object (idempotency).
      for (let i = window.length - 1; i >= 0; i -= 1) {
        const existing = window[i];
        if (
          existing.objectId === shape.objectId &&
          existing.kind === shape.kind &&
          existing.klass === shape.klass
        ) {
          // Idempotent update: refresh the timestamp in place without
          // allocating a new shape, preserving registration order.
          (existing as { at: number }).at = shape.at;
          return false;
        }
      }
    }
    if (window.length >= SIGNAL_WINDOW_CAPACITY) window.shift();
    window.push(shape);
    return true;
  } catch {
    // Fail-safe: a broken window must not affect the producer that reported.
    return false;
  }
}

function pruneWindow(now: number): void {
  const cutoff = now - SIGNAL_WINDOW_MS;
  // Find the first entry still within the window; everything older must go,
  // including the case where every entry has aged out (splice all).
  let firstValid = window.length;
  for (let i = 0; i < window.length; i += 1) {
    if (window[i].at >= cutoff) {
      firstValid = i;
      break;
    }
  }
  if (firstValid > 0) window.splice(0, firstValid);
}

/**
 * Snapshot the current window. The client consumes this as the single source
 * of signal truth; the provider layer derives visible chips, exception
 * surfaces, and acknowledgement triggers from it.
 */
export function shapeSignals(now: number = Date.now()): SignalShape[] {
  pruneWindow(now);
  // Newest first: the most recent state should be read first.
  return [...window].sort((a, b) => b.at - a.at);
}

/**
 * Derive the object-level signal summary used by attention surfaces. For a
 * given object kind + id, return the strongest live class (attention > risk
 * > live > handled), which keeps the salience rule intact: one object, one
 * meaning, at any moment.
 */
export function strongestSignalFor(
  kind: SignalObjectKind,
  objectId: string,
  now: number = Date.now(),
): SignalClass | null {
  const forObject = shapeSignals(now).filter((s) => s.kind === kind && s.objectId === objectId);
  if (forObject.length === 0) return null;
  const ranking: SignalClass[] = ["attention", "risk", "live", "handled"];
  for (const klass of ranking) {
    if (forObject.some((s) => s.klass === klass)) return klass;
  }
  return forObject[0].klass;
}

/**
 * Map a classified failure from the Phase 1.2 taxonomy into a signal class
 * the exception surface can render. This keeps one choke point between
 * infrastructure failures and emotional expression: a transient network
 * blip must never show up as coral attention, and a genuine data problem
 * must never be softened into a quiet live ping.
 */
export function signalClassFromFailure(klass: WorkspaceErrorClass): SignalClass | null {
  switch (klass) {
    case "not_found":
      // Gone resources are informational cleanup, not alarm.
      return null;
    case "timeout":
    case "transient":
      return "live";
    case "permission":
    case "quota":
    case "conflict":
      return "attention";
    case "client":
      return "risk";
    case "unknown":
      return "risk";
    default:
      return null;
  }
}

function logSignalEvent(event: string, shape: SignalShape): void {
  try {
    console.error(
      JSON.stringify({
        ts: new Date().toISOString(),
        service: "workspace-signals",
        event,
        signal_klass: shape.klass,
        signal_kind: shape.kind,
        label: shape.label,
      }),
    );
  } catch {
    // Logging must never escalate into the producer path.
  }
}

function logSignalValidationFailure(reason: string): void {
  try {
    console.warn(
      JSON.stringify({
        ts: new Date().toISOString(),
        service: "workspace-signals",
        event: "signal-validation-failed",
        reason,
      }),
    );
  } catch {
    // Logging must never escalate.
  }
}
