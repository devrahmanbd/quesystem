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
      <rect x="48" y="48" width="416" height="416" rx="24" fill="none" stroke="#0F172A" strokeWidth="12" />
      <circle cx="256" cy="256" r="120" fill="none" stroke="#0F172A" strokeWidth="16" />
      <line x1="340" y1="340" x2="408" y2="408" stroke="#0F172A" strokeWidth="16" strokeLinecap="round" />
    </svg>
  );
}

function PlayfulLogo() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" className="h-40 w-40">
      <defs>
        <radialGradient id="p-bg" cx="0.3" cy="0.3" r="0.9">
          <stop offset="0%" stopColor="#FDE68A" />
          <stop offset="55%" stopColor="#F472B6" />
          <stop offset="100%" stopColor="#8B5CF6" />
        </radialGradient>
      </defs>
      <rect x="32" y="32" width="448" height="448" rx="160" fill="url(#p-bg)" />
      <circle cx="220" cy="220" r="120" fill="#ffffff" />
      <circle cx="200" cy="210" r="22" fill="#0F172A" />
      <circle cx="270" cy="210" r="22" fill="#0F172A" />
      <path d="M180 260 Q225 310 270 260" stroke="#0F172A" strokeWidth="14" strokeLinecap="round" fill="none" />
      <circle cx="360" cy="360" r="52" fill="#FBBF24" stroke="#0F172A" strokeWidth="10" />
      <path d="M340 360 l14 14 l26 -30" stroke="#0F172A" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" fill="none" />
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
