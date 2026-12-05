/**
 * QUE — Documentation page ("the reading room of the same QUE website").
 *
 * A functional, searchable documentation hub with the same global flagship
 * shell as Home, Features, Why QUE, Booking Engine, Headless CMS and
 * Pricing: same nav, footer, tokens, typography, buttons, and motion
 * language. Everything in it — endpoints, headers, states, triggers,
 * waves, failure behavior — was verified against the real product before
 * writing (see docs capability inventory).
 *
 * Structure:
 *   /documentation        → landing hub (search, sections, quickstart path)
 *   /documentation?doc={slug} → document page (sidebar + article + TOC)
 * Single route — no new route files (vite circular-chunk bug).
 *
 * Dark/light theme: toggled and persisted in localStorage
 * ("que-docs-theme"); both themes stay inside the Signal Atlas palette.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  Command,
  Copy,
  CopyCheck,
  Info,
  Menu,
  Moon,
  Search,
  Sun,
  TriangleAlert,
  X,
} from "@/components/icons";
import { track } from "@/lib/analytics";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { createRevealTimeline, readMotionContext } from "@/lib/que-motion-choreography";
import {
  DOC_GROUPS,
  DOC_PAGES,
  DOC_PAGES as PAGES,
  DocBlock,
  DocPage,
  DocGroup,
} from "@/lib/que-docs-content";
gsap.registerPlugin(ScrollTrigger);

/* ----------------------------------------------------------------- helpers */

const THEME_KEY = "que-docs-theme";

function loadTheme(): "dark" | "light" {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem(THEME_KEY);
  return stored === "light" || stored === "dark" ? stored : "light";
}

function findPage(slug: string | undefined): DocPage | undefined {
  if (!slug) return undefined;
  return PAGES.find((p) => p.slug === slug);
}

function firstPageOf(group: DocGroup): DocPage | undefined {
  return PAGES.find((p) => p.group === group.id);
}

function neighbor(page: DocPage, direction: "prev" | "next"): DocPage | undefined {
  const idx = PAGES.findIndex((p) => p.slug === page.slug);
  if (idx < 0) return undefined;
  return PAGES[idx + (direction === "next" ? 1 : -1)];
}

function groupOf(page: DocPage): DocGroup | undefined {
  return DOC_GROUPS.find((g) => g.id === page.group);
}

/* -------------------------------------------------------------- search index */

interface SearchEntry {
  pageSlug: string;
  pageTitle: string;
  group: string;
  heading?: string;
  text: string;
  relevance: number;
}

function buildSearchIndex(): SearchEntry[] {
  const entries: SearchEntry[] = [];
  for (const page of DOC_PAGES) {
    entries.push({
      pageSlug: page.slug,
      pageTitle: page.title,
      group: groupOf(page)?.label ?? "",
      text: page.lede,
      relevance: 3,
    });
    for (const block of page.blocks) {
      if (block.kind === "h3") {
        entries.push({
          pageSlug: page.slug,
          pageTitle: page.title,
          group: groupOf(page)?.label ?? "",
          heading: block.text,
          text: "",
          relevance: 1,
        });
      } else if (block.kind === "p" || block.kind === "callout") {
        entries.push({
          pageSlug: page.slug,
          pageTitle: page.title,
          group: groupOf(page)?.label ?? "",
          heading: block.kind === "callout" ? block.title : undefined,
          text: block.text,
          relevance: 2,
        });
      } else if (block.kind === "code" && block.title) {
        entries.push({
          pageSlug: page.slug,
          pageTitle: page.title,
          group: groupOf(page)?.label ?? "",
          heading: block.title,
          text: block.code.slice(0, 120),
          relevance: 1,
        });
      } else if (block.kind === "table") {
        const text = [block.head.join(" "), ...block.rows.map((r) => r.join(" "))].join(" ");
        entries.push({
          pageSlug: page.slug,
          pageTitle: page.title,
          group: groupOf(page)?.label ?? "",
          text,
          relevance: 1,
        });
      }
    }
  }
  return entries;
}

function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s,;:.]+/)
    .filter((t) => t.length > 1);
}

