import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/logo-variant")({
  head: () => ({
    meta: [
      { title: "QUE Identity — Three Stripes Mark System" },
      {
        name: "description",
        content:
          "Three flat, geometric QUE marks built on one 45° stripe grid: Stripes, Cadence and Aperture, with light and dark proofs at icon scale.",
      },
      { property: "og:title", content: "QUE Identity — Three Stripes Mark System" },
      {
        property: "og:description",
        content: "A disciplined stripe-grid identity board for QUE with small-size legibility proofs.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LogoVariantsPage,
});

const INK = "currentColor";
const CORAL = "#F43F5E";

type MarkProps = { className?: string };

/** 01 — Stripes: the approved baseline. Three bars on the 45° axis, two signals. */
function StripesMark({ className = "h-40 w-40" }: MarkProps) {
  return (
    <svg viewBox="0 0 200 200" className={className} role="img" aria-label="QUE Stripes mark" xmlns="http://www.w3.org/2000/svg">
      <g transform="rotate(45 100 100)">
        <rect x="58" y="59" width="84" height="14" rx="7" fill={INK} />
        <rect x="36" y="93" width="128" height="14" rx="7" fill={INK} />
        <rect x="58" y="127" width="84" height="14" rx="7" fill={INK} />
        <circle cx="157" cy="66" r="7.5" fill={CORAL} />
        <circle cx="43" cy="134" r="7.5" fill={CORAL} />
      </g>
    </svg>
  );
}

/** 02 — Cadence: five bars tapering into a diamond; the last one runs long as the tail. */
function CadenceMark({ className = "h-40 w-40" }: MarkProps) {
  const rows = [
    { y: 52, w: 64 },
    { y: 76, w: 100 },
    { y: 100, w: 124 },
    { y: 124, w: 100 },
  ];
  return (
    <svg viewBox="0 0 200 200" className={className} role="img" aria-label="QUE Cadence mark" xmlns="http://www.w3.org/2000/svg">
      <g transform="rotate(45 100 100)">
        {rows.map((r) => (
          <rect key={r.y} x={100 - r.w / 2} y={r.y} width={r.w} height="14" rx="7" fill={INK} />
        ))}
        <rect x="68" y="148" width="64" height="14" rx="7" fill={CORAL} />
      </g>
    </svg>
  );
}

/** 03 — Aperture: bar ends trace a circle, so the eye reads a round mass; coral bar exits as the tail. */
function ApertureMark({ className = "h-40 w-40" }: MarkProps) {
  const R = 66;
  const offsets = [-48, -24, 0, 24, 48];
  return (
    <svg viewBox="0 0 200 200" className={className} role="img" aria-label="QUE Aperture mark" xmlns="http://www.w3.org/2000/svg">
      <g transform="rotate(45 100 100)">
        {offsets.map((d) => {
          const half = Math.sqrt(R * R - d * d);
          return (
            <rect
              key={d}
              x={100 - half}
              y={93 + d}
              width={half * 2}
              height="14"
              rx="7"
              fill={INK}
            />
          );
        })}
        <rect x="112" y="141" width="58" height="14" rx="7" fill={CORAL} />
      </g>
    </svg>
  );
}

type Concept = {
  tag: string;
  name: string;
  verdict: string;
  note: string;
  Mark: (p: MarkProps) => React.ReactElement;
};

const CONCEPTS: Concept[] = [
  {
    tag: "01",
    name: "Stripes",
    verdict: "Primary mark",
    note: "The approved DNA, tightened: three bars on one 45° axis with signals at the opposing open ends.",
    Mark: StripesMark,
  },
  {
    tag: "02",
    name: "Cadence",
    verdict: "Rhythm variant",
    note: "Bars taper into a diamond silhouette — a day filling up — with the coral bar as the booked slot.",
    Mark: CadenceMark,
  },
  {
    tag: "03",
    name: "Aperture",
    verdict: "Icon variant",
    note: "Bar ends trace a circle so the mass reads round; the coral bar breaks out as the Q tail.",
    Mark: ApertureMark,
  },
];

function Proof({ Mark, dark }: { Mark: Concept["Mark"]; dark?: boolean }) {
  return (
    <div className={`flex items-center gap-6 border-t px-6 py-5 ${dark ? "text-signature-cream" : "text-signature-navy"}`}>
      <Mark className="h-8 w-8" />
      <Mark className="h-6 w-6" />
      <Mark className="h-4 w-4" />
      <span className="ml-auto text-[11px] font-semibold tracking-[0.18em] uppercase opacity-60">
        {dark ? "Dark" : "Light"}
      </span>
    </div>
  );
}

function ConceptCard({ concept }: { concept: Concept }) {
  const { Mark } = concept;
  return (
    <article className="overflow-hidden rounded-lg border bg-card">
      <div className="grid grid-cols-2">
        <div className="flex aspect-square items-center justify-center bg-signature-cream text-signature-navy">
          <Mark className="h-32 w-32" />
        </div>
        <div className="flex aspect-square items-center justify-center bg-signature-navy text-signature-cream">
          <Mark className="h-32 w-32" />
        </div>
      </div>
      <div className="bg-signature-cream text-signature-navy">
        <Proof Mark={Mark} />
      </div>
      <div className="bg-signature-navy">
        <Proof Mark={Mark} dark />
      </div>
      <div className="border-t px-6 py-5">
        <div className="flex items-baseline gap-3">
          <span className="text-[11px] font-semibold tracking-[0.18em] text-muted-foreground">{concept.tag}</span>
          <h2 className="text-lg font-semibold text-foreground">{concept.name}</h2>
        </div>
        <p className="mt-2 text-sm font-medium text-foreground">{concept.verdict}</p>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{concept.note}</p>
      </div>
    </article>
  );
}

function LogoVariantsPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-16 sm:py-24">
      <header className="mb-14 max-w-2xl">
        <p className="text-[11px] font-semibold tracking-[0.22em] uppercase text-muted-foreground">QUE · identity</p>
        <h1 className="mt-5 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">One grid. One stroke. Three marks.</h1>
        <p className="mt-5 text-base leading-relaxed text-muted-foreground">
          Every mark is built from the same 14-unit bar on a 45° axis, flat colour only — no gradients, no shadows, no
          letterform. Ink follows the surface; a single coral bar carries the signal.
        </p>
      </header>

      <section className="grid gap-6 lg:grid-cols-3">
        {CONCEPTS.map((concept) => (
          <ConceptCard key={concept.tag} concept={concept} />
        ))}
      </section>
    </main>
  );
}
