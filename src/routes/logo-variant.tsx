import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/logo-variant")({
  head: () => ({
    meta: [
      { title: "QUE Icon Directions — Qubickle" },
      { name: "description", content: "Minimal stroke-language brand marks for QUE, a Qubickle product." },
      { property: "og:title", content: "QUE Icon Directions — Qubickle" },
      { property: "og:description", content: "Minimal stroke-language brand marks for QUE, a Qubickle product." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LogoVariantsPage,
});

const CORAL = "#F43F5E";

/* Shared canvas: 200×200, ink = currentColor so every mark is theme-aware. */
function Mark({
  children,
  label,
}: {
  children: React.ReactNode;
  label: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      className="h-40 w-40 text-foreground"
      role="img"
      aria-label={label}
    >
      {children}
    </svg>
  );
}

/* 01 — Baseline: the approved three stripes. */
function ThreeStripes() {
  return (
    <Mark label="QUE three stripes">
      <g transform="rotate(45 100 100)" fill="currentColor">
        <rect x="58" y="59" width="84" height="14" rx="7" />
        <rect x="36" y="93" width="128" height="14" rx="7" />
        <rect x="58" y="127" width="84" height="14" rx="7" />
      </g>
      <g transform="rotate(45 100 100)">
        <circle cx="157" cy="66" r="7.5" fill={CORAL} />
        <circle cx="43" cy="134" r="7.5" fill={CORAL} />
      </g>
    </Mark>
  );
}

/* 02 — "Stack": five stripes whose lengths swell then taper, tracing a round
   silhouette. The bottom stripe overshoots — the Q tail, in coral. */
function StackMark() {
  const rows = [
    { y: 46, w: 62 },
    { y: 74, w: 96 },
    { y: 102, w: 108 },
    { y: 130, w: 84 },
  ];
  return (
    <Mark label="QUE stack mark">
      <g transform="rotate(45 100 100)">
        {rows.map((r) => (
          <rect
            key={r.y}
            x={100 - r.w / 2}
            y={r.y}
            width={r.w}
            height="13"
            rx="6.5"
            fill="currentColor"
          />
        ))}
        <rect x="76" y="158" width="34" height="13" rx="6.5" fill="currentColor" />
        <rect x="118" y="158" width="30" height="13" rx="6.5" fill={CORAL} />
      </g>
    </Mark>
  );
}

/* 03 — "Aperture": four strokes set tangent to an invisible ring. The eye
   closes the circle; the coral dot sits in the gap as the tail. */
function ApertureMark() {
  return (
    <Mark label="QUE aperture mark">
      <g fill="currentColor">
        <rect x="66" y="30" width="68" height="13" rx="6.5" />
        <rect x="157" y="66" width="13" height="68" rx="6.5" />
        <rect x="30" y="66" width="13" height="68" rx="6.5" />
        <rect x="66" y="157" width="48" height="13" rx="6.5" />
      </g>
      <circle cx="150" cy="150" r="9" fill={CORAL} />
    </Mark>
  );
}

/* 04 — "Cut Ring": one open ring in the stroke weight of the stripes, sliced
   by a parallel stripe at the lower right — Q by metaphor, not letterform. */
function CutRingMark() {
  return (
    <Mark label="QUE cut ring mark">
      <path
        d="M100 32a68 68 0 1 1-48.1 116.1"
        fill="none"
        stroke="currentColor"
        strokeWidth="14"
        strokeLinecap="round"
      />
      <g transform="rotate(45 100 100)">
        <rect x="118" y="93" width="54" height="14" rx="7" fill={CORAL} />
      </g>
    </Mark>
  );
}

/* 05 — "Drift": three stripes staggered off-axis so their ends spiral,
   suggesting rotation into a ring. Coral dot leads the motion. */
function DriftMark() {
  return (
    <Mark label="QUE drift mark">
      <g fill="currentColor">
        <rect x="44" y="52" width="112" height="13" rx="6.5" transform="rotate(28 100 58)" />
        <rect x="36" y="94" width="128" height="13" rx="6.5" />
        <rect x="44" y="136" width="112" height="13" rx="6.5" transform="rotate(28 100 142)" />
      </g>
      <circle cx="163" cy="137" r="9" fill={CORAL} />
    </Mark>
  );
}

/* 06 — "Slot": stripes of equal weight arranged as a horseshoe — open at the
   bottom right where the coral stripe steps out as the tail. */
function SlotMark() {
  return (
    <Mark label="QUE slot mark">
      <g fill="currentColor">
        <rect x="36" y="40" width="14" height="120" rx="7" />
        <rect x="72" y="40" width="14" height="86" rx="7" />
        <rect x="108" y="40" width="14" height="120" rx="7" />
        <rect x="144" y="40" width="14" height="86" rx="7" />
      </g>
      <rect x="144" y="140" width="14" height="30" rx="7" fill={CORAL} />
    </Mark>
  );
}

function Card({
  title,
  tag,
  tagline,
  children,
  dark = false,
}: {
  title: string;
  tag: string;
  tagline: string;
  children: React.ReactNode;
  dark?: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border bg-card p-8 shadow-sm">
      <div
        className={`flex h-48 w-48 items-center justify-center rounded-xl ${
          dark ? "bg-[#0A0A0A] text-white" : "border bg-white text-[#0A0A0A]"
        }`}
      >
        {children}
      </div>
      <div className="text-center">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">{tag}</div>
        <div className="text-lg font-semibold">{title}</div>
        <p className="mt-1 max-w-[16rem] text-sm text-muted-foreground">{tagline}</p>
      </div>
      <div className="flex items-center gap-3 border-t pt-3">
        <div className="flex h-6 w-6 items-center justify-center overflow-hidden">
          <div className="origin-center scale-[0.15]">{children}</div>
        </div>
        <div className="flex h-10 w-10 items-center justify-center overflow-hidden">
          <div className="origin-center scale-[0.25]">{children}</div>
        </div>
      </div>
    </div>
  );
}

const DIRECTIONS = [
  {
    tag: "Direction 01",
    title: "Three Stripes",
    tagline: "The approved baseline — parallel strokes, long centre, two coral signals.",
    render: () => <ThreeStripes />,
  },
  {
    tag: "Direction 02",
    title: "Stack",
    tagline: "Stripe lengths swell then taper, tracing a round body; coral stripe breaks out as the tail.",
    render: () => <StackMark />,
  },
  {
    tag: "Direction 03",
    title: "Aperture",
    tagline: "Four tangent strokes; the eye closes the ring, coral dot lands in the open corner.",
    render: () => <ApertureMark />,
  },
  {
    tag: "Direction 04",
    title: "Cut Ring",
    tagline: "One open ring at stripe weight, sliced by a coral stripe — Q by metaphor.",
    render: () => <CutRingMark />,
  },
  {
    tag: "Direction 05",
    title: "Drift",
    tagline: "Stripes rotated off-axis so the ends spiral into an implied circle.",
    render: () => <DriftMark />,
  },
  {
    tag: "Direction 06",
    title: "Slot",
    tagline: "Vertical stripe field with one stripe stepping down — the tail of the queue.",
    render: () => <SlotMark />,
  },
];

function LogoVariantsPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <header className="mb-10 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
          QUE · a Qubickle product
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">Implied-Q Brand Marks</h1>
        <p className="mt-2 text-muted-foreground">
          One stroke vocabulary, no letterforms, no backgrounds — each direction shown light and dark.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {DIRECTIONS.map((d) => (
          <Card key={d.tag} tag={d.tag} title={d.title} tagline={d.tagline}>
            {d.render()}
          </Card>
        ))}
        {DIRECTIONS.map((d) => (
          <Card
            key={`${d.tag}-dark`}
            tag={`${d.tag} · dark`}
            title={`${d.title} — Dark BG`}
            tagline="Same geometry reversed for dark surfaces."
            dark
          >
            {d.render()}
          </Card>
        ))}
      </div>
    </div>
  );
}
