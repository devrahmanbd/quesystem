import { useId } from "react";

/**
 * QueMark — the canonical QUE brand mark ("Three Stripes").
 *
 * Theme-aware by design: the strokes use a gradient that resolves to ink on
 * light surfaces and to white on dark surfaces. Pass `variant` to force one.
 */
export function QueMark({
  className = "h-9 w-9",
  variant,
  title = "QUE",
}: {
  className?: string;
  variant?: "light" | "dark";
  title?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const stripeId = `que-stripe-${uid}`;
  const dotId = `que-dot-${uid}`;

  const stops =
    variant === "dark"
      ? ["#FFFFFF", "#D1D5DB"]
      : variant === "light"
        ? ["#0A0A0A", "#1F2937"]
        : ["currentColor", "currentColor"];
  const colorClass = variant ? "" : "text-foreground";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      className={`${colorClass} ${className}`.trim()}
      role="img"
      aria-label={title}
    >
      <defs>
        <linearGradient id={stripeId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={stops[0]} />
          <stop offset="100%" stopColor={stops[1]} />
        </linearGradient>
        <radialGradient id={dotId} cx="35%" cy="35%" r="75%">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#F43F5E" />
        </radialGradient>
      </defs>

      <g transform="rotate(45 100 100)">
        {/* Flanking strokes */}
        <rect x="58" y="59" width="84" height="14" rx="7" fill={`url(#${stripeId})`} />
        <rect x="58" y="127" width="84" height="14" rx="7" fill={`url(#${stripeId})`} />
        {/* Centre stroke — longest */}
        <rect x="36" y="93" width="128" height="14" rx="7" fill={`url(#${stripeId})`} />
        {/* Coral signal dots at opposing open ends */}
        <circle cx="157" cy="66" r="14" fill="#F43F5E" opacity="0.16" />
        <circle cx="157" cy="66" r="7.5" fill={`url(#${dotId})`} />
        <circle cx="43" cy="134" r="14" fill="#F43F5E" opacity="0.16" />
        <circle cx="43" cy="134" r="7.5" fill={`url(#${dotId})`} />
      </g>
    </svg>
  );
}
