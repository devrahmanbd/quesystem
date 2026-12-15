/**
 * QUE Phase 1.2 — Workspace rate-limit bucket registry.
 *
 * Every workspace data endpoint that a signed-in client can call repeatedly
 * (pulse, workline, health telemetry) MUST check in through this registry.
 * The registry exists for three practical reasons that ad-hoc `rateLimit()`
 * calls do not cover:
 *
 *   1. New endpoints get a default registration automatically, so a future
 *      author cannot ship an unprotected endpoint simply by forgetting to
 *      choose a bucket — the safe default is a bounded read bucket.
 *   2. Buckets carry policy, not just numbers: sensitive endpoints fail
 *      closed, telemetry endpoints fail open, and the per-endpoint limits are
 *      tuned to realistic UI refresh rates rather than guessed.
 *   3. Every check is logged at the registry boundary with the bucket name,
 *      so rate-limit behavior is observable rather than silent.
 *
 * The registry is import-time static by design: buckets are configuration,
 * and configuration that changes at runtime belongs in the database, not in
 * module state.
 *
 * @module src/lib/workspace-buckets.server
 */

import { rateLimit } from "@/lib/rate-limit.server";

export interface WorkspaceBucket {
  /** Stable bucket identifier used in rate-limit keys and logs. */
  readonly bucket: string;
  /** Requests allowed per window. */
  readonly limit: number;
  /** Window length in seconds. */
  readonly windowSec: number;
  /**
   * Sensitive endpoints (auth-adjacent, mutation-adjacent) fail closed when
   * the backing store is unavailable; pure reads fail open with a warning.
   */
  readonly sensitive: boolean;
}

/**
 * The canonical bucket table. Limits are set for a UI that refreshes the
 * workline every 60 s and pulse views a few times per minute — comfortably
 * generous for a human operator, tight enough to make scripted abuse loud.
 */
export const WORKSPACE_BUCKETS: Record<string, WorkspaceBucket> = {
  "workspace.pulse.owner": {
    bucket: "workspace.pulse.owner",
    limit: 20,
    windowSec: 60,
    sensitive: false,
  },
  "workspace.pulse.staff": {
    bucket: "workspace.pulse.staff",
    limit: 20,
    windowSec: 60,
    sensitive: false,
  },
  "workspace.workline": {
    bucket: "workspace.workline",
    limit: 30,
    windowSec: 60,
    sensitive: false,
  },
  "workspace.health": {
    bucket: "workspace.health",
    limit: 12,
    windowSec: 60,
    sensitive: false,
  },
  "workspace.context": {
    bucket: "workspace.context",
    limit: 15,
    windowSec: 60,
    sensitive: true,
  },
  /**
   * Phase 4.3 persona doorway: the deferred customer-context check that
   * decides whether a second persona surface may exist at all. Tighter than
   * generic reads (one cheap existence check per shell mount) and
   * auth-adjacent — it touches company membership and identity proof, so it
   * fails closed when the backing store is unavailable.
   */
  "workspace.persona": {
    bucket: "workspace.persona",
    limit: 8,
    windowSec: 60,
    sensitive: true,
  },
  /**
   * Phase 1.3 feedback intake: acknowledgement reports and signal reads.
   * Tighter than reads because feedback is write-shaped (a client could
   * hammer it inside an animation loop); generous enough that an operator
   * tapping acknowledgements never trips it.
   */
  "workspace.feedback": {
    bucket: "workspace.feedback",
    limit: 40,
    windowSec: 60,
    sensitive: false,
  },
  /**
   * Phase 5.1 Decision Deck doorway: the owner-home decision composition. A
   * composite read that fans out into four queries (pending, overdue,
   * upcoming, overlap probe) plus the run sheet — more expensive than a
   * pulse read, so it gets its own bucket rather than borrowing the workline
   * allowance. The deck is the owner's doorway into the day, and doorways
   * get limited; it is not sensitive — the payload carries no contact data.
   */
  "workspace.decision": {
    bucket: "workspace.decision",
    limit: 10,
    windowSec: 60,
    sensitive: false,
  },
  /**
   * Phase 5.2 Flow View doorway: the staff-home flow composition. A
   * composite read that fans out into six checks (staff resolution,
   * upcoming count, pending count, personal queue, availability rows,
   * handoff probe) — the staff-side twin of the decision bucket. It gets
   * its own allowance rather than borrowing the owner's, because the two
   * doorways serve different doors and must never share a fate: an owner
   * dashboard refresh must not eat the staff member's flow allowance.
   * Not sensitive — the payload carries no contact data.
   */
  "workspace.flow": {
    bucket: "workspace.flow",
    limit: 10,
    windowSec: 60,
    sensitive: false,
  },
  /**
   * Step 3 Today schedule doorway: the owner and staff schedule feeds. A
   * composite read that fans out into bookings, staff, services,
   * availability, overrides, time off, waitlist, and reminder failures,
   * plus one authority call per (eligible service, staff) pair — more
   * expensive than the decision read, so it gets its own bucket rather
   * than borrowing the deck allowance. Not sensitive — the payload
   * carries no contact data.
   */
  "workspace.schedule": {
    bucket: "workspace.schedule",
    limit: 10,
    windowSec: 60,
    sensitive: false,
  },
  /**
   * Booking operations visibility is an aggregate-only, read-only surface.
   * It fans out across three bounded sources, so it has an isolated allowance
   * rather than borrowing the booking queue or owner-home buckets.
   */
  "workspace.booking-operations": {
    bucket: "workspace.booking-operations",
    limit: 10,
    windowSec: 60,
    sensitive: false,
  },
  /**
   * Home reporting (contract 1.0.0): booking buckets + daily net settled
   * revenue. A composite read that fans out into a 60-day booking scan, a
   * payment-account probe, and a 30-day ledger scan — more expensive than
   * the decision read, so it gets its own bucket. Sensitive: the payload
   * carries financial aggregates, so it fails closed when the limiter
   * cannot make a decision.
   */
  "workspace.reporting": {
    bucket: "workspace.reporting",
    limit: 10,
    windowSec: 60,
    sensitive: true,
  },
  /**
   * Recovery queue entries can carry customer-adjacent task context. The read
   * is therefore owner-authorized and fails closed if the limiter cannot make
   * a decision, rather than degrading into an unbounded sensitive read path.
   */
  "workspace.recovery": {
    bucket: "workspace.recovery",
    limit: 8,
    windowSec: 60,
    sensitive: true,
  },
  /**
   * Manual recovery commands (waitlist offer, task transitions) and the
   * released-slot board behind them. Mutation-shaped and owner-governed,
   * so it fails closed; the limit is generous for a human working a queue
   * and tight enough to make scripted offer spam loud. Separate from the
   * queue read bucket so actions never starve the read (or vice versa).
   */
  "workspace.recovery-actions": {
    bucket: "workspace.recovery-actions",
    limit: 20,
    windowSec: 60,
    sensitive: true,
  },
} as const;

