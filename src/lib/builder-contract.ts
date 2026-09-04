import { blockRegistry } from "@/cms/blocks/registry";
import { BUILDER_TREE_SCHEMA_VERSION } from "@/cms/tree-version";

export { BUILDER_TREE_SCHEMA_VERSION };

/**
 * Page-builder contract — TODO.md step 6 (2026-09-04).
 *
 * One closed source of truth for the visual builder takeover (`/dashboard/pages/$id/build`,
 * §U4): which widgets may exist, which breakpoints style controls address, which inspector
 * sections are legal, and the builder's non-negotiable runtime constants. The closed sets
 * here are pinned by `tests/unit/mvp-content-contracts.test.ts`; adding a widget or
 * breakpoint requires bumping this version and updating the test in the same commit.
 *
 * Nothing here loosens the block safety rule: arbitrary-HTML/script widgets are prohibited
 * (ROADMAP D3); `blockRegistry` remains the only allowed block vocabulary.
 */
export const PAGE_BUILDER_CONTRACT_VERSION = "1.0.0" as const;

/** Widgets the builder may render — derived from the locked block registry (never duplicated). */
export const BUILDER_WIDGET_KINDS = Object.keys(blockRegistry) as (keyof typeof blockRegistry)[];

/** §U4 device tabs; style values are stored per breakpoint with inherit-unless-overridden. */
export const BUILDER_BREAKPOINTS = [
  { id: "desktop", label: "Desktop", maxPx: null },
  { id: "tablet", label: "Tablet", maxPx: 1024 },
  { id: "mobile", label: "Mobile", maxPx: 767 },
] as const;
export type BuilderBreakpointId = (typeof BUILDER_BREAKPOINTS)[number]["id"];

/** §U4 inspector accordion sections, in render order. "Custom CSS" is class-tokens only — no raw CSS. */
export const BUILDER_STYLE_SECTIONS = [
  "classes",
  "layout",
  "spacing",
  "size",
  "position",
  "typography",
  "background",
  "border",
  "effects",
  "customCss",
] as const;
export type BuilderStyleSection = (typeof BUILDER_STYLE_SECTIONS)[number];

/** §U4 left-panel tabs. "Components" = saved elements; "Globals" = site tokens. */
export const BUILDER_PANEL_TABS = ["widgets", "components", "globals"] as const;

/**
 * Runtime constants the builder UI must honor:
 * - autosave debounces to `AUTOSAVE_DEBOUNCE_MS` and never overwrites a published version
 * - a document tree larger than `PAYLOAD_CAP_BYTES` is rejected client- and server-side
 * - undo keeps at least `UNDO_STACK_LIMIT` steps, session-scoped, cleared on conflict reload
 * - conflict detection compares `pages.operation_version` before save
 */
export const AUTOSAVE_DEBOUNCE_MS = 3_000;
export const PAYLOAD_CAP_BYTES = 256 * 1024;
export const UNDO_STACK_LIMIT = 50;

/** Layout-engine choice shown before structure presets (§U4 "Which layout would you like to use?"). */
export const BUILDER_CONTAINER_ENGINES = ["flexbox", "grid"] as const;
export type BuilderContainerEngine = (typeof BUILDER_CONTAINER_ENGINES)[number];

/** Entry points of the empty-canvas state (§U4). "buildWithAi" emits validated block JSON only (ROADMAP D4). */
export const BUILDER_EMPTY_STATE_ACTIONS = ["addContainer", "addTemplate", "buildWithAi"] as const;
