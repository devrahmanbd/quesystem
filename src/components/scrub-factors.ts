import { MOTION_BUDGETS } from "../lib/motion-policy";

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
