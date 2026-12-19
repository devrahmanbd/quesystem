import { createContext, useContext, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { BlocksSchema, type Block } from "./blocks/registry";
import { submitForm } from "@/lib/forms.public.functions";
import { sanitizeHtml } from "@/lib/markdown";
import { sanitizeImageUrl, sanitizeLink } from "./renderer-helpers";

// Audit fix 2026-12-19 (stored XSS, CMS v1 renderer): production tenant
// pages render through this v1 BlockRenderer, which emitted tenant-authored
// ctaHref / avatar_url / image_url unsanitized — a javascript: CTA href in
// stored block JSON was a click-XSS on the public page. The v2 renderer
// (renderer-v2.tsx) sanitizes via renderer-helpers, but it renders the
// BuilderTree section/column shape, its shortcode widget is a placeholder
// (no [booking]/[html] semantics), and switching production routes to it
// would change layout + form submission semantics. So v1 is sanitized to
// the same standard instead: every href/src below passes through the same
// helpers v2 uses, and the [html] shortcode already went through
// sanitizeHtml (allowlist tags/schemes, event handlers stripped).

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
export type TenantGalleryItem = {
  id: string;
  title: string | null;
  caption: string | null;
  image_url: string;
};
export type TenantPostItem = {
  id: string;
  slug: string;
  title: string;
  excerpt: string | null;
  published_at: string | null;
  updated_at?: string | null;
};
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
  posts?: TenantPostItem[];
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
  const ctaHref = sanitizeLink(props.ctaHref);
  return (
    <section
      className={`container-editorial py-24 md:py-32 ${align === "center" ? "text-center" : "text-left"}`}
    >
      {props.eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          {props.eyebrow}
        </p>
      )}
      <h1
        className={`mt-4 font-display text-5xl leading-[1.05] tracking-tight md:text-7xl ${align === "center" ? "mx-auto max-w-4xl" : "max-w-4xl"}`}
      >
        {props.title}
      </h1>
      {props.subtitle && (
        <p
          className={`mt-6 text-base text-muted-foreground md:text-lg ${align === "center" ? "mx-auto max-w-xl" : "max-w-2xl"}`}
        >
          {props.subtitle}
        </p>
      )}
      {props.ctaLabel && ctaHref && (
        <a
          href={ctaHref}
          className="mt-10 inline-flex rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          {props.ctaLabel}
        </a>
      )}
    </section>
  );
}

function RichTextBlock(props: Extract<Block, { type: "richText" }>["props"]) {
  const paragraphs = props.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <section className="container-editorial py-12">
      <div className="prose prose-neutral max-w-3xl">
        {paragraphs.map((p, i) => (
          <p key={i} className="mb-4 text-base leading-7 text-foreground">
            {p}
          </p>
        ))}
      </div>
    </section>
  );
}

function FeatureGridBlock(props: Extract<Block, { type: "featureGrid" }>["props"]) {
  if (props.features.length === 0) return null;
  return (
    <section className="container-editorial py-20">
      {props.eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          {props.eyebrow}
        </p>
      )}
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
      {props.eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
          {props.eyebrow}
        </p>
      )}
      {props.title && <h2 className="mt-3 font-display text-4xl">{props.title}</h2>}
      <ul className="mt-8 grid gap-3 md:grid-cols-2">
        {services.map((s) => (
          <li
            key={s.id}
            className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-5"
          >
            <div>
              <h3 className="font-display text-xl">{s.name}</h3>
              {s.description && (
                <p className="mt-1 text-sm text-muted-foreground">{s.description}</p>
              )}
              <p className="mt-2 text-xs uppercase tracking-widest text-muted-foreground">
                {s.duration_minutes} min
              </p>
            </div>
            <span className="font-display text-2xl tabular-nums">
              ${(s.price_cents / 100).toFixed(0)}
            </span>
          </li>
        ))}
      </ul>
      <Link
        to="/u/$slug/book"
        params={{ slug: company.slug }}
        className="mt-8 inline-flex rounded-lg bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
      >
        Book a service
      </Link>
    </section>
  );
}

