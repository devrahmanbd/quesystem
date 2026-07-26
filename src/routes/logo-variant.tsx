import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/logo-variant")({
  head: () => ({
    meta: [
      { title: "QUE Identity — Mark Directions" },
      {
        name: "description",
        content:
          "Four disciplined Q marks for QUE: one ring, one weight, one coral signal. Built on a strict grid for legibility at 16px.",
      },
      { property: "og:title", content: "QUE Identity — Mark Directions" },
      {
        property: "og:description",
        content:
          "Four disciplined Q marks for QUE: one ring, one weight, one coral signal. Built on a strict grid.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LogoVariantsPage,
});

/* ---------------------------------------------------------------------------
   One geometry system for every mark.

   Canvas   96 × 96, optical centre 48/48
   Ring     r = 33, stroke 9 (weight ratio 1 : 7.3 — same as the wordmark stem)
   Tail     a single bar on the 40° axis, always coral, always the only accent
   Counter  knocked out, never filled — the paper does the work

   No gradients. No shadows. Two inks and one signal.
--------------------------------------------------------------------------- */

const NAVY = "#181d26";
const CREAM = "#fdfaf5";
const CORAL = "#ff693c";

type Tone = { ink: string; signal: string; paper: string };
const LIGHT: Tone = { ink: NAVY, signal: "#af3003", paper: "#f7f5f1" };
const DARK: Tone = { ink: CREAM, signal: CORAL, paper: "#0e1116" };

function Mark({
  children,
  label,
  size = "h-32 w-32",
}: {
  children: React.ReactNode;
  label: string;
  size?: string;
}) {
  return (
    <svg viewBox="0 0 96 96" className={size} role="img" aria-label={label}>
      {children}
    </svg>
  );
}

/* 01 — APERTURE
   The ring breaks on the tail axis and the coral bar completes the letter.
   Nothing else. The gap is what makes it a Q. */
function Aperture({ t, size }: { t: Tone; id: string; size?: string }) {
  return (
    <Mark label="QUE aperture mark" size={size}>
      <path
        d="M66.9 75 A33 33 0 1 1 77.9 62"
        fill="none"
        stroke={t.ink}
        strokeWidth="9"
        strokeLinecap="round"
      />
      <path
        d="M64.9 62.1 L82.2 76.6"
        fill="none"
        stroke={t.signal}
        strokeWidth="9"
        strokeLinecap="round"
      />
    </Mark>
  );
}

/* 02 — COUNTER
   Solid mass, counter knocked straight out, tail cut through the edge.
   The heaviest of the four — holds up on a favicon. */
function Counter({ t, id, size }: { t: Tone; id: string; size?: string }) {
  return (
    <Mark label="QUE counter mark" size={size}>
      <mask id={`m-counter-${id}`}>
        <rect width="96" height="96" fill="black" />
        <circle cx="48" cy="48" r="37.5" fill="white" />
        <circle cx="48" cy="48" r="15" fill="black" />
        <path d="M62 58 L86 78" stroke="black" strokeWidth="15" strokeLinecap="round" />
      </mask>
      <rect width="96" height="96" fill={t.ink} mask={`url(#m-counter-${id})`} />
      <path d="M64.9 62.1 L80.5 75.2" stroke={t.signal} strokeWidth="9" strokeLinecap="round" />
    </Mark>
  );
}

/* 03 — INTERVAL
   The ring divided into four equal spans — a day split into bookings.
   One span is coral: the slot that is taken. The Q tail is the gap it leaves. */
function Interval({ t, size }: { t: Tone; id: string; size?: string }) {
  const arc = (from: number, to: number) => {
    const p = (a: number) => {
      const r = (a * Math.PI) / 180;
      return [48 + 33 * Math.cos(r), 48 + 33 * Math.sin(r)];
    };
    const [x1, y1] = p(from);
    const [x2, y2] = p(to);
    const large = to - from > 180 ? 1 : 0;
    return `M${x1.toFixed(2)} ${y1.toFixed(2)} A33 33 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };
  return (
    <Mark label="QUE interval mark" size={size}>
      <path d={arc(98, 172)} fill="none" stroke={t.ink} strokeWidth="9" strokeLinecap="round" />
      <path d={arc(188, 262)} fill="none" stroke={t.ink} strokeWidth="9" strokeLinecap="round" />
      <path d={arc(278, 352)} fill="none" stroke={t.ink} strokeWidth="9" strokeLinecap="round" />
      <path d={arc(8, 22)} fill="none" stroke={t.signal} strokeWidth="9" strokeLinecap="round" />
      <path
        d="M66.9 66.9 L79.5 79.5"
        fill="none"
        stroke={t.signal}
        strokeWidth="9"
        strokeLinecap="round"
      />
    </Mark>
  );
}

/* 04 — SLOT
   Mass again, but the counter is a horizontal bar, not a circle — a booking
   laid into the hour. The tail is the same 40° cut, coral. */
function Slot({ t, id, size }: { t: Tone; id: string; size?: string }) {
  return (
    <Mark label="QUE slot mark" size={size}>
      <mask id={`m-slot-${id}`}>
        <rect width="96" height="96" fill="black" />
        <circle cx="48" cy="48" r="37.5" fill="white" />
        <rect x="26" y="42.5" width="44" height="11" rx="5.5" fill="black" />
        <path d="M62 58 L86 78" stroke="black" strokeWidth="15" strokeLinecap="round" />
      </mask>
      <rect width="96" height="96" fill={t.ink} mask={`url(#m-slot-${id})`} />
      <path d="M64.9 62.1 L80.5 75.2" stroke={t.signal} strokeWidth="9" strokeLinecap="round" />
    </Mark>
  );
}

type Direction = {
  tag: string;
  title: string;
  tagline: string;
  render: (t: Tone, id: string, size?: string) => React.ReactNode;
};

const DIRECTIONS: Direction[] = [
  {
    tag: "01",
    title: "Aperture",
    tagline: "One ring, broken on the tail axis. The coral bar finishes the letter.",
    render: (t, id, size) => <Aperture t={t} id={id} size={size} />,
  },
  {
    tag: "02",
    title: "Counter",
    tagline: "Solid mass, counter knocked out, tail cut through the edge. Heaviest at 16px.",
    render: (t, id, size) => <Counter t={t} id={id} size={size} />,
  },
  {
    tag: "03",
    title: "Interval",
    tagline: "The ring split into equal spans — a day of bookings, one slot taken.",
    render: (t, id, size) => <Interval t={t} id={id} size={size} />,
  },
  {
    tag: "04",
    title: "Slot",
    tagline: "Counter as a horizontal bar: an appointment laid into the hour.",
    render: (t, id, size) => <Slot t={t} id={id} size={size} />,
  },
];

function Card({
  direction,
  tone,
  idPrefix,
  dark,
}: {
  direction: Direction;
  tone: Tone;
  idPrefix: string;
  dark?: boolean;
}) {
  return (
    <div className="overflow-hidden rounded-xl border">
      <div
        className="flex h-56 items-center justify-center"
        style={{ background: tone.paper }}
      >
        {direction.render(tone, idPrefix)}
      </div>
      <div
        className="flex items-center justify-center gap-6 border-t px-6 py-5"
        style={{ background: tone.paper }}
      >
        {direction.render(tone, `${idPrefix}-a`, "h-8 w-8")}
        {direction.render(tone, `${idPrefix}-b`, "h-5 w-5")}
        {direction.render(tone, `${idPrefix}-c`, "h-4 w-4")}
      </div>
      <div className="border-t bg-card px-6 py-5">
        <div className="flex items-baseline gap-3">
          <span className="text-xs font-medium tracking-[0.2em] text-muted-foreground">
            {direction.tag}
          </span>
          <span className="text-base font-semibold tracking-tight">
            {direction.title}
            {dark ? " · dark" : ""}
          </span>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          {direction.tagline}
        </p>
      </div>
    </div>
  );
}

function LogoVariantsPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-20">
      <header className="mb-14 max-w-2xl">
        <p className="text-xs font-medium uppercase tracking-[0.28em] text-muted-foreground">
          QUE · identity
        </p>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight sm:text-4xl">
          Four marks. One system.
        </h1>
        <p className="mt-4 text-base leading-relaxed text-muted-foreground">
          A 96-unit grid, a single 9-unit stroke, a ring at r33, and one coral bar on
          the 40° tail axis. No gradients, no glow, no second accent — the mark holds
          from a billboard down to a 16px favicon.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        {DIRECTIONS.map((d) => (
          <Card key={d.tag} direction={d} tone={LIGHT} idPrefix={`l${d.tag}`} />
        ))}
        {DIRECTIONS.map((d) => (
          <Card key={`${d.tag}-d`} direction={d} tone={DARK} idPrefix={`d${d.tag}`} dark />
        ))}
      </div>
    </div>
  );
}
