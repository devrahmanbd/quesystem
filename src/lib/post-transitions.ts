import { z } from "zod";

/**
 * Post status-transition contract (TODO.md step 40, 2026-09-04).
 *
 * One closed map deciding which post status may move where, by which command,
 * under which capability — the posts counterpart of the governed page
 * lifecycle. `transitionPost` (posts.functions.ts) is the single
 * server-authoritative enforcer; UI affordances derive from this map and can
 * never invent a transition.
 *
 * Publication parity with pages: publish_reviewed only from in_review
 * (review-before-publish is structural — CONTENT_EDITOR_CONTRACT).
 */

export const PostStatusSchema = z.enum(["draft", "in_review", "published", "scheduled", "trashed"]);
export type PostStatus = z.infer<typeof PostStatusSchema>;

export const PostTransitionCommandSchema = z.enum([
  "save_draft",
  "submit_for_review",
  "return_to_draft",
  "publish_reviewed",
  "schedule",
  "publish_scheduled", // the promote path (cron/transition of a scheduled post at its time)
  "unpublish",
  "trash",
  "restore",
]);
export type PostTransitionCommand = z.infer<typeof PostTransitionCommandSchema>;

/** Capability each command requires (resolved through the Phase B matrix). */
export const POST_TRANSITION_CAPABILITY: Readonly<
  Record<PostTransitionCommand, "posts.edit" | "posts.publish" | "posts.delete">
> = {
  save_draft: "posts.edit",
  submit_for_review: "posts.edit",
  return_to_draft: "posts.edit",
  publish_reviewed: "posts.publish",
  schedule: "posts.publish",
  publish_scheduled: "posts.publish",
  unpublish: "posts.publish",
  trash: "posts.delete",
  restore: "posts.delete",
};

export type PostTransitionRule = {
  from: readonly PostStatus[];
  to: PostStatus;
  /** Commands that must carry a scheduled_for timestamp. */
  requiresScheduledFor?: boolean;
};

export const POST_TRANSITIONS: Readonly<Record<PostTransitionCommand, PostTransitionRule>> = {
  save_draft: { from: ["draft"], to: "draft" },
  submit_for_review: { from: ["draft"], to: "in_review" },
  return_to_draft: { from: ["in_review"], to: "draft" },
  publish_reviewed: { from: ["in_review"], to: "published" },
  schedule: {
    from: ["draft", "in_review"],
    to: "scheduled",
    requiresScheduledFor: true,
  },
  publish_scheduled: { from: ["scheduled"], to: "published" },
  unpublish: { from: ["published"], to: "draft" },
  trash: { from: ["draft", "in_review", "published", "scheduled"], to: "trashed" },
  restore: { from: ["trashed"], to: "draft" },
};

export class InvalidPostTransitionError extends Error {
  constructor(
    readonly command: PostTransitionCommand,
    readonly from: PostStatus,
  ) {
    super(`Invalid post transition: ${command} is not allowed from "${from}"`);
    this.name = "InvalidPostTransitionError";
  }
}

/** Pure transition validation — throws on illegal from→command pairs. */
export function validatePostTransition(
  command: PostTransitionCommand,
  from: PostStatus,
  opts: { scheduledFor?: string | null } = {},
): { to: PostStatus; capability: (typeof POST_TRANSITION_CAPABILITY)[PostTransitionCommand] } {
  const rule = POST_TRANSITIONS[command];
  if (!rule.from.includes(from)) {
    throw new InvalidPostTransitionError(command, from);
  }
  if (rule.requiresScheduledFor && !opts.scheduledFor) {
    throw new Error(`Command "${command}" requires a scheduled_for timestamp`);
  }
  return { to: rule.to, capability: POST_TRANSITION_CAPABILITY[command] };
}

/** Derive the command for a plain status write (draft-save path). */
export function commandForStatusChange(
  from: PostStatus,
  to: PostStatus,
): PostTransitionCommand | null {
  for (const command of PostTransitionCommandSchema.options) {
    const rule = POST_TRANSITIONS[command];
    if (rule.from.includes(from) && rule.to === to) return command;
  }
  return null;
}
