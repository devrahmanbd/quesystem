import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/logo-variant")({
  head: () => ({
    meta: [
      { title: "QUE Icon Directions — Qubickle" },
      { name: "description", content: "Implied-Q brand marks for QUE: minimal stroke monograms built from scheduling metaphors." },
      { property: "og:title", content: "QUE Icon Directions — Qubickle" },
      { property: "og:description", content: "Implied-Q brand marks for QUE: minimal stroke monograms built from scheduling metaphors." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LogoVariantsPage,
});

const CORAL = "#F43F5E";
const W = 15; // one stroke weight for the whole system

function Mark({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      className="h-40 w-40"
      role="img"
      aria-label={label}
    >
      <g fill="none" stroke="currentColor" strokeWidth={W} strokeLinecap="round">
        {children}
      </g>
    </svg>
  );
}

/* 01 — Q Clock: the ring is the Q body, the two hands are clock hands, and the
   hour hand overshoots the ring at 4-o'clock as the Q tail (coral). */
function QClock() {
  return (
    <Mark label="QUE clock monogram">
      <circle cx="100" cy="100" r="66" />
      <path d="M100 100V62" />
      <path d="M100 100l28 28" />
      <path d="M137 137l24 24" stroke={CORAL} />
    </Mark>
  );
}

/* 02 — Slot Ring: a circle drawn as time ticks (available slots). One coral
   tick steps outward at the tail position — the booked slot, and the Q tail. */
function SlotRing() {
  const ticks = Array.from({ length: 12 }, (_, i) => i * 30 - 90).filter((a) => a !== 45);
  const r1 = 52;
  const r2 = 70;
  const pt = (a: number, r: number) => [
    100 + r * Math.cos((a * Math.PI) / 180),
    100 + r * Math.sin((a * Math.PI) / 180),
  ];
  return (
    <Mark label="QUE slot ring monogram">
      {ticks.map((a) => {
        const [x1, y1] = pt(a, r1);
        const [x2, y2] = pt(a, r2);
        return <path key={a} d={`M${x1} ${y1}L${x2} ${y2}`} />;
      })}
      <path d={`M${pt(45, r1)[0]} ${pt(45, r1)[1]}L${pt(45, 94)[0]} ${pt(45, 94)[1]}`} stroke={CORAL} />
    </Mark>
  );
}

/* 03 — Confirmed: an open ring whose gap is closed by a coral check —
   the tick of a confirmed appointment doubling as the Q tail. */
function ConfirmedMark() {
  return (
    <Mark label="QUE confirmed monogram">
      <path d="M148 148A66 66 0 1 1 100 34a66 66 0 0 1 55 34" />
      <path d="M84 104l20 20 44-46" stroke={CORAL} />
    </Mark>
  );
}

/* 04 — Agenda: three stacked day-lines (the queue of appointments) held inside
   an arc that closes into a Q; the last line runs long as the tail. */
function AgendaMark() {
  return (
    <Mark label="QUE agenda monogram">
      <path d="M128 42a66 66 0 1 0 0 116" />
      <path d="M74 74h44" />
      <path d="M74 100h44" />
      <path d="M74 126h30" />
      <path d="M126 126h34" stroke={CORAL} />
    </Mark>
  );
}

/* 05 — Timeslot: a ring split into booked (solid) and open (short strokes)
   spans, with one coral span pulled out past the circle as the tail. */
function TimeslotMark() {
  return (
    <Mark label="QUE timeslot monogram">
      <path d="M100 34a66 66 0 0 1 46 113" />
      <path d="M34 100a66 66 0 0 1 66-66" />
      <path d="M50 140a66 66 0 0 0 24 22" />
      <path d="M118 156a66 66 0 0 1-20 10" />
      <path d="M132 132l30 30" stroke={CORAL} />
    </Mark>
  );
}

/* 06 — Pin Drop: ring plus a coral dot marking the chosen moment inside it,
   the classic Q anatomy stated with a single point instead of a stroke. */
function PinDropMark() {
  return (
    <Mark label="QUE pin monogram">
      <circle cx="100" cy="100" r="62" />
      <path d="M100 100l40 40" stroke={CORAL} strokeWidth={W} />
      <circle cx="100" cy="100" r="9" fill={CORAL} stroke="none" />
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
    </div>
  );
}

const DIRECTIONS = [
  {
    tag: "Direction 01",
    title: "Q Clock",
    tagline: "Ring as Q body, clock hands inside; the hour hand overshoots as the coral tail.",
    render: () => <QClock />,
  },
  {
    tag: "Direction 02",
    title: "Slot Ring",
    tagline: "Twelve time ticks form the circle; one coral tick steps out — booked slot and Q tail.",
    render: () => <SlotRing />,
  },
  {
    tag: "Direction 03",
    title: "Confirmed",
    tagline: "Open ring closed by a coral check — appointment confirmed, Q completed.",
    render: () => <ConfirmedMark />,
  },
  {
    tag: "Direction 04",
    title: "Agenda",
    tagline: "Arc wraps three day-lines; the last line runs long past the ring as the tail.",
    render: () => <AgendaMark />,
  },
  {
    tag: "Direction 05",
    title: "Timeslot",
    tagline: "Ring broken into booked and open spans, one coral span pulled out to the tail.",
    render: () => <TimeslotMark />,
  },
  {
    tag: "Direction 06",
    title: "Pin Drop",
    tagline: "Ring, coral tail stroke, and a dot marking the chosen moment — Q at its simplest.",
    render: () => <PinDropMark />,
  },
];

function LogoVariantsPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <header className="mb-10 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
          QUE · a Qubickle product
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">Q Monograms from Scheduling Metaphors</h1>
        <p className="mt-2 text-muted-foreground">
          One stroke weight, one coral signal. Every mark reads as a Q and as an appointment — no letterforms, no backgrounds.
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
