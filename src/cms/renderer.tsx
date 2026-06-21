import { createContext, useContext, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BlocksSchema, type Block } from "./blocks/registry";
import { submitForm } from "@/lib/forms.public.functions";

// =============================================================================
// Tenant context — ambient data the data-driven blocks (ServicesList etc) read.
// Keeps block prop schemas tiny and decoupled from DB shapes.
// =============================================================================

export type TenantService = {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price_cents: number;
};
export type TenantStaff = {
  id: string;
  display_name: string;
  title: string | null;
  bio: string | null;
  avatar_url: string | null;
};
export type TenantGalleryItem = { id: string; title: string | null; caption: string | null; image_url: string };
export type TenantCompany = {
  id: string;
  slug: string;
  name: string;
  accent_color: string | null;
};

export type TenantData = {
  company: TenantCompany;
  services: TenantService[];
  staff: TenantStaff[];
  gallery: TenantGalleryItem[];
};

const TenantContext = createContext<TenantData | null>(null);
export const useTenant = () => {
  const ctx = useContext(TenantContext);
  if (!ctx) throw new Error("useTenant must be used inside <BlockRenderer>");
  return ctx;
};

// =============================================================================
// Block components — keep visuals consistent with src/styles.css design tokens.
// =============================================================================

function HeroBlock(props: Extract<Block, { type: "hero" }>["props"]) {
  const align = props.align ?? "center";
  return (
    <section className={`container-editorial py-24 md:py-32 ${align === "center" ? "text-center" : "text-left"}`}>
      {props.eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">{props.eyebrow}</p>
      )}
      <h1 className={`mt-4 font-display text-5xl leading-[1.05] tracking-tight md:text-7xl ${align === "center" ? "mx-auto max-w-4xl" : "max-w-4xl"}`}>
        {props.title}
      </h1>
      {props.subtitle && (
        <p className={`mt-6 text-base text-muted-foreground md:text-lg ${align === "center" ? "mx-auto max-w-xl" : "max-w-2xl"}`}>
          {props.subtitle}
        </p>
      )}
      {props.ctaLabel && props.ctaHref && (
        <a href={props.ctaHref} className="mt-10 inline-flex rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90">
          {props.ctaLabel}
        </a>
      )}
    </section>
  );
}

function RichTextBlock(props: Extract<Block, { type: "richText" }>["props"]) {
  const paragraphs = props.body.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  return (
    <section className="container-editorial py-12">
      <div className="prose prose-neutral max-w-3xl">
        {paragraphs.map((p, i) => (
          <p key={i} className="mb-4 text-base leading-7 text-foreground">{p}</p>
        ))}
      </div>
    </section>
  );
}

