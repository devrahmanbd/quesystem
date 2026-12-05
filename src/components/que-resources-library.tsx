/**
 * QUE Resources Library — HubSpot-grade resource hub surface
 *
 * A curated, browsable library (not a governance essay): featured picks,
 * topic tabs, a filterable guide grid, format definitions, a
 * resource-to-outcome map, and a real FAQ. Every card links to governed
 * editorial material; no fabricated downloads, no fake gated assets.
 *
 * Composition rules (Signal Atlas):
 *   - Mineral night (#07111f) dark sections; cool paper (#edf2f0) light sections.
 *   - Lime = booking/primary action; aqua = live/read state; violet = automation;
 *     coral = attention/next-step. Mono (JetBrains Mono) for labels/badges.
 *   - Sora display, Manrope body. No people, no stock photography.
 *   - Motion: one-shot reveals only (que-motion-choreography + GSAP ScrollTrigger).
 *   - Nav (PublicSiteNav) and footer (QueSiteFooter) untouched.
 *
 * @module src/components/que-resources-library
 */
import {
  ArrowRight,
  BookOpen,
  CheckSquare,
  Compass,
  Files,
  Search,
  SlidersHorizontal,
} from "@/components/icons";
import gsap from "gsap";
import { useEffect, useMemo, useRef, useState } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Link } from "@tanstack/react-router";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { track } from "@/lib/analytics";
import { createRevealTimeline, readMotionContext } from "@/lib/que-motion-choreography";
gsap.registerPlugin(ScrollTrigger);

/* ================================================================ data */
const CTA_START = "/pricing";
const CTA_TALK = "/contact";
const CTA_CHILD = (t: string) => track(t);

export type TopicId = "all" | "productivity" | "studios" | "clinics" | "multi-location";

export interface ResourceGuide {
  slug: string;
  title: string;
  excerpt: string;
  topic: TopicId;
  topicLabel: string;
  format: "Guide" | "Playbook" | "Checklist";
  formatAccent: "lime" | "aqua" | "violet";
  minutes: number;
  image: string;
  imageAlt: string;
  featured: boolean;
  outcome: string;
}

/** The governed editorial guides that power the library. Every slug is a
 *  real, existing /blog article — library cards are pointers, never fiction. */
export const RESOURCE_GUIDES: ResourceGuide[] = [
  {
    slug: "appointment-management-productivity",
    title: "How appointment management quietly decides your productivity",
    excerpt:
      "The silent failures inside a booking system, and the weekly loop that turns appointment management into a productivity engine.",
    topic: "productivity",
    topicLabel: "Productivity systems",
    format: "Guide",
    formatAccent: "lime",
    minutes: 19,
    image: "/marketing/og-appointment-management-productivity.png",
    imageAlt:
      "A week running as a four-part machine: enquiries answered, appointments confirmed, days delivered, evidence written.",
    featured: true,
    outcome: "Understand why the schedule — not the staff — sets the pace of the week",
  },
  {
    slug: "ten-minute-weekly-review",
    title: "The ten-minute weekly review: the smallest ritual that compounds",
    excerpt:
      "Five reads of the record, one written change, thirteen weeks. The smallest ritual a time-based business can run.",
    topic: "productivity",
    topicLabel: "Productivity systems",
    format: "Playbook",
    formatAccent: "aqua",
    minutes: 14,
    image: "/marketing/og-ten-minute-weekly-review.png",
    imageAlt: "A narrow weekly rhythm: five reads of the record ending in one written change.",
    featured: true,
    outcome: "Run a weekly operating ritual that turns evidence into policy",
  },
  {
    slug: "manual-scheduling-productivity-cost",
    title: "The productivity cost of manual scheduling, and how to remove it",
    excerpt:
      "A toll ledger for the hours manual scheduling leaks — and the removal path that closes them.",
    topic: "productivity",
    topicLabel: "Productivity systems",
    format: "Guide",
    formatAccent: "lime",
    minutes: 17,
    image: "/marketing/og-manual-scheduling-productivity-cost.png",
    imageAlt:
      "A tangle of interrupted signals narrowing through a calm rail into one kept promise.",
    featured: true,
    outcome: "Put a number on the hours the schedule leaks and see where they go",
  },
  {
    slug: "appointment-management-salons-studios",
    title: "Appointment management for salons and studios: a productivity playbook",
    excerpt:
      "Availability, buffers and turnovers, group bookings, and the no-show question — for the chair-and-room business.",
    topic: "studios",
    topicLabel: "Studios & salons",
    format: "Playbook",
    formatAccent: "aqua",
    minutes: 16,
    image: "/marketing/og-appointment-management-salons-studios.png",
    imageAlt: "A lattice of chairs, rooms and practitioners resolving into honest bookable slots.",
    featured: false,
    outcome: "Model chair and room capacity so every slot on the board is honest",
  },
  {
    slug: "appointment-management-clinics-medspas",
    title: "Appointment management for clinics and med spas: less admin, more care",
    excerpt:
      "Eligibility, room and equipment constraints, prep chains, and multi-step programs — scheduling as part of the care.",
    topic: "clinics",
    topicLabel: "Clinics & med spas",
    format: "Playbook",
    formatAccent: "aqua",
    minutes: 16,
    image: "/marketing/og-appointment-management-clinics-medspas.png",
    imageAlt:
      "Consultation states flowing into treatment eligibility, with the booking record as evidence.",
    featured: false,
    outcome: "Make the booking record part of the care pathway, not a sidebar",
  },
  {
    slug: "multi-location-appointment-control",
    title: "Multi-location appointment control: one standard, many fronts",
    excerpt:
      "Availability, policy versus exception, mobile staff, and the rollout sequence that keeps one standard alive.",
    topic: "multi-location",
    topicLabel: "Multi-location teams",
    format: "Guide",
    formatAccent: "lime",
    minutes: 15,
    image: "/marketing/og-multi-location-appointment-control.png",
    imageAlt: "Several site fronts resolving into one central computed model with a shared read.",
    featured: false,
    outcome: "Keep one operating standard readable across every location",
  },
];

