import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/logo-variant")({
  head: () => ({
    meta: [
      { title: "QUE Icon Directions — Qubickle" },
      { name: "description", content: "Iconic brand marks for QUE, a Qubickle product." },
      { property: "og:title", content: "QUE Icon Directions — Qubickle" },
      { property: "og:description", content: "Iconic brand marks for QUE, a Qubickle product." },
    ],
  }),
  component: LogoVariantsPage,
});

/* --------------------------------------------------------------------------
 * 01 — "Queue Dot"
 * A single confident glyph: a Q formed by a perfect ring + a tail that
 * doubles as a checkmark (appointment confirmed). Nike-style: one shape,
 * one idea, instantly recognizable at 16px.
 * -------------------------------------------------------------------------- */
function QueueDotMark() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className="h-40 w-40">
      <circle
        cx="240" cy="256" r="150"
        fill="none" stroke="#0A0A0A" strokeWidth="56"
      />
      <path
        d="M300 320 L360 380 L470 250"
        fill="none" stroke="#0A0A0A" strokeWidth="56"
        strokeLinecap="round" strokeLinejoin="round"
      />
    </svg>
  );
}

/* --------------------------------------------------------------------------
 * 02 — "Time Slot"
 * A minimal Q where the tail becomes a clock hand pointing to the next
 * available slot. Google-style geometric construction, single color,
 * scales cleanly. Reads as: appointment, on time, booked.
 * -------------------------------------------------------------------------- */
function TimeSlotMark() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className="h-40 w-40">
      <circle
        cx="256" cy="256" r="168"
        fill="none" stroke="#2563FF" strokeWidth="44"
      />
      {/* 12 o'clock tick */}
      <rect x="248" y="80" width="16" height="36" rx="8" fill="#2563FF" />
      {/* clock hand → tail of the Q, pointing to 4 o'clock (the next slot) */}
      <path
        d="M256 256 L392 392"
        stroke="#2563FF" strokeWidth="44" strokeLinecap="round"
      />
      <circle cx="256" cy="256" r="22" fill="#2563FF" />
    </svg>
  );
}

/* --------------------------------------------------------------------------
 * 03 — "Three Stripes" (Adidas-style)
 * Three ascending bars forming a Q silhouette — momentum, throughput,
 * a team moving through their schedule. Bold, flag-like, iconic.
 * -------------------------------------------------------------------------- */
function ThreeStripesMark() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className="h-40 w-40">
      <g transform="translate(96 96) skewX(-18)">
        <rect x="0"   y="180" width="70" height="140" rx="10" fill="#0A0A0A" />
        <rect x="100" y="90"  width="70" height="230" rx="10" fill="#0A0A0A" />
        <rect x="200" y="0"   width="70" height="320" rx="10" fill="#0A0A0A" />
      </g>
      {/* the Q "tail" — a single confident dot anchoring the mark */}
      <circle cx="380" cy="410" r="26" fill="#F43F5E" />
    </svg>
  );
}

function Card({
  title, tag, tagline, children,
}: { title: string; tag: string; tagline: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border bg-card p-8 shadow-sm">
      <div className="flex h-48 w-48 items-center justify-center rounded-xl bg-muted/40">
        {children}
      </div>
      <div className="text-center">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">{tag}</div>
        <div className="text-lg font-semibold">{title}</div>
        <p className="mt-1 max-w-[16rem] text-sm text-muted-foreground">{tagline}</p>
      </div>
      {/* Scale preview — how it reads at favicon size */}
      <div className="flex items-center gap-3 border-t pt-3">
        <div className="flex h-6 w-6 items-center justify-center">
          <div className="scale-[0.12] origin-center">{children}</div>
        </div>
        <div className="flex h-10 w-10 items-center justify-center">
          <div className="scale-[0.2] origin-center">{children}</div>
        </div>
      </div>
    </div>
  );
}

function LogoVariantsPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <header className="mb-10 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-muted-foreground">
          QUE · a Qubickle product
        </p>
        <h1 className="mt-3 text-4xl font-bold tracking-tight">Iconic Brand Marks</h1>
        <p className="mt-2 text-muted-foreground">
          Symbol-first directions in the spirit of Nike, Google, and Adidas — pick one.
        </p>
      </header>
      <div className="grid gap-6 md:grid-cols-3">
        <Card
          title="Queue Dot"
          tag="Direction 01"
          tagline="Q as a ring; tail becomes a checkmark. Appointment, confirmed."
        >
          <QueueDotMark />
        </Card>
        <Card
          title="Time Slot"
          tag="Direction 02"
          tagline="A clock face fused with a Q. Books the next available slot."
        >
          <TimeSlotMark />
        </Card>
        <Card
          title="Three Stripes"
          tag="Direction 03"
          tagline="Ascending bars — momentum for high-performance teams."
        >
          <ThreeStripesMark />
        </Card>
      </div>
    </div>
  );
}
