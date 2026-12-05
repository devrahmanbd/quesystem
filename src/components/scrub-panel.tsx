/**
 * QUE ScrubPanel — R16 §4 scroll-linked hero product panel.
 *
 * The home + platform hero panel scrubs between scale 0.98→1 and
 * blur 8px→0 across the first 100–400px of page scroll — the reader's
 * own gesture resolves the product into focus, which reads as the product
 * "waking up" for them. The scrub is position-linked (no timer), so it
 * cannot conflict with the motion budget's one-shot rules.
 *
 * Behavior under reduced motion: the panel renders at full scale with
 * zero blur from the first frame — a static, focused product shot.
 *
 * The component is passive-observer-only and rAF-throttled; it never
 * forces layout from a scroll handler and never animates elements other
 * than the panel itself (zero-animation rule for surrounding content).
 *
 * @module src/components/scrub-panel
 */

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { MOTION_BUDGETS } from "../lib/motion-policy";

export interface ScrubPanelProps {
  children: ReactNode;
  /** Scroll range px within which the scrub resolves; defaults 100–400. */
  rangePx?: readonly [number, number];
  /** Extra translate to compound with the scrub (px, Y axis). */
  translateYPx?: number;
  dataChoreo?: string;
}

/**
 * Resolve the scrub factors for a scroll position. Linear mapping across
 * the range; values outside the range clamp to the end states.
 */
export function scrubFactors(
  scrollY: number,
  range: readonly [number, number],
): {
  scale: number;
  blurPx: number;
  progress: number;
} {
  const [start, end] = range;
  const progress = Math.min(Math.max((scrollY - start) / (end - start), 0), 1);
  return {
    scale:
      MOTION_BUDGETS.scrubScale[0] +
      progress * (MOTION_BUDGETS.scrubScale[1] - MOTION_BUDGETS.scrubScale[0]),
    blurPx:
      MOTION_BUDGETS.scrubBlurPx[1] -
      progress * (MOTION_BUDGETS.scrubBlurPx[1] - MOTION_BUDGETS.scrubBlurPx[0]),
    progress,
  };
}

/**
 * Render the scroll-scrubbed hero panel. Style transform reads the
 * position-linked factors; no CSS transition competes with the scrub.
 */
export function ScrubPanel({
  children,
  rangePx = MOTION_BUDGETS.scrubRangePx,
  translateYPx = 0,
  dataChoreo,
}: ScrubPanelProps) {
  const [reduced, setReduced] = useState<boolean>(() => true);
  const [factors, setFactors] = useState(() => ({ scale: 1, blurPx: 0, progress: 1 }));
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    onChange();
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      if (rafRef.current) return; // throttle to one frame
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = null;
        if (reduced) return; // reduced posture renders the end state
        setFactors(scrubFactors(window.scrollY, rangePx));
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [rangePx, reduced]);

  const style: CSSProperties = reduced
    ? { transform: `translateY(${translateYPx}px)` }
    : {
        transform: `translateY(${translateYPx}px) scale(${factors.scale})`,
        filter: factors.blurPx > 0 ? `blur(${factors.blurPx}px)` : undefined,
        transition: "none",
      };

  return (
    <div
      className="que-scrub-panel"
      style={style}
      data-choreo={dataChoreo}
      data-scrub-progress={factors.progress}
      data-reduced-motion={reduced}
    >
      {children}
    </div>
  );
}
