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

  // Traced from the reference: three parallel 45° strokes (long centre,
  // two shorter flanks) with a coral signal dot at each opposing open end.
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      className="h-40 w-40"
      role="img"
      aria-label={`QUE diagonal stroke mark for ${variant} backgrounds`}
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
      </defs>

      <g transform="rotate(45 100 100)">
        {/* Flanking strokes */}
        <rect x="58" y="59" width="84" height="14" rx="7" fill={`url(#${gradId})`} />
        <rect x="58" y="127" width="84" height="14" rx="7" fill={`url(#${gradId})`} />
        {/* Centre stroke — longest */}
        <rect x="36" y="93" width="128" height="14" rx="7" fill={`url(#${gradId})`} />

        {/* Coral signal dots at opposing open ends */}
        <circle cx="157" cy="66" r="14" fill={dotFill} opacity="0.16" />
        <circle cx="157" cy="66" r="7.5" fill={`url(#${dotGradId})`} />
        <circle cx="43" cy="134" r="14" fill={dotFill} opacity="0.16" />
        <circle cx="43" cy="134" r="7.5" fill={`url(#${dotGradId})`} />
      </g>
    </svg>
  );
}

/* --------------------------------------------------------------------------
 * 04 — "Round Q" — three variants of the blue badge, circular instead of a
 * rounded square so it reads as a brand medallion rather than an app icon.
 * -------------------------------------------------------------------------- */
function RoundQMark({ style = "solid" }: { style?: "solid" | "ring" | "duo" }) {
  const id = `rq-${style}`;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className="h-40 w-40"
      role="img"
      aria-label={`QUE round badge mark (${style})`}
    >
      <defs>
        <linearGradient id={`${id}-bg`} x1="96" y1="96" x2="416" y2="416" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="55%" stopColor="#2563FF" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
        <linearGradient id={`${id}-tail`} x1="288" y1="288" x2="432" y2="432" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563FF" />
        </linearGradient>
        <linearGradient id={`${id}-sheen`} x1="130" y1="130" x2="300" y2="300" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Circular backdrop — the key change from the rounded-square icon */}
      {style === "ring" ? (
        <>
          <circle cx="256" cy="256" r="208" fill="none" stroke={`url(#${id}-bg)`} strokeWidth="28" />
          <circle cx="256" cy="256" r="180" fill="#ffffff" fillOpacity="0.04" />
        </>
      ) : (
        <>
          <circle cx="256" cy="256" r="208" fill={`url(#${id}-bg)`} />
          <circle cx="256" cy="256" r="208" fill={`url(#${id}-sheen)`} />
          {style === "duo" && (
            <circle cx="256" cy="256" r="176" fill="none" stroke="#ffffff" strokeWidth="6" strokeOpacity="0.35" />
          )}
        </>
      )}

      {/* Q ring */}
      <circle
        cx="256" cy="256" r="118"
        fill="none"
        stroke={style === "ring" ? `url(#${id}-bg)` : "#ffffff"}
        strokeWidth="38" strokeLinecap="round"
      />

      {/* Inner accent dot (bookable slot) */}
      <circle cx="256" cy="256" r="32" fill={style === "ring" ? "#2563FF" : "#ffffff"} fillOpacity="0.15" />
      <circle cx="256" cy="256" r="13" fill={style === "ring" ? "#2563FF" : "#ffffff"} />

      {/* Q tail */}
      <g transform="rotate(45 350 322)">
        <rect x="306" y="306" width="88" height="32" rx="16" fill={`url(#${id}-tail)`} />
        {style !== "ring" && (
          <rect x="306" y="306" width="88" height="32" rx="16" fill="#ffffff" fillOpacity="0.3" />
        )}
      </g>
    </svg>
  );
}

/* --------------------------------------------------------------------------
 * 05 — "Bare Q" — no backdrop at all. Just the glyph: an open Q ring with the
 * slot dot and the diagonal tail, drawn in the blue gradient so it sits on any
 * surface (nav bars, letterheads, dark hero sections).
 * -------------------------------------------------------------------------- */
function BareQMark({ tone = "brand" }: { tone?: "brand" | "mono" }) {
  const id = `bq-${tone}`;
  const paint = tone === "mono" ? "currentColor" : `url(#${id}-g)`;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={`h-40 w-40 ${tone === "mono" ? "text-foreground" : ""}`.trim()}
      role="img"
      aria-label="QUE bare glyph mark"
    >
      <defs>
        <linearGradient id={`${id}-g`} x1="120" y1="120" x2="400" y2="400" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="55%" stopColor="#2563FF" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>

      {/* Q ring */}
      <circle cx="240" cy="240" r="150" fill="none" stroke={paint} strokeWidth="48" strokeLinecap="round" />
      {/* Slot dot */}
      <circle cx="240" cy="240" r="34" fill={paint} />
      {/* Tail */}
      <g transform="rotate(45 348 348)">
        <rect x="292" y="330" width="130" height="40" rx="20" fill={paint} />
      </g>
    </svg>
  );
}

