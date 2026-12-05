// Normalize a Page Builder tree (legacy block kinds: heading/text/button/faq/…)
// into the canonical BlockSchema used by the public CMS renderer.
// Unsupported blocks are dropped silently so partial themes still render.

import type { Block } from "@/cms/blocks/registry";
import { BlocksSchema, BlockSchema, SeoSchema, type Seo } from "@/cms/blocks/registry";
import {
  BUILDER_TREE_SCHEMA_VERSION,
  BuilderTreeSchema,
  MAX_BUILDER_TREE_BYTES,
  type BuilderTree,
  type StyledBlock,
} from "@/cms/blocks/builder-contract";
import { byteSizeOf } from "@/lib/builder-validation";

type Loose = Record<string, unknown>;
let _n = 0;
const uid = (p = "n") => `${p}_${Date.now().toString(36)}_${(_n++).toString(36)}`;

export function normalizeBuilderTree(tree: unknown): Block[] {
  // Support canonical BuilderTree root hierarchy: section -> column -> block
  const looseRoot = (tree as Loose)?.root;
  if (looseRoot && Array.isArray(looseRoot)) {
    const out: Block[] = [];
    for (const section of looseRoot) {
      if (!section) continue;
      const columns = Array.isArray(section.columns) ? section.columns : [];
      for (const col of columns) {
        const blocks = Array.isArray(col.blocks) ? col.blocks : [];
        for (const blk of blocks) {
          if (!blk || !blk.type) continue;
          out.push({
            id: blk.id ?? uid(blk.type),
            type: blk.type,
            props: blk.props ?? {},
          });
        }
      }
    }
    if (out.length > 0) return out;
  }

  const looseSections = (tree as Loose)?.sections;
  const sections: Loose[] = Array.isArray(looseSections)
    ? looseSections
    : Array.isArray(tree)
      ? (tree as Loose[])
      : [];

  const out: Block[] = [];
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i] ?? {};
    const t = s.type as string | undefined;
    if (!t) continue;

    // Hero collapse: heading(level=1) followed by text + optional button
    if (t === "heading" && (s.level ?? 1) === 1) {
      const next = sections[i + 1];
      const after = sections[i + 2];
      const isText = next?.type === "text";
      const isBtn = after?.type === "button";
      if (isText) {
        out.push({
          id: uid("hero"),
          type: "hero",
          props: {
            title: String(s.text ?? "Headline").slice(0, 200),
            subtitle: String(next.text ?? "").slice(0, 400) || undefined,
            ctaLabel: isBtn ? String(after.label ?? "Learn more").slice(0, 40) : undefined,
            ctaHref: isBtn ? String(after.href ?? "#").slice(0, 200) : undefined,
            align: "center",
          },
        });
        i += isBtn ? 2 : 1;
        continue;
      }
    }

    switch (t) {
      case "heading":
        out.push({
          id: uid("rt"),
          type: "richText",
          props: {
            body: `${"#".repeat(Math.min(6, Math.max(1, Number(s.level ?? 2))))} ${String(s.text ?? "")}`,
          },
        });
        break;
      case "text":
        if (s.text)
          out.push({
            id: uid("rt"),
            type: "richText",
            props: { body: String(s.text).slice(0, 20000) },
          });
        break;
      case "button":
        out.push({
          id: uid("cta"),
          type: "cta",
          props: {
            title: String(s.label ?? "Take action").slice(0, 200),
            ctaLabel: String(s.label ?? "Click").slice(0, 40),
            ctaHref: String(s.href ?? "#").slice(0, 200),
          },
        });
        break;
      case "faq":
        out.push({
          id: uid("faq"),
          type: "faq",
          props: {
            items: Array.isArray(s.items)
              ? s.items
                  .map((it: Loose) => ({
                    q: String(it.q ?? "").slice(0, 200),
                    a: String(it.a ?? "").slice(0, 2000),
                  }))
                  .filter((it: { q: string; a: string }) => it.q && it.a)
                  .slice(0, 30)
              : [],
          },
        });
        break;
      case "testimonial": {
        const quote = String(s.quote ?? "").trim();
        if (quote) {
          out.push({
            id: uid("rt"),
            type: "richText",
            props: { body: `> ${quote}\n\n— ${s.author ?? ""}${s.role ? `, ${s.role}` : ""}` },
          });
        }
        break;
      }
      case "lead_form":
        out.push({
          id: uid("form"),
          type: "form",
          props: {
            title: String(s.title ?? "Get in touch").slice(0, 120),
            submitLabel: "Send",
            successMessage: "Thanks — we'll be in touch shortly.",
            fields: [
              { name: "name", label: "Your name", type: "text", required: true },
              { name: "email", label: "Email", type: "email", required: true },
              { name: "message", label: "Message", type: "textarea", required: true },
            ],
          },
        });
        break;
      case "newsletter":
        out.push({
          id: uid("form"),
          type: "form",
          props: {
            title: String(s.title ?? "Subscribe").slice(0, 120),
            submitLabel: String(s.cta ?? "Subscribe").slice(0, 40),
            successMessage: "You're subscribed.",
            fields: [{ name: "email", label: "Email", type: "email", required: true }],
          },
        });
        break;
      case "map": {
        const addresses = Array.isArray(s.branches)
          ? s.branches.map((b: Loose) => `**${b.label ?? ""}** — ${b.address ?? ""}`).join("\n\n")
          : "";
        if (addresses) out.push({ id: uid("rt"), type: "richText", props: { body: addresses } });
        break;
      }
      // Drop chrome / structural blocks the public renderer doesn't own
      case "footer":
      case "social_links":
      case "copyright":
      case "spacer":
      case "archive":
      default:
        break;
    }
  }
  return out;
}

