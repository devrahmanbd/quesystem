/**
 * QUE — Docs application.
 *
 * The governed documentation product for /docs, replacing the old CMS-fed
 * draft shell while keeping the same Signal Atlas flagship shell as every
 * other QUE public page (same nav, footer, tokens, typography, buttons,
 * motion language).
 *
 * Everything documented here — endpoints, headers, signature formats,
 * retries, environment variables, failure modes — was verified against the
 * real implementation (see docs capability inventory). Pages that describe
 * behavior not yet implemented say so in the page itself.
 *
 * Structure:
 *   /docs                  → governed home (hero, search, Start Here,
 *                            grouped OPERATE / BUILD / RUN navigation)
 *   /docs/$slug            → governed article (sidebar + article + OTM rail)
 *   /documentation?doc=x   → 302-style redirect to /docs/$slug
 *
 * Theme is toggled on the root <section> (.que-docs--dark) and persisted
 * in localStorage ("que-docs-theme"), the same pattern as the approved
 * Documentation page.
 */
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  Check,
  CheckCheck,
  ChevronDown,
  Command,
  Copy,
  Info,
  Menu,
  Moon,
  Search,
  Sun,
  TriangleAlert,
  X,
} from "@/components/icons";
import { DOC_GROUPS, DOC_PAGES, DocBlock, DocGroup, DocPage } from "@/lib/que-docs-content";
import { findPage, groupOf, loadTheme, neighbor, searchDocs, THEME_KEY } from "@/lib/que-docs-app";
gsap.registerPlugin(ScrollTrigger);

/* ---------------------------------------------------------------- theming */

function useDocTheme(rootRef: React.RefObject<HTMLElement | null>) {
  const [theme, setTheme] = useState<"dark" | "light">(loadTheme);
  useEffect(() => {
    rootRef.current?.classList.toggle("que-docs--dark", theme === "dark");
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* storage unavailable — ignore */
    }
  }, [theme, rootRef]);
  const toggleTheme = () => setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  return { theme, toggleTheme };
}

/* -------------------------------------------------------------- clipboard */

function copyToClipboard(text: string): boolean {
  if (typeof navigator === "undefined" || !navigator.clipboard) return false;
  navigator.clipboard.writeText(text).catch(() => {
    /* clipboard may be unavailable; ignore */
  });
  return true;
}

/* ---------------------------------------------------------- block renderer */

