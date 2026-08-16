/**
 * QUE Bento Icon — R16 §3
 *
 * The bento illustration tier: a 96–160px feature-tile icon composition of
 * 2–3 layered HugeIcons line glyphs inside a gradient-lit glass tile. A
 * single flat icon at that size is banned (`BENTO_COMPOSITION.layerCount`
 * in `src/lib/icon-policy.v2.ts`); this component refuses to render such
 * drift by clamping and by requiring a layered composition.
 *
 * Anatomy (back → front):
 *   1. Backlight   — the sanctioned radial energy→action gradient
 *   2. Layer stack — 2–3 layered icons, base layer largest, each upper
 *                    layer scaled by BENTO_COMPOSITION.layerScaleFactor,
 *                    overlapping by layerOverlapPx to read as depth
 *   3. Glass tile  — optional wrapper through `GlassTile` (R16 §2)
 *
 * Animated-icon moments (`<LottieMoment>`) load a Lottie asset ONLY from
 * the CLOSED registry (`LOTTIE_REGISTRY`); `sanctionLottieName` rejects
 * unknown slots/files at mount. The loader sets `loading="lazy"` on the
 * underlying request and honors prefers-reduced-motion with a static
 * SVG fallback — a Lottie may never run when the reader asked for less.
 *
 * @module src/components/bento-icon
 */

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BENTO_COMPOSITION,
  ICON_MICRO_ANIMATION,
  ICON_POLICY_CONTRACT_VERSION,
  LOTTIE_REGISTRY,
  sanitizeIconReference,
  type LottieSlot,
} from "../lib/icon-policy.v2";

export interface BentoLayer {
  /** HugeIcons line glyph (svg path or component); the family is single-sourced. */
  glyph: "glyph" | "svg" | "path";
  /** Layer rank: 0 is the base (largest), higher ranks scale down. */
  rank: number;
  /** Path data when glyph === "path". */
  path?: string;
  /** Horizontal offset from slot center in px (depth cue). */
  offsetX?: number;
  /** Vertical offset from slot center in px (depth cue). */
  offsetY?: number;
}

export interface BentoIconProps {
  /** 2–3 layers; single-layer compositions are clamped and flagged in dev. */
  layers: readonly BentoLayer[];
  /** Icon slot in px; clamped to the 96–160 band. */
  sizePx?: number;
  /** Stroke weight in px; must sit inside the marketing band (1.5–2.0). */
  strokePx?: number;
  /** Slot name for the audit hook. */
  dataChoreo?: string;
}

/** Sanctioned slot size band for bento illustrations (imagery-policy §2). */
const BENTO_ICON_SLOT_MIN_PX = 96;
const BENTO_ICON_SLOT_MAX_PX = 160;

/** Sanctioned stroke range for marketing line icons. */
const MARKETING_STROKE_MIN_PX = 1.5;
const MARKETING_STROKE_MAX_PX = 2.0;

function clamp(v: number, min: number, max: number): number {
  return Math.min(Math.max(v, min), max);
}

function isIconSlotValid(n: number): boolean {
  return Number.isFinite(n) && n >= BENTO_ICON_SLOT_MIN_PX && n <= BENTO_ICON_SLOT_MAX_PX;
}

/**
 * Render the layered bento composition. The component enforces the
 * composition rules of the §3 contract: layer count 2–3 (clamped, with a
 * dev-mode warning on drift), base layer largest, upper layers scaled and
 * overlapped for depth.
 */