// =============================================================================
// Editor data flow (TODO.md step 80, §U4).
//
// One direction of the pipeline lives above: legacy flat trees → renderer
// Block[]. This section is the builder-editor pipeline:
//
//   load  `builder_json` (or a legacy flat Block[])  →  normalizeForEditor()
//   →  a typed BuilderTree the canvas binds to. Components never see or edit
//   raw JSON strings — they receive the typed tree and emit typed ops
//   (src/cms/builder/tree-ops.ts).
//
//   save  typed tree  →  serializeForSave()  →  validated, size-checked
//   { blocks, seo } payload for the governed draft/autosave endpoints
//   (autosave debounce + endpoint land in TODO.md step 92).
//
// Load-side validation is synchronous and surfaces rejection reasons to the
// UI; the server-side save path still runs the fail-closed
// `parseBuilderTree` (step 79) with security_events logging.
// =============================================================================

export type NormalizeResult =
  | { ok: true; tree: BuilderTree; source: "tree" | "flat-blocks"; bytes: number }
  | {
      ok: false;
      reason:
        | "size-cap"
        | "invalid-envelope"
        | "malformed-tree"
        | "unknown-version"
        | "unknown-block-kind"
        | "malformed-blocks";
      detail: string;
    };

/** Canonical empty document the canvas opens for a brand-new page. */
export function emptyBuilderTree(): BuilderTree {
  return { schema_version: BUILDER_TREE_SCHEMA_VERSION, root: [] };
}

let idCounter = 0;
/** Stable builder element id — unique per process, schema-valid (1..64 chars). */
export function newElementId(prefix: "sec" | "col" | "el" = "el"): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
      : `${Date.now().toString(36)}${(idCounter++).toString(36)}`;
  return `${prefix}_${rnd}`;
}

/**
 * Convert the persisted flat Block[] (page_versions.blocks) into a one-section
 * one-column tree so existing pages open in the builder. Block ids are kept —
 * the tree↔flat round-trip must not churn stable element ids.
 */
export function flatBlocksToTree(blocks: Block[]): BuilderTree {
  const styled: StyledBlock[] = blocks.map((b) => ({
    id: b.id,
    type: b.type,
    props: b.props as Record<string, unknown>,
  }));
  return {
    schema_version: BUILDER_TREE_SCHEMA_VERSION,
    root: [
      {
        id: newElementId("sec"),
        template: "blank",
        columns: [{ id: newElementId("col"), width: 24, depth: 1, blocks: styled }],
      },
    ],
  };
}

/**
 * Flatten the tree into the persisted Block[] format. Styled extras
 * (style/responsive/anchor) do not survive — the governed page_versions
 * payload is the closed Block schema; the persistence migration for tree
 * styling is a later Phase E step. Blocks failing the closed schema are
 * REPORTED, never silently dropped on the save path.
 */
export function treeToPersistedBlocks(tree: BuilderTree): { blocks: Block[]; dropped: string[] } {
  const blocks: Block[] = [];
  const dropped: string[] = [];
  for (const section of tree.root) {
    for (const column of section.columns) {
      for (const styled of column.blocks) {
        const parsed = BlockSchema.safeParse({
          id: styled.id,
          type: styled.type,
          props: styled.props,
        });
        if (parsed.success) blocks.push(parsed.data);
        else dropped.push(styled.id);
      }
    }
  }
  return { blocks, dropped };
}

