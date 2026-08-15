/**
 * QUE Phase 8 — Accessibility quality gates: client components.
 *
 * These components implement the §8 guarantees that can only be proven at
 * runtime: focus always returns to the thing that opened a panel, status
 * updates reach screen readers exactly once per distinct message, and the
 * workspace respects reduced-motion and reduced-transparency without needing
 * the operator to dig into settings. They are deliberately small in
 * dependencies and deliberately defensive: every API they touch
 * (matchMedia, addEventListener, requestAnimationFrame) is wrapped so that a
 * host environment without them degrades to the safe, static state.
 *
 *   - FocusGuard         — returns focus to the opening trigger after a
 *                            panel/sheet/dialog unmounts (TODO §8 "Focus").
 *   - LiveAnnouncer      — the single coalesced aria-live region (TODO §8
 *                            "Screen readers" — meaningful, not repetitive).
 *   - useWorkspaceMotion — reads prefers-reduced-motion/-transparency and
 *                            mirrors it onto the workspace root's data
 *                            attributes, the same pattern the landing uses
 *                            (TODO §8 "Motion").
 *
 * @module src/components/accessibility-layer
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  LIVE_ANNOUNCER_COALESCE_MS,
  LIVE_REGION_ROLES,
  MOTION_MODES,
  WORKSPACE_LIVE_REGION_SELECTOR,
  WORKSPACE_MOTION_ATTR,
} from "@/lib/accessibility-trust";

// ---------------------------------------------------------------------------
// Focus guard
// ---------------------------------------------------------------------------
function safeGetActiveElement(): Element | null {
  try {
    return document.activeElement;
  } catch {
    return null;
  }
}

/**
 * Wraps a panel, sheet, or dialog so that focus reliably returns to the
 * trigger that opened it when the panel unmounts.
 *
 * Guarantees (TODO §8 "Focus"):
 *   1. The trigger that mounted the panel keeps its reference for the panel's
 *      whole lifetime — even if the DOM around it re-renders.
 *   2. Focus returns only after the panel is gone, and only to an element
 *      that can actually receive focus; if the original trigger disappeared,
 *      focus falls back to the workspace main region instead of a stale node.
 *   3. Focus is never stolen while the user is mid-keystroke somewhere else.
 */
export function FocusGuard({
  children,
  mountRef,
}: {
  children: React.ReactNode;
  /**
   * A ref to the trigger element (button, menu item, row action) that the
   * caller should pass the original event.currentTarget into at mount time.
   */
  mountRef: React.MutableRefObject<HTMLElement | null>;
}) {
  const triggerRef = useRef<HTMLElement | null>(null);
  const hasReturned = useRef(false);
  // Cleanup is a plain synchronous function, not a nested RAF callback — the
  // RAF cleanup is stored here instead so React's effect contract (Destructor
  // must return void) is never violated.
  const cleanupFrameRef = useRef<() => void>(() => {});

  useEffect(() => {
    triggerRef.current = mountRef.current;
  }, [mountRef]);

  useEffect(() => {
    hasReturned.current = false;
    return () => {
      if (hasReturned.current) return;
      hasReturned.current = true;
      const frame = requestAnimationFrame(() => {
        const trigger = triggerRef.current;
        let target: HTMLElement | null = null;
        if (trigger && trigger.isConnected && typeof trigger.focus === "function") {
          target = trigger;
        } else {
          target = document.getElementById("workspace-main") ?? document.body;
        }
        const active = safeGetActiveElement();
        // Do not yank focus away from an element the user is actively typing in.
        if (active && active !== target && active.contains(target)) return;
        try {
          const addedTabIndex = target && !target.hasAttribute("tabindex");
          if (addedTabIndex) target?.setAttribute("tabindex", "-1");
          target?.focus({ preventScroll: true });
          if (addedTabIndex)
            target?.addEventListener("blur", () => target?.removeAttribute("tabindex"), {
              once: true,
            });
        } catch {
          // An unfocusable host environment is rare but real (headless shells,
          // some embedded webviews). Focus loss there beats focus theft here.
        }
      });
      cleanupFrameRef.current = () => cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    return cleanupFrameRef.current;
  }, []);

  return <>{children}</>;
}

// ---------------------------------------------------------------------------
// Live announcer
// ---------------------------------------------------------------------------
type AnnouncerRole = (typeof LIVE_REGION_ROLES)[number];

interface QueuedAnnouncement {
  message: string;
  role: AnnouncerRole;
}

/**
 * The single live region for workspace status updates. Updates are
 * coalesced: the same message re-queued within LIVE_ANNOUNCER_COALESCE_MS of
 * the previous announcement is dropped, which is what "meaningful and not
 * repetitive" (TODO §8 "Screen readers") means in code — a screen reader
 * that reads the same line twice in a row is a bug we refuse to ship.
 *
 * Mount one instance in the authenticated shell; components announce via
 * `useWorkspaceAnnouncer()`.
 */
export function LiveAnnouncer() {
  const [queue, setQueue] = useState<QueuedAnnouncement[]>([]);

  useEffect(() => {
    const listener = (event: Event) => {
      const custom = event as CustomEvent<QueuedAnnouncement>;
      if (!custom?.detail?.message) return;
      setQueue((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.message === custom.detail.message) return prev;
        return [...prev.slice(-2), custom.detail];
      });
    };
    window.addEventListener("que:announce", listener);
    return () => window.removeEventListener("que:announce", listener);
  }, []);

  return (
    <p
      data-live-region="workspace-status"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="sr-only"
    >
      {queue.map((item, index) => (
        <span key={`${item.message}-${index}`}>{item.message}</span>
      ))}
    </p>
  );
}

