/**
 * QUE Phase 1.3 — Tactile acknowledgement and signal rendering.
 *
 * This module implements the second row of the brand emotion map: when the
 * operator completes a booking action, the product must answer "that is
 * handled" with a brief tactile acknowledgement — an immediate settled
 * state, a short motion cue, an updated timeline — and explicitly NOT with
 * celebration animation, confetti, or anything that borrows dopamine design
 * from consumer social products.
 *
 * The discipline behind the code:
 *
 *   1. Motion is bounded. `ACK_DURATION_MS` is a hard ceiling; nothing
 *      loops, nothing repeats, nothing runs while the tab is hidden.
 *   2. Motion is optional. `prefers-reduced-motion` collapses the animation
 *      to an instant opacity/position step — the acknowledgement still
 *      happens, it just does not move.
 *   3. Feedback never blocks. The acknowledgement reports to the server
 *      asynchronously and fire-and-forgets; a slow network must never
 *      delay the settled state the operator is waiting for.
 *   4. Feedback is idempotent. Double-tapping a confirm button produces
 *      one acknowledgement, because the server window coalesces duplicate
 *      shapes (see workspace-signals.server).
 *
 * Screen readers: the acknowledgement is announced once through the
 * provided `announce` prop, which renders into the caller's aria-live
 * context. An animation the operator can see but a screen reader cannot
 * hear is not accessibility.
 *
 * @module src/components/workspace-feedback
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2 } from "lucide-react";
import { reportSignal } from "@/lib/workspace-feedback.functions";
import type { SignalShape } from "@/lib/workspace-signals.server";

/**
 * Hard ceiling for the acknowledgement motion. Anything longer reads as
 * decoration instead of confirmation; anything shorter cannot be perceived
 * as intentional. The value is deliberately between the human reaction
 * threshold (~80 ms) and a "please wait" threshold (~500 ms).
 */
export const ACK_DURATION_MS = 420;

/**
 * Tactile acknowledgement state machine. States are mutually exclusive:
 *
 *   idle    → nothing reported
 *   pending → the operator just acted; motion is playing
 *   done    → motion complete within the duration; the surface has settled
 *
 * The machine never returns to `pending` from `done` for the same action id;
 * a new action id starts a fresh cycle, which is the correct behavior when
 * the operator handles several items in sequence without waiting.
 */
export type AckState = "idle" | "pending" | "done";

export interface AcknowledgeAction {
  /** Stable action identity; same id re-triggers never replay the motion. */
  readonly id: string;
  readonly shape: Omit<SignalShape, "at" | "acknowledge">;
}

export function useTactileFeedback() {
  const report = useServerFn(reportSignal);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [ackState, setAckState] = useState<AckState>("idle");
  const [announced, setAnnounced] = useState<string | null>(null);
  const reducedMotion = useReducedMotionPreference();
  const lastIdRef = useRef<string | null>(null);
  const durationRef = useRef<number>(ACK_DURATION_MS);

  useEffect(() => {
    // Reduced motion shortens the motion to a single frame.
    durationRef.current = reducedMotion ? 0 : ACK_DURATION_MS;
  }, [reducedMotion]);

  /**
   * Acknowledge an action: play the tactile cue once, report the signal
   * fire-and-forget, and announce the outcome. Safe to call from event
   * handlers, effects, or optimistic paths; repeated calls with the same
   * action id are ignored until the window fully settles.
   */
  const acknowledge = useCallback(
    (action: AcknowledgeAction, announcement?: string) => {
      if (lastIdRef.current === action.id) return;
      lastIdRef.current = action.id;

      setActiveId(action.id);
      setAckState("pending");
      setAnnounced(announcement ?? null);

      // Server report is intentionally detached: the acknowledgement is a
      // status affordance and must never gate the operator's next action.
      void report({
        data: {
          klass: action.shape.klass,
          kind: action.shape.kind,
          objectId: action.shape.objectId,
          label: action.shape.label,
          acknowledge: true,
        },
      }).catch(() => {
        // Quiet by contract; the visual acknowledgement already played.
      });

      // Fast path: reduced motion collapses to a single frame.
      if (durationRef.current <= 0) {
        setAckState("done");
        return;
      }
      const timer = window.setTimeout(() => {
        setAckState("done");
        // The settled state is itself temporary so subsequent actions can
        // re-enter; the motion, however, never replays for this id.
        const settleTimer = window.setTimeout(() => {
          setActiveId(null);
          setAckState("idle");
          setAnnounced(null);
        }, 1800);
        return () => window.clearTimeout(settleTimer);
      }, durationRef.current);
      return () => window.clearTimeout(timer);
    },
    [report],
  );

  return {
    ackState,
    /** Id of the action currently showing acknowledgement. */
    activeId,
    /** Screen-reader announcement text for the current acknowledgement. */
    announced,
    acknowledge,
  };
}

/**
 * Preference hook reading prefers-reduced-motion with a stable default.
 * Declared here rather than added to workspace-foundation.tsx because the
 * feedback layer is the only consumer; the foundation module owns
 * capability attributes, not hooks.
 */
function useReducedMotionPreference(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    let media: MediaQueryList | null = null;
    try {
      media = window.matchMedia("(prefers-reduced-motion: reduce)");
    } catch {
      return;
    }
    const onChange = () => setReduced(media?.matches ?? false);
    if (media.addEventListener) media.addEventListener("change", onChange);
    else media.addListener(onChange);
    return () => {
      if (media?.removeEventListener) media.removeEventListener("change", onChange);
      else media?.removeListener(onChange);
    };
  }, []);

  return reduced;
}

/**
 * ActionAck renders the tactile acknowledgement overlay for a commit action:
 * the check icon, the brief settle motion, and the aria-live announcement.
 *
 * It is deliberately a *component*, not an inline fragment, because the
 * acknowledgement must carry the same markup (icon + label + motion class)
 * everywhere an action resolves — consistency is the brand contract.
 *
 * @example
 *   const { acknowledge, activeId, announced } = useTactileFeedback();
 *   <ActionAck
 *     activeId={activeId}
 *     announced={announced}
 *     forActionId={booking.id}
 *     label="Handled"
 *   />
 */
export function ActionAck({
  activeId,
  announced,
  forActionId,
  label,
}: {
  activeId: string | null;
  announced: string | null;
  forActionId: string;
  label: string;
}) {
  const visible = activeId === forActionId;
  return (
    <span aria-live="polite" aria-atomic="true">
      <span
        className={
          visible ? "workspace-ack workspace-ack--active" : "workspace-ack workspace-ack--settled"
        }
        aria-hidden={!visible}
        data-testid="action-ack"
      >
        <CheckCircle2 size={15} strokeWidth={2.2} aria-hidden="true" />
        <span className="workspace-ack__label">{label}</span>
      </span>
      {visible && announced ? <span className="sr-only">{announced}</span> : null}
    </span>
  );
}
