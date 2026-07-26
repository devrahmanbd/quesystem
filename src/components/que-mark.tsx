/**
 * QueMark — the canonical QUE brand mark ("Three Stripes").
 *
 * Theme-aware by design: the strokes inherit `currentColor`, so the same
 * component renders the Light-BG variant on light surfaces and the Dark-BG
 * variant in dark mode without any JS toggle. Pass `variant` to force one.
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
  // Forced variants use explicit ink; the default follows the theme via
  // text-foreground on the element (currentColor).
  const stroke = variant === "dark" ? "#FFFFFF" : variant === "light" ? "#0A0A0A" : "currentColor";
  const colorClass = variant ? "" : "text-foreground";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      className={`${colorClass} ${className}`.trim()}
      role="img"
      aria-label={title}
    >
      <g transform="rotate(45 100 100)" fill={stroke}>
        {/* Flanking strokes */}
        <rect x="58" y="59" width="84" height="14" rx="7" />
        <rect x="58" y="127" width="84" height="14" rx="7" />
        {/* Centre stroke — longest */}
        <rect x="36" y="93" width="128" height="14" rx="7" />
      </g>
      {/* Coral signal dots at opposing open ends */}
      <g transform="rotate(45 100 100)">
        <circle cx="157" cy="66" r="14" fill="#F43F5E" opacity="0.16" />
        <circle cx="157" cy="66" r="7.5" fill="#F43F5E" />
        <circle cx="43" cy="134" r="14" fill="#F43F5E" opacity="0.16" />
        <circle cx="43" cy="134" r="7.5" fill="#F43F5E" />
      </g>
    </svg>
  );
}
