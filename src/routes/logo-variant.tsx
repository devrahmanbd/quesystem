import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/logo-variant")({
  head: () => ({
    meta: [
      { title: "QUE Icon Directions — Qubickle" },
      { name: "description", content: "Iconic brand marks for QUE, a Qubickle product." },
      { property: "og:title", content: "QUE Icon Directions — Qubickle" },
      { property: "og:description", content: "Iconic brand marks for QUE, a Qubickle product." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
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
 * 03 — "Three Stripes"
 * Cleaned production version of the supplied sketch: three parallel diagonal
 * strokes, with the centre stroke longest and a coral dot at each open side.
 * -------------------------------------------------------------------------- */
function ThreeStripesMark({ variant = "light" }: { variant?: "light" | "dark" }) {
  const isDark = variant === "dark";
  const stripeStart = isDark ? "#FFFFFF" : "#0A0A0A";
  const stripeEnd = isDark ? "#D1D5DB" : "#1F2937";
  const dotFill = "#F43F5E";
  const dotGlow = "#FB7185";
  const gradId = `que-stripe-${variant}`;
  const dotGradId = `que-dot-${variant}`;
  const clipId = `que-clip-${variant}`;

  // 5 parallel diagonal stripes clipped to a Q ring, plus a tail stripe
  // breaking out to the bottom-right — reads as a stylised Q.
  const stripes = [
    { x: 40, w: 22 },
    { x: 90, w: 26 },
    { x: 150, w: 32 },
    { x: 220, w: 26 },
    { x: 280, w: 22 },
  ];

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 400 400"
      className="h-40 w-40"
      role="img"
      aria-label={`QUE five-stripe Q mark for ${variant} backgrounds`}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={stripeStart} />
          <stop offset="100%" stopColor={stripeEnd} />
        </linearGradient>
        <radialGradient id={dotGradId} cx="35%" cy="35%" r="75%">
          <stop offset="0%" stopColor={dotGlow} />
          <stop offset="100%" stopColor={dotFill} />
        </radialGradient>
        {/* Q ring — thick circular band via even-odd fill */}
        <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
          <path
            fillRule="evenodd"
            d="M40 200 a160 160 0 1 1 320 0 a160 160 0 1 1 -320 0 z
               M96 200 a104 104 0 1 0 208 0 a104 104 0 1 0 -208 0 z"
          />
        </clipPath>
      </defs>

      {/* Diagonal stripes clipped into the Q ring */}
      <g clipPath={`url(#${clipId})`} transform="rotate(-45 200 200)">
        {stripes.map((s) => (
          <rect
            key={s.x}
            x={s.x}
            y={-40}
            width={s.w}
            height={480}
            rx={s.w / 2}
            fill={`url(#${gradId})`}
          />
        ))}
      </g>

      {/* Q tail — diagonal stripe breaking out bottom-right */}
      <rect
        x="270" y="272" width="26" height="118" rx="13"
        transform="rotate(-45 283 331)"
        fill={`url(#${gradId})`}
      />

      {/* Signal beacon at tail tip */}
      <circle cx="336" cy="336" r="18" fill={dotFill} opacity="0.16" />
      <circle cx="336" cy="336" r="10" fill={`url(#${dotGradId})`} />
    </svg>
  );
}


function Card({
  title, tag, tagline, children, dark = false,
}: { title: string; tag: string; tagline: string; children: React.ReactNode; dark?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border bg-card p-8 shadow-sm">
      <div
        className={`flex h-48 w-48 items-center justify-center rounded-xl ${
          dark ? "bg-[#0A0A0A]" : "bg-white border"
        }`}
      >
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
          title="Three Stripes — Light BG"
          tag="Direction 03a"
          tagline="Three parallel strokes, a longer centre, and two opposing signal dots."
        >
          <ThreeStripesMark variant="light" />
        </Card>
        <Card
          title="Three Stripes — Dark BG"
          tag="Direction 03b"
          tagline="The same geometry reversed in white for dark backgrounds."
          dark
        >
          <ThreeStripesMark variant="dark" />
        </Card>
      </div>
    </div>
  );
}
