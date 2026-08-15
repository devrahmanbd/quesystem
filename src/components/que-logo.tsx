type QueLogoProps = {
  className?: string;
  title?: string;
};

/** Uses the canonical public QUE SVG mark so every product surface renders one brand asset. */
export function QueLogo({ className = "h-9 w-9", title = "Que" }: QueLogoProps) {
  return <img src="/que-logo.svg" alt={title} className={className} />;
}
