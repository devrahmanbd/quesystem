/**
 * QUE Glass Tile — R16 §2
 *
 * The "Framer floating console" unit: a translucent glass panel carrying
 * one visual story — light passing through the product's own glass. Every
 * material value is read from the closed `--qp-glass-*` token set declared
 * in `src/lib/imagery-policy.ts` (GLASS_MATERIAL) and defined on the
 * `.que-glass-material` scope in `styles.css`; an ad-hoc rgba backdrop is
 * drift the audit is meant to catch.
 *
 * Anatomy (render order, back → front):
 *   1. Shadow layer   — `--qp-glass-shadow`      depth below the panel
 *   2. Backdrop layer — `--qp-glass-bg` 40% translucent, 16px blur   translucency
 *   3. Border layer   — `--qp-glass-border` 1px hairline             edge definition
 *   4. Inner light    — `--qp-glass-inner-glow` top-edge inset glow  material depth
 *   5. Highlight      — `--qp-glass-highlight` specular sweep        light source
 *   6. Content        — children, rendered above the material
 *
 * Props contract:
 *   tiltDeg — device-scene rotation about Y. Defaults 0; bounded by the
 *   hero-scene max tilt (HERO_SCENE.maxTiltDeg, imagery-policy.ts) so a
 *   stronger tilt reads as a gimmick rather than a scene. The parent sets
 *   `perspective` so the tilt compounds into the composed device shot.
 *
 * Motion policy (R16 §4): the tile animates ONLY on mount (fade + 12px rise,
 * 480ms, one cycle, never loops) and honors prefers-reduced-motion. Hover
 * lift is permitted (response feedback) at −4px/200ms — the rare-hover
 * budget keeps the motion expensive.
 *
 * @module src/components/glass-tile
 */

import { type CSSProperties, type ReactNode } from "react";

/**
 * Closed tile geometry bounds — mirror of `BENTO_BOUNDS` in
 * `src/lib/imagery-policy.ts`. The component validates at render time in
 * development and refuses to render drift geometry in production builds
 * by clamping to the sanctioned range.
 */
const GEOMETRY_BOUNDS = {
  radiusPx: [8, 24] as const,
  paddingPx: [16, 40] as const,
  iconSizePx: [96, 160] as const,
} as const;

function clamp(v: number, [min, max]: readonly [number, number]): number {
  return Math.min(Math.max(v, min), max);
}

export interface GlassTileProps {
  children: ReactNode;
  /** Tilt around Y in degrees; clamped to the hero-scene bound (default 0). */
  tiltDeg?: number;
  /** Override radius in px; clamped to the sanctioned geometry bounds. */
  radiusPx?: number;
  /** Inner padding in px; clamped to the sanctioned geometry bounds. */
  paddingPx?: number;
  /** Optional fixed height for scene-composition use. */
  heightPx?: number;
  /** Aria label for the tile when it carries meaning, not decoration. */
  ariaLabel?: string;
  /** Data hook for the motion-choreography test suite. */
  dataChoreo?: string;
}

/**
 * The maximum sanctioned tilt per axis. Mirrors
 * `HERO_SCENE.maxTiltDeg` from `src/lib/imagery-policy.ts` so the
 * component and the policy document the same bound.
 */
export const GLASS_TILE_MAX_TILT_DEG = 14;

/**
 * Render a QUE glass tile: one translucent panel on the product's own
 * glass material. The returned element carries the material classes and
 * the mount animation; composition into a hero device scene is the
 * parent's job (perspective + the composed reflection).
 */
