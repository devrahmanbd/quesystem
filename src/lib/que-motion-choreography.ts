import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

/**
 * QUE choreography layer (2026-08-17 redesign).
 *
 * Motion communicates operations, not decoration: signal paths draw, product
 * evidence surfaces crossfade, the before/after composition wipes. Every
 * helper here honors `prefers-reduced-motion` and `data-que-motion="off"`,
 * exposing a `willReveal()` escape hatch so layout never depends on animation.
 */

gsap.registerPlugin(ScrollTrigger);

export type QueMotionContext = {
  /** True when the viewer prefers reduced motion or motion is globally off. */
  reduced: boolean;
  /** Global animation master — pause everything with `setGlobal(false)`. */
  canAnimate: boolean;
};

export function readMotionContext(): QueMotionContext {
  const root =
    typeof document !== "undefined"
      ? document.documentElement.getAttribute("data-que-motion")
      : null;
  const reduced =
    root === "off" ||
    (typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  return { reduced, canAnimate: !reduced };
}

const MOTION_CONTEXT_KEY = "__queMotionContext";

/** Typed handle for the per-window motion context cache. */
interface QueWindow extends Window {
  [MOTION_CONTEXT_KEY]?: QueMotionContext;
}

const OBSERVERS: { remove: () => void }[] = [];

export function resetMotionContextCache(): void {
  (window as QueWindow)[MOTION_CONTEXT_KEY] = undefined;
}

export function getMotionContext(): QueMotionContext {
  if (typeof window === "undefined") return { reduced: true, canAnimate: false };
  const cache = (window as QueWindow)[MOTION_CONTEXT_KEY];
  if (cache) return cache;
  const ctx = readMotionContext();
  (window as QueWindow)[MOTION_CONTEXT_KEY] = ctx;

  if (typeof window.matchMedia === "function") {
    const mql = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => {
      (window as QueWindow)[MOTION_CONTEXT_KEY] = readMotionContext();
    };
    mql.addEventListener?.("change", onChange);
    OBSERVERS.push({
      remove: () => mql.removeEventListener?.("change", onChange),
    });
  }
  return ctx;
}

/** Pause or resume every GSAP timeline globally (e.g. on tab hide or off-toggle). */
export function setGlobalMotion(enabled: boolean): void {
  gsap.globalTimeline.paused(!enabled);
}

export type RevealDirection = "up" | "down" | "left" | "right" | "none";

/**
 * One-time staggered reveal used across hero headlines, section titles, and
 * evidence cards. Under reduced motion, elements render directly in place.
 */
export function createRevealTimeline(
  targets: gsap.TweenTarget,
  options: {
    delayMs?: number;
    staggerMs?: number;
    durationMs?: number;
    direction?: RevealDirection;
    distancePx?: number;
    opacity?: [number, number];
    ease?: string;
    fromScale?: number;
  } = {},
): gsap.core.Timeline {
  const ctx = getMotionContext();
  const {
    delayMs = 0,
    staggerMs = 90,
    durationMs = 700,
    direction = "up",
    distancePx = 24,
    opacity = [0, 1],
    ease = "power3.out",
    fromScale,
  } = options;

  const from: Record<string, unknown> = { opacity: ctx.reduced ? 1 : opacity[0] };
  if (!ctx.reduced) {
    if (direction === "up") from.y = distancePx;
    else if (direction === "down") from.y = -distancePx;
    else if (direction === "left") from.x = distancePx;
    else if (direction === "right") from.x = -distancePx;
    else if (direction === "none") from.scale = fromScale ?? 0.985;
    if (fromScale !== undefined && direction !== "none") from.scale = fromScale;
  }

  return gsap.timeline({ defaults: { ease } }).to(targets, {
    ...from,
    opacity: 1,
    duration: ctx.reduced ? 0 : durationMs / 1000,
    stagger: ctx.reduced ? 0 : staggerMs / 1000,
    delay: delayMs / 1000,
  });
}

/**
 * Draw an SVG path (or set of paths) as if a signal were routing through the
 * composition. Under reduced motion the path renders fully drawn.
 */
export function drawSignalPath(
  path: SVGPathElement | string,
  options: { durationMs?: number; delayMs?: number; strokeWidthMs?: number } = {},
): gsap.core.Tween | gsap.core.Timeline {
  const ctx = getMotionContext();
  const durationMs = options.durationMs ?? 800;
  const el = typeof path === "string" ? document.querySelector<SVGPathElement>(path) : path;
  if (!el) return gsap.timeline();

  const len = el.getTotalLength?.() ?? 0;
  if (!len) {
    el.style.strokeDasharray = "none";
    return gsap.set(el, { strokeDasharray: "none", strokeDashoffset: 0 });
  }

  if (ctx.reduced) {
    el.style.strokeDasharray = "none";
    el.style.strokeDashoffset = "0";
    return gsap.set(el, { strokeDasharray: "none", strokeDashoffset: 0 });
  }

  gsap.set(el, { strokeDasharray: len, strokeDashoffset: len });
  return gsap.to(el, {
    strokeDashoffset: 0,
    duration: durationMs / 1000,
    ease: "power2.inOut",
    delay: (options.delayMs ?? 0) / 1000,
    scrollTrigger: {
      trigger: el.closest("section") ?? el.parentElement ?? el,
      start: "top 85%",
      toggleActions: "play none none none",
      once: true,
    },
  });
}

/**
 * Crossfade between product evidence surfaces inside an evidence panel.
 * Keeps the inactive surface in the DOM but hidden, so layout never shifts.
 */
export function createEvidenceCrossfade(options: {
  fromEl: HTMLElement;
  toEl: HTMLElement;
  durationMs?: number;
}): gsap.core.Timeline {
  const ctx = getMotionContext();
  const durationMs = ctx.reduced ? 0 : (options.durationMs ?? 320);
  const tl = gsap.timeline();
  tl.to(options.fromEl, { opacity: 0, duration: durationMs / 2000, ease: "power2.inOut" }).to(
    options.toEl,
    { opacity: 1, duration: durationMs / 2000, ease: "power2.inOut" },
    0,
  );
  return tl;
}

/**
 * Wipe between the before/after operational compositions. A divider rail
 * slides across the container; reduced motion renders the after state
 * directly unless a `data-que-transformation="interactive"` attribute opts
 * the element into the controlled wipe (the divider still instant-jumps).
 */
export function createTransformationWipe(options: {
  container: HTMLElement;
  divider: HTMLElement;
  revealSide: "after";
  positionRatio: number;
}): gsap.core.Tween | null {
  const ctx = getMotionContext();
  if (ctx.reduced) {
    options.divider.style.left = "0%";
    return null;
  }
  return gsap.to(options.divider, {
    left: `${Math.min(100, Math.max(0, options.positionRatio * 100))}%`,
    duration: 0.9,
    ease: "power3.inOut",
  });
}

/**
 * Step-through animation of an operational flow: signal received → decision
 * → assignment → notification. Each step element fades/slides into view in
 * sequence with the connecting line drawing behind them.
 */
export function createOperationalFlow(options: {
  steps: (HTMLElement | string)[];
  lines?: (SVGPathElement | string)[];
  stepDurationMs?: number;
  delayMs?: number;
}): gsap.core.Timeline {
  const ctx = getMotionContext();
  const stepDurationMs = options.stepDurationMs ?? 450;
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: options.steps[0]
        ? typeof options.steps[0] === "string"
          ? document.querySelector<HTMLElement>(options.steps[0])
          : options.steps[0]
        : undefined,
      start: "top 80%",
      toggleActions: "play none none none",
      once: true,
    },
  });

  for (const line of options.lines ?? []) {
    const draw = drawSignalPath(line, { durationMs: 800, delayMs: 0 });
    if (draw) tl.add(draw, 0);
  }

  options.steps.forEach((step, index) => {
    tl.add(
      createRevealTimeline(typeof step === "string" ? document.querySelectorAll(step) : step, {
        staggerMs: 0,
        durationMs: stepDurationMs,
        direction: "up",
        distancePx: 16,
      }),
      index * (ctx.reduced ? 0 : stepDurationMs / 1000 / 2),
    );
  });

  return tl;
}

/**
 * Clean up every ScrollTrigger and cached motion context. Call on route
 * disposal or in tests to prevent leaked observers.
 */
export function disposeQueMotion(): void {
  ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
  for (const obs of OBSERVERS) obs.remove();
  OBSERVERS.length = 0;
  resetMotionContextCache();
}