function CodeBlock({ block }: { block: Extract<DocBlock, { kind: "code" }> }) {
  const [copied, setCopied] = useState(false);
  const onCopy = () => {
    if (!copyToClipboard(block.code)) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  return (
    <figure className="que-docs-page__code que-docs-page__reveal">
      <figcaption className="que-docs-page__code-head">
        <span className="que-docs-page__code-lang">{block.lang}</span>
        {block.title && <span className="que-docs-page__code-title">{block.title}</span>}
        <button
          type="button"
          className="que-docs-page__code-copy"
          onClick={onCopy}
          aria-label={copied ? "Copied" : "Copy code"}
        >
          {copied ? (
            <CheckCheck size={14} strokeWidth={2.4} />
          ) : (
            <Copy size={14} strokeWidth={2.2} />
          )}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </figcaption>
      <pre>
        <code>{block.code}</code>
      </pre>
    </figure>
  );
}

function renderBlocks(blocks: DocBlock[]) {
  return blocks.map((block, i) => {
    if (block.kind === "p") {
      return (
        <p key={i} className="que-docs-page__reveal">
          {block.text}
        </p>
      );
    }
    if (block.kind === "h3") {
      return (
        <h3 key={i} id={block.id} className="que-docs-page__h3">
          {block.text}
        </h3>
      );
    }
    if (block.kind === "code") {
      return <CodeBlock key={i} block={block} />;
    }
    if (block.kind === "table") {
      return (
        <figure key={i} className="que-docs-page__figure que-docs-page__reveal">
          <div
            className="que-docs-page__table-scroll"
            role="region"
            aria-label={block.caption ?? "Table"}
          >
            <table className="que-docs-page__table">
              <thead>
                <tr>
                  {block.head.map((h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {block.rows.map((row, ri) => (
                  <tr key={ri}>
                    {row.map((cell, ci) => (
                      <td key={ci}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {block.caption && <figcaption>{block.caption}</figcaption>}
        </figure>
      );
    }
    if (block.kind === "callout") {
      return (
        <div
          key={i}
          className={`que-docs-page__callout que-docs-page__callout--${block.tone} que-docs-page__reveal`}
          role="note"
        >
          <p className="que-docs-page__callout-head">
            {block.tone === "warn" ? (
              <TriangleAlert size={14} strokeWidth={2.6} aria-hidden="true" />
            ) : block.tone === "good" ? (
              <Check size={14} strokeWidth={2.6} aria-hidden="true" />
            ) : (
              <Info size={14} strokeWidth={2.6} aria-hidden="true" />
            )}
            {block.title ??
              (block.tone === "warn" ? "Caution" : block.tone === "good" ? "Note" : "Context")}
          </p>
          <p>{block.text}</p>
        </div>
      );
    }
    if (block.kind === "steps") {
      return (
        <div key={i} className="que-docs-page__figure que-docs-page__reveal">
          {block.title && <p className="que-docs-page__steps-title">{block.title}</p>}
          <ol className="que-docs-page__steps">
            {block.steps.map((step, si) => (
              <li key={si} className="que-docs-page__step">
                <span className="que-docs-page__step-num" aria-hidden="true">
                  {String(si + 1).padStart(2, "0")}
                </span>
                <dl className="que-docs-page__step-dl">
                  <div className="que-docs-page__step-row">
                    <dt>Goal</dt>
                    <dd>{step.goal}</dd>
                  </div>
                  <div className="que-docs-page__step-row">
                    <dt>Action</dt>
                    <dd>{step.action}</dd>
                  </div>
                  <div className="que-docs-page__step-row">
                    <dt>Result</dt>
                    <dd>{step.result}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
        </div>
      );
    }
    if (block.kind === "checklist") {
      return (
        <ul key={i} className="que-docs-page__checklist que-docs-page__reveal">
          {block.items.map((item, ii) => (
            <li key={ii}>
              <span className="que-docs-page__check-icon" aria-hidden="true">
                <Check size={13} strokeWidth={2.8} />
              </span>
              {item}
            </li>
          ))}
        </ul>
      );
    }
    return null;
  });
}

/* ---------------------------------------------------------------- sidebar */

function DocsSidebar({
  current,
  onNavigate,
}: {
  current?: DocPage;
  onNavigate: (page: DocPage) => void;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const g of DOC_GROUPS) map[g.id] = true;
    if (current) map[current.group] = true;
    return map;
  });
  return (
    <nav className="que-docs-page__sidebar-nav" aria-label="Documentation sections">
      {DOC_GROUPS.map((group) => {
        const pages = DOC_PAGES.filter((p) => p.group === group.id);
        if (pages.length === 0) return null;
        const isOpen = open[group.id] ?? true;
        const groupActive = pages.some((p) => p.slug === current?.slug);
        return (
          <div key={group.id} className="que-docs-page__sidebar-group">
            <button
              type="button"
              className="que-docs-page__sidebar-group-head"
              onClick={() => setOpen((prev) => ({ ...prev, [group.id]: !prev[group.id] }))}
              aria-expanded={isOpen}
            >
              <span className="que-docs-page__sidebar-group-label">{group.label}</span>
              <ChevronDown
                size={13}
                strokeWidth={2.6}
                className={`que-docs-page__sidebar-chevron${isOpen ? "" : " que-docs-page__sidebar-chevron--closed"}`}
                aria-hidden="true"
              />
            </button>
            {isOpen && (
              <ul className="que-docs-page__sidebar-pages">
                {pages.map((page) => {
                  const active = current?.slug === page.slug;
                  return (
                    <li key={page.slug}>
                      <a
                        href={`/docs/${page.slug}`}
                        className={`que-docs-page__sidebar-link${active ? " que-docs-page__sidebar-link--active" : ""}${groupActive && !active ? " que-docs-page__sidebar-link--group" : ""}`}
                        aria-current={active ? "page" : undefined}
                      >
                        {page.title}
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------------------------------ search */

function DocsSearchOverlay({
  open,
  onClose,
  onOpenPage,
}: {
  open: boolean;
  onClose: () => void;
  onOpenPage: (page: DocPage) => void;
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    window.setTimeout(() => inputRef.current?.focus(), 40);
  }, [open]);
  useEffect(() => {
    if (typeof document === "undefined" || !open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  const results = searchDocs(query);
  return (
    <div
      className={`que-docs-page__overlay${open ? "" : " que-docs-page__overlay--closed"}`}
      aria-hidden={!open}
      role="dialog"
      aria-modal="true"
      aria-label="Search the documentation"
    >
      <div className="que-docs-page__overlay-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="que-docs-page__overlay-panel">
        <div className="que-docs-page__overlay-head">
          <Search size={15} strokeWidth={2.4} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the documentation…"
            aria-label="Search the documentation"
            className="que-docs-page__overlay-input"
          />
          <button
            type="button"
            className="que-docs-page__overlay-close"
            onClick={onClose}
            aria-label="Close search"
          >
            <X size={14} strokeWidth={2.4} />
          </button>
        </div>
        <div className="que-docs-page__overlay-results">
          {query.trim().length > 1 && results.length === 0 && (
            <p className="que-docs-page__overlay-empty">
              Nothing matched “{query}” in the 27 governed pages. Try a different term:{" "}
              <em>slot</em> · <em>embed</em> · <em>signature</em> · <em>reminder</em> ·{" "}
              <em>self-host</em>.
            </p>
          )}
          {results.map(({ entry }) => {
            const page = findPage(entry.pageSlug);
            if (!page) return null;
            const context = entry.heading ?? entry.pageTitle;
            const snippet = entry.text.length > 160 ? entry.text.slice(0, 157) + "…" : entry.text;
            return (
              <button
                key={`${entry.pageSlug}${entry.heading ?? ""}`}
                type="button"
                className="que-docs-page__overlay-item-btn"
                onClick={() => {
                  onOpenPage(page);
                  onClose();
                }}
              >
                <div className="que-docs-page__overlay-item">
                  <div className="que-docs-page__overlay-item-title">{context}</div>
                  <div className="que-docs-page__overlay-item-section">
                    {entry.pageTitle} · {entry.group}
                  </div>
                  {snippet && <p className="que-docs-page__overlay-item-text">{snippet}</p>}
                </div>
              </button>
            );
          })}
          {query.length <= 1 && (
            <div className="que-docs-page__overlay-suggest">
              <p>
                Try: <em>webhook signature</em> · <em>embed the booker</em> · <em>self-hosting</em>{" "}
                · <em>reminder waves</em> · <em>booking unavailable</em>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- TOC */

function TableOfContents({ blocks }: { blocks: DocBlock[] }) {
  const headings = blocks.filter((b): b is Extract<DocBlock, { kind: "h3" }> => b.kind === "h3");
  const [active, setActive] = useState<string>("");
  useEffect(() => {
    if (headings.length === 0) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) setActive(visible[0].target.id);
      },
      { rootMargin: "-10% 0px -70% 0px" },
    );
    headings.forEach((h) => {
      const el = document.getElementById(h.id);
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [headings]);
  if (headings.length < 3) return null;
  return (
    <nav className="que-docs-page__toc" aria-label="On this page">
      <p className="que-docs-page__toc-label">On this page</p>
      <ul>
        {headings.map((h) => (
          <li key={h.id}>
            <a
              href={`#${h.id}`}
              className={`que-docs-page__toc-link${active === h.id ? " que-docs-page__toc-link--active" : ""}`}
            >
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/* ------------------------------------------------------------- motion hook */

function useDocReveal(rootRef: React.RefObject<HTMLElement | null>, deps: unknown) {
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return undefined;
    const { reduced } = readReduced();
    const els = root.querySelectorAll<HTMLElement>(".que-docs-page__reveal");
    els.forEach((el) => {
      gsap.set(el, { opacity: reduced ? 1 : 0, y: reduced ? 0 : 22 });
      gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: reduced ? 0 : 0.7,
        ease: "power3.out",
        scrollTrigger: {
          trigger: el,
          start: "top 86%",
          toggleActions: "play none none none",
          once: true,
        },
      });
    });
    return () => ScrollTrigger.getAll().forEach((t) => t.kill());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deps]);
}

function readReduced(): { reduced: boolean } {
  if (typeof window === "undefined") return { reduced: false };
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? { reduced: true }
      : { reduced: false };
  } catch {
    return { reduced: false };
  }
}

export type { DocBlock };
export {
  CodeBlock,
  DocsSearchOverlay,
  DocsSidebar,
  TableOfContents,
  copyToClipboard,
  renderBlocks,
  useDocReveal,
  useDocTheme,
};

/* ============================================================== Docs home */

function Section({
  id,
  accent = "dark",
  children,
  className,
}: {
  id?: string;
  accent?: "dark" | "light";
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      className={`que-flagship__section que-docs-page__section que-docs-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-docs-page__container">{children}</div>
    </section>
  );
}

function SectionIntro({
  label,
  title,
  lead,
}: {
  label: string;
  title: React.ReactNode;
  lead?: string;
}) {
  return (
    <div className="que-flagship__section-intro que-docs-page__reveal">
      <p className="que-flagship__section-label">{label}</p>
      <h2 id={`${label.split(" ")[0]}-title`} className="que-docs-page__h2">
        {title}
      </h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

export function DocsHome({
  onOpenSearch,
  unknownSlug,
}: {
  onOpenSearch: () => void;
  unknownSlug?: string;
}) {
  const navigate = useNavigate();
  const quickstart = DOC_PAGES.find((p) => p.slug === "quickstart")!;
  const api = DOC_PAGES.find((p) => p.slug === "api")!;
  const webhooks = DOC_PAGES.find((p) => p.slug === "webhooks")!;
  const embeds = DOC_PAGES.find((p) => p.slug === "embeds")!;
  const selfhost = DOC_PAGES.find((p) => p.slug === "selfhost-architecture")!;
  const goTo = (page: DocPage) => {
    navigate({ to: `/docs/${page.slug}` });
    window.scrollTo({ top: 0 });
  };
  return (
    <main id="que-main-content" tabIndex={-1}>
      <header className="que-docs-page__hero">
        <div className="que-flagship__container que-docs-page__hero-grid">
          <div>
            <p className="que-flagship__eyebrow que-docs-page__hero-eyebrow">
              <span className="que-flagship__status-dot" aria-hidden="true" />
              DOCS · VERIFIED AGAINST THE PRODUCT
            </p>
            <h1 className="que-docs-page__hero-title que-docs-page__reveal">
              Build, integrate, and operate with{" "}
              <span className="que-flagship__hero-accent">QUE.</span>
            </h1>
            <p className="que-docs-page__hero-lede">
              The governed documentation for the system behind every booking: twenty-seven pages
              describing objects, behaviors, endpoints, failure modes, and the self-hosted stack
              exactly as they are implemented.
            </p>
            <div className="que-docs-page__hero-actions">
              <button type="button" className="que-flagship__primary-button" onClick={onOpenSearch}>
                <Search size={16} strokeWidth={2.6} /> Search the documentation
              </button>
              <button
                type="button"
                className="que-flagship__secondary-button"
                onClick={() => goTo(quickstart)}
              >
                Start with the quickstart{" "}
                <ChevronDown
                  size={16}
                  strokeWidth={2.6}
                  style={{ transform: "rotate(-90deg)" }}
                  aria-hidden="true"
                />
              </button>
            </div>
            <p className="que-docs-page__hero-caption">
              Every page describes verified behavior — endpoints, headers, states, and failure modes
              copied from the implementation, not from a roadmap.
            </p>
          </div>
          <div className="que-docs-page__hero-visual" aria-hidden="true">
            <div className="que-docs-page__visual-card">
              <p className="que-docs-page__visual-label">GET /api/public/healthz</p>
              <pre className="que-docs-page__visual-pre">
                {`{
  "status": "ok",
  "db": "ok",
  "db_ms": 4,
  "uptime_ms": 2147841029,
  "ts": 1787011200000
}`}
              </pre>
              <p className="que-docs-page__visual-caption">
                A live deployment answers with its own state — database check, latency, uptime.
                Documentation is written at this level of honesty.
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* 1 — START HERE PATHS */}
      {unknownSlug ? (
        <div className="que-docs-page__notfound que-flagship__container">
          <p className="que-docs-page__notfound-msg">
            There is no governed page called{" "}
            <span className="que-docs-page__notfound-slug">{unknownSlug}</span>. The pages below
            describe verified behavior — pick the path that matches your task, or search the full
            index.
          </p>
        </div>
      ) : null}
      <Section id="start-here">
        <SectionIntro
          label="01 · START HERE"
          title={
            <>
              Pick the reading room for{" "}
              <span className="que-flagship__hero-accent">your task.</span>
            </>
          }
          lead="Four audiences use this documentation for four different jobs. Each path skips straight to the pages that do that job."
        />
        <div className="que-docs-page__paths">
          {(
            [
              {
                name: "Operator",
                job: "Running the business day to day",
                pages: ["Booking operations", "Reminders", "Payments"],
                first: quickstart,
              },
              {
                name: "Implementer",
                job: "Deploying and self-hosting the stack",
                pages: ["Architecture", "Environment", "Deployment"],
                first: selfhost,
              },
              {
                name: "Developer",
                job: "Integrating, embedding, wiring events",
                pages: ["API Surface", "Webhooks", "Embeds"],
                first: api,
              },
              {
                name: "Evaluator",
                job: "Verifying isolation, failure, and trust",
                pages: ["Tenant isolation", "Security controls", "Troubleshooting"],
                first: DOC_PAGES.find((p) => p.slug === "tenant-isolation")!,
              },
            ] as const
          ).map((path) => (
            <div key={path.name} className="que-docs-page__path que-docs-page__reveal">
              <p className="que-docs-page__path-name">{path.name}</p>
              <p className="que-docs-page__path-job">{path.job}</p>
              <ul>
                {path.pages.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
              <button
                type="button"
                className="que-docs-page__path-btn"
                onClick={() => goTo(path.first)}
              >
                Start here{" "}
                <ChevronDown
                  size={14}
                  strokeWidth={2.6}
                  style={{ transform: "rotate(-90deg)" }}
                  aria-hidden="true"
                />
              </button>
            </div>
          ))}
        </div>
      </Section>

      {/* 2 — SECTION CARDS */}
      <Section id="sections" accent="light">
        <SectionIntro
          label="02 · THE READING ROOM"
          title={
            <>
              Eight sections,{" "}
              <span className="que-flagship__hero-accent">each a different job.</span>
            </>
          }
          lead="Start anywhere. Each card opens the first page of a section; the sidebar on any page carries the full map."
        />
        <div className="que-docs-page__cards">
          {DOC_GROUPS.map((g) => {
            const first = DOC_PAGES.find((p) => p.group === g.id);
            const count = DOC_PAGES.filter((p) => p.group === g.id).length;
            if (!first) return null;
            return (
              <button
                key={g.id}
                type="button"
                className="que-docs-page__card que-docs-page__reveal"
                onClick={() => goTo(first)}
              >
                <p className="que-docs-page__card-label">
                  {count} page{count === 1 ? "" : "s"}
                </p>
                <p className="que-docs-page__card-title">{g.label}</p>
                <p className="que-docs-page__card-lede">{first.lede}</p>
                <span className="que-docs-page__card-cta">
                  Open{" "}
                  <ChevronDown
                    size={13}
                    strokeWidth={2.6}
                    style={{ transform: "rotate(-90deg)" }}
                    aria-hidden="true"
                  />
                </span>
              </button>
            );
          })}
        </div>
      </Section>

      {/* 3 — FEATURED */}
      <Section id="featured">
        <SectionIntro
          label="03 · MOST ASKED ABOUT"
          title={
            <>
              Five pages people{" "}
              <span className="que-flagship__hero-accent">actually open first.</span>
            </>
          }
          lead="If you are wiring an integration, verifying a deployment, or debugging a booking day, start with these."
        />
        <div className="que-docs-page__featured">
          {(
            [
              {
                page: api,
                note: "The real public surface: embed, health, inbound webhooks, cron, metrics — and what QUE deliberately does not expose.",
              },
              {
                page: webhooks,
                note: "Signature format, verification window, retry cadence, and the tenant lock on every outbound hook.",
              },
              {
                page: embeds,
                note: "Mount the booker on any page in inline mode, with prefill and UTM passthrough, in one script tag.",
              },
              {
                page: quickstart,
                note: "From first service to first confirmed booking — the shortest honest path through the product.",
              },
              {
                page: selfhost,
                note: "Run the whole stack privately: Supabase, Redis, secrets, migrations, and TLS.",
              },
            ] as const
          ).map(({ page, note }) => (
            <button
              key={page.slug}
              type="button"
              className="que-docs-page__featured-card que-docs-page__reveal"
              onClick={() => goTo(page)}
            >
              <p className="que-docs-page__featured-group">{groupOf(page)?.label}</p>
              <p className="que-docs-page__featured-title">{page.title}</p>
              <p className="que-docs-page__featured-note">{note}</p>
            </button>
          ))}
        </div>
      </Section>

      {/* 4 — CLOSING CTA */}
      <section className="que-flagship__closing que-docs-page__closing" aria-label="Start with QUE">
        <div className="que-flagship__container que-flagship__closing-inner que-docs-page__closing-inner">
          <p className="que-flagship__eyebrow">
            <span className="que-flagship__status-dot" aria-hidden="true" />
            THE NEXT STEP
          </p>
          <h2>
            Reading is the first step.{" "}
            <span className="que-flagship__hero-accent">Running it is the next.</span>
          </h2>
          <p>
            Open the app to create your first service and verify your first booking, or tell the
            team about your operation for an implementation conversation that starts from your
            specifics.
          </p>
          <div className="que-docs-page__closing-actions">
            <a className="que-flagship__primary-button" href="/auth">
              Open the app
            </a>
            <a className="que-flagship__secondary-button" href="/contact">
              Ask an implementation question
            </a>
            <a className="que-flagship__secondary-button" href="/pricing">
              See pricing
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}

/* ============================================================= Docs article */

export function DocsArticle({
  slug,
  theme,
  toggleTheme,
  onOpenSearch,
  onOpenDrawer,
  onNavigate,
}: {
  slug: string;
  theme: "dark" | "light";
  toggleTheme: () => void;
  onOpenSearch: () => void;
  onOpenDrawer: () => void;
  onNavigate: (page: DocPage) => void;
}) {
  const page = findPage(slug);
  const group = page ? groupOf(page) : undefined;
  const prev = page ? neighbor(page, "prev") : undefined;
  const next = page ? neighbor(page, "next") : undefined;
  const [copyDone, setCopyDone] = useState(false);
  const onCopyPage = () => {
    if (!page) return;
    const lines = [page.title, "", page.lede, ""];
    for (const block of page.blocks) {
      if (block.kind === "h3") lines.push("", block.text, "");
      else if (block.kind === "p" || block.kind === "callout") lines.push(block.text);
      else if (block.kind === "code") lines.push("", "```" + block.lang, block.code, "```", "");
      else if (block.kind === "table") {
        lines.push(
          "",
          "| " + block.head.join(" | ") + " |",
          "| " + block.head.map(() => "---").join(" | ") + " |",
        );
        for (const row of block.rows) lines.push("| " + row.join(" | ") + " |");
        lines.push("");
      }
    }
    if (!copyToClipboard(lines.join("\n"))) return;
    setCopyDone(true);
    window.setTimeout(() => setCopyDone(false), 1800);
  };
  if (!page) {
    return (
      <div className="py-16 text-center">
        <p className="que-flagship__eyebrow">404</p>
        <h1 className="que-docs-page__article-title" style={{ marginTop: 12 }}>
          Page not found
        </h1>
        <p className="que-docs-page__article-lede">
          “{slug}” is not one of the 27 governed pages. The sidebar carries the full map.
        </p>
      </div>
    );
  }
  return (
    <main id="que-main-content" tabIndex={-1} className="que-docs-page__doc">
      <div className="que-docs-page__container que-flagship__container">
        <div className="que-docs-page__doc-top">
          <div className="que-docs-page__doc-top-left">
            <a className="que-docs-page__doc-home" href="/docs">
              <ChevronDown
                size={14}
                strokeWidth={2.4}
                style={{ transform: "rotate(90deg)" }}
                aria-hidden="true"
              />
              <span>Docs home</span>
            </a>
            {group && (
              <span className="que-docs-page__doc-crumb" aria-hidden="true">
                {group.label} › {page.title}
              </span>
            )}
          </div>
          <div className="que-docs-page__doc-top-right">
            <button
              type="button"
              className="que-docs-page__theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {theme === "dark" ? (
                <Sun size={15} strokeWidth={2.2} />
              ) : (
                <Moon size={15} strokeWidth={2.2} />
              )}
            </button>
            <button
              type="button"
              className="que-docs-page__search-btn"
              onClick={onOpenSearch}
              aria-label="Open search"
            >
              <Search size={15} strokeWidth={2.2} />
              <span>Search</span>
              <kbd className="que-docs-page__kbd">⌘K</kbd>
            </button>
            <button
              type="button"
              className="que-docs-page__drawer-toggle"
              onClick={onOpenDrawer}
              aria-label="Open documentation menu"
            >
              <Menu size={17} strokeWidth={2.2} />
            </button>
          </div>
        </div>

        <div className="que-docs-page__doc-layout">
          <aside className="que-docs-page__doc-sidebar" aria-label="Section navigation">
            <DocsSidebar current={page} onNavigate={onNavigate} />
          </aside>

          <article className="que-docs-page__article">
            <header className="que-docs-page__article-head">
              <p className="que-flagship__eyebrow">
                <span className="que-flagship__status-dot" aria-hidden="true" />
                {group?.label.toUpperCase()} · UPDATED {page.updated.toUpperCase()}
              </p>
              <h1 className="que-docs-page__article-title que-docs-page__reveal">{page.title}</h1>
              <p className="que-docs-page__article-lede">{page.lede}</p>
              <p className="que-docs-page__article-meta">Owned by {page.owner}</p>
            </header>
            <div className="que-docs-page__article-body">{renderBlocks(page.blocks)}</div>

            <div className="que-docs-page__article-actions">
              <button
                type="button"
                className="que-docs-page__copy-page"
                onClick={onCopyPage}
                aria-label="Copy this page as plain text"
              >
                {copyDone ? (
                  <CheckCheck size={13} strokeWidth={2.6} />
                ) : (
                  <Copy size={13} strokeWidth={2.4} />
                )}
                {copyDone ? "Copied" : "Copy page"}
              </button>
            </div>

            {page.related.length > 0 && (
              <div className="que-docs-page__related">
                <p className="que-docs-page__related-label">Related</p>
                <ul>
                  {page.related.map((r) => {
                    const target = findPage(r.slug) ?? DOC_PAGES.find((p) => p.slug === r.slug);
                    const display = target?.title ?? r.label;
                    const link = target ? `/docs/${target.slug}` : undefined;
                    if (!link) return null;
                    return (
                      <li key={r.slug}>
                        <a
                          href={link}
                          className="que-docs-page__related-link"
                          onClick={() => window.scrollTo({ top: 0 })}
                        >
                          {display}{" "}
                          <ChevronDown
                            size={12}
                            strokeWidth={2.6}
                            style={{ transform: "rotate(-90deg)" }}
                            aria-hidden="true"
                          />
                        </a>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            <nav className="que-docs-page__neighbors" aria-label="Adjacent pages">
              {prev ? (
                <a
                  href={`/docs/${prev.slug}`}
                  className="que-docs-page__neighbor que-docs-page__neighbor--prev"
                  onClick={() => window.scrollTo({ top: 0 })}
                >
                  <ChevronDown
                    size={15}
                    strokeWidth={2.4}
                    style={{ transform: "rotate(90deg)" }}
                    aria-hidden="true"
                  />
                  <span className="que-docs-page__neighbor-text">
                    <span className="que-docs-page__neighbor-label">Previous</span>
                    <span className="que-docs-page__neighbor-title">{prev.title}</span>
                  </span>
                </a>
              ) : (
                <span aria-hidden="true" />
              )}
              {next ? (
                <a
                  href={`/docs/${next.slug}`}
                  className="que-docs-page__neighbor que-docs-page__neighbor--next"
                  onClick={() => window.scrollTo({ top: 0 })}
                >
                  <span className="que-docs-page__neighbor-text">
                    <span className="que-docs-page__neighbor-label">Next</span>
                    <span className="que-docs-page__neighbor-title">{next.title}</span>
                  </span>
                  <ChevronDown
                    size={15}
                    strokeWidth={2.4}
                    style={{ transform: "rotate(-90deg)" }}
                    aria-hidden="true"
                  />
                </a>
              ) : (
                <span aria-hidden="true" />
              )}
            </nav>
          </article>

          <aside className="que-docs-page__doc-toc" aria-label="Table of contents">
            <TableOfContents blocks={page.blocks} />
          </aside>
        </div>
      </div>

      <section
        className="que-flagship__closing que-docs-page__closing"
        aria-label="Keep learning or get started"
      >
        <div className="que-flagship__container que-flagship__closing-inner que-docs-page__closing-inner">
          <p className="que-flagship__eyebrow">
            <span className="que-flagship__status-dot" aria-hidden="true" />
            STILL READING
          </p>
          <h2>
            Something here still feels{" "}
            <span className="que-flagship__hero-accent">worth checking together.</span>
          </h2>
          <p>
            This documentation describes the product exactly as it is implemented. If a behavior you
            expected is not here — or is here and does not match your deployment — tell the team.
            Implementation questions start on the contact page.
          </p>
          <div className="que-docs-page__closing-actions">
            <a className="que-flagship__secondary-button" href="/contact">
              Ask an implementation question
            </a>
            <a className="que-flagship__secondary-button" href="/auth">
              Open the app
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}

/* =============================================================== drawer nav */

export function DocsDrawer({
  open,
  onClose,
  current,
  onNavigate,
  onOpenSearch,
  theme,
  toggleTheme,
}: {
  open: boolean;
  onClose: () => void;
  current?: DocPage;
  onNavigate: (page: DocPage) => void;
  onOpenSearch: () => void;
  theme: "dark" | "light";
  toggleTheme: () => void;
}) {
  const drawerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (typeof document === "undefined" || !open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <>
      {open && (
        <div className="que-docs-page__drawer-backdrop" onClick={onClose} aria-hidden="true" />
      )}
      <div
        ref={drawerRef}
        className={`que-docs-page__drawer${open ? " que-docs-page__drawer--open" : ""}`}
        aria-hidden={!open}
        inert={!open}
        role="dialog"
        aria-modal={open || undefined}
        aria-label="Documentation navigation"
      >
        <div className="que-docs-page__drawer-head">
          <span className="que-docs-page__drawer-title">Documentation</span>
          <div className="que-docs-page__drawer-head-right">
            <button
              type="button"
              className="que-docs-page__theme-toggle"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            >
              {theme === "dark" ? (
                <Sun size={15} strokeWidth={2.2} />
              ) : (
                <Moon size={15} strokeWidth={2.2} />
              )}
            </button>
            <button
              type="button"
              className="que-docs-page__drawer-close"
              onClick={onClose}
              aria-label="Close documentation menu"
            >
              <X size={17} strokeWidth={2.4} />
            </button>
          </div>
        </div>
        <button
          type="button"
          className="que-docs-page__drawer-search"
          onClick={() => {
            onClose();
            onOpenSearch();
          }}
        >
          <Search size={14} strokeWidth={2.2} aria-hidden="true" /> Search documentation
        </button>
        <div className="que-docs-page__drawer-body">
          <DocsSidebar current={current} onNavigate={onNavigate} />
        </div>
      </div>
    </>
  );
}

/* ========================================================= root docs page */

export function QueDocsPage({
  articleSlug,
  unknownSlug,
  seo,
}: {
  articleSlug?: string;
  unknownSlug?: string;
  seo?: { title?: string; description?: string };
}) {
  const rootRef = useRef<HTMLElement>(null);
  const articleRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { theme, toggleTheme } = useDocTheme(rootRef);
  const page = articleSlug ? findPage(articleSlug) : undefined;

  useDocReveal(rootRef, [articleSlug, searchOpen]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onNavigate = (target: DocPage) => {
    navigate({ to: `/docs/${target.slug}` });
    window.scrollTo({ top: 0 });
    setDrawerOpen(false);
  };

  return (
    <section
      ref={rootRef}
      className={`que-flagship que-docs-page${theme === "dark" ? " que-docs--dark" : ""}`}
      data-que-page="docs"
      aria-label="QUE documentation"
    >
      <DocsSearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onOpenPage={(p) => {
          navigate({ to: `/docs/${p.slug}` });
          window.scrollTo({ top: 0 });
        }}
      />

      <DocsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        current={page}
        onNavigate={onNavigate}
        onOpenSearch={() => setSearchOpen(true)}
        theme={theme}
        toggleTheme={toggleTheme}
      />

      <div id="docs-content">
        {page ? (
          <DocsArticle
            slug={page.slug}
            theme={theme}
            toggleTheme={toggleTheme}
            onOpenSearch={() => setSearchOpen(true)}
            onOpenDrawer={() => setDrawerOpen(true)}
            onNavigate={onNavigate}
          />
        ) : (
          <DocsHome onOpenSearch={() => setSearchOpen(true)} unknownSlug={unknownSlug} />
        )}
      </div>
    </section>
  );
}
