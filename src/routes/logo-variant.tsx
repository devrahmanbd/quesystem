import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/logo-variant")({
  head: () => ({
    meta: [
      { title: "Logo Variants — Qubickle" },
      { name: "description", content: "Three alternative logo directions: modern, minimal, and playful." },
      { property: "og:title", content: "Logo Variants — Qubickle" },
      { property: "og:description", content: "Three alternative logo directions: modern, minimal, and playful." },
    ],
  }),
  component: LogoVariantsPage,
});

function ModernLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className="h-40 w-40">
      <defs>
        <linearGradient id="m-bg" x1="0" y1="0" x2="512" y2="512" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="60%" stopColor="#2563FF" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
        <linearGradient id="m-tail" x1="288" y1="288" x2="440" y2="440" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93C5FD" />
          <stop offset="100%" stopColor="#2563FF" />
        </linearGradient>
      </defs>
      <rect x="32" y="32" width="448" height="448" rx="112" fill="url(#m-bg)" />
      <circle cx="256" cy="256" r="136" fill="none" stroke="#ffffff" strokeWidth="44" strokeLinecap="round" />
      <circle cx="256" cy="256" r="18" fill="#ffffff" />
      <rect x="304" y="312" width="112" height="36" rx="18" transform="rotate(45 360 330)" fill="url(#m-tail)" />
    </svg>
  );
}

function MinimalLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className="h-40 w-40">
      <path
        d="M430 256 C430 352 352 430 256 430 C160 430 82 352 82 256 C82 160 160 82 256 82 C336 82 404 136 425 210"
        fill="none" stroke="#0F172A" strokeWidth="56" strokeLinecap="round"
      />
      <path d="M300 300 L460 460" fill="none" stroke="#0F172A" strokeWidth="56" strokeLinecap="round" />
    </svg>
  );
}

function PlayfulLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className="h-40 w-40">
      <g transform="translate(256 256)">
        <ellipse cx="0" cy="-110" rx="70" ry="140" fill="#2563FF" />
        <g transform="rotate(120)"><ellipse cx="0" cy="-110" rx="70" ry="140" fill="#F43F5E" /></g>
        <g transform="rotate(240)"><ellipse cx="0" cy="-110" rx="70" ry="140" fill="#FBBF24" /></g>
        <circle r="46" fill="#0F172A" />
      </g>
    </svg>
  );
}


function Card({ title, tag, children }: { title: string; tag: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border bg-card p-8 shadow-sm">
      <div className="flex h-48 w-48 items-center justify-center rounded-xl bg-muted/40">{children}</div>
      <div className="text-center">
        <div className="text-xs uppercase tracking-wider text-muted-foreground">{tag}</div>
        <div className="text-lg font-semibold">{title}</div>
      </div>
    </div>
  );
}

function LogoVariantsPage() {
  return (
    <div className="mx-auto max-w-6xl px-6 py-16">
      <header className="mb-10 text-center">
        <h1 className="text-4xl font-bold tracking-tight">Logo Variants</h1>
        <p className="mt-2 text-muted-foreground">Three directions — pick the one that fits best.</p>
      </header>
      <div className="grid gap-6 md:grid-cols-3">
        <Card title="Modern" tag="Direction 01"><ModernLogo /></Card>
        <Card title="Minimal" tag="Direction 02"><MinimalLogo /></Card>
        <Card title="Playful" tag="Direction 03"><PlayfulLogo /></Card>
      </div>
    </div>
  );
}
