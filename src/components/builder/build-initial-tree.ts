/** Load-side adapter: stored JSON -> typed editor state (step 80 data flow). */
import type { BuilderTree } from "@/cms/blocks/builder-contract";
import { normalizeForEditor } from "@/lib/builder-normalize";

export function buildInitialTree(stored: unknown):
  | {
      ok: true;
      tree: BuilderTree;
    }
  | {
      ok: false;
      detail: string;
    } {
  const result = normalizeForEditor(stored);
  return result.ok ? { ok: true, tree: result.tree } : { ok: false, detail: result.detail };
}
