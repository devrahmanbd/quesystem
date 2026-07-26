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

type MarkProps = {
  id: string;
  className?: string;
  label: string;
  dark?: boolean;
};

type Direction = {
  tag: string;
  title: string;
  thesis: string;
  detail: string;
  render: (props: Omit<MarkProps, "label">) => React.ReactNode;
};

function BrandDefs({ id, dark }: { id: string; dark?: boolean }) {
  return (
    <defs>
      <linearGradient id={`${id}-ink`} x1="18" x2="86" y1="16" y2="88" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor={dark ? "var(--color-signature-cream)" : "var(--color-signature-navy)"} />
        <stop offset="0.52" stopColor={dark ? "var(--color-signature-cream)" : "var(--color-signature-navy)"} />
        <stop offset="1" stopColor={dark ? "var(--color-outline-soft)" : "var(--color-primary)"} />
      </linearGradient>
      <linearGradient id={`${id}-signal`} x1="50" x2="84" y1="56" y2="88" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="var(--color-signature-coral-bright)" />
        <stop offset="1" stopColor="var(--color-signature-coral)" />
      </linearGradient>
      <mask id={`${id}-soft-fade`}>
        <rect width="104" height="104" fill="white" />
        <circle cx="52" cy="52" r="18" fill="black" opacity="0.58" />
      </mask>
    </defs>
  );
}

function MarkShell({ id, dark, className = "h-36 w-36", label, children }: MarkProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 104 104"
      className={className}
      role="img"
      aria-label={label}
      xmlns="http://www.w3.org/2000/svg"
    >
      <BrandDefs id={id} dark={dark} />
      {children}
    </svg>
  );
}

function StripeOrbit({ id, dark, className }: Omit<MarkProps, "label">) {
  return (
    <MarkShell id={id} dark={dark} className={className} label="QUE Stripe Orbit monogram">
      <mask id={`${id}-orbit-cut`}>
        <rect width="104" height="104" fill="black" />
        <path d="M27 29H67C78 29 86 37 86 48C86 59 78 67 67 67H27" stroke="white" strokeWidth="13" strokeLinecap="round" />
        <path d="M19 43H59C69 43 77 50.5 77 60.5C77 70.5 69 78 59 78H31" stroke="white" strokeWidth="13" strokeLinecap="round" />
        <path d="M25 57H55C63.5 57 70 63.5 70 72" stroke="white" strokeWidth="13" strokeLinecap="round" />
        <path d="M59 63L87 84" stroke="white" strokeWidth="13" strokeLinecap="round" />
        <circle cx="52" cy="52" r="19" fill="black" opacity="0.85" />
      </mask>
      <rect width="104" height="104" fill={`url(#${id}-ink)`} mask={`url(#${id}-orbit-cut)`} />
      <path d="M60 63L84.5 81.5" stroke={`url(#${id}-signal)`} strokeWidth="9.5" strokeLinecap="round" />
    </MarkShell>
  );
}

function QueueFold({ id, dark, className }: Omit<MarkProps, "label">) {
  return (
    <MarkShell id={id} dark={dark} className={className} label="QUE Queue Fold monogram">
      <path
        d="M76 27C66 18.8 49.5 17.6 37.6 25.8C21.8 36.7 19.6 60.7 33.3 73.8C44.7 84.7 63.4 83.9 74.6 72.4"
        fill="none"
        stroke={`url(#${id}-ink)`}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <g transform="rotate(-10 52 52)">
        <path d="M30 39H65" stroke={`url(#${id}-ink)`} strokeWidth="10" strokeLinecap="round" />
        <path d="M24 52H69" stroke={`url(#${id}-ink)`} strokeWidth="10" strokeLinecap="round" />
        <path d="M34 65H62" stroke={`url(#${id}-ink)`} strokeWidth="10" strokeLinecap="round" />
      </g>
      <path d="M63 64L85 81" stroke={`url(#${id}-signal)`} strokeWidth="10" strokeLinecap="round" />
    </MarkShell>
  );
}

function ApertureSlots({ id, dark, className }: Omit<MarkProps, "label">) {
  return (
    <MarkShell id={id} dark={dark} className={className} label="QUE Aperture Slots monogram">
      <mask id={`${id}-aperture-cut`}>
        <rect width="104" height="104" fill="black" />
        <path d="M76 68C68 80 50.5 84.8 36 75.2C19.7 64.5 17.6 40 32.7 27.7C45.8 17 65.2 20 75.2 32.5" stroke="white" strokeWidth="15" strokeLinecap="round" />
        <path d="M35 39H66" stroke="black" strokeWidth="8" strokeLinecap="round" />
        <path d="M29 52H73" stroke="black" strokeWidth="8" strokeLinecap="round" />
        <path d="M39 65H65" stroke="black" strokeWidth="8" strokeLinecap="round" />
        <path d="M62 63L87 84" stroke="white" strokeWidth="13" strokeLinecap="round" />
      </mask>
      <rect width="104" height="104" fill={`url(#${id}-ink)`} mask={`url(#${id}-aperture-cut)`} />
      <path d="M62 63L84.5 81" stroke={`url(#${id}-signal)`} strokeWidth="9.5" strokeLinecap="round" />
    </MarkShell>
  );
}

