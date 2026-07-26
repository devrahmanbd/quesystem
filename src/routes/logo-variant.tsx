import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/logo-variant")({
  head: () => ({
    meta: [
      { title: "QUE Logo System — Modern Monogram Concepts" },
      {
        name: "description",
        content:
          "Three polished QUE logo directions: minimal monograms that connect queue flow, appointment slots, and a Q-shaped brand signal.",
      },
      { property: "og:title", content: "QUE Logo System — Modern Monogram Concepts" },
      {
        property: "og:description",
        content:
          "A focused premium identity board for QUE with rendered-safe SVG marks and small-size logo proofs.",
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
  dark?: boolean;
};

type Concept = {
  tag: string;
  name: string;
  verdict: string;
  note: string;
  render: (props: MarkProps) => React.ReactNode;
};

function Defs({ id, dark }: MarkProps) {
  return (
    <defs>
      <linearGradient id={`${id}-ink`} x1="20" x2="88" y1="16" y2="88" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor={dark ? "var(--color-signature-cream)" : "var(--color-signature-navy)"} />
        <stop offset="0.56" stopColor={dark ? "var(--color-signature-cream)" : "var(--color-signature-navy)"} />
        <stop offset="1" stopColor={dark ? "var(--color-outline-soft)" : "var(--color-primary)"} />
      </linearGradient>
      <linearGradient id={`${id}-signal`} x1="52" x2="88" y1="55" y2="86" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor="var(--color-signature-coral-bright)" />
        <stop offset="1" stopColor="var(--color-signature-coral)" />
      </linearGradient>
      <filter id={`${id}-lift`} x="-16" y="-16" width="136" height="136">
        <feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="var(--color-signature-navy)" floodOpacity={dark ? "0.28" : "0.14"} />
      </filter>
    </defs>
  );
}

function Shell({ id, className = "h-44 w-44", dark, children, label }: MarkProps & { children: React.ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 108 108" className={className} role="img" aria-label={label} xmlns="http://www.w3.org/2000/svg">
      <Defs id={id} dark={dark} />
      {children}
    </svg>
  );
}

function FlowMonogram({ id, className, dark }: MarkProps) {
  return (
    <Shell id={id} className={className} dark={dark} label="QUE Flow monogram">
      <g filter={`url(#${id}-lift)`}>
        <path d="M73 23C61.8 16.4 45.8 17.4 34.6 26.9C20.3 39.1 19.2 61.7 32.3 74.7C44.6 86.8 64.2 86.1 76 73.6" fill="none" stroke={`url(#${id}-ink)`} strokeWidth="10.5" strokeLinecap="round" />
        <path d="M36 39H67" stroke={`url(#${id}-ink)`} strokeWidth="9" strokeLinecap="round" />
        <path d="M29 53H72" stroke={`url(#${id}-ink)`} strokeWidth="9" strokeLinecap="round" />
        <path d="M38 67H64" stroke={`url(#${id}-ink)`} strokeWidth="9" strokeLinecap="round" />
        <path d="M64.5 65L86 81.8" stroke={`url(#${id}-signal)`} strokeWidth="9.5" strokeLinecap="round" />
        <circle cx="78.5" cy="28.5" r="4.7" fill={`url(#${id}-signal)`} />
      </g>
    </Shell>
  );
}

function ContinuumMonogram({ id, className, dark }: MarkProps) {
  return (
    <Shell id={id} className={className} dark={dark} label="QUE Continuum monogram">
      <g filter={`url(#${id}-lift)`}>
        <path d="M76.5 72.5C64.4 86.4 42.4 85.1 31 71.2C19.6 57.3 23 35.9 38 26.5C51.1 18.4 68.7 21.6 77.7 33.7" fill="none" stroke={`url(#${id}-ink)`} strokeWidth="13" strokeLinecap="round" />
        <path d="M37 40C46.5 34.5 61.5 35.2 70 43" fill="none" stroke={`url(#${id}-ink)`} strokeWidth="8.5" strokeLinecap="round" />
        <path d="M34 53H70" stroke={`url(#${id}-ink)`} strokeWidth="8.5" strokeLinecap="round" />
        <path d="M40 66C48.2 70.8 59.5 70.4 67 64" fill="none" stroke={`url(#${id}-ink)`} strokeWidth="8.5" strokeLinecap="round" />
        <path d="M65 64.5L86.5 81" stroke={`url(#${id}-signal)`} strokeWidth="9.5" strokeLinecap="round" />
      </g>
    </Shell>
  );
}

function SignalMonogram({ id, className, dark }: MarkProps) {
  return (
    <Shell id={id} className={className} dark={dark} label="QUE Signal monogram">
      <g filter={`url(#${id}-lift)`}>
        <mask id={`${id}-cut`}>
          <rect width="108" height="108" fill="black" />
          <circle cx="54" cy="51" r="37" fill="white" />
          <circle cx="54" cy="51" r="19" fill="black" />
          <rect x="32" y="45" width="44" height="12" rx="6" fill="black" />
          <path d="M64 63L89 84" stroke="black" strokeWidth="18" strokeLinecap="round" />
        </mask>
        <circle cx="54" cy="51" r="37" fill={`url(#${id}-ink)`} mask={`url(#${id}-cut)`} />
        <path d="M64 63L85 80.5" stroke={`url(#${id}-signal)`} strokeWidth="9.5" strokeLinecap="round" />
        <path d="M29 34H50" stroke={`url(#${id}-ink)`} strokeWidth="7.5" strokeLinecap="round" />
        <path d="M25 51H47" stroke={`url(#${id}-ink)`} strokeWidth="7.5" strokeLinecap="round" />
        <path d="M30 68H50" stroke={`url(#${id}-ink)`} strokeWidth="7.5" strokeLinecap="round" />
      </g>
    </Shell>
  );
}

const CONCEPTS: Concept[] = [
  {
    tag: "01",
    name: "Flow",
    verdict: "Recommended primary mark",
    note: "Most balanced: Q silhouette, three appointment lanes, and a coral selected moment without looking like a font glyph.",
    render: (props) => <FlowMonogram {...props} />,
  },
  {
    tag: "02",
    name: "Continuum",
    verdict: "Best premium abstraction",
    note: "A calmer enterprise mark: queue movement and booking rhythm implied through concentric flow lines.",
    render: (props) => <ContinuumMonogram {...props} />,
  },
  {
    tag: "03",
    name: "Signal",
    verdict: "Strongest favicon presence",
    note: "Heavier, more compact, and very legible at 16px; it trades some elegance for icon-level recognition.",
    render: (props) => <SignalMonogram {...props} />,
  },
];

function ScaleProof({ concept, dark }: { concept: Concept; dark?: boolean }) {
  return (
    <div className="flex items-center gap-5">
      {concept.render({ id: `${dark ? "dark" : "light"}-${concept.tag}-36`, dark, className: "h-9 w-9" })}
      {concept.render({ id: `${dark ? "dark" : "light"}-${concept.tag}-24`, dark, className: "h-6 w-6" })}
      {concept.render({ id: `${dark ? "dark" : "light"}-${concept.tag}-16`, dark, className: "h-4 w-4" })}
    </div>
  );
}

function ConceptCard({ concept, dark }: { concept: Concept; dark?: boolean }) {
  return (
    <article className="overflow-hidden rounded-lg border bg-card">
      <div className={`flex h-80 items-center justify-center border-b ${dark ? "bg-signature-navy" : "bg-signature-cream"}`}>
        {concept.render({ id: `${dark ? "dark" : "light"}-${concept.tag}-hero`, dark, className: "h-48 w-48" })}
      </div>
      <div className={`flex items-center justify-between border-b px-6 py-5 ${dark ? "bg-signature-navy" : "bg-signature-cream"}`}>
        <ScaleProof concept={concept} dark={dark} />
        <span className={`text-xs font-semibold uppercase ${dark ? "text-signature-cream" : "text-muted-foreground"}`}>{dark ? "Dark" : "Light"} proof</span>
      </div>
      <div className="px-6 py-5">
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-muted-foreground">{concept.tag}</span>
          <h2 className="text-xl font-semibold text-foreground">{concept.name}</h2>
        </div>
        <p className="mt-3 text-sm font-semibold text-foreground">{concept.verdict}</p>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{concept.note}</p>
      </div>
    </article>
  );
}

function LogoVariantsPage() {
  const recommended = CONCEPTS[0];

  return (
    <main className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
      <header className="mb-12 grid gap-8 lg:grid-cols-[1fr_460px] lg:items-end">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold uppercase text-muted-foreground">QUE · identity board</p>
          <h1 className="mt-4 text-4xl font-semibold text-foreground sm:text-5xl">A logo system with real brand weight.</h1>
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground">
            Focused down to three serious candidates. Each mark uses the three-stripe DNA, avoids a literal font Q, and turns appointments into a visual metaphor: lanes, flow, and one selected signal.
          </p>
        </div>
        <div className="overflow-hidden rounded-lg border bg-card">
          <div className="grid grid-cols-2">
            <div className="flex aspect-square items-center justify-center bg-signature-cream">
              {recommended.render({ id: "hero-light", className: "h-32 w-32" })}
            </div>
            <div className="flex aspect-square items-center justify-center bg-signature-navy">
              {recommended.render({ id: "hero-dark", dark: true, className: "h-32 w-32" })}
            </div>
          </div>
          <div className="border-t px-5 py-4">
            <p className="text-sm font-semibold text-foreground">Recommended: Flow</p>
            <p className="mt-1 text-sm text-muted-foreground">Modern, branded, and still clear at app-icon scale.</p>
          </div>
        </div>
      </header>

      <section className="grid gap-6 lg:grid-cols-3">
        {CONCEPTS.map((concept) => (
          <ConceptCard key={concept.tag} concept={concept} />
        ))}
      </section>

      <section className="mt-6 grid gap-6 lg:grid-cols-3">
        {CONCEPTS.map((concept) => (
          <ConceptCard key={`${concept.tag}-dark`} concept={concept} dark />
        ))}
      </section>
    </main>
  );
}