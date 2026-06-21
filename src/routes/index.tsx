import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteNav } from "@/components/site-nav";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Que — Editorial booking for modern brands" },
      { name: "description", content: "Que gives every business an editorial public profile and a complete booking backend." },
      { property: "og:title", content: "Que — Editorial booking" },
      { property: "og:description", content: "Editorial public profile + bookings for every business." },
    ],
  }),
  component: Landing,
});

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <SiteNav />

      <main>
        {/* Hero */}
        <section className="container-editorial py-24 text-center md:py-32">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">Multi-tenant booking platform</p>
          <h1 className="mx-auto mt-6 max-w-4xl font-display text-5xl leading-[1.05] tracking-tight md:text-7xl">
            Editorial Standards for Your Daily Schedule.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base text-muted-foreground md:text-lg">
            Spin up a quietly elegant public profile, manage staff and services, and take bookings — all from one editorial-grade dashboard.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link to="/auth" search={{ mode: "signup" }} className="rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90">
              Create your profile
            </Link>
            <a href="/#features" className="rounded-lg border border-primary px-6 py-3 text-sm font-medium hover:bg-accent">
              See how it works
            </a>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="container-editorial pb-24">
          <div className="grid gap-6 md:grid-cols-3">
            {[
              { tag: "01 — Profile", title: "Editorial public page", body: "Every account gets a public /u/your-slug page with a typographically refined design." },
              { tag: "02 — Schedule", title: "Frictionless bookings", body: "Customers pick a service, staff and time — no login required to book." },
              { tag: "03 — Teams", title: "Owner, staff & admin", body: "Role-based dashboards keep work clear: owners run the company, staff handle their queue." },
            ].map((f) => (
              <article key={f.tag} className="rounded-xl border border-border bg-card p-8">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">{f.tag}</p>
                <h3 className="mt-4 font-display text-2xl">{f.title}</h3>
                <p className="mt-3 text-sm text-muted-foreground">{f.body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* Signature coral CTA */}
        <section className="bg-signature-coral text-white">
          <div className="container-editorial py-24">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80">Get started</p>
            <h2 className="mt-4 max-w-2xl font-display text-4xl md:text-5xl">Your profile, on your terms.</h2>
            <p className="mt-3 max-w-xl text-white/90">Claim a slug, publish your services, and share your link the same day.</p>
            <Link to="/auth" search={{ mode: "signup" }} className="mt-8 inline-flex rounded-lg bg-white px-6 py-3 text-sm font-medium text-signature-coral hover:bg-white/90">
              Create free account
            </Link>
          </div>
        </section>

        <footer className="container-editorial py-12 text-sm text-muted-foreground">
          © {new Date().getFullYear()} QUE — built on Lovable.
        </footer>
      </main>
    </div>
  );
}