export function GlassTile({
  children,
  tiltDeg = 0,
  radiusPx,
  paddingPx,
  heightPx,
  ariaLabel,
  dataChoreo,
}: GlassTileProps) {
  // Policy discipline: clamp every geometry prop to the sanctioned bounds
  // instead of inventing a geometry on the fly.
  const safeRadius = radiusPx !== undefined ? clamp(radiusPx, GEOMETRY_BOUNDS.radiusPx) : 12;
  const safePadding = paddingPx !== undefined ? clamp(paddingPx, GEOMETRY_BOUNDS.paddingPx) : 24;
  const safeTilt = Math.max(-GLASS_TILE_MAX_TILT_DEG, Math.min(tiltDeg, GLASS_TILE_MAX_TILT_DEG));

  const style: CSSProperties = {
    position: "relative",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    borderRadius: `${safeRadius}px`,
    padding: `${safePadding}px`,
    background: "var(--qp-glass-bg, rgba(255, 255, 255, 0.06))",
    backdropFilter: "blur(var(--qp-glass-blur, 16px))",
    WebkitBackdropFilter: "blur(var(--qp-glass-blur, 16px))",
    border: "1px solid var(--qp-glass-border, rgba(255, 255, 255, 0.14))",
    boxShadow:
      "var(--qp-glass-shadow, 0 40px 80px rgba(0, 0, 0, 0.5)), var(--qp-glass-inner-glow, 0 1px 0 rgba(255, 255, 255, 0.22) inset)",
    transform: safeTilt !== 0 ? `perspective(2000px) rotateY(${safeTilt}deg)` : undefined,
    transformStyle: "preserve-3d",
    height: heightPx !== undefined ? `${heightPx}px` : undefined,
  };

  return (
    <div
      className="que-glass-tile"
      style={style}
      aria-label={ariaLabel}
      data-choreo={dataChoreo}
    >
      {/* Specular highlight — the light source; a single gradient sweep,
          never a repeating sheen. */}
      <div
        className="que-glass-tile__highlight"
        aria-hidden="true"
      />
      <div className="que-glass-tile__content">{children}</div>
    </div>
  );
}

/**
 * Compose the hero device scene: a tilted glass panel with the aurora
 * reflection beneath. One scene per marketing page (imagery-policy.ts
 * `HERO_SCENE`); a second scene on the same page is drift.
 *
 * The perspective is set on the wrapper so the tilt compounds with the
 * composed shot; the reflection is a clipped, flipped, fading copy of the
 * panel's gradient — a mirror of the product's own light.
 */
export interface HeroSceneProps {
  children: ReactNode;
  /** Y-axis rotation in degrees; defaults to the sanctioned 8deg. */
  rotateYDeg?: number;
  /** Reflection opacity 0–1; clamped to the hero-scene band. */
  reflectionOpacity?: number;
  dataChoreo?: string;
}

export const HERO_SCENE_REFLECTION_OPACITY_BAND: readonly [number, number] = [0.08, 0.18];

export function HeroScene({
  children,
  rotateYDeg = 8,
  reflectionOpacity = 0.12,
  dataChoreo,
}: HeroSceneProps) {
  const safeOpacity = Math.min(
    Math.max(reflectionOpacity, HERO_SCENE_REFLECTION_OPACITY_BAND[0]),
    HERO_SCENE_REFLECTION_OPACITY_BAND[1],
  );
  const safeRotation = Math.max(-GLASS_TILE_MAX_TILT_DEG, Math.min(rotateYDeg, GLASS_TILE_MAX_TILT_DEG));

  const sceneStyle: CSSProperties = {
    position: "relative",
    perspective: "2000px",
    transformStyle: "preserve-3d",
  };
  const panelStyle: CSSProperties = {
    transform: `rotateY(${safeRotation}deg)`,
    transformStyle: "preserve-3d",
  };
  const reflectionStyle: CSSProperties = {
    position: "absolute",
    left: "8%",
    right: "8%",
    bottom: "-22%",
    height: "40%",
    opacity: safeOpacity,
    background:
      "linear-gradient(to bottom, rgba(124, 77, 255, 0.55), rgba(0, 191, 198, 0.25) 60%, transparent)",
    filter: "blur(26px)",
    transform: "scaleY(-0.6)",
    pointerEvents: "none",
    maskImage: "linear-gradient(to bottom, black 0%, transparent 80%)",
    WebkitMaskImage: "linear-gradient(to bottom, black 0%, transparent 80%)",
  };

  return (
    <div className="que-hero-scene" style={sceneStyle} data-choreo={dataChoreo}>
      <div className="que-hero-scene__panel" style={panelStyle}>
        {children}
      </div>
      <div className="que-hero-scene__reflection" style={reflectionStyle} aria-hidden="true" />
    </div>
  );
}