function Portal({ id, dark, className }: Omit<MarkProps, "label">) {
  return (
    <MarkShell id={id} dark={dark} className={className} label="QUE Portal monogram">
      <g transform="rotate(45 52 52)">
        <rect x="26" y="21" width="52" height="12" rx="6" fill={`url(#${id}-ink)`} />
        <rect x="14" y="46" width="76" height="12" rx="6" fill={`url(#${id}-ink)`} />
        <rect x="26" y="71" width="38" height="12" rx="6" fill={`url(#${id}-ink)`} />
        <circle cx="78" cy="77" r="6" fill={`url(#${id}-signal)`} />
      </g>
      <path d="M63.5 63.5L84 80.5" stroke={`url(#${id}-signal)`} strokeWidth="9" strokeLinecap="round" />
    </MarkShell>
  );
}

const DIRECTIONS: Direction[] = [
  {
    tag: "01",
    title: "Stripe Orbit",
    thesis: "The approved three-stripe language, bent into a queue loop with one appointment exit.",
    detail: "It avoids a font-like Q: the monogram is assembled from motion lanes, negative space, and a coral selected slot.",
    render: (props) => <StripeOrbit {...props} />,
  },
  {
    tag: "02",
    title: "Queue Fold",
    thesis: "A serious SaaS mark: ring, queue, and appointment lanes fused into one calm system.",
    detail: "The inner stripes create operational rhythm; the outer contour only implies Q rather than drawing a type glyph.",
    render: (props) => <QueueFold {...props} />,
  },
  {
    tag: "03",
    title: "Aperture Slots",
    thesis: "A heavier institutional option with booking slots cut directly into the mark.",
    detail: "This has stronger favicon mass while still carrying the appointment metaphor through three horizontal cuts.",
    render: (props) => <ApertureSlots {...props} />,
  },
  {
    tag: "04",
    title: "Portal",
    thesis: "The most minimal direction: the old three stripes become a monogram through rotation and signal placement.",
    detail: "It is abstract enough for a startup logo, but the coral dot and tail still hint at queue confirmation.",
    render: (props) => <Portal {...props} />,
  },
];

function DirectionCard({ direction, mode }: { direction: Direction; mode: "light" | "dark" }) {
  const baseId = `${mode}-${direction.tag}`;
  const isDark = mode === "dark";
  return (
    <article className="overflow-hidden rounded-lg border bg-card">
      <div
        className={`relative flex h-72 items-center justify-center border-b ${isDark ? "bg-signature-navy" : "bg-signature-cream"}`}
      >
        <div className="absolute inset-x-12 bottom-8 h-px bg-gradient-to-r from-transparent via-border to-transparent" />
        {direction.render({ id: baseId, dark: isDark, className: "h-40 w-40" })}
      </div>
      <div
        className={`flex items-center justify-between border-b px-6 py-5 ${isDark ? "bg-signature-navy" : "bg-signature-cream"}`}
      >
        <div className="flex items-center gap-5">
          {direction.render({ id: `${baseId}-32`, dark: isDark, className: "h-8 w-8" })}
          {direction.render({ id: `${baseId}-24`, dark: isDark, className: "h-6 w-6" })}
          {direction.render({ id: `${baseId}-16`, dark: isDark, className: "h-4 w-4" })}
        </div>
        <span className={`text-xs font-medium uppercase ${isDark ? "text-signature-cream" : "text-muted-foreground"}`}>{mode} bg</span>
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
          <h1 className="mt-4 text-4xl font-semibold text-foreground sm:text-5xl">A sharper QUE monogram system.</h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Rebuilt from the three-stripe brand language: not a font Q, not a task-app icon — a set of abstract queue, slot, and appointment-flow monograms with stronger small-size presence.
          </p>
        </div>
        <div className="grid grid-cols-4 gap-3 rounded-lg border bg-card p-4">
          {DIRECTIONS.map((direction) => (
            <div key={direction.tag} className="flex aspect-square items-center justify-center rounded-md bg-muted">
              {direction.render({ id: `summary-${direction.tag}`, className: "h-12 w-12" })}
            </div>
          ))}
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-2">
        {DIRECTIONS.map((direction) => (
          <DirectionCard key={`light-${direction.tag}`} direction={direction} mode="light" />
        ))}
        {DIRECTIONS.map((direction) => (
          <DirectionCard key={`dark-${direction.tag}`} direction={direction} mode="dark" />
        ))}
      </section>
    </main>
  );
}