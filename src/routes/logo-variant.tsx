import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/logo-variant")({
  head: () => ({
    meta: [
      { title: "QUE Icon Directions — Qubickle" },
      { name: "description", content: "Bold gradient Q monograms for QUE: heavy geometry, negative-space counters, single coral signal." },
      { property: "og:title", content: "QUE Icon Directions — Qubickle" },
      { property: "og:description", content: "Bold gradient Q monograms for QUE: heavy geometry, negative-space counters, single coral signal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LogoVariantsPage,
});

/* ---------------------------------------------------------------------------
   Shared palette + gradient defs. Declared once, referenced by every mark.
   Ink gradient is deep indigo → violet; the signal is a coral→amber flare.
--------------------------------------------------------------------------- */
function BrandDefs() {
  return (
    <svg width="0" height="0" aria-hidden className="absolute">
      <defs>
        <linearGradient id="que-ink" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4F46E5" />
          <stop offset="52%" stopColor="#6D28D9" />
          <stop offset="100%" stopColor="#1E1B4B" />
        </linearGradient>
        <linearGradient id="que-ink-dark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#A5B4FC" />
          <stop offset="50%" stopColor="#818CF8" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
        <linearGradient id="que-signal" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
    </svg>
  );
}

type Tone = { ink: string; signal: string };
const LIGHT: Tone = { ink: "url(#que-ink)", signal: "url(#que-signal)" };
const DARK: Tone = { ink: "url(#que-ink-dark)", signal: "url(#que-signal)" };

function Mark({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" className="h-40 w-40" role="img" aria-label={label}>
      {children}
    </svg>
  );
}

/* 01 — ECLIPSE: a solid gradient disc with the Q counter cut clean out of it,
   and the tail sliced through the lower-right edge. Maximum mass, no outline. */
function Eclipse({ t, id }: { t: Tone; id: string }) {
  return (
    <Mark label="QUE eclipse monogram">
      <mask id={`m-ecl-${id}`}>
        <rect width="200" height="200" fill="black" />
        <circle cx="100" cy="100" r="76" fill="white" />
        <circle cx="100" cy="100" r="34" fill="black" />
        <rect x="112" y="112" width="72" height="26" rx="13" transform="rotate(45 112 112)" fill="black" />
      </mask>
      <rect width="200" height="200" fill={t.ink} mask={`url(#m-ecl-${id})`} />
      <rect x="118" y="118" width="60" height="20" rx="10" transform="rotate(45 118 118)" fill={t.signal} />
    </Mark>
  );
}

/* 02 — APERTURE: heavy gradient ring, opened at the tail, with the signal bar
   striking through the gap. Confident, architectural, reads at 16px. */
function Aperture({ t }: { t: Tone; id: string }) {
  return (
    <Mark label="QUE aperture monogram">
      <path
        d="M100 26a74 74 0 1 1-52.3 126.3"
        fill="none"
        stroke={t.ink}
        strokeWidth="30"
        strokeLinecap="round"
      />
      <rect x="116" y="116" width="66" height="24" rx="12" transform="rotate(45 116 116)" fill={t.signal} />
    </Mark>
  );
}

/* 03 — MERIDIAN: disc with a wide negative-space slot through the middle —
   the counter of the Q read as a booking bar — plus the offset tail. */
function Meridian({ t, id }: { t: Tone; id: string }) {
  return (
    <Mark label="QUE meridian monogram">
      <mask id={`m-mer-${id}`}>
        <rect width="200" height="200" fill="black" />
        <circle cx="100" cy="100" r="76" fill="white" />
        <rect x="40" y="84" width="120" height="32" rx="16" fill="black" />
        <rect x="112" y="118" width="80" height="28" rx="14" transform="rotate(45 112 118)" fill="black" />
      </mask>
      <rect width="200" height="200" fill={t.ink} mask={`url(#m-mer-${id})`} />
      <rect x="52" y="90" width="42" height="20" rx="10" fill={t.signal} />
      <rect x="122" y="124" width="56" height="22" rx="11" transform="rotate(45 122 124)" fill={t.signal} />
    </Mark>
  );
}

/* 04 — ORBIT: two concentric heavy arcs rotating out of phase; the outer arc
   terminates in the signal cap. Motion and depth from weight alone. */
function Orbit({ t }: { t: Tone; id: string }) {
  return (
    <Mark label="QUE orbit monogram">
      <path d="M100 22a78 78 0 1 1-55.2 133.2" fill="none" stroke={t.ink} strokeWidth="22" strokeLinecap="round" />
      <path d="M100 62a38 38 0 1 0 26.9 64.9" fill="none" stroke={t.ink} strokeWidth="22" strokeLinecap="round" opacity="0.5" />
      <circle cx="153" cy="153" r="15" fill={t.signal} />
    </Mark>
  );
}

/* 05 — FACET: the disc split by a diagonal seam into two masses of different
   density; the seam runs out past the edge as the tail. */
function Facet({ t, id }: { t: Tone; id: string }) {
  return (
    <Mark label="QUE facet monogram">
      <mask id={`m-fac-${id}`}>
        <rect width="200" height="200" fill="black" />
        <circle cx="100" cy="100" r="76" fill="white" />
        <circle cx="100" cy="100" r="30" fill="black" />
      </mask>
      <g mask={`url(#m-fac-${id})`}>
        <rect width="200" height="200" fill={t.ink} />
        <path d="M0 200L200 0v200z" fill={t.ink} opacity="0.45" />
        <rect x="104" y="-30" width="18" height="280" rx="9" transform="rotate(45 104 100)" fill="#FFFFFF" opacity="0.95" />
      </g>
      <rect x="126" y="126" width="58" height="18" rx="9" transform="rotate(45 126 126)" fill={t.signal} />
    </Mark>
  );
}

/* 06 — PILLAR: the ring reduced to four heavy arcs with wide breathing gaps;
   the eye closes the Q, the signal arc finishes the tail. */
function Pillar({ t }: { t: Tone; id: string }) {
  return (
    <Mark label="QUE pillar monogram">
      <g fill="none" strokeWidth="26" strokeLinecap="round">
        <path d="M62 34a76 76 0 0 1 76 0" stroke={t.ink} />
        <path d="M166 62a76 76 0 0 1 0 76" stroke={t.ink} />
        <path d="M34 138a76 76 0 0 1 0-76" stroke={t.ink} />
        <path d="M62 166a76 76 0 0 0 42 12" stroke={t.ink} />
        <path d="M140 140l24 24" stroke={t.signal} />
      </g>
    </Mark>
  );
}

const DIRECTIONS = [
  {
    tag: "Direction 01",
    title: "Eclipse",
    tagline: "Solid gradient disc, counter cut clean, tail sliced through the edge. Pure mass.",
    render: (t: Tone, id: string) => <Eclipse t={t} id={id} />,
  },
  {
    tag: "Direction 02",
    title: "Aperture",
    tagline: "One heavy gradient ring opened at the tail, struck by the coral signal bar.",
    render: (t: Tone, id: string) => <Aperture t={t} id={id} />,
  },
  {
    tag: "Direction 03",
    title: "Meridian",
    tagline: "Negative-space slot through the disc — the Q counter read as a booking bar.",
    render: (t: Tone, id: string) => <Meridian t={t} id={id} />,
  },
  {
    tag: "Direction 04",
    title: "Orbit",
    tagline: "Concentric arcs out of phase, terminating in a coral cap. Depth from weight.",
    render: (t: Tone, id: string) => <Orbit t={t} id={id} />,
  },
  {
    tag: "Direction 05",
    title: "Facet",
    tagline: "Disc split by a diagonal seam into two densities; the seam exits as the tail.",
    render: (t: Tone, id: string) => <Facet t={t} id={id} />,
  },
  {
    tag: "Direction 06",
    title: "Pillar",
    tagline: "Four heavy arcs with wide gaps — the eye closes the Q, coral finishes it.",
    render: (t: Tone, id: string) => <Pillar t={t} id={id} />,
  },
];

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
    <div className="flex flex-col items-center gap-5 rounded-2xl border bg-card p-8 shadow-sm">
      <div
        className={`flex h-48 w-48 items-center justify-center rounded-2xl ${
          dark ? "bg-[#0B0B14]" : "border bg-[#FAFAFC]"
        }`}
      >
        {children}
      </div>
      <div className="text-center">
        <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">{tag}</div>
        <div className="text-lg font-semibold">{title}</div>
        <p className="mt-1 max-w-[16rem] text-sm text-muted-foreground">{tagline}</p>
      </div>
    </div>
  );
}

function LogoVariantsPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <BrandDefs />
      <header className="mb-12 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
          QUE · a Qubickle product
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">Heavy Q — Gradient Monograms</h1>
        <p className="mt-2 text-muted-foreground">
          Indigo→violet mass, one coral signal, negative-space counters. Built for presence at every size.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {DIRECTIONS.map((d, i) => (
          <Card key={d.tag} tag={d.tag} title={d.title} tagline={d.tagline}>
            {d.render(LIGHT, `l${i}`)}
          </Card>
        ))}
        {DIRECTIONS.map((d, i) => (
          <Card
            key={`${d.tag}-dark`}
            tag={`${d.tag} · dark`}
            title={`${d.title} — Dark BG`}
            tagline="Lifted indigo for dark surfaces, same geometry."
            dark
          >
            {d.render(DARK, `d${i}`)}
          </Card>
        ))}
      </div>
    </div>
  );
}
