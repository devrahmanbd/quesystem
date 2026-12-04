/**
 * QUE Phase 1.2 — Workspace health telemetry server function.
 *
 * The workspace shell shows a subtle status chip that answers one question:
 * "is my workspace data arriving normally?" That answer needs real evidence,
 * which means the client reports classified failure observations back, and
 * the server aggregates them with the same boundary discipline the pulse
 * endpoints use:
 *
 *   1. The client NEVER sends error messages, stack traces, or endpoint
 *      payloads — only a classified taxonomy string and a latency band.
 *   2. The server function is rate-limited (workspace.health bucket) so the
 *      telemetry stream cannot be used as an amplification target.
 *   3. The aggregate returned is the diagnostic window summary, which is
 *      boundary-safe by construction (workspace-diagnostics.server).
 *   4. A client-reported failure also increments the window directly, so a
 *      failure observed once on the client is visible immediately rather
 *      than waiting for the next server-side attempt.
 *
 * @module src/lib/workspace-health.functions
 */

import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { requireActiveSession } from "@/lib/session-guard.server";
import {
  recordWorkspaceDiagnostic,
  summarizeWorkspaceDiagnostics,
  type DiagnosticClass,
} from "@/lib/workspace-diagnostics.server";
import { checkWorkspaceBucket } from "@/lib/workspace-buckets.server";
import { WorkspaceError, messageForClient } from "@/lib/workspace-error.server";

const HEALTH_CLASSES: DiagnosticClass[] = [
  "transient",
  "timeout",
  "not_found",
  "permission",
  "quota",
  "conflict",
  "client",
  "unknown",
];

/**
 * Client observation schema. Deliberately minimal: an endpoint the client
 * observed, the class the client assigned (from the server's own taxonomy),
 * and a latency band in milliseconds. Nothing free-form.
 */
const ObservationSchema = z.object({
  endpoint: z.enum([
    "getOwnerWorkspacePulse",
    "getStaffWorkspacePulse",
    "getWorkspaceWorkline",
    "getWorkspaceHealth",
    "getPersonaContextCheck",
    "getPersonaWorkline",
    "getOwnerDecisionDeck",
    "getStaffFlowView",
  ]),
  klass: z.enum(HEALTH_CLASSES as [DiagnosticClass, ...DiagnosticClass[]]),
  latencyMs: z.number().int().min(0).max(30_000).optional(),
});

const InputSchema = z.object({
  observations: z.array(ObservationSchema).min(1).max(8),
});

export const getWorkspaceHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .handler(async ({ context }) => {
    const request = getRequest();
    if (!request) return summarizeWorkspaceDiagnostics();
    const check = await checkWorkspaceBucket(request, "workspace.health", context.userId);
    if (!check.ok) {
      throw new WorkspaceError({
        klass: "quota",
        endpoint: "getWorkspaceHealth",
        retryable: true,
        message:
          check.reason === "rate_limited"
            ? "Workspace health checks are limited. Please wait a moment."
            : messageForClient("transient"),
      });
    }
    return summarizeWorkspaceDiagnostics();
  });

/**
 * Report one or more client-observed failures. The caller has already
 * classified the event using the server taxonomy (workspace-error.server is
 * also usable client-side for the identical mapping, since it exports pure
 * functions); this endpoint trusts the class only as a hint and logs the
 * report boundary for observability.
 */
export const reportWorkspaceHealth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, requireActiveSession])
  .inputValidator((d: unknown) => InputSchema.parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const request = getRequest();
    const check = request
      ? await checkWorkspaceBucket(request, "workspace.health", context.userId)
      : { ok: true, reason: "allowed", remaining: null };
    if (!check.ok) {
      // Telemetry failures never degrade the UI; drop the report quietly.
      return { received: 0 };
    }
    let received = 0;
    for (const observation of data.observations) {
      try {
        recordWorkspaceDiagnostic({
          endpoint: observation.endpoint,
          klass: observation.klass,
          latencyMs: observation.latencyMs ?? 0,
          source: observation.endpoint,
        });
        received += 1;
      } catch {
        // A single malformed observation must not fail the whole batch.
      }
    }
    return { received };
  });