/* --------------------------------------------------------------------------
 * 06 — "Implied Q" — monogram by metaphor, not by letterform. Built only from
 * the three-stripes vocabulary (rounded strokes + one coral signal dot); the
 * Q is read as negative space, the way a cloud reads as a palace.
 * -------------------------------------------------------------------------- */
function ImpliedQMark({ style = "orbit" }: { style?: "orbit" | "arc" | "lens" }) {
  const ink = "currentColor";
  const coral = "#F43F5E";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 200 200"
      className="h-40 w-40 text-foreground"
      role="img"
      aria-label={`QUE implied-Q stroke mark (${style})`}
    >
      {style === "orbit" && (
        /* Three equal strokes placed tangent to an invisible ring — the eye
           closes the circle; the coral dot sits in the open corner as the tail. */
        <g fill={ink}>
          <g transform="rotate(-45 100 100)">
            <rect x="52" y="34" width="96" height="13" rx="6.5" />
            <rect x="34" y="93.5" width="13" height="60" rx="6.5" />
            <rect x="153" y="93.5" width="13" height="60" rx="6.5" />
            <rect x="52" y="153" width="70" height="13" rx="6.5" />
          </g>
          <circle cx="150" cy="150" r="15" fill={coral} opacity="0.16" />
          <circle cx="150" cy="150" r="8" fill={coral} />
        </g>
      )}

      {style === "arc" && (
        /* Two concentric arcs, open at the lower right; the coral stroke cuts
           across the opening exactly where a Q's tail would land. */
        <g fill="none" strokeLinecap="round">
          <path
            d="M100 22a78 78 0 1 1-55.2 133.2"
            stroke={ink}
            strokeWidth="14"
          />
          <path
            d="M100 52a48 48 0 1 1-33.9 81.9"
            stroke={ink}
            strokeWidth="14"
            opacity="0.35"
          />
          <path d="M132 132l34 34" stroke={coral} strokeWidth="14" />
        </g>
      )}

      {style === "lens" && (
        /* The original three parallel stripes, re-cut so their lengths trace a
           circular silhouette — short / long / short — with the centre stripe
           breaking the outline as the tail. */
        <g transform="rotate(45 100 100)">
          <rect x="62" y="58" width="76" height="14" rx="7" fill={ink} />
          <rect x="40" y="93" width="120" height="14" rx="7" fill={ink} />
          <rect x="62" y="128" width="60" height="14" rx="7" fill={ink} />
          <rect x="132" y="128" width="36" height="14" rx="7" fill={coral} />
        </g>
      )}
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
        <Card
          title="Round Q — Solid"
          tag="Direction 04a"
          tagline="Circular blue medallion; reads as a brand seal, not an app icon."
        >
          <RoundQMark style="solid" />
        </Card>
        <Card
          title="Round Q — Outline Ring"
          tag="Direction 04b"
          tagline="Open blue ring on transparent ground for light surfaces."
        >
          <RoundQMark style="ring" />
        </Card>
        <Card
          title="Round Q — Haloed"
          tag="Direction 04c"
          tagline="Solid medallion with an inset halo line for extra depth."
          dark
        >
          <RoundQMark style="duo" />
        </Card>
        <Card
          title="Bare Q — Brand"
          tag="Direction 05a"
          tagline="No backdrop. Glyph only, in the blue gradient — sits on any surface."
        >
          <BareQMark tone="brand" />
        </Card>
        <Card
          title="Bare Q — Mono"
          tag="Direction 05b"
          tagline="Single-colour glyph using currentColor; flips with light/dark theme."
          dark
        >
          <BareQMark tone="mono" />
        </Card>

        <Card
          title="Implied Q — Orbit"
          tag="Direction 06a"
          tagline="Four tangent strokes; the eye closes the ring. Coral dot lands as the tail."
        >
          <ImpliedQMark style="orbit" />
        </Card>
        <Card
          title="Implied Q — Arc"
          tag="Direction 06b"
          tagline="Open concentric arcs with a coral stroke cutting the gap — Q by metaphor."
          dark
        >
          <ImpliedQMark style="arc" />
        </Card>
        <Card
          title="Implied Q — Lens"
          tag="Direction 06c"
          tagline="The three stripes, re-cut so their lengths trace a circle; coral stripe breaks out."
        >
          <ImpliedQMark style="lens" />
        </Card>
      </div>

    </div>
  );
}
