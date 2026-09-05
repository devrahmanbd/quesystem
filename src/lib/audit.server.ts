/**
 * Content audit hooks (TODO.md step 19, 2026-09-04).
 *
 * One typed helper writes sensitive content actions to `public.audit_log`
 * (actor, action, target, reason, before/after) so the actor-and-reason rule
 * (ROADMAP gate template) is satisfied uniformly instead of per-feature
 * improvisation. Pages already carry DB-level audit (page_lifecycle_events +
 * governed RPCs) and cms posts carry the trigger snapshot — this covers the
 * app-layer actions those miss: media, SEO, and explicit publish decisions.
 *
 * Closed action vocabulary; new actions require a registry bump in the same
 * commit as their wiring. Fail-closed: a failed audit insert denies the
 * operation that required it — an unauditable sensitive write must not
 * succeed silently.
 */

export const CONTENT_AUDIT_ACTIONS = [
  "content.create",
  "content.update",
  "content.publish",
  "content.unpublish",
  "content.delete",
  "content.restore",
  "content.revision_restore",
  "content.role_granted",
  "content.theme_activated",
  "content.seo_update",
  "content.media_delete",
  "content.media_register",
] as const;
export type ContentAuditAction = (typeof CONTENT_AUDIT_ACTIONS)[number];

export class AuditUnavailableError extends Error {
  readonly status = 503;
  constructor(
    message: string,
    readonly detail: { actorId: string; action: ContentAuditAction; targetType: string },
  ) {
    super(message);
    this.name = "AuditUnavailableError";
  }
}

export type ContentAuditEntry = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any;
  actorId: string;
  action: ContentAuditAction;
  targetType: string;
  targetId: string | null;
  companyId?: string | null;
  reason?: string | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
};

export async function recordContentAudit(entry: ContentAuditEntry): Promise<void> {
  const { supabase, actorId, action, targetType, targetId } = entry;
  try {
    const { error } = await supabase.from("audit_log").insert({
      actor_id: actorId,
      action,
      target_type: targetType,
      target_id: targetId,
      metadata: {
        company_id: entry.companyId ?? null,
        reason: entry.reason ?? null,
        before: entry.before ?? null,
        after: entry.after ?? null,
      },
    });
    if (error) {
      console.error("content audit insert failed — failing closed", {
        actorId,
        action,
        targetId,
        error: error.message,
      });
      throw new AuditUnavailableError(
        "This action could not be recorded for audit. No change was confirmed; retry after refreshing.",
        { actorId, action, targetType },
      );
    }
  } catch (error) {
    if (error instanceof AuditUnavailableError) throw error;
    console.error("content audit threw — failing closed", { actorId, action, targetId, error });
    throw new AuditUnavailableError(
      "This action could not be recorded for audit. No change was confirmed; retry after refreshing.",
      { actorId, action, targetType },
    );
  }
}