const TOPICS: { id: TopicId; label: string }[] = [
  { id: "all", label: "All topics" },
  { id: "productivity", label: "Productivity" },
  { id: "studios", label: "Studios & salons" },
  { id: "clinics", label: "Clinics & med spas" },
  { id: "multi-location", label: "Multi-location" },
];

const FORMATS = [
  {
    name: "Guides",
    accent: "lime",
    body: "A structured read that takes one operating problem — availability, no-shows, manual scheduling cost — from first principles to a decision. Read when you want to understand before you configure.",
  },
  {
    name: "Playbooks",
    accent: "aqua",
    body: "A business-shaped route map: how a studio, clinic, or multi-location team should run appointment management given their real constraints — chairs, rooms, eligibility, and mobile staff.",
  },
  {
    name: "Checklists",
    accent: "violet",
    body: "A compact verification pass over the record: the questions to ask of your booking data before rollout, procurement, or a weekly review. Short enough to run, specific enough to act on.",
  },
];

const PATHS = [
  {
    id: "evaluating",
    label: "I'm evaluating booking software",
    body: "Understand the real cost of the schedule you have now, then read the procurement-grade guides.",
    start: [RESOURCE_GUIDES[2]],
    next: "/why-que",
    nextLabel: "Start at Why QUE",
  },
  {
    id: "rolling-out",
    label: "I'm rolling out a new workflow",
    body: "Map your service model first, then adopt the weekly ritual that keeps the record trustworthy.",
    start: [RESOURCE_GUIDES[1]],
    next: "/features",
    nextLabel: "Map it on Features",
  },
  {
    id: "running",
    label: "I run a booking-led team",
    body: "Keep one standard alive across chairs, rooms, and locations with the operating guides for your shape of business.",
    start: [RESOURCE_GUIDES[0], RESOURCE_GUIDES[4]],
    next: "/blog",
    nextLabel: "Open the Journal",
  },
];

