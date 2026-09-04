import type { GovernedPageStatus, PageTransitionCommand } from "@/lib/governed-page-publishing";

/**
 * Content-editor contract — TODO.md step 6 (2026-09-04).
 *
 * One closed source of truth for the WordPress-class editing experience
 * (`/dashboard/pages/$id` and `/dashboard/cms/$id`, §U3): the status vocabulary,
 * the allowed lifecycle transitions, the classic-editor toolbar commands, and the
 * editor's runtime constants. Pinned by `tests/unit/mvp-content-contracts.test.ts`.
 *
 * Authority note: statuses and transitions mirror the governed publishing contract
 * (`governed-page-publishing.ts`) — publication (`content.publish`) stays owner/admin;
 * editors draft and submit for review. Scheduled publishing exists at the database
 * layer (`pages.scheduled_for` + `promote_scheduled_pages()`) and joins this contract
 * in TODO.md step 62.
 */
export const CONTENT_EDITOR_CONTRACT_VERSION = "1.0.0" as const;

/** App-level page statuses (DB enum also admits 'scheduled'; exposed to editors in step 62). */
export const EDITOR_PAGE_STATUSES = [
  "draft",
  "in_review",
  "published",
] as const satisfies readonly GovernedPageStatus[];
export type EditorPageStatus = (typeof EDITOR_PAGE_STATUSES)[number];

/** Allowed editor actions and their state effects — the editor UI may offer nothing else. */
export const EDITOR_TRANSITIONS: Readonly<
  Record<
    (typeof EDITOR_ACTIONS)[number],
    { from: readonly EditorPageStatus[]; to: EditorPageStatus }
  >
> = {
  create_draft: { from: [], to: "draft" },
  save_draft: { from: ["draft"], to: "draft" },
  submit_for_review: { from: ["draft"], to: "in_review" },
  return_to_draft: { from: ["in_review"], to: "draft" },
  publish_reviewed: { from: ["in_review"], to: "published" },
};

/**
 * Transition commands = exactly the governed `PageTransitionCommandSchema` RPC commands.
 * `create_draft` and `save_draft` are separate governed RPCs (draft creation/persistence),
 * represented in `EDITOR_TRANSITIONS` but not lifecycle transitions.
 */
export const EDITOR_TRANSITION_COMMANDS = [
  "submit_for_review",
  "return_to_draft",
  "publish_reviewed",
] as const satisfies readonly PageTransitionCommand[];

/** Every editor action against a page document (superset of transitions). */
export const EDITOR_ACTIONS = [
  "create_draft",
  "save_draft",
  ...EDITOR_TRANSITION_COMMANDS,
] as const;

/** §U3 classic-editor toolbar commands, in render order. Source view round-trips a tag allowlist. */
export const EDITOR_TOOLBAR_COMMANDS = [
  "bold",
  "italic",
  "strikethrough",
  "h2",
  "h3",
  "h4",
  "bulletList",
  "numberedList",
  "blockquote",
  "link",
  "unlink",
  "horizontalRule",
  "source",
] as const;
export type EditorToolbarCommand = (typeof EDITOR_TOOLBAR_COMMANDS)[number];

/**
 * Runtime constants:
 * - autosave debounces to `EDITOR_AUTOSAVE_DEBOUNCE_MS`; crash recovery offers the last autosave revision
 * - reading time assumes `READING_WPM`; excerpt caps at `EXCERPT_MAX_CHARS`
 * - visibility is closed: public pages are indexable, unlisted pages render but are noindexed
 */
export const EDITOR_AUTOSAVE_DEBOUNCE_MS = 3_000;
export const READING_WPM = 200;
export const EXCERPT_MAX_CHARS = 400;
export const EDITOR_VISIBILITY = ["public", "unlisted"] as const;