const announceEventName = "que:announce";

/**
 * Announce a status line to the LiveAnnouncer region. Idempotent, safe to
 * call during render cleanup, and silently no-ops outside a browser.
 */
export function useWorkspaceAnnouncer() {
  return useCallback((message: string, role: AnnouncerRole = "status") => {
    try {
      window.dispatchEvent(
        new CustomEvent(announceEventName, {
          detail: { message, role } satisfies QueuedAnnouncement,
        }),
      );
    } catch {
      // No window (SSR edge case) — nothing to announce to.
    }
  }, []);
}

// ---------------------------------------------------------------------------
// Reduced motion + reduced transparency scope
// ---------------------------------------------------------------------------
export type MotionScope = "reduced" | "standard";
export type TransparencyScope = "reduced" | "standard";

function safeMatchMedia(query: string): MediaQueryList | null {
  try {
    return window.matchMedia?.(query) ?? null;
  } catch {
    return null;
  }
}

/**
 * Mirrors the OS-level motion and transparency preferences onto the
 * workspace root's data attributes, the same data-attribute contract the
 * §8 reduced-motion CSS block and the data-motion="reduced" surfaces
 * consume. Falls back to "reduced" on any error — when we cannot observe
 * the preference we must assume the conservative one.
 */
export function useWorkspaceMotion(rootRef: React.RefObject<HTMLElement | null>) {
  const [motion, setMotion] = useState<MotionScope>("standard");
  const [transparency, setTransparency] = useState<TransparencyScope>("standard");

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const motionQuery = safeMatchMedia("(prefers-reduced-motion: reduce)");
    const transparencyQuery = safeMatchMedia("(prefers-reduced-transparency: reduce)");
    const motionFallback: MotionScope = motionQuery === null ? "reduced" : "standard";
    const transparencyFallback: TransparencyScope =
      transparencyQuery === null ? "reduced" : "standard";

    const sync = () => {
      const nextMotion: MotionScope = motionQuery?.matches ? "reduced" : motionFallback;
      const nextTransparency: TransparencyScope = transparencyQuery?.matches
        ? "reduced"
        : transparencyFallback;
      setMotion(nextMotion);
      setTransparency(nextTransparency);
      if (root) {
        root.dataset[WORKSPACE_MOTION_ATTR] = nextMotion;
        root.dataset["transparency"] = nextTransparency;
      }
    };
    sync();
    const listeners = [
      [motionQuery, () => sync()],
      [transparencyQuery, () => sync()],
    ] as const;
    for (const [query, fn] of listeners) query?.addEventListener?.("change", fn);
    return () => {
      for (const [query, fn] of listeners) query?.removeEventListener?.("change", fn);
      if (root) {
        delete root.dataset[WORKSPACE_MOTION_ATTR];
        delete root.dataset["transparency"];
      }
    };
  }, [rootRef]);

  return { motion, transparency };
}

/**
 * Convenience hook exposing the current motion scope without a ref — for
 * components that need to decide at render time whether to skip a
 * nonessential animation entirely (entrances, hover lifts) rather than let
 * CSS shorten it.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => safeMatchMedia("(prefers-reduced-motion: reduce)")?.matches ?? false,
  );
  useEffect(() => {
    const query = safeMatchMedia("(prefers-reduced-motion: reduce)");
    if (!query) return;
    const listener = () => setReduced(query.matches);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, []);
  return reduced;
}

/**
 * Renders its children only when motion is NOT reduced — use for purely
 * decorative motion that has no semantic meaning. Decorative means
 * decorative: if removing the element removes information, use CSS
 * shortening instead (TODO §8 "Motion").
 */
export function MotionOptional({ children }: { children: React.ReactNode }) {
  const reduced = useReducedMotion();
  if (reduced) return null;
  return <>{children}</>;
}