function score(entry: SearchEntry, tokens: string[]): number {
  const text = (
    entry.heading ?? entry.pageTitle + " " + entry.group + " " + entry.text
  ).toLowerCase();
  let score = 0;
  for (const token of tokens) {
    if (entry.pageTitle.toLowerCase().includes(token)) score += 8;
    if ((entry.heading ?? "").toLowerCase().includes(token)) score += 5;
    if (entry.text.toLowerCase().includes(token)) score += 1;
  }
  return tokens.every((t) => text.includes(t)) ? score + entry.relevance : 0;
}

function searchDocs(query: string, limit = 8): { entry: SearchEntry; score: number }[] {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];
  const seen = new Set<string>();
  const top: { entry: SearchEntry; score: number }[] = [];
  for (const entry of INDEX) {
    const s = score(entry, tokens);
    if (s === 0) continue;
    if (seen.has(entry.pageSlug)) continue;
    seen.add(entry.pageSlug);
    top.push({ entry, score: s });
  }
  top.sort((a, b) => b.score - a.score);
  return top.slice(0, limit);
}

const INDEX: SearchEntry[] = buildSearchIndex();

/* ------------------------------------------------------------------ piece */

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
      <h2 id={`${label.split(" ")[0]}-title`}>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/* --------------------------------------------------------------- rendering */

function copyToClipboard(text: string) {
  if (typeof navigator === "undefined" || !navigator.clipboard) return false;
  navigator.clipboard.writeText(text).catch(() => {
    /* clipboard may be unavailable; ignore */
  });
  return true;
}

