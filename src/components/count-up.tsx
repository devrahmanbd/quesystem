/**
 * QUE CountUp — R16 §4 number motion.
 *
 * Metrics render as animated number counters, never static dashboard
 * screenshots (imagery-policy §2 data-art rule). On first viewport entry
 * the value counts from 0 to target over 900ms with the sanctioned
 * ease-out curve; the animation fires once and never replays.
 *
 * Under prefers-reduced-motion the counter renders the final value
 * immediately — a reader who asked for less motion never watches one.
 *
 * The formatted output is JetBrains Mono (R16 §1 numeral register) so the
 * engineering surface reads metrics the way Supabase pricing tables do.
 *
 * @module src/components/count-up
 */

import { useEffect, useRef, useState } from "react";
import { COUNT_UP, effectiveMotionSpec } from "../lib/motion-policy";

export interface CountUpProps {
  /** Final integer value. */
  target: number;
  /** Optional suffix (%, +, ms…). */
  suffix?: string;
  /** Locale formatting (default en-US). */
  locale?: string;
  dataChoreo?: string;
}

/**
 * Ease-out curve matching the closed easing table: 1 − (1−t)³. The same
 * curve a `cubic-bezier(0.22, 1, 0.36, 1)` approximates — computed here so
 * the counter's JS animation and the CSS spec agree to the frame.
 */
function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * Render a counted-up metric. The value is formatted per locale and the
 * motion honors the §4 contract: once, 900ms, ease-out, reduced-motion
 * posture respected.
 */
export function CountUp({ target, suffix = "", locale = "en-US", dataChoreo }: CountUpProps) {
  const [value, setValue] = useState<number>(() =>
    effectiveMotionSpec("count-up", { prefersReducedMotion: true }).times === 0 ? target : 0,
  );
  const [reduced, setReduced] = useState<boolean>(() => true);
  const rootRef = useRef<HTMLSpanElement | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => {
      setReduced(mq.matches);
      // Reduced motion at any point collapses to the final value.
      if (mq.matches) setValue(target);
    };
    mq.addEventListener("change", onChange);
    onChange();
    return () => mq.removeEventListener("change", onChange);
  }, [target]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || startedRef.current) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          io.disconnect(); // one-shot — never replay on scroll-back
          const spec = effectiveMotionSpec("count-up", { prefersReducedMotion: reduced });
          if (!spec.enabled) {
            setValue(target);
            return;
          }
          startedRef.current = true;
          const start = performance.now();
          const tick = (now: number) => {
            const t = Math.min((now - start) / COUNT_UP.durationMs, 1);
            setValue(Math.round(target * easeOutCubic(t)));
            if (t < 1) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [target, reduced]);

  const formatted = new Intl.NumberFormat(locale).format(value);

  return (
    <span
      ref={rootRef}
      className="que-count-up"
      style={{ fontVariantNumeric: "tabular-nums", fontFeatureSettings: '"tnum"' }}
      data-choreo={dataChoreo}
      data-target={target}
      aria-label={`${formatted}${suffix}`}
    >
      {formatted}
      {suffix}
    </span>
  );
}