/**
 * Load path. Accepts a builder tree ({"schema_version", root, seo?}) or a
 * legacy flat Block[]; guarantees unique element ids and fills the seo
 * envelope. Every rejection reason is typed so the canvas can surface it.
 */
export function normalizeForEditor(raw: unknown): NormalizeResult {
  const bytes = byteSizeOf(raw ?? {});
  if (bytes > MAX_BUILDER_TREE_BYTES) {
    return {
      ok: false,
      reason: "size-cap",
      detail: `Page content is ${bytes} bytes; the builder caps payloads at ${MAX_BUILDER_TREE_BYTES} bytes.`,
    };
  }

  // Legacy flat payload: Block[] straight from page_versions.blocks.
  if (Array.isArray(raw)) {
    const parsed = BlocksSchema.safeParse(raw);
    if (!parsed.success) {
      return {
        ok: false,
        reason: "malformed-blocks",
        detail: parsed.error.issues
          .slice(0, 3)
          .map((i) => `${i.path.join(".") || "blocks"}: ${i.message}`)
          .join("; "),
      };
    }
    return {
      ok: true,
      tree: dedupeIds(flatBlocksToTree(parsed.data)),
      source: "flat-blocks",
      bytes,
    };
  }

  if (!raw || typeof raw !== "object" || !("root" in (raw as Record<string, unknown>))) {
    return {
      ok: false,
      reason: "invalid-envelope",
      detail: "Expected a builder tree with a root section array, or a flat block array.",
    };
  }

  const parsed = BuilderTreeSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "malformed-tree",
      detail: parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".") || "root"}: ${i.message}`)
        .join("; "),
    };
  }
  if (parsed.data.schema_version > BUILDER_TREE_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: "unknown-version",
      detail: `Builder tree schema_version ${parsed.data.schema_version} is newer than this build supports (max ${BUILDER_TREE_SCHEMA_VERSION}).`,
    };
  }
  return { ok: true, tree: dedupeIds(parsed.data), source: "tree", bytes };
}

export type SerializeResult =
  | { ok: true; payload: { blocks: Block[]; seo: Seo; tree: BuilderTree; bytes: number } }
  | { ok: false; reason: "size-cap" | "malformed-tree" | "unknown-version"; detail: string };

/**
 * Save path. Re-validates the CURRENT editor tree through the closed schema,
 * enforces the payload cap, and flattens to the governed draft payload. A
 * dropped block fails the save (fail-closed) rather than silently publishing
 * less than the editor shows.
 */
export function serializeForSave(tree: BuilderTree): SerializeResult {
  const bytes = byteSizeOf(tree);
  if (bytes > MAX_BUILDER_TREE_BYTES) {
    return {
      ok: false,
      reason: "size-cap",
      detail: `Page content is ${bytes} bytes; the cap is ${MAX_BUILDER_TREE_BYTES} bytes. Remove content or media before saving.`,
    };
  }
  const parsed = BuilderTreeSchema.safeParse(tree);
  if (!parsed.success) {
    return {
      ok: false,
      reason: "malformed-tree",
      detail: parsed.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".") || "tree"}: ${i.message}`)
        .join("; "),
    };
  }
  if (parsed.data.schema_version > BUILDER_TREE_SCHEMA_VERSION) {
    return {
      ok: false,
      reason: "unknown-version",
      detail: `Tree schema_version ${parsed.data.schema_version} cannot be saved by this build.`,
    };
  }
  const { blocks, dropped } = treeToPersistedBlocks(parsed.data);
  if (dropped.length > 0) {
    return {
      ok: false,
      reason: "malformed-tree",
      detail: `${dropped.length} element(s) failed the closed widget schema and could not be saved.`,
    };
  }
  const seoParsed = SeoSchema.safeParse(parsed.data.seo ?? {});
  return {
    ok: true,
    payload: { blocks, seo: seoParsed.success ? seoParsed.data : {}, tree: parsed.data, bytes },
  };
}

/** Reassign ids that collide (defensive: ids come from the registry create path). */
function dedupeIds(tree: BuilderTree): BuilderTree {
  const seen = new Set<string>();
  const fresh = (id: string, prefix: "sec" | "col" | "el"): string => {
    let next = id;
    while (seen.has(next)) next = newElementId(prefix);
    seen.add(next);
    return next;
  };
  return {
    schema_version: tree.schema_version,
    root: tree.root.map((section) => ({
      ...section,
      id: fresh(section.id, "sec"),
      columns: section.columns.map((column) => ({
        ...column,
        id: fresh(column.id, "col"),
        blocks: column.blocks.map((b) => ({ ...b, id: fresh(b.id, "el") })),
      })),
    })),
    seo: tree.seo,
  };
}