function CodeBlock({ block }: { block: Extract<DocBlock, { kind: "code" }> }) {
  const [copied, setCopied] = useState(false);
  const onCopy = () => {
    if (!copyToClipboard(block.code)) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
    track("docs_code_copy", { lang: block.lang, title: block.title ?? "" });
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
            <CopyCheck size={14} strokeWidth={2.4} />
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

/* ------------------------------------------------------------------ sidebar */

function SidebarNav({
  current,
  onNavigate,
}: {
  current?: DocPage;
  onNavigate: (page: DocPage) => void;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    for (const g of DOC_GROUPS) map[g.id] = true;
    return map;
  });

  return (
    <nav className="que-docs-page__sidebar-nav" aria-label="Documentation sections">
      {DOC_GROUPS.map((group) => {
        const pages = PAGES.filter((p) => p.group === group.id);
        const isOpen = open[group.id];
        const groupActive = current?.group === group.id;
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
                      <button
                        type="button"
                        className={`que-docs-page__sidebar-link${active ? " que-docs-page__sidebar-link--active" : ""}${groupActive && !active ? " que-docs-page__sidebar-link--group" : ""}`}
                        onClick={() => {
                          track("docs_sidebar_click", { slug: page.slug, group: group.id });
                          onNavigate(page);
                        }}
                      >
                        {page.title}
                      </button>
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

function SearchOverlay({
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
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  const results = useMemo(() => searchDocs(query), [query]);

  if (!open) return null;

  return (
    <div
      className="que-docs-page__overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Search documentation"
    >
      <div className="que-docs-page__overlay-backdrop" onClick={onClose} aria-hidden="true" />
      <div className="que-docs-page__overlay-panel">
        <div className="que-docs-page__overlay-head">
          <Search size={18} strokeWidth={2.4} aria-hidden="true" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search bookings, availability, reminders, API, webhooks, self-hosting…"
            aria-label="Search the documentation"
          />
          <button
            type="button"
            className="que-docs-page__overlay-close"
            onClick={onClose}
            aria-label="Close search"
          >
            <X size={16} strokeWidth={2.4} />
          </button>
        </div>
        <div className="que-docs-page__overlay-body">
          {query.length > 1 && results.length === 0 && (
            <div className="que-docs-page__overlay-empty">
              <p>No page covers “{query}” directly.</p>
              <p>
                Ask on the{" "}
                <Link to="/contact" onClick={onClose}>
                  contact page
                </Link>
                , or browse{" "}
                <Link to="/pricing" onClick={onClose}>
                  pricing
                </Link>{" "}
                and{" "}
                <Link to="/security" onClick={onClose}>
                  security
                </Link>{" "}
                for adjacent topics.
              </p>
            </div>
          )}
          {query.length > 1 && (
            <ul className="que-docs-page__overlay-results">
              {results.map(({ entry, score }) => {
                const page = findPage(entry.pageSlug);
                if (!page) return null;
                return (
                  <li
                    key={page.slug}
                    className={`que-docs-page__overlay-item que-docs-page__reveal`}
                  >
                    <button
                      type="button"
                      className="que-docs-page__overlay-item-btn"
                      onClick={() => {
                        track("docs_search_click", { slug: page.slug, query });
                        onOpenPage(page);
                        onClose();
                      }}
                    >
                      <span className="que-docs-page__overlay-item-text">
                        <span className="que-docs-page__overlay-item-title">{page.title}</span>
                        {entry.heading && (
                          <span className="que-docs-page__overlay-item-section">
                            {entry.heading}
                          </span>
                        )}
                        <span className="que-docs-page__overlay-item-group">{entry.group}</span>
                      </span>
                      <span className="que-docs-page__overlay-item-score" aria-hidden="true">
                        {score}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {query.length <= 1 && (
            <div className="que-docs-page__overlay-suggest">
              <p>
                Try: <em>slot not offered</em> · <em>webhook signature</em> ·{" "}
                <em>reminder waves</em> · <em>self-hosting</em> · <em>embed</em>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- TOC rail */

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
    return () => {
      observer.disconnect();
    };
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

/* ================================================================ page root */

export function QueDocumentationPage() {
  const search = useSearch({ from: "/documentation" }) as Record<string, unknown> | undefined;
  const docSlug = (search?.doc as string | undefined) ?? undefined;
  const page = findPage(docSlug);

  const [theme, setTheme] = useState<"dark" | "light">(loadTheme);
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const rootRef = useRef<HTMLElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  const articleRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    rootRef.current?.classList.toggle("que-docs--dark", theme === "dark");
    try {
      window.localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* storage unavailable — ignore */
    }
  }, [theme]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return undefined;
    const { reduced } = readMotionContext();
    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-docs-page__hero-title, .que-docs-page__hero-lede, .que-docs-page__hero-actions, .que-docs-page__hero-visual",
    );
    if (heroEls.length) {
      createRevealTimeline(heroEls, {
        delayMs: 120,
        staggerMs: 110,
        distancePx: 26,
        durationMs: 800,
      });
    }
    const intros = root.querySelectorAll<HTMLElement>(".que-docs-page__reveal");
    intros.forEach((el) => {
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
    return () => {
      ScrollTrigger.getAll().forEach((t) => t.kill());
    };
  }, [docSlug]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (typeof document === "undefined" || !drawerOpen) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  const navigateTo = (target: DocPage) => {
    const url = `/documentation?doc=${encodeURIComponent(target.slug)}`;
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", url);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }
    window.scrollTo({ top: 0 });
    setDrawerOpen(false);
  };

  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
    track("docs_theme_toggle", { to: theme === "dark" ? "light" : "dark" });
  };

  const group = page ? groupOf(page) : undefined;
  const prev = page ? neighbor(page, "prev") : undefined;
  const next = page ? neighbor(page, "next") : undefined;
  const quickstart = PAGES.find((p) => p.slug === "quickstart")!;

  return (
    <section
      ref={rootRef}
      className={`que-flagship que-docs-page${theme === "dark" ? " que-docs--dark" : ""}`}
      data-que-page="documentation"
      aria-label="QUE documentation"
    >
      <PublicSiteNav />

      <SearchOverlay
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onOpenPage={(p) => navigateTo(p)}
      />

      <div id="docs-content">
        {page ? (
          /* -------------------------------------------------------- article */
          <main className="que-docs-page__doc">
            <div className="que-docs-page__container que-flagship__container">
              {/* Top bar: home + theme + search */}
              <div className="que-docs-page__doc-top">
                <div className="que-docs-page__doc-top-left">
                  <a
                    className="que-docs-page__doc-home"
                    href="/documentation"
                    onClick={() => track("docs_home_click", { from: page.slug })}
                  >
                    <ArrowLeft size={14} strokeWidth={2.4} aria-hidden="true" />
                    <span>Documentation</span>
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
                    onClick={() => setSearchOpen(true)}
                    aria-label="Open search"
                  >
                    <Search size={15} strokeWidth={2.2} />
                    <span>Search</span>
                    <kbd className="que-docs-page__kbd">⌘K</kbd>
                  </button>
                  <button
                    type="button"
                    className="que-docs-page__drawer-toggle"
                    onClick={() => setDrawerOpen(true)}
                    aria-label="Open documentation menu"
                  >
                    <Menu size={17} strokeWidth={2.2} />
                  </button>
                </div>
              </div>

              <div className="que-docs-page__doc-layout">
                {/* Desktop sidebar */}
                <aside className="que-docs-page__doc-sidebar" aria-label="Section navigation">
                  <SidebarNav current={page} onNavigate={navigateTo} />
                </aside>

                {/* Article */}
                <article className="que-docs-page__article" ref={articleRef}>
                  <header className="que-docs-page__article-head">
                    <p className="que-flagship__eyebrow">
                      <span className="que-flagship__status-dot" aria-hidden="true" />
                      {group?.label.toUpperCase()} · UPDATED {page.updated.toUpperCase()}
                    </p>
                    <h1 className="que-docs-page__article-title que-docs-page__reveal">
                      {page.title}
                    </h1>
                    <p className="que-docs-page__article-lede">{page.lede}</p>
                    <p className="que-docs-page__article-meta">Owned by {page.owner}</p>
                  </header>
                  <div className="que-docs-page__article-body">{renderBlocks(page.blocks)}</div>

                  {/* Related */}
                  {page.related.length > 0 && (
                    <div className="que-docs-page__related">
                      <p className="que-docs-page__related-label">Related</p>
                      <ul>
                        {page.related.map((r) => {
                          const target = findPage(r.slug) ?? PAGES.find((p) => p.slug === r.slug);
                          return target ? (
                            <li key={target.slug}>
                              <button
                                type="button"
                                className="que-docs-page__related-link"
                                onClick={() => {
                                  track("docs_related_click", { slug: target.slug });
                                  navigateTo(target);
                                }}
                              >
                                {target.title}{" "}
                                <ArrowUpRight size={12} strokeWidth={2.6} aria-hidden="true" />
                              </button>
                            </li>
                          ) : null;
                        })}
                      </ul>
                    </div>
                  )}

                  {/* Prev / Next */}
                  <nav className="que-docs-page__neighbors" aria-label="Adjacent pages">
                    {prev ? (
                      <button
                        type="button"
                        className="que-docs-page__neighbor que-docs-page__neighbor--prev"
                        onClick={() => {
                          track("docs_prev_click", { slug: prev.slug });
                          navigateTo(prev);
                        }}
                      >
                        <ArrowLeft size={15} strokeWidth={2.4} aria-hidden="true" />
                        <span className="que-docs-page__neighbor-text">
                          <span className="que-docs-page__neighbor-label">Previous</span>
                          <span className="que-docs-page__neighbor-title">{prev.title}</span>
                        </span>
                      </button>
                    ) : (
                      <span />
                    )}
                    {next ? (
                      <button
                        type="button"
                        className="que-docs-page__neighbor que-docs-page__neighbor--next"
                        onClick={() => {
                          track("docs_next_click", { slug: next.slug });
                          navigateTo(next);
                        }}
                      >
                        <span className="que-docs-page__neighbor-text">
                          <span className="que-docs-page__neighbor-label">Next</span>
                          <span className="que-docs-page__neighbor-title">{next.title}</span>
                        </span>
                        <ArrowRight size={15} strokeWidth={2.4} aria-hidden="true" />
                      </button>
                    ) : (
                      <span />
                    )}
                  </nav>
                </article>

                {/* TOC rail */}
                <aside className="que-docs-page__doc-toc" aria-label="Table of contents">
                  <TableOfContents blocks={page.blocks} />
                </aside>
              </div>
            </div>

            {/* Closing CTA under the article */}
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
                  This documentation describes the product exactly as it is implemented. If a
                  behavior you expected is not here — or is here and does not match your deployment
                  — tell the team. Implementation questions start on the contact page.
                </p>
                <div className="que-docs-page__closing-actions">
                  <Link
                    className="que-flagship__secondary-button"
                    to="/contact"
                    onClick={() =>
                      track("cta_click", {
                        name: "ask_implementation_question",
                        page: "documentation_closing",
                      })
                    }
                  >
                    Ask an implementation question
                  </Link>
                  <Link
                    className="que-flagship__secondary-button"
                    to="/auth"
                    search={{ mode: "signup" }}
                    onClick={() =>
                      track("cta_click", { name: "open_app", page: "documentation_closing" })
                    }
                  >
                    Open the app
                  </Link>
                </div>
              </div>
            </section>
          </main>
        ) : (
          /* ---------------------------------------------------------- landing */
          <main className="que-docs-page__landing">
            {/* 1 — HERO */}
            <header className="que-flagship__hero que-docs-page__hero">
              <div className="que-flagship__container que-flagship__hero-grid que-docs-page__hero-grid">
                <div>
                  <p className="que-flagship__eyebrow">
                    <span className="que-flagship__status-dot" aria-hidden="true" />
                    DOCUMENTATION · VERIFIED AGAINST THE PRODUCT
                  </p>
                  <h1 className="que-docs-page__hero-title">
                    Everything you need to understand, configure, and{" "}
                    <span className="que-flagship__hero-accent">build with QUE.</span>
                  </h1>
                  <p className="que-docs-page__hero-lede">
                    A task-oriented reading room for the system behind every booking: what each
                    object is, how it behaves, what to check when it does not behave, and how to run
                    the whole stack privately with no vendor between you and your data.
                  </p>
                  <div className="que-docs-page__hero-actions">
                    <button
                      type="button"
                      className="que-flagship__primary-button"
                      onClick={() => {
                        track("docs_hero_search_open", {});
                        setSearchOpen(true);
                      }}
                    >
                      <Search size={16} strokeWidth={2.6} /> Search the documentation
                    </button>
                    <button
                      type="button"
                      className="que-flagship__secondary-button"
                      onClick={() => navigateTo(quickstart)}
                    >
                      Start with the quickstart <ArrowRight size={16} strokeWidth={2.6} />
                    </button>
                  </div>
                  <p className="que-docs-page__hero-caption">
                    Every page here describes verified behavior — endpoints, headers, states, and
                    failure modes copied from the implementation, not from a roadmap.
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
                      A live deployment answers with its own state — database check, latency,
                      uptime. Documentation is written at this level of honesty.
                    </p>
                  </div>
                </div>
              </div>
            </header>

            {/* 2 — AUDIENCE PATHS */}
            <Section id="paths">
              <SectionIntro
                label="01 · WHO YOU ARE"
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
                      first: PAGES.find((p) => p.slug === "booking-operations")!,
                    },
                    {
                      name: "Implementer",
                      job: "Deploying and self-hosting the stack",
                      pages: ["Architecture", "Environment", "Deployment"],
                      first: PAGES.find((p) => p.slug === "selfhost-architecture")!,
                    },
                    {
                      name: "Developer",
                      job: "Integrating, embedding, wiring events",
                      pages: ["API Surface", "Webhooks", "Embeds"],
                      first: PAGES.find((p) => p.slug === "api")!,
                    },
                    {
                      name: "Evaluator",
                      job: "Verifying isolation, failure, and trust",
                      pages: ["Tenant isolation", "Security controls", "Troubleshooting"],
                      first: PAGES.find((p) => p.slug === "tenant-isolation")!,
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
                      onClick={() => {
                        track("docs_path_click", { audience: path.name, slug: path.first.slug });
                        navigateTo(path.first);
                      }}
                    >
                      Start here <ArrowRight size={14} strokeWidth={2.6} />
                    </button>
                  </div>
                ))}
              </div>
            </Section>

            {/* 3 — SECTION CARDS */}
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
                  const first = firstPageOf(g);
                  const count = PAGES.filter((p) => p.group === g.id).length;
                  if (!first) return null;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      className="que-docs-page__card que-docs-page__reveal"
                      onClick={() => {
                        track("docs_card_click", { group: g.id, slug: first.slug });
                        navigateTo(first);
                      }}
                    >
                      <p className="que-docs-page__card-label">
                        {count} page{count === 1 ? "" : "s"}
                      </p>
                      <p className="que-docs-page__card-title">{g.label}</p>
                      <p className="que-docs-page__card-lede">{first.lede}</p>
                      <span className="que-docs-page__card-cta">
                        Open <ArrowRight size={13} strokeWidth={2.6} aria-hidden="true" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </Section>

            {/* 4 — VERIFIED ACCURACY */}
            <Section id="verified">
              <SectionIntro
                label="03 · WHY THIS IS TRUSTWORTHY"
                title={
                  <>
                    Written against the product,{" "}
                    <span className="que-flagship__hero-accent">not a roadmap.</span>
                  </>
                }
                lead="Every page in this documentation was built from a verified capability inventory: real routes, real data model, real failure behavior."
              />
              <div className="que-docs-page__verified">
                <div className="que-docs-page__verified-card">
                  <p className="que-docs-page__verified-name">Real endpoints</p>
                  <p>
                    The API Surface page lists endpoints that exist — embed script, token-based
                    booking operations, health, metrics, cron, inbound webhooks, SCIM — with their
                    real auth model and behavior.
                  </p>
                </div>
                <div className="que-docs-page__verified-card">
                  <p className="que-docs-page__verified-name">Real states</p>
                  <p>
                    Bookings move through the five states the database enforces. Reminders run the
                    three waves the orchestration contract defines. Triggers fire the set workflows
                    actually support.
                  </p>
                </div>
                <div className="que-docs-page__verified-card">
                  <p className="que-docs-page__verified-name">Real failure behavior</p>
                  <p>
                    Rate limiting denies when Redis is down. The Alertmanager sink refuses unsigned
                    alerts. Errors are typed, not generic 500s. Documentation tells you exactly what
                    each failure means.
                  </p>
                </div>
                <div className="que-docs-page__verified-card">
                  <p className="que-docs-page__verified-name">No invented features</p>
                  <p>
                    If a capability is not documented here, it is not currently shipped. Pages do
                    not promise; they describe. What exists tomorrow will be documented when it
                    exists.
                  </p>
                </div>
              </div>
            </Section>

            {/* 5 — CLOSING CTA */}
            <section
              className="que-flagship__closing que-docs-page__closing"
              aria-label="Start with QUE"
            >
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
                  Open the app to create your first service and verify your first booking, or tell
                  the team about your operation for an implementation conversation that starts from
                  your specifics.
                </p>
                <div className="que-docs-page__closing-actions">
                  <Link
                    className="que-flagship__primary-button"
                    to="/auth"
                    search={{ mode: "signup" }}
                    onClick={() =>
                      track("cta_click", { name: "open_app", page: "docs_landing_closing" })
                    }
                  >
                    Open the app
                  </Link>
                  <Link
                    className="que-flagship__secondary-button"
                    to="/contact"
                    onClick={() =>
                      track("cta_click", {
                        name: "ask_implementation_question",
                        page: "docs_landing_closing",
                      })
                    }
                  >
                    Ask an implementation question
                  </Link>
                  <Link
                    className="que-flagship__secondary-button"
                    to="/pricing"
                    onClick={() =>
                      track("cta_click", { name: "see_pricing", page: "docs_landing_closing" })
                    }
                  >
                    See pricing
                  </Link>
                </div>
              </div>
            </section>
          </main>
        )}

        {/* Mobile drawer */}
        {drawerOpen && (
          <div
            className="que-docs-page__drawer-backdrop"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
        )}
        <div
          ref={drawerRef}
          className={`que-docs-page__drawer${drawerOpen ? " que-docs-page__drawer--open" : ""}`}
          aria-hidden={!drawerOpen}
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
                onClick={() => setDrawerOpen(false)}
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
              setDrawerOpen(false);
              setSearchOpen(true);
            }}
          >
            <Search size={14} strokeWidth={2.2} aria-hidden="true" /> Search documentation
          </button>
          <div className="que-docs-page__drawer-body">
            <SidebarNav current={page} onNavigate={navigateTo} />
          </div>
        </div>
      </div>

      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </section>
  );
}