function StaffListBlock(props: Extract<Block, { type: "staffList" }>["props"]) {
  const { staff, company } = useTenant();
  if (staff.length === 0) return null;
  // Only a plain hex colour may reach the style object.
  const accent =
    company.accent_color && /^#[0-9a-f]{3,8}$/i.test(company.accent_color.trim())
      ? company.accent_color.trim()
      : "#af3003";
  return (
    <section className="container-editorial py-20">
      {props.eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          {props.eyebrow}
        </p>
      )}
      {props.title && <h2 className="mt-3 font-display text-4xl">{props.title}</h2>}
      <div className="mt-10 grid gap-x-8 gap-y-16 md:grid-cols-2 lg:grid-cols-3">
        {staff.map((m) => (
          <article key={m.id} className="group">
            <div className="aspect-[4/5] overflow-hidden border border-border bg-muted">
              {sanitizeImageUrl(m.avatar_url) ? (
                <img
                  src={sanitizeImageUrl(m.avatar_url)}
                  alt={m.display_name}
                  loading="lazy"
                  className="h-full w-full object-cover grayscale transition-all duration-500 group-hover:grayscale-0"
                />
              ) : (
                <div className="flex h-full items-center justify-center font-display text-6xl text-muted-foreground/40">
                  {m.display_name.slice(0, 1)}
                </div>
              )}
            </div>
            <div className="mt-4">
              {m.title && (
                <span
                  className="text-xs font-semibold uppercase tracking-widest"
                  style={{ color: accent }}
                >
                  {m.title}
                </span>
              )}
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
      {props.eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          {props.eyebrow}
        </p>
      )}
      {props.title && <h2 className="mt-3 font-display text-4xl">{props.title}</h2>}
      <div className="mt-10 grid gap-4 md:grid-cols-3">
        {gallery.map((g) => (
          <figure key={g.id} className="overflow-hidden rounded-lg border border-border bg-muted">
            <img
              src={sanitizeImageUrl(g.image_url)}
              alt={g.title ?? ""}
              loading="lazy"
              className="h-72 w-full object-cover"
            />
            {g.caption && (
              <figcaption className="p-4 text-sm text-muted-foreground">{g.caption}</figcaption>
            )}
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
      {props.eyebrow && (
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
          {props.eyebrow}
        </p>
      )}
      {props.title && <h2 className="mt-3 font-display text-4xl">{props.title}</h2>}
      <div className="mt-10 divide-y divide-border border-y border-border">
        {props.items.map((it, i) => (
          <details key={i} className="group py-5">
            <summary className="flex cursor-pointer items-start justify-between gap-4 font-display text-xl">
              <span>{it.q}</span>
              <span className="text-muted-foreground transition-transform group-open:rotate-45">
                +
              </span>
            </summary>
            <p className="mt-3 text-sm text-muted-foreground">{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function CTABlock(props: Extract<Block, { type: "cta" }>["props"]) {
  const ctaHref = sanitizeLink(props.ctaHref) ?? "#";
  return (
    <section className="bg-signature-coral text-white">
      <div className="container-editorial py-20 text-center">
        <h2 className="mx-auto max-w-2xl font-display text-4xl md:text-5xl">{props.title}</h2>
        {props.body && <p className="mx-auto mt-4 max-w-xl text-white/90">{props.body}</p>}
        <a
          href={ctaHref}
          className="mt-8 inline-flex rounded-lg bg-white px-6 py-3 text-sm font-medium text-signature-coral hover:bg-white/90"
        >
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
        {props.body && (
          <p className="mx-auto mt-3 max-w-xl text-sm text-muted-foreground">{props.body}</p>
        )}
        <Link
          to="/u/$slug/book"
          params={{ slug: company.slug }}
          className="mt-8 inline-flex rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Book now
        </Link>
      </div>
    </section>
  );
}

function FormBlock({
  id,
  props,
}: {
  id: string;
  props: Extract<Block, { type: "form" }>["props"];
}) {
  const { company } = useTenant();
  const submit = useServerFn(submitForm);
  const [state, setState] = useState<"idle" | "submitting" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setState("submitting");
    setError(null);
    try {
      const pageSlug =
        typeof window !== "undefined"
          ? (window.location.pathname.split(`/u/${company.slug}/`)[1] ?? "home").replace(/\/$/, "")
          : undefined;
      await submit({
        data: {
          companySlug: company.slug,
          pageSlug: pageSlug || "home",
          blockId: id,
          formName: props.formName,
          fields: values,
        },
      });
      setState("done");
      setValues({});
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
      setState("error");
    }
  }

  return (
    <section className="container-editorial py-20">
      <div className="mx-auto max-w-2xl rounded-2xl border border-border bg-card p-8 md:p-10">
        {props.eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-signature-coral">
            {props.eyebrow}
          </p>
        )}
        {props.title && <h2 className="mt-2 font-display text-3xl md:text-4xl">{props.title}</h2>}
        {props.description && (
          <p className="mt-3 text-sm text-muted-foreground">{props.description}</p>
        )}
        {state === "done" ? (
          <p className="mt-8 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            {props.successMessage}
          </p>
        ) : (
          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            {props.fields.map((f) => (
              <div key={f.name}>
                <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {f.label}
                  {f.required ? " *" : ""}
                </label>
                {f.type === "textarea" ? (
                  <textarea
                    required={f.required}
                    placeholder={f.placeholder}
                    value={values[f.name] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                    rows={5}
                    maxLength={5000}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                ) : (
                  <input
                    type={f.type}
                    required={f.required}
                    placeholder={f.placeholder}
                    value={values[f.name] ?? ""}
                    onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                    maxLength={500}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                  />
                )}
              </div>
            ))}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <button
              type="submit"
              disabled={state === "submitting"}
              className="w-full rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {state === "submitting" ? "Sending…" : props.submitLabel}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}

// =============================================================================
// Dispatcher
// =============================================================================

// Tiny shortcode parser. Supports [name attr="val" attr2='v'] and [html]...[/html].
// Unknown tags render as a small inline notice in dev; ignored in prod.
function parseShortcodes(
  src: string,
): { name: string; attrs: Record<string, string>; body?: string }[] {
  const out: { name: string; attrs: Record<string, string>; body?: string }[] = [];
  const re = /\[([a-z_][a-z0-9_]*)([^\]]*)\](?:([\s\S]*?)\[\/\1\])?/gi;
  const attrRe = /(\w+)\s*=\s*"([^"]*)"|(\w+)\s*=\s*'([^']*)'/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const attrs: Record<string, string> = {};
    let am: RegExpExecArray | null;
    while ((am = attrRe.exec(m[2] ?? ""))) attrs[am[1] ?? am[3]] = am[2] ?? am[4];
    out.push({ name: m[1].toLowerCase(), attrs, body: m[3] });
  }
  return out;
}

function ShortcodeBlock({
  id,
  props,
}: {
  id: string;
  props: Extract<Block, { type: "shortcode" }>["props"];
}) {
  const tokens = useMemo(() => parseShortcodes(props.code), [props.code]);
  if (tokens.length === 0) {
    return import.meta.env.DEV ? (
      <div className="container-editorial py-4 text-xs text-muted-foreground">
        [shortcode: no tags found]
      </div>
    ) : null;
  }
  return (
    <>
      {tokens.map((t, i) => {
        const key = `${id}-${i}`;
        switch (t.name) {
          case "booking":
            return <BookingWidgetBlock key={key} title={t.attrs.title} body={t.attrs.body} />;
          case "services":
            return <ServicesListBlock key={key} title={t.attrs.title} eyebrow={t.attrs.eyebrow} />;
          case "staff":
            return <StaffListBlock key={key} title={t.attrs.title} eyebrow={t.attrs.eyebrow} />;
          case "gallery":
            return <GalleryBlock key={key} title={t.attrs.title} eyebrow={t.attrs.eyebrow} />;
          case "cta":
            return (
              <CTABlock
                key={key}
                title={t.attrs.title ?? "Ready?"}
                body={t.attrs.body}
                ctaLabel={t.attrs.label ?? "Start with QUE"}
                ctaHref={t.attrs.href ?? "#"}
              />
            );
          case "html": {
            // Sanitise to prevent stored XSS from CMS operators or supply-chain edits.
            const safe = sanitizeHtml(t.body ?? "");
            return (
              <section
                key={key}
                className="container-editorial py-8"
                dangerouslySetInnerHTML={{ __html: safe }}
              />
            );
          }
          default:
            return import.meta.env.DEV ? (
              <div key={key} className="container-editorial py-2 text-xs text-destructive">
                [unknown shortcode: {t.name}]
              </div>
            ) : null;
        }
      })}
    </>
  );
}

function renderBlock(block: Block) {
  switch (block.type) {
    case "hero":
      return <HeroBlock {...block.props} />;
    case "richText":
      return <RichTextBlock {...block.props} />;
    case "featureGrid":
      return <FeatureGridBlock {...block.props} />;
    case "servicesList":
      return <ServicesListBlock {...block.props} />;
    case "staffList":
      return <StaffListBlock {...block.props} />;
    case "gallery":
      return <GalleryBlock {...block.props} />;
    case "faq":
      return <FAQBlock {...block.props} />;
    case "cta":
      return <CTABlock {...block.props} />;
    case "bookingWidget":
      return <BookingWidgetBlock {...block.props} />;
    case "form":
      return <FormBlock id={block.id} props={block.props} />;
    case "shortcode":
      return <ShortcodeBlock id={block.id} props={block.props} />;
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
          <pre className="mt-2 overflow-auto text-xs">
            {JSON.stringify(parsed.error.issues, null, 2)}
          </pre>
        </div>
      );
    }
    return null;
  }
  return (
    <TenantContext.Provider value={tenant}>
      {parsed.data.map((b) => (
        <div key={b.id}>{renderBlock(b)}</div>
      ))}
    </TenantContext.Provider>
  );
}

// Hero-driven SEO fallback: first hero block's title/subtitle/imageUrl.
export function deriveSeoFromBlocks(blocks: unknown): {
  title?: string;
  description?: string;
  ogImage?: string;
} {
  const parsed = BlocksSchema.safeParse(blocks);
  if (!parsed.success) return {};
  const hero = parsed.data.find((b) => b.type === "hero");
  if (!hero || hero.type !== "hero") return {};
  return {
    title: hero.props.title,
    description: hero.props.subtitle,
    ogImage: hero.props.imageUrl,
  };
}