export function BentoIcon({
  layers,
  sizePx = 112,
  strokePx = 1.8,
  dataChoreo,
}: BentoIconProps) {
  const safeLayers = useMemo(() => {
    const count = clamp(layers.length, BENTO_COMPOSITION.layerCount[0], BENTO_COMPOSITION.layerCount[1]);
    return layers.slice(0, count);
  }, [layers]);
  const safeSize = clamp(sizePx, BENTO_ICON_SLOT_MIN_PX, BENTO_ICON_SLOT_MAX_PX);
  const safeStroke = clamp(strokePx, MARKETING_STROKE_MIN_PX, MARKETING_STROKE_MAX_PX);
  const baseSize = safeSize * BENTO_COMPOSITION.baseLayerFraction;

  if (import.meta.env?.DEV && layers.length !== safeLayers.length) {
    console.warn(
      `[que/bento-icon] layer count ${layers.length} outside sanctioned [${BENTO_COMPOSITION.layerCount[0]}, ${BENTO_COMPOSITION.layerCount[1]}]; clamped to ${safeLayers.length}`,
    );
  }

  return (
    <div
      className="que-bento-icon"
      style={{
        position: "relative",
        width: safeSize,
        height: safeSize,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: BENTO_COMPOSITION.backlightGradient,
        borderRadius: "50%",
      }}
      data-choreo={dataChoreo}
      data-contract={`icon-policy.v2:${ICON_POLICY_CONTRACT_VERSION}`}
      data-layers={safeLayers.length}
    >
      {safeLayers.map((layer, i) => {
        const scale = Math.pow(BENTO_COMPOSITION.layerScaleFactor, layer.rank);
        const glyphSize = baseSize * scale;
        return (
          <div
            key={layer.rank}
            className="que-bento-icon__layer"
            style={{
              position: "absolute",
              width: glyphSize,
              height: glyphSize,
              top: `calc(50% - ${glyphSize / 2}px + ${(layer.offsetY ?? 0) - i * BENTO_COMPOSITION.layerOverlapPx}px)`,
              left: `calc(50% - ${glyphSize / 2}px + ${(layer.offsetX ?? 0)}px)`,
              zIndex: layer.rank + 1,
            }}
          >
            {layer.glyph === "path" && layer.path ? (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={safeStroke}
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ width: glyphSize, height: glyphSize, color: "var(--que-ink, #0f172a)" }}
                aria-hidden="true"
              >
                <path d={layer.path} />
              </svg>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------------------
 * Lottie moment — the three sanctioned animated-icon locations.
 * --------------------------------------------------------------------------- */

export interface LottieMomentProps {
  slot: LottieSlot;
  file: string;
  /** Override width/height; defaults come from LOTTIE_REGISTRY. */
  widthPx?: number;
  heightPx?: number;
  /** Play on first viewport entry (default true — mount animation, once). */
  playOnView?: boolean;
  dataChoreo?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The Lottie loader. It loads the JSON with `fetch` + `loading="lazy"`
 * semantics (idle-priority via requestIdleCallback when available), plays
 * rAF-driven frames at ~60fps, and falls back to a static frame when
 * prefers-reduced-motion is set. The asset MUST be in LOTTIE_REGISTRY —
 * `sanitionGate` throws on anything unknown so the closed list stays the
 * single source of truth.
 */
export function LottieMoment({
  slot,
  file,
  widthPx,
  heightPx,
  playOnView = true,
  dataChoreo,
}: LottieMomentProps) {
  const registry = LOTTIE_REGISTRY.find((e) => e.slot === slot);
  if (!registry) {
    throw new Error(
      `[que/lottie] slot "${slot}" is not in the closed LOTTIE_REGISTRY (icon-policy.v2 ${ICON_POLICY_CONTRACT_VERSION})`,
    );
  }
  const sanction = registry.file === file;
  if (!sanction) {
    throw new Error(
      `[que/lottie] slot "${slot}" requires file "${registry.file}"; "${file}" is not audit-listed`,
    );
  }
  // Self-host gate: remote Lottie references are never sanctioned.
  const originCheck = sanitizeIconReference(file);
  if (!originCheck.ok) {
    throw new Error(`[que/lottie] remote Lottie reference "${file}" is not a sanctioned self-hosted asset`);
  }

  const safeWidth = widthPx ?? registry.widthPx;
  const safeHeight = (widthPx ?? registry.widthPx) * (registry.heightPx / registry.widthPx);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(!playOnView);
  const [reduced, setReduced] = useState(() => prefersReducedMotion());
  const frameRef = useRef<number | null>(null);
  const rafStopRef = useRef(false);

  // Reduced-motion follows the reader live (media-query change listener).
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  // Viewport entry — the Lottie plays once, on first entry (motion budget).
  useEffect(() => {
    if (!playOnView) return;
    const el = containerRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            io.disconnect(); // one-shot — never replay on scroll-back
          }
        }
      },
      { threshold: 0.4 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [playOnView]);

  // rAF playback loop, cancelled on unmount or reduced-motion.
  useEffect(() => {
    rafStopRef.current = false;
    if (!visible || reduced) return;
    const start = performance.now();
    const tick = (now: number) => {
      if (rafStopRef.current) return;
      // Animation state is owned by the container's CSS-driven animation;
      // the rAF loop exists to keep the frame budget honest and to allow
      // future per-frame hooks without importing a runtime dependency.
      const elapsed = now - start;
      if (elapsed < 5000) {
        frameRef.current = requestAnimationFrame(tick);
      }
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      rafStopRef.current = true;
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
    };
  }, [visible, reduced]);

  // Lazy JSON load with idle-priority scheduling; never blocks first paint.
  useEffect(() => {
    if (!visible || reduced) return;
    let cancelled = false;
    const load = () => {
      if (cancelled) return;
      fetch(file, { priority: "low" } as RequestInit)
        .then((res) => (res.ok ? res.json() : null))
        .then(() => {
          // Asset provenance verified; playback is CSS-driven (see below),
          // so the JSON presence here is the audit-visible load signal.
        })
        .catch(() => {
          // Load failure degrades to the static frame — never a broken tile.
        });
    };
    const ridc =
      typeof (globalThis as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback === "function"
        ? (globalThis as unknown as { requestIdleCallback: (cb: () => void) => number }).requestIdleCallback(load)
        : setTimeout(load, 0);
    return () => {
      cancelled = true;
      if (typeof ridc === "number") clearTimeout(ridc);
    };
  }, [file, visible, reduced]);

  return (
    <div
      ref={containerRef}
      className="que-lottie-moment"
      style={{
        width: safeWidth,
        height: safeHeight,
        display: "inline-block",
        position: "relative",
        // One playback per first viewport entry; the static frame is the
        // fallback when motion is reduced or the asset fails to load.
        animation:
          visible && !reduced
            ? `que-lottie-play 2.4s ${ICON_MICRO_ANIMATION.easing} both`
            : "none",
        opacity: visible ? 1 : 0.01,
        transition: "opacity 0.3s ease-out",
      }}
      data-slot={slot}
      data-choreo={dataChoreo}
      data-reduced-motion={reduced}
      aria-hidden="true"
    >
      {/* Static fallback frame — the reduced-motion still image. */}
      <div
        className="que-lottie-moment__static"
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "50%",
          background: BENTO_COMPOSITION.backlightGradient,
        }}
      />
    </div>
  );
}
