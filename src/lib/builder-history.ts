import { useCallback, useRef, useState } from "react";
import type { BuilderTree } from "@/cms/blocks/builder-contract";

/**
 * §U4 undo/redo history (TODO.md step 87).
 *
 * - 50-step cap: oldest entry evicted when full.
 * - 800 ms coalesce: rapid sequential edits (e.g. inline typing) replace the
 *   last stack entry instead of appending, preventing a keypress-per-undo UX.
 * - Session-scoped: never persisted; cleared when the page is unloaded.
 * - Conflict-clear: when the server reports a render_version mismatch (step 92),
 *   the caller calls clearOnConflict(newTree) to start a fresh single-entry stack.
 * - Redo stack is cleared on any new edit (standard UX).
 */

const HISTORY_CAP = 50;
const COALESCE_MS = 800;

export type HistoryState = {
  past: BuilderTree[];
  current: BuilderTree;
  future: BuilderTree[];
};

export type BuilderHistoryActions = {
  tree: BuilderTree;
  /** Record a new tree state. Pass coalesce:true for typing-burst operations. */
  push: (next: BuilderTree, opts?: { coalesce?: boolean }) => void;
  undo: () => BuilderTree | null;
  redo: () => BuilderTree | null;
  canUndo: boolean;
  canRedo: boolean;
  /** Replace entire history with a fresh single-entry stack (conflict reload). */
  clearOnConflict: (next: BuilderTree) => void;
};

/**
 * Hook that provides undo/redo history for the BuilderShell.
 * Returns the current tree and action dispatchers.
 */
export function useBuilderHistory(initialTree: BuilderTree): BuilderHistoryActions {
  const [state, setState] = useState<HistoryState>({
    past: [],
    current: initialTree,
    future: [],
  });

  // Track the timestamp of the last push for coalescing.
  const lastPushAt = useRef<number>(0);

  const push = useCallback((next: BuilderTree, opts?: { coalesce?: boolean }) => {
    const now = Date.now();
    const shouldCoalesce = opts?.coalesce && now - lastPushAt.current < COALESCE_MS;
    lastPushAt.current = now;

    setState((s) => {
      if (shouldCoalesce) {
        // Replace the current entry — don't grow the stack.
        return { ...s, current: next, future: [] };
      }
      // Push current → past, set new current, clear future.
      const past = [...s.past, s.current];
      // Evict oldest if over cap.
      if (past.length > HISTORY_CAP) past.shift();
      return { past, current: next, future: [] };
    });
  }, []);

  const undo = useCallback((): BuilderTree | null => {
    let result: BuilderTree | null = null;
    setState((s) => {
      if (s.past.length === 0) return s;
      const past = s.past.slice();
      const previous = past.pop()!;
      result = previous;
      return {
        past,
        current: previous,
        future: [s.current, ...s.future],
      };
    });
    return result;
  }, []);

  const redo = useCallback((): BuilderTree | null => {
    let result: BuilderTree | null = null;
    setState((s) => {
      if (s.future.length === 0) return s;
      const future = s.future.slice();
      const next = future.shift()!;
      result = next;
      return {
        past: [...s.past, s.current],
        current: next,
        future,
      };
    });
    return result;
  }, []);

  const clearOnConflict = useCallback((next?: BuilderTree) => {
    lastPushAt.current = 0;
    setState((s) => ({ past: [], current: next ?? s.current, future: [] }));
  }, []);

  return {
    tree: state.current,
    push,
    undo,
    redo,
    canUndo: state.past.length > 0,
    canRedo: state.future.length > 0,
    clearOnConflict,
  };
}
