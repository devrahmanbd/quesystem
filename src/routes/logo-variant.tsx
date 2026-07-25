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
      <defs>
        <linearGradient id="ts2-bg" x1="48" y1="48" x2="464" y2="464" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="55%" stopColor="#2563FF" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id="ts2-sheen" x1="140" y1="140" x2="260" y2="260" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Rounded-square badge — matches the Qubickle mark */}
      <rect x="48" y="48" width="416" height="416" rx="96" fill="url(#ts2-bg)" />
      <rect x="48" y="48" width="416" height="416" rx="96" fill="url(#ts2-sheen)" />

      {/* Clock face = the Q ring */}
      <circle cx="256" cy="256" r="118" fill="none" stroke="#ffffff" strokeWidth="28" />

      {/* 12 o'clock tick */}
      <rect x="248" y="128" width="16" height="28" rx="8" fill="#ffffff" />

      {/* Clock hands — hour up, minute to the next slot */}
      <path d="M256 256 L256 176" stroke="#ffffff" strokeWidth="20" strokeLinecap="round" />
      <path d="M256 256 L320 216" stroke="#ffffff" strokeWidth="16" strokeLinecap="round" />
      <circle cx="256" cy="256" r="14" fill="#ffffff" />

      {/* Q tail — matches the Qubickle badge geometry */}
      <rect
        x="312" y="312" width="88" height="32" rx="16"
        fill="#ffffff" transform="rotate(45 356 328)"
      />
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
      <defs>
        <linearGradient id="ts3-bg" x1="48" y1="48" x2="464" y2="464" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="55%" stopColor="#2563FF" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id="ts3-sheen" x1="140" y1="140" x2="260" y2="260" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
        {/* Q ring mask — stripes only render inside the ring */}
        <mask id="ts3-ring-mask">
          <rect width="512" height="512" fill="black" />
          <circle cx="256" cy="256" r="140" fill="none" stroke="white" strokeWidth="52" />
        </mask>
      </defs>

      {/* Rounded-square badge — matches the Qubickle mark */}
      <rect x="48" y="48" width="416" height="416" rx="96" fill="url(#ts3-bg)" />
      <rect x="48" y="48" width="416" height="416" rx="96" fill="url(#ts3-sheen)" />

      {/* Three ascending stripes forming the Q ring */}
      <g mask="url(#ts3-ring-mask)">
        <g transform="translate(146 146) skewX(-18)">
          <rect x="0"   y="140" width="52" height="120" rx="8" fill="#ffffff" opacity="0.55" />
          <rect x="78"  y="70"  width="52" height="190" rx="8" fill="#ffffff" opacity="0.8" />
          <rect x="156" y="0"   width="52" height="260" rx="8" fill="#ffffff" />
        </g>
      </g>

      {/* Q tail — same geometry as the Qubickle badge */}
      <rect
        x="312" y="312" width="88" height="32" rx="16"
        fill="#ffffff" transform="rotate(45 356 328)"
      />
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