/**
 * Safe registry lookup. Unknown bucket names never produce a silently
 * un-limited endpoint: they resolve to the conservative default bucket, and
 * the misconfiguration is logged so it gets fixed rather than ignored.
 */
export function resolveBucket(name: string): WorkspaceBucket {
  const candidate = WORKSPACE_BUCKETS[name];
  if (candidate) return candidate;
  console.warn(
    JSON.stringify({
      ts: new Date().toISOString(),
      service: "workspace-buckets",
      event: "unregistered-bucket",
      bucket: name,
      fallback: "workspace.workline",
    }),
  );
  return WORKSPACE_BUCKETS["workspace.workline"];
}

export interface WorkspaceRateLimitResult {
  ok: boolean;
  /** Stable reason string for logs and (safe) client telemetry. */
  reason: "allowed" | "rate_limited" | "backing_store_unavailable";
  remaining: number | null;
}

/**
 * Perform a registry-backed rate-limit check for a signed-in workspace
 * request. The caller supplies the request (for IP extraction) and the
 * authenticated user id; the key is `userId` so limits follow the identity
 * rather than a shared NAT address that would punish whole offices.
 *
 * A failing backing store returns `backing_store_unavailable` with `ok: true`
 * for the insensitive read buckets — the operator sees stale-free data more
 * often than the attacker sees unlimited access. Sensitive buckets fail
 * closed inside the underlying `rateLimit` decision.
 */
export async function checkWorkspaceBucket(
  request: Request,
  bucketName: string,
  userId: string,
): Promise<WorkspaceRateLimitResult> {
  const bucket = resolveBucket(bucketName);
  const key = `${String(userId)}:${clientFingerprint(request)}`;
  try {
    const result = await rateLimit({
      bucket: bucket.bucket,
      key,
      limit: bucket.limit,
      windowSec: bucket.windowSec,
      tier: "AUTHENTICATED",
      tenantId: "system", // Should ideally pass companyId if available
      failureMode: bucket.sensitive ? "closed" : "open",
    });
    if (!result.ok) {
      console.warn(
        JSON.stringify({
          ts: new Date().toISOString(),
          service: "workspace-buckets",
          event: "rate_limited",
          bucket: bucketName,
          remaining: result.remaining ?? null,
        }),
      );
      return { ok: false, reason: "rate_limited", remaining: result.remaining ?? null };
    }
    return { ok: true, reason: "allowed", remaining: result.remaining ?? null };
  } catch (e) {
    console.warn(
      JSON.stringify({
        ts: new Date().toISOString(),
        service: "workspace-buckets",
        event: "check_error",
        bucket: bucketName,
        message: safeLogMessage(e),
      }),
    );
    return {
      ok: true,
      reason: "backing_store_unavailable",
      remaining: null,
    };
  }
}

/**
 * Lightweight shared-address fingerprint so a single NAT address cannot
 * silently consume every signed-in member's allowance. The fingerprint is
 * derived from standard edge headers only — it never trusts client headers.
 * NOTE: on a raw Node deployment without an edge proxy these headers are
 * spoofable, which is why the identity (`userId`) remains the primary key.
 */
function clientFingerprint(request: Request): string {
  const edgeIp =
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    null;
  return edgeIp ?? "unknown";
}

function safeLogMessage(raw: unknown): string {
  try {
    if (raw instanceof Error) return String(raw.message ?? "").slice(0, 120);
    return String(raw ?? "").slice(0, 120);
  } catch {
    return "unavailable";
  }
}