function FeatureGridBlock(props: Extract<Block, { type: "featureGrid" }>["props"]) {
  if (props.features.length === 0) return null;
  return (
    <section className="container-editorial py-20">
      {props.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">{props.eyebrow}</p>}
      {props.title && <h2 className="mt-3 font-display text-4xl">{props.title}</h2>}
      <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {props.features.map((f, i) => (
          <div key={i} className="rounded-lg border border-border bg-card p-6">
            <h3 className="font-display text-xl">{f.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{f.description}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function ServicesListBlock(props: Extract<Block, { type: "servicesList" }>["props"]) {
  const { services, company } = useTenant();
  if (services.length === 0) return null;
  return (
    <section className="container-editorial py-20">
      {props.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{props.eyebrow}</p>}
      {props.title && <h2 className="mt-3 font-display text-4xl">{props.title}</h2>}
      <ul className="mt-8 grid gap-3 md:grid-cols-2">
        {services.map((s) => (
          <li key={s.id} className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-5">
            <div>
              <h3 className="font-display text-xl">{s.name}</h3>
              {s.description && <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>}
              <p className="mt-2 text-xs uppercase tracking-widest text-muted-foreground">{s.duration_minutes} min</p>
            </div>
            <span className="font-display text-2xl tabular-nums">${(s.price_cents / 100).toFixed(0)}</span>
          </li>
        ))}
      </ul>
      <Link to="/u/$slug/book" params={{ slug: company.slug }} className="mt-8 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90">
        Book a service
      </Link>
    </section>
  );
}

function StaffListBlock(props: Extract<Block, { type: "staffList" }>["props"]) {
  const { staff, company } = useTenant();
  if (staff.length === 0) return null;
  const accent = company.accent_color || "#af3003";
  return (
    <section className="container-editorial py-20">
      {props.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">{props.eyebrow}</p>}
      {props.title && <h2 className="mt-3 font-display text-4xl">{props.title}</h2>}
      <div className="mt-10 grid gap-x-8 gap-y-16 md:grid-cols-2 lg:grid-cols-3">
        {staff.map((m) => (
          <article key={m.id} className="group">
            <div className="aspect-[4/5] overflow-hidden border border-border bg-muted">
              {m.avatar_url ? (
                <img src={m.avatar_url} alt={m.display_name} loading="lazy" className="h-full w-full object-cover grayscale transition-all duration-500 group-hover:grayscale-0" />
              ) : (
                <div className="flex h-full items-center justify-center font-display text-6xl text-muted-foreground/40">
                  {m.display_name.slice(0, 1)}
                </div>
              )}
            </div>
            <div className="mt-4">
              {m.title && <span className="text-xs font-semibold uppercase tracking-widest" style={{ color: accent }}>{m.title}</span>}
              <h3 className="font-display text-2xl">{m.display_name}</h3>
              {m.bio && <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{m.bio}</p>}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function GalleryBlock(props: Extract<Block, { type: "gallery" }>["props"]) {
  const { gallery } = useTenant();
  if (gallery.length === 0) return null;
  return (
    <section className="container-editorial py-20">
      {props.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">{props.eyebrow}</p>}
      {props.title && <h2 className="mt-3 font-display text-4xl">{props.title}</h2>}
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {gallery.map((g) => (
          <figure key={g.id} className="overflow-hidden rounded-lg border border-border bg-muted">
            <img src={g.image_url} alt={g.title ?? ""} loading="lazy" className="h-72 w-full object-cover" />
            {g.caption && <figcaption className="p-4 text-sm text-muted-foreground">{g.caption}</figcaption>}
          </figure>
        ))}
      </div>
    </section>
  );
}

function FAQBlock(props: Extract<Block, { type: "faq" }>["props"]) {
  if (props.items.length === 0) return null;
  return (
    <section className="container-editorial py-20">
      {props.eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">{props.eyebrow}</p>}
      {props.title && <h2 className="mt-3 font-display text-4xl">{props.title}</h2>}
      <div className="mt-10 divide-y divide-border border-y border-border">
        {props.items.map((it, i) => (
          <details key={i} className="group py-5">
            <summary className="flex cursor-pointer items-start justify-between gap-4 font-display text-xl">
              <span>{it.q}</span>
              <span className="text-muted-foreground transition-transform group-open:rotate-45">+</span>
            </summary>
            <p className="mt-3 text-sm text-muted-foreground">{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function CTABlock(props: Extract<Block, { type: "cta" }>["props"]) {
  return (
    <section className="bg-signature-coral text-white">
      <div className="container-editorial py-20 text-center">
        <h2 className="mx-auto max-w-2xl font-display text-4xl md:text-5xl">{props.title}</h2>
        {props.body && <p className="mx-auto mt-4 max-w-xl text-white/90">{props.body}</p>}
        <a href={props.ctaHref} className="mt-8 inline-flex rounded-lg bg-white px-6 py-3 text-sm font-medium text-signature-coral hover:bg-white/90">
          {props.ctaLabel}
        </a>
      </div>
    </section>
  );
}

function BookingWidgetBlock(props: Extract<Block, { type: "bookingWidget" }>["props"]) {
  const { company } = useTenant();
  return (
    <section className="container-editorial py-20">
      <div className="rounded-2xl border border-border bg-muted p-8 md:p-12 text-center">
        {props.title && <h2 className="font-display text-3xl md:text-4xl">{props.title}</h2>}
        {props.body && <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground">{props.body}</p>}
        <Link to="/u/$slug/book" params={{ slug: company.slug }} className="mt-8 inline-flex rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90">
          Book now
        </Link>
      </div>
    </section>
  );
}

// =============================================================================
// Dispatcher
// =============================================================================

function renderBlock(block: Block) {
  switch (block.type) {
    case "hero": return <HeroBlock {...block.props} />;
    case "richText": return <RichTextBlock {...block.props} />;
    case "featureGrid": return <FeatureGridBlock {...block.props} />;
    case "servicesList": return <ServicesListBlock {...block.props} />;
    case "staffList": return <StaffListBlock {...block.props} />;
    case "gallery": return <GalleryBlock {...block.props} />;
    case "faq": return <FAQBlock {...block.props} />;
    case "cta": return <CTABlock {...block.props} />;
    case "bookingWidget": return <BookingWidgetBlock {...block.props} />;
  }
}

export function BlockRenderer({ blocks, tenant }: { blocks: unknown; tenant: TenantData }) {
  // Validate once at the SSR boundary. A corrupt blob renders empty rather than crashing the page.
  const parsed = useMemo(() => BlocksSchema.safeParse(blocks), [blocks]);
  if (!parsed.success) {
    if (import.meta.env.DEV) {
      return (
        <div className="container-editorial py-8 text-sm text-destructive">
          <p className="font-semibold">Invalid page content</p>
          <pre className="mt-2 overflow-auto text-xs">{JSON.stringify(parsed.error.issues, null, 2)}</pre>
        </div>
      );
    }
    return null;
  }
  return (
    <TenantContext.Provider value={tenant}>
      {parsed.data.map((b) => <div key={b.id}>{renderBlock(b)}</div>)}
    </TenantContext.Provider>
  );
}

// Hero-driven SEO fallback: first hero block's title/subtitle/imageUrl.
export function deriveSeoFromBlocks(blocks: unknown): { title?: string; description?: string; ogImage?: string } {
  const parsed = BlocksSchema.safeParse(blocks);
  if (!parsed.success) return {};
  const hero = parsed.data.find((b) => b.type === "hero");
  if (!hero || hero.type !== "hero") return {};
  return { title: hero.props.title, description: hero.props.subtitle, ogImage: hero.props.imageUrl };
}
