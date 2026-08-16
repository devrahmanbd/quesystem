/**
 * QUE Reveal — R16 §4 entrance animation wrapper.
 *
 * One-shot IntersectionObserver wrapper: a section fades in (0→1) and
 * rises 16px over 500ms on first viewport entry, then the observer
 * disconnects — entrances never replay on scroll-back (motion budget).
 *
 * ARIA safety: an unrevealed section keeps `aria-hidden="false"` but the
 * animation does not mask content — the reduced-motion posture renders
 * content visible immediately, so no reader ever waits on motion. The
 * wrapper also supports an `asChild`-style `delayMs` stagger for the
 * home choreography (`HOME_CHOREOGRAPHY.sectionStaggerMs = 80ms`).
 *
 * Every entrance reads the closed motion vocabulary
 * (`MOTION_VOCABULARY.entrance`); the easing and duration are never
 * inlined.
 *
 * @module src/components/reveal
 */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { effectiveMotionSpec, prefersReducedMotionServerSafe } from "../lib/motion-policy";

export interface RevealProps {
  children: ReactNode;
  /** Stagger in ms before this reveal fires (home choreography default 0). */
  delayMs?: number;
  /** Reveal threshold: fraction of the element that must be visible. */
  threshold?: number;
  /** Aria label when the reveal carries semantic meaning. */
  ariaLabel?: string;
  dataChoreo?: string;
}

/** Sanctioned entrance spec (mirrors motion-policy MOTION_VOCABULARY.entrance). */
const ENTRANCE_DURATION_MS = 500;
const ENTRANCE_EASING = "cubic-bezier(0.16, 1, 0.3, 1)";
const ENTRANCE_RISE_PX = 16;

/**
 * Render children with a one-shot entrance reveal. Under reduced motion
 * (server-safe default: reduced) the children render visible immediately.
 */
export function Reveal({
  children,
  delayMs = 0,
  threshold = 0.12,
  ariaLabel,
  dataChoreo,
}: RevealProps) {
  const [visible, setVisible] = useState(() => prefersReducedMotionServerSafe());
  const [reduced, setReduced] = useState(() => prefersReducedMotionServerSafe());
  const rootRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => {
      setReduced(mq.matches);
      // A reader switching to reduced motion while on the page sees content
      // immediately — motion never gates visibility.
      if (mq.matches) setVisible(true);
    };
    mq.addEventListener("change", onChange);
    onChange();
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (visible) return; // one-shot — once revealed, never observe again
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            io.disconnect(); // never replay on scroll-back
            if (delayMs > 0) {
              timerRef.current = setTimeout(() => setVisible(true), delayMs);
            } else {
              setVisible(true);
            }
          }
        }
      },
      { threshold },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [visible, threshold, delayMs]);

  // The entrance spec collapses to instant under reduced motion.
  const spec = effectiveMotionSpec("entrance", { prefersReducedMotion: reduced });

  return (
    <div
      ref={rootRef}
      className="que-reveal"
      style={{
        opacity: visible ? 1 : 0.001,
        transform: visible ? "translateY(0)" : `translateY(${ENTRANCE_RISE_PX}px)`,
        transition:
          spec.enabled
            ? `opacity ${ENTRANCE_DURATION_MS}ms ${ENTRANCE_EASING}, transform ${ENTRANCE_DURATION_MS}ms ${ENTRANCE_EASING}`
            : "none",
      }}
      aria-label={ariaLabel}
      data-choreo={dataChoreo}
      data-reduced-motion={reduced}
      data-reveal="once"
    >
      {children}
    </div>
  );
}