export const FAQS = [
  {
    q: "What should I read first if I'm new to appointment management?",
    a: "Start with \u201cHow appointment management quietly decides your productivity\u201d. It defines the four-part weekly machine (enquiries, confirmations, delivery, evidence) that the rest of the library builds on, and it costs nineteen minutes.",
  },
  {
    q: "Are these resources specific to one industry?",
    a: "The core guides are industry-neutral, and the playbooks are written for specific operating shapes: studios and salons, clinics and med spas, and multi-location teams. Each playbook stays inside its business's real constraints rather than generic advice.",
  },
  {
    q: "Is there content for technical evaluators, not just operators?",
    a: "Yes. \u201cThe productivity cost of manual scheduling\u201d reads like a toll ledger an evaluator can use, and the /docs and /security surfaces carry the technical and trust material that a procurement review needs.",
  },
  {
    q: "How do the resources relate to the blog and the documentation?",
    a: "The Resources library points at governed editorial guides published on the Journal (/blog). Documentation (/docs) explains how the product works; resources help you prepare, compare, and decide before you configure.",
  },
  {
    q: "How often is the library updated?",
    a: "New guides land when there is a real operating question worth answering — the library is curated, not inflated. Every piece carries an author, a review date, and an evidence boundary, so stale material never pretends to be current.",
  },
];

const ACCENT_HEX: Record<string, string> = {
  lime: "#1877F2",
  aqua: "#0284C7",
  violet: "#7C3AED",
};

