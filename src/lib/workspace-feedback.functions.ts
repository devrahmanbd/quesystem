/**
 * QUE Phase 1.3 — Signal feedback intake server function.
 *
 * This endpoint lets the client report the signal it is about to present
 * ("the operator acknowledged the booking confirmation", "the pulse
 * surfaced an attention item"). The server validates the shape, classifies
 * the result, rate-limits through the bucket registry, and records timing
 * telemetry — following the exact maturity contract established in Phase 1.2.
 *
 * Why this exists at all: acknowledgement feedback is how the product learns
 * whether the emotional contract (§1.3) is being honoured in practice —
 * did handled-actions actually get the tactile acknowledgement? The window
 * also lets the shell render acknowledgement triggers consistently across
 * tabs and refreshes instead of trusting a stale client-only flag.
 *
 * Security posture:
 *
 *   - Authenticated only (requireSupabaseAuth).
 *   - Rate-limited in a dedicated `workspace.feedback` bucket (sensitive:
 *     false — failing open keeps the acknowledgement from blocking the
 *     operator's actual work; the underlying rateLimit decision still
 *     fails closed on the token key itself).
 *   - Input validated against the static SIGNAL_CLASSES / SIGNAL_OBJECT_KINDS
 *     / label allowlists; free-form strings are never stored or logged.
 *   - Failures are classified, logged via logWorkspaceFailure, and never
 *     rethrown into the UI path: feedback must be able to fail quietly.
 *
 * @module src/lib/workspace-feedback.functions
 */

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  SIGNAL_CLASSES,
  SIGNAL_OBJECT_KINDS,
  registerSignal,
  shapeSignals,
  validateSignal,
} from "@/lib/workspace-signals.server";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { WorkspaceError } from "@/lib/workspace-error.server";
import { recordWorkspaceDiagnostic } from "@/lib/workspace-diagnostics.server";

const InputSchema = z.object({
  klass: z.enum(SIGNAL_CLASSES),
  kind: z.enum(SIGNAL_OBJECT_KINDS),
  objectId: z.string().min(1).max(64),
  label: z.enum([
    "booking.needs.confirmation",
    "booking.overdue.pending",
    "booking.confirmed",
    "booking.completed",
    "booking.cancelled",
    "pulse.attention.items",
    "workline.at.risk",
    "signal.handled.generic",
  ]),
  acknowledge: z.boolean().optional().default(false),
});

export interface FeedbackResult {
  /** True when the feedback changed the signal window (idempotent contract). */
  accepted: boolean;
}

/**
 * Report a signal to the server window. Idempotent for identical shapes and
 * failure-quiet: a rate-limited or misshapen report returns a structured
 * result instead of throwing, because feedback is a status affordance and
 * a status affordance must never block the booking action it responds to.
 */
export const reportSignal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => InputSchema.parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const startedAt = Date.now();
    const request = getRequest();

    if (request) {
      const check = await checkWorkspaceBucket(request, "workspace.feedback", context.userId);
      if (!check.ok) {
        recordWorkspaceDiagnostic({
          endpoint: "reportSignal",
          klass: "quota",
          latencyMs: Date.now() - startedAt,
          source: "reportSignal",
        });
        return { accepted: false };
      }
    }

    const shape = validateSignal({
      klass: data.klass,
      kind: data.kind,
      objectId: data.objectId,
      label: data.label,
      at: Date.now(),
      acknowledge: data.acknowledge,
    } as unknown);
    if (!shape) {
      recordWorkspaceDiagnostic({
        endpoint: "reportSignal",
        klass: "client",
        latencyMs: Date.now() - startedAt,
        source: "reportSignal",
      });
      return { accepted: false };
    }

    try {
      const changed = registerSignal(shape);
      recordWorkspaceDiagnostic({
        endpoint: "reportSignal",
        klass: "transient",
        latencyMs: Math.max(0, Math.min(Date.now() - startedAt, 30_000)),
        source: "reportSignal",
      });
      return { accepted: changed };
    } catch (raw) {
      if (raw instanceof WorkspaceError) {
        recordWorkspaceDiagnostic({
          endpoint: "reportSignal",
          klass: raw.klass,
          latencyMs: Date.now() - startedAt,
          source: "reportSignal",
        });
      } else {
        recordWorkspaceDiagnostic({
          endpoint: "reportSignal",
          klass: "unknown",
          latencyMs: Date.now() - startedAt,
          source: "reportSignal",
        });
      }
      // Feedback failures are quiet by contract.
      return { accepted: false };
    }
  });

/**
 * Read the current signal window. Read-only and cheap; bucket-checked the
 * same way as every other workspace data endpoint.
 */
export const getSignals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const request = getRequest();
    if (request) {
      const check = await checkWorkspaceBucket(request, "workspace.feedback", context.userId);
      if (!check.ok) {
        return [];
      }
    }
    return shapeSignals();
  });
