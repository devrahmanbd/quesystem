import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/logo-variant")({
  head: () => ({
    meta: [
      { title: "QUE Logo System — Premium Mark Directions" },
      {
        name: "description",
        content:
          "A premium QUE identity system: modern Q monograms built from appointment, time-slot, and flow metaphors with strong small-size rendering.",
      },
      { property: "og:title", content: "QUE Logo System — Premium Mark Directions" },
      {
        property: "og:description",
        content:
          "Modern QUE monograms that balance serious SaaS presence, booking metaphors, and favicon legibility.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LogoVariantsPage,
});

type Theme = {
  paper: string;
  panel: string;
  ink: string;
  muted: string;
  line: string;
  glow: string;
};

type MarkProps = {
  id: string;
  theme: Theme;
  className?: string;
  label: string;
};

type Direction = {
  tag: string;
  title: string;
  thesis: string;
  detail: string;
  render: (props: Omit<MarkProps, "label">) => React.ReactNode;
};

const LIGHT: Theme = {
  paper: "var(--color-signature-cream)",
  panel: "var(--color-card)",
  ink: "var(--color-signature-navy)",
  muted: "var(--color-muted-foreground)",
  line: "var(--color-border)",
  glow: "color-mix(in oklab, var(--color-primary) 18%, transparent)",
};

const DARK: Theme = {
  paper: "oklch(0.145 0.015 255)",
  panel: "oklch(0.18 0.018 255)",
  ink: "var(--color-signature-cream)",
  muted: "oklch(0.78 0.012 255)",
  line: "oklch(0.28 0.018 255)",
  glow: "color-mix(in oklab, var(--color-signature-coral-bright) 22%, transparent)",
};

function BrandDefs({ id, theme }: { id: string; theme: Theme }) {
  return (
    <defs>
      <linearGradient id={`${id}-ink`} x1="18" x2="86" y1="16" y2="88" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="var(--color-foreground)" />
        <stop offset="0.42" stopColor={theme.ink} />
        <stop offset="1" stopColor="color-mix(in oklab, var(--color-primary) 72%, var(--color-signature-navy))" />
      </linearGradient>
      <linearGradient id={`${id}-signal`} x1="50" x2="84" y1="56" y2="88" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="var(--color-signature-coral-bright)" />
        <stop offset="1" stopColor="var(--color-signature-coral)" />
      </linearGradient>
      <linearGradient id={`${id}-quiet`} x1="16" x2="88" y1="88" y2="16" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor={theme.ink} stopOpacity="0.12" />
        <stop offset="1" stopColor={theme.ink} stopOpacity="0.34" />
      </linearGradient>
      <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%">
        <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="var(--color-signature-navy)" floodOpacity="0.18" />
      </filter>
    </defs>
  );
}

function MarkShell({ id, theme, className = "h-36 w-36", label, children }: MarkProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 104 104"
      className={className}
      role="img"
      aria-label={label}
      xmlns="http://www.w3.org/2000/svg"
    >
      <BrandDefs id={id} theme={theme} />
      {children}
    </svg>
  );
}

function Keystone({ id, theme, className }: Omit<MarkProps, "label">) {
  return (
    <MarkShell id={id} theme={theme} className={className} label="QUE Keystone appointment monogram">
      <mask id={`${id}-cut`}>
        <rect width="104" height="104" fill="black" />
        <circle cx="52" cy="49" r="39" fill="white" />
        <circle cx="52" cy="49" r="21" fill="black" />
        <path d="M62 61 L88 84" stroke="black" strokeWidth="19" strokeLinecap="round" />
        <rect x="35" y="44" width="34" height="10" rx="5" fill="black" />
      </mask>
      <circle cx="52" cy="49" r="39" fill={`url(#${id}-ink)`} mask={`url(#${id}-cut)`} filter={`url(#${id}-soft)`} />
      <path d="M62 61 L84 80" stroke={`url(#${id}-signal)`} strokeWidth="10" strokeLinecap="round" />
      <circle cx="52" cy="49" r="8" fill={theme.paper} />
    </MarkShell>
  );
}

function Meridian({ id, theme, className }: Omit<MarkProps, "label">) {
  return (
    <MarkShell id={id} theme={theme} className={className} label="QUE Meridian flow monogram">
      <path
        d="M77.5 68.5A32.5 32.5 0 1 1 82 51.7"
        fill="none"
        stroke={`url(#${id}-ink)`}
        strokeWidth="16"
        strokeLinecap="round"
        filter={`url(#${id}-soft)`}
      />
      <path d="M33 47.5H57" stroke={theme.paper} strokeWidth="8" strokeLinecap="round" />
      <path d="M62.5 61.5L85 81" stroke={`url(#${id}-signal)`} strokeWidth="11" strokeLinecap="round" />
      <path d="M69 31.5C74.5 36 77 42.5 77.5 49" stroke={`url(#${id}-quiet)`} strokeWidth="5" strokeLinecap="round" />
    </MarkShell>
  );
}

function IndexMark({ id, theme, className }: Omit<MarkProps, "label">) {
  return (
    <MarkShell id={id} theme={theme} className={className} label="QUE Index booking monogram">
      <mask id={`${id}-slots`}>
        <rect width="104" height="104" fill="black" />
        <circle cx="52" cy="52" r="38" fill="white" />
        <circle cx="52" cy="52" r="20" fill="black" />
        <path d="M27 37H48" stroke="black" strokeWidth="8" strokeLinecap="round" />
        <path d="M30 52H58" stroke="black" strokeWidth="8" strokeLinecap="round" />
        <path d="M37 67H62" stroke="black" strokeWidth="8" strokeLinecap="round" />
        <path d="M63 63L88 84" stroke="black" strokeWidth="19" strokeLinecap="round" />
      </mask>
      <rect x="14" y="14" width="76" height="76" rx="38" fill={`url(#${id}-ink)`} mask={`url(#${id}-slots)`} filter={`url(#${id}-soft)`} />
      <path d="M63 63L84.5 81" stroke={`url(#${id}-signal)`} strokeWidth="10" strokeLinecap="round" />
      <path d="M70 23L80 33" stroke={`url(#${id}-quiet)`} strokeWidth="7" strokeLinecap="round" />
    </MarkShell>
  );
}

function SignalGate({ id, theme, className }: Omit<MarkProps, "label">) {
  return (
    <MarkShell id={id} theme={theme} className={className} label="QUE Signal Gate monogram">
      <path
        d="M70 25C61 17 45.5 16.5 35 24C20.5 34.5 17.5 56 29.2 69.7C39.8 82.1 59.7 82.8 71.6 71.2"
        fill="none"
        stroke={`url(#${id}-ink)`}
        strokeWidth="16"
        strokeLinecap="round"
        filter={`url(#${id}-soft)`}
      />
      <path d="M39 38H63" stroke={theme.paper} strokeWidth="7.5" strokeLinecap="round" />
      <path d="M34 52H67" stroke={theme.paper} strokeWidth="7.5" strokeLinecap="round" />
      <path d="M43 66H64" stroke={theme.paper} strokeWidth="7.5" strokeLinecap="round" />
      <path d="M63 64L84.5 80.5" stroke={`url(#${id}-signal)`} strokeWidth="10" strokeLinecap="round" />
      <circle cx="78" cy="28" r="4.5" fill={`url(#${id}-signal)`} />
    </MarkShell>
  );
}

const DIRECTIONS: Direction[] = [
  {
    tag: "01",
    title: "Keystone",
    thesis: "The strongest primary candidate: Q mass, appointment slot, one decisive tail.",
    detail: "A solid ring gives enterprise weight while the inner slot makes it booking-native, not just a letter.",
    render: (props) => <Keystone {...props} />,
  },
  {
    tag: "02",
    title: "Meridian",
    thesis: "A cleaner premium mark with motion and calm — more SaaS, less app icon.",
    detail: "The open ring reads as a queue/flow loop, with a precise internal slot and coral confirmation axis.",
    render: (props) => <Meridian {...props} />,
  },
  {
    tag: "03",
    title: "Index",
    thesis: "A monogram built from stacked appointments inside a Q counter.",
    detail: "The knocked-out lines create a calendar/index metaphor without using a literal calendar shape.",
    render: (props) => <IndexMark {...props} />,
  },
  {
    tag: "04",
    title: "Signal Gate",
    thesis: "Closest to the three-stripe language: minimal, technical, and memorable.",
    detail: "Three negative slots sit inside a guided Q arc, with a small coral signal for the selected moment.",
    render: (props) => <SignalGate {...props} />,
  },
];

function DirectionCard({ direction, theme, mode }: { direction: Direction; theme: Theme; mode: "light" | "dark" }) {
  const baseId = `${mode}-${direction.tag}`;
  return (
    <article className="overflow-hidden rounded-lg border bg-card">
      <div
        className="relative flex h-72 items-center justify-center border-b"
        style={{ background: theme.paper, borderColor: theme.line }}
      >
        <div
          className="absolute inset-x-12 bottom-8 h-px"
          style={{ background: `linear-gradient(90deg, transparent, ${theme.glow}, transparent)` }}
        />
        {direction.render({ id: baseId, theme, className: "h-40 w-40" })}
      </div>
      <div
        className="flex items-center justify-between border-b px-6 py-5"
        style={{ background: theme.paper, borderColor: theme.line }}
      >
        <div className="flex items-center gap-5">
          {direction.render({ id: `${baseId}-32`, theme, className: "h-8 w-8" })}
          {direction.render({ id: `${baseId}-24`, theme, className: "h-6 w-6" })}
          {direction.render({ id: `${baseId}-16`, theme, className: "h-4 w-4" })}
        </div>
        <span className="text-xs font-medium uppercase text-muted-foreground">{mode} bg</span>
      </div>
      <div className="px-6 py-5">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-muted-foreground">{direction.tag}</span>
          <h2 className="text-lg font-semibold text-foreground">{direction.title}</h2>
        </div>
        <p className="mt-3 text-sm font-medium leading-relaxed text-foreground">{direction.thesis}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{direction.detail}</p>
      </div>
    </article>
  );
}

function LogoVariantsPage() {
  return (
    <main className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
      <header className="mb-12 grid gap-8 lg:grid-cols-[1fr_420px] lg:items-end">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase text-muted-foreground">QUE · logo system</p>
          <h1 className="mt-4 text-4xl font-semibold text-foreground sm:text-5xl">Serious marks with a booking soul.</h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Rebuilt from scratch as monograms, not icons: heavier geometry, clean negative-space counters, a subtle ink gradient, and one coral signal that represents the selected appointment.
          </p>
        </div>
        <div className="grid grid-cols-4 gap-3 rounded-lg border bg-card p-4">
          {DIRECTIONS.map((direction) => (
            <div key={direction.tag} className="flex aspect-square items-center justify-center rounded-md bg-muted">
              {direction.render({ id: `summary-${direction.tag}`, theme: LIGHT, className: "h-12 w-12" })}
            </div>
          ))}
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-2">
        {DIRECTIONS.map((direction) => (
          <DirectionCard key={`light-${direction.tag}`} direction={direction} theme={LIGHT} mode="light" />
        ))}
        {DIRECTIONS.map((direction) => (
          <DirectionCard key={`dark-${direction.tag}`} direction={direction} theme={DARK} mode="dark" />
        ))}
      </section>
    </main>
  );
}