/* ================================================================ section */
function Section({
  id,
  accent,
  className,
  children,
}: {
  id?: string;
  accent: "dark" | "light";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={`que-flagship__section que-resources__section que-resources__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-resources__container">{children}</div>
    </section>
  );
}

function SectionIntro({
  label,
  title,
  lead,
  id,
}: {
  label: string;
  title: React.ReactNode;
  lead?: string;
  id?: string;
}) {
  return (
    <div className="que-flagship__section-intro que-resources__reveal">
      <p className="que-flagship__section-label">{label}</p>
      <h2 id={id ? `${id}-title` : undefined}>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/* ================================================================ card */
function FormatBadge({ format, accent }: { format: string; accent: string }) {
  const hex = ACCENT_HEX[accent] || "#1877F2";
  return (
    <span
      className="que-resources__badge"
      style={{
        color: hex,
        backgroundColor: `color-mix(in srgb, ${hex} 10%, transparent)`,
        borderColor: `color-mix(in srgb, ${hex} 28%, transparent)`,
      }}
    >
      {format.toUpperCase()}
    </span>
  );
}

function GuideCard({
  guide,
  index,
  onClick,
}: {
  guide: ResourceGuide;
  index: number;
  onClick: (slug: string) => void;
}) {
  return (
    <Link
      to="/blog/$slug"
      params={{ slug: guide.slug }}
      className="que-resources__card que-resources__reveal"
      data-guide={guide.slug}
      onClick={() => onClick(guide.slug)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") onClick(guide.slug);
      }}
    >
      <div className="que-resources__card-media">
        <img
          src={guide.image}
          alt={guide.imageAlt}
          loading={index < 3 ? "eager" : "lazy"}
          width={1200}
          height={630}
        />
        <span className="que-resources__card-media-kicker" aria-hidden="true">
          <BookOpen size={13} aria-hidden="true" />
          QUE JOURNAL
        </span>
      </div>
      <div className="que-resources__card-body">
        <div className="que-resources__card-meta">
          <FormatBadge format={guide.format} accent={guide.formatAccent} />
          <span className="que-resources__card-topic">{guide.topicLabel}</span>
          <span className="que-resources__card-minutes">{guide.minutes} min read</span>
        </div>
        <h3>{guide.title}</h3>
        <p>{guide.excerpt}</p>
        <span className="que-resources__card-cta">
          Read the {guide.format.toLowerCase()}
          <ArrowRight size={14} aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

/* ================================================================ page */
export function QueResourcesLibrary() {
  const rootRef = useRef<HTMLElement>(null);
  const [topic, setTopic] = useState<TopicId>("all");
  const [query, setQuery] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const { reduced } = readMotionContext();
    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-resources__hero-headline, .que-resources__hero-lede, .que-resources__hero-actions, .que-resources__hero-caption",
    );
    if (heroEls.length) {
      createRevealTimeline(heroEls, {
        delayMs: 120,
        staggerMs: 110,
        distancePx: 26,
        durationMs: 800,
      });
    }
    const reveals = root.querySelectorAll<HTMLElement>(".que-resources__reveal");
    reveals.forEach((el) => {
      gsap.set(el, { opacity: reduced ? 1 : 0, y: reduced ? 0 : 20 });
      gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: reduced ? 0 : 0.65,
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
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RESOURCE_GUIDES.filter((g) => {
      const topicMatch = topic === "all" || g.topic === topic;
      const textMatch =
        !q ||
        g.title.toLowerCase().includes(q) ||
        g.excerpt.toLowerCase().includes(q) ||
        g.topicLabel.toLowerCase().includes(q) ||
        g.format.toLowerCase().includes(q);
      return topicMatch && textMatch;
    });
  }, [topic, query]);

  const featured = RESOURCE_GUIDES.filter((g) => g.featured);
  const readClick = (slug: string) => CTA_CHILD(`resources_read_${slug}`);
  const pathClick = (id: string) => CTA_CHILD(`resources_path_${id}`);

  return (
    <div ref={rootRef} className="que-flagship que-resources">
      <PublicSiteNav />
      <main id="que-main-content" tabIndex={-1}>
        {/* ============ 01 HERO ============ */}
        <header className="que-flagship__hero que-resources__hero">
          <div className="que-flagship__container">
            <div className="que-resources__hero-grid">
              <div>
                <p className="que-flagship__eyebrow que-resources__eyebrow">
                  Resources · The Library
                </p>
                <h1 className="que-resources__hero-headline">
                  The resources library for teams that run on{" "}
                  <span className="que-resources__hero-accent">kept promises.</span>
                </h1>
                <p className="que-resources__hero-lede">
                  Governed guides and playbooks for booking-led operations. Each piece answers one
                  operating question, carries an author and a review date, and ends in a next action
                  — nothing here exists to fill a page.
                </p>
                <div className="que-resources__hero-actions">
                  <a
                    href="#library"
                    className="que-flagship__primary-button"
                    onClick={() => CTA_CHILD("resources_explore_library")}
                  >
                    Explore the library
                    <ArrowRight size={17} aria-hidden="true" />
                  </a>
                  <a
                    href="/why-que"
                    className="que-flagship__secondary-button"
                    onClick={() => CTA_CHILD("resources_why_que")}
                  >
                    Why QUE
                  </a>
                </div>
                <p className="que-flagship__hero-caption que-resources__hero-caption">
                  {RESOURCE_GUIDES.length} governed guides · productivity, studios, clinics,
                  multi-location · updated as the product moves
                </p>
              </div>
              <div className="que-resources__hero-visual" aria-hidden="true">
                <div className="que-resources__hero-deck">
                  {featured.map((g, i) => (
                    <div
                      key={g.slug}
                      className="que-resources__hero-card"
                      style={{
                        transform: `translateY(${i * 96}px) rotate(${i === 1 ? 1.4 : i === 2 ? -1.1 : 0}deg)`,
                        zIndex: 3 - i,
                      }}
                    >
                      <span
                        className="que-resources__hero-card-accent"
                        style={{ background: ACCENT_HEX[g.formatAccent] }}
                      />
                      <span className="que-resources__hero-card-title">{g.title}</span>
                      <span className="que-resources__hero-card-tag">{g.minutes} min</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* ============ 02 PATH BAND ============ */}
        <Section accent="light" id="paths">
          <SectionIntro
            label="CHOOSE A PATH"
            title={<>Three ways in, depending on what you're doing this week.</>}
          />
          <div className="que-resources__paths">
            {PATHS.map((p, i) => (
              <div
                key={p.id}
                className={`que-resources__path que-resources__path--${i + 1} que-resources__reveal`}
              >
                <p className="que-resources__path-label">PATH {String(i + 1).padStart(2, "0")}</p>
                <h3>{p.label}</h3>
                <p>{p.body}</p>
                <div className="que-resources__path-starts">
                  {p.start.map((g) => (
                    <Link
                      key={g.slug}
                      to="/blog/$slug"
                      params={{ slug: g.slug }}
                      className="que-resources__path-start"
                      onClick={() => pathClick(p.id)}
                    >
                      <BookOpen size={13} aria-hidden="true" />
                      {g.title}
                    </Link>
                  ))}
                </div>
                <a
                  href={p.next}
                  className="que-resources__path-next"
                  onClick={() => pathClick(`${p.id}_next`)}
                >
                  {p.nextLabel}
                  <ArrowRight size={13} aria-hidden="true" />
                </a>
              </div>
            ))}
          </div>
        </Section>

        {/* ============ 03 FEATURED ============ */}
        <Section accent="dark" id="featured">
          <SectionIntro
            label="FEATURED — WHERE MOST TEAMS SHOULD START"
            title={<>The three pieces that change how a team reads its own week.</>}
            lead="They answer the three questions we hear most: why does my team feel slower than the headcount suggests, what should I actually review each week, and what does the schedule cost me when it's manual?"
            id="featured"
          />
          <div className="que-resources__featured">
            {featured.map((g, i) => (
              <GuideCard key={g.slug} guide={g} index={i} onClick={readClick} />
            ))}
          </div>
        </Section>

        {/* ============ 04 LIBRARY ============ */}
        <Section accent="light" id="library">
          <SectionIntro
            label="THE FULL LIBRARY"
            title={<>Every guide, filterable in ten seconds.</>}
            id="library"
          />
          <div className="que-resources__controls que-resources__reveal">
            <div
              className="que-resources__topics"
              role="tablist"
              aria-label="Filter guides by topic"
            >
              {TOPICS.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  aria-selected={topic === t.id}
                  className={`que-resources__topic ${topic === t.id ? "que-resources__topic--active" : ""}`}
                  onClick={() => {
                    setTopic(t.id);
                    CTA_CHILD(`resources_topic_${t.id}`);
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <label className="que-resources__search" aria-label="Search guides">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                aria-label="Search resources"
                placeholder="Search guides, playbooks, checklists…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <span className="que-resources__count">
              <SlidersHorizontal size={13} aria-hidden="true" />
              {filtered.length} {filtered.length === 1 ? "result" : "results"}
            </span>
          </div>
          {filtered.length === 0 && (
            <div className="que-resources__empty">
              <Compass size={26} aria-hidden="true" />
              <p>
                Nothing matches <strong>{query || topic}</strong> in the library yet — the Journal
                and the Docs cover adjacent ground, or talk to us about the question you're holding.
              </p>
              <div className="que-resources__empty-actions">
                <a
                  href="/blog"
                  className="que-flagship__secondary-button"
                  onClick={() => CTA_CHILD("resources_empty_blog")}
                >
                  Open the Journal
                </a>
                <a
                  href={CTA_TALK}
                  className="que-flagship__primary-button"
                  onClick={() => CTA_CHILD("resources_empty_talk")}
                >
                  Talk to us
                  <ArrowRight size={15} aria-hidden="true" />
                </a>
              </div>
            </div>
          )}
          <div className="que-resources__grid">
            {filtered.map((g, i) => (
              <GuideCard key={g.slug} guide={g} index={i} onClick={readClick} />
            ))}
          </div>
        </Section>

        {/* ============ 05 FORMATS ============ */}
        <Section accent="dark" id="formats">
          <SectionIntro
            label="FORMATS — WHAT EACH PIECE IS FOR"
            title={<>A library is only useful if you know what you're picking up.</>}
            id="formats"
          />
          <div className="que-resources__formats">
            {FORMATS.map((f, i) => (
              <div
                key={f.name}
                className={`que-resources__format que-resources__format--${i + 1} que-resources__reveal`}
              >
                <span
                  className="que-resources__format-icon"
                  style={{
                    color: ACCENT_HEX[f.accent],
                    borderColor: `color-mix(in srgb, ${ACCENT_HEX[f.accent]} 42%, transparent)`,
                  }}
                >
                  {f.name === "Guides" ? (
                    <BookOpen size={20} />
                  ) : f.name === "Playbooks" ? (
                    <Compass size={20} />
                  ) : (
                    <CheckSquare size={20} />
                  )}
                </span>
                <h3>{f.name}</h3>
                <p>{f.body}</p>
              </div>
            ))}
          </div>
          <div className="que-resources__governance">
            <span className="que-resources__governance-chip">
              <Files size={13} aria-hidden="true" />
              GOVERNANCE NOTICE
            </span>
            <p>
              Every piece carries an author, a last-reviewed date, and an evidence boundary.
              Operational guidance is separated from product claims, illustrative examples are
              labeled, and nothing is published to inflate a counter. When the product moves, the
              library is reviewed — not preserved as archaeology.
            </p>
          </div>
        </Section>

        {/* ============ 06 OUTCOME MAP ============ */}
        <Section accent="light" id="outcomes">
          <SectionIntro
            label="FROM READING TO OPERATING"
            title={<>The map from a question to a working week.</>}
            id="outcomes"
          />
          <div className="que-resources__map">
            <div className="que-resources__map-step que-resources__reveal">
              <span className="que-resources__map-marker">01</span>
              <h3>Understand the cost</h3>
              <p>
                Before choosing anything, know what the current schedule costs: leaked hours,
                stalled enquiries, and the collisions nobody writes down.
              </p>
              <Link
                to="/blog/$slug"
                params={{ slug: "manual-scheduling-productivity-cost" }}
                className="que-resources__map-link"
                onClick={() => CTA_CHILD("resources_map_understand")}
              >
                The productivity cost of manual scheduling
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>
            <div className="que-resources__map-connector" aria-hidden="true" />
            <div className="que-resources__map-step que-resources__reveal">
              <span className="que-resources__map-marker">02</span>
              <h3>Map your shape</h3>
              <p>
                Studios, clinics, and multi-location teams fail differently. Pick the playbook
                written for your constraints — chairs, rooms, eligibility, or distributed staff.
              </p>
              <Link
                to="/features"
                className="que-resources__map-link"
                onClick={() => CTA_CHILD("resources_map_features")}
              >
                See how QUE models each shape
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>
            <div className="que-resources__map-connector" aria-hidden="true" />
            <div className="que-resources__map-step que-resources__reveal">
              <span className="que-resources__map-marker">03</span>
              <h3>Run the ritual</h3>
              <p>
                A trustworthy record plus a ten-minute weekly review is the whole operating loop.
                Small enough to survive a busy week, fixed enough to compound.
              </p>
              <Link
                to="/blog/$slug"
                params={{ slug: "ten-minute-weekly-review" }}
                className="que-resources__map-link"
                onClick={() => CTA_CHILD("resources_map_ritual")}
              >
                The ten-minute weekly review
                <ArrowRight size={13} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Section>

        {/* ============ 07 FAQ ============ */}
        <Section accent="dark" id="faq">
          <SectionIntro
            label="RESOURCE FAQ"
            title={<>What the library is, and how to get the most out of it.</>}
            id="faq"
          />
          <div className="que-resources__faq">
            {FAQS.map((f, i) => (
              <details key={i} className="que-resources__faq-item que-resources__reveal">
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* ============ 08 CLOSING ============ */}
        <section className="que-flagship__closing que-resources__closing">
          <div className="que-flagship__container">
            <div className="que-flagship__closing-inner">
              <div className="que-flagship__closing-copy">
                <p className="que-flagship__closing-label">WHAT'S NEXT</p>
                <h2>Read one guide. Run one week differently.</h2>
                <p>
                  The library stays useful only if it changes something. Pick the piece that matches
                  this week's hardest question, read it end to end, and let the record — not the
                  meeting — carry the answer.
                </p>
                <div className="que-flagship__closing-actions">
                  <a
                    href={CTA_START}
                    className="que-flagship__primary-button"
                    onClick={() => CTA_CHILD("resources_closing_start")}
                  >
                    Start with QUE
                    <ArrowRight size={17} aria-hidden="true" />
                  </a>
                  <a
                    href={CTA_TALK}
                    className="que-flagship__secondary-button"
                    onClick={() => CTA_CHILD("resources_closing_talk")}
                  >
                    Talk through your workflow
                  </a>
                </div>
              </div>
              <div className="que-resources__closing-visual" aria-hidden="true">
                <div className="que-resources__closing-rail">
                  <span className="que-resources__closing-chip">Week 1</span>
                  <span className="que-resources__closing-chip">Read · 19 min</span>
                  <span className="que-resources__closing-chip">Five reads</span>
                </div>
                <div className="que-resources__closing-rail">
                  <span className="que-resources__closing-chip">Week 13</span>
                  <span className="que-resources__closing-chip">13 written changes</span>
                  <span className="que-resources__closing-chip">One standard</span>
                </div>
                <p className="que-resources__closing-caption">
                  The smallest ritual that compounds — from the library, into the week.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>
      <QueSiteFooter />
    </div>
  );
}
