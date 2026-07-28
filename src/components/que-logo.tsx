type QueLogoProps = {
  className?: string;
  title?: string;
};

export function QueLogo({ className = "h-9 w-9 text-foreground", title = "Que" }: QueLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      role="img"
      aria-label={title}
      className={className}
    >
      <g transform="rotate(45 100 100)">
        <rect fill="currentColor" x="58" y="59" width="84" height="14" rx="7" />
        <rect fill="currentColor" x="58" y="127" width="84" height="14" rx="7" />
        <rect fill="currentColor" x="36" y="93" width="128" height="14" rx="7" />
        <circle cx="157" cy="66" r="14" className="fill-signature-coral opacity-20" />
        <circle cx="157" cy="66" r="7.5" className="fill-signature-coral-bright" />
        <circle cx="43" cy="134" r="14" className="fill-signature-coral opacity-20" />
        <circle cx="43" cy="134" r="7.5" className="fill-signature-coral-bright" />
      </g>
    </svg>
  );
}
