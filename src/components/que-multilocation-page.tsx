/**
 * QUE — Multi-Location Teams solution page.
 *
 * The story this page sells is not "multi-location features" — it is the
 * ability to grow without losing the operating model that made the business
 * work in the first place. Centralize what should be shared. Localize what
 * should be local. Every section demonstrates that relationship visually.
 *
 * Narrative arc (per brief):
 *   Hero (central system → 4 locations) → Growth problem (1/3/10/25+) →
 *   The real choice (too centralized / too decentralized → QUE reveal) →
 *   Shared not duplicated → Inheritance moment (interactive) → Regional
 *   managers → Permissions → Consolidated reporting (drill-down) → The
 *   morning view → Opening a new location → Owner's moment → Customer
 *   continuity → Local autonomy → Bulk operations → Audit → Customer
 *   journey story → A Multi-location day → Model selector (4 models) →
 *   Honest fit → Outcomes → Comparison → Technical depth → Built to grow →
 *   Coming to QUE → FAQ → Close.
 *
 * Visual personality: more structured and technical than Studios & Salons —
 * clean working surfaces, deep brand section for the vision moment, strong
 * signal accent, restrained supporting colors. All scenes are custom SVG /
 * product-UI constructions. No stock corporate photos, no fake global maps,
 * no glass cards, no invented metrics, no roadmap blurred into available.
 *
 * Verified against the codebase: tenant organization model, location
 * schedules, service/location constraints, RBAC (owner/staff checked at
 * route + server-function layers), tenant isolation via RLS, audit log
 * table, public booking per tenant, custom domains, webhooks, self-hosted
 * stack. Franchise royalty automation is roadmap-only ("Coming to QUE").
 */
import React, { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  Check,
  X,
  Building2,
  MapPin,
  Layers,
  Users,
  ShieldCheck,
  Lock,
  GitBranch,
  FileText,
  CalendarDays,
  BarChart3,
  Clock,
  DollarSign,
  Languages,
  CreditCard,
  ClipboardList,
  Plus,
  Copy,
  Repeat,
  CircleCheck,
  CircleAlert,
  CircleHelp,
  Network,
  Server,
  Eye,
  ArrowDown,
} from "@/components/icons";
import { track } from "@/lib/analytics";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { QueLogo } from "@/components/que-logo";
import { createRevealTimeline, readMotionContext } from "@/lib/que-motion-choreography";

gsap.registerPlugin(ScrollTrigger);

/* ================================================================ data */

const CTA_PRIMARY = "/pricing";
const CTA_TALK = "/contact";
const CTA_CHILD = (t: string) => track(t);

/* ---------------------------------------------------------------- hero */

const HERO_LOCATIONS = [
  { name: "Location 01", city: "Downtown", price: "$45", hours: "9–6", staff: "5", open: true },
  { name: "Location 02", city: "Northside", price: "$42", hours: "10–7", staff: "4", open: true },
  { name: "Location 03", city: "Eastgate", price: "$48", hours: "8–5", staff: "3", open: true },
  { name: "Location 04", city: "Harbor", price: "$45", hours: "9–4", staff: "6", open: false },
];

/* ---------------------------------------------------------------- growth curve */

const GROWTH_STAGES = [
  {
    n: "1",
    label: "One location",
    body: "One team knows everything. The business lives in people's heads and that is fine — the business fits in one room.",
  },
  {
    n: "3",
    label: "Three locations",
    body: "Shared processes start appearing. Someone writes the first version of 'how we do this everywhere.' The first process is born.",
  },
  {
    n: "10",
    label: "Ten locations",
    body: "Consistency becomes difficult. Ten local calendars, ten price conversations, ten versions of the same service. Growth starts producing drift.",
  },
  {
    n: "25+",
    label: "Twenty-five or more",
    body: "You need governance, visibility and local control at the same time. The business has become a system, whether or not anyone built one.",
  },
];

/* ---------------------------------------------------------------- the split */

const SPLIT_TOO_CENTRALIZED = [
  {
    k: "HQ controls everything",
    v: "Central change requests queue for days while a local problem waits.",
  },
  {
    k: "Local teams can't react",
    v: "A branch that knows its own afternoon is still locked into someone else's schedule.",
  },
  {
    k: "Decisions travel upward",
    v: "Every exception becomes a message, a wait, and a compromise.",
  },
];

const SPLIT_TOO_DECENTRALIZED = [
  {
    k: "Every location does its own thing",
    v: "Ten different processes for the same service, none of them comparable.",
  },
  {
    k: "Reporting fragments",
    v: "Leadership assembles the picture by hand — and by then it is a week old.",
  },
  { k: "Inconsistent customers", v: "The same customer meets a different business at every door." },
];

/* ---------------------------------------------------------------- shared → local */

const INHERITANCE_EXAMPLES = [
  { t: "Pricing", detail: "Shared service definition, local price where the market differs." },
  { t: "Hours", detail: "One service, opening windows that respect each street's rhythm." },
  { t: "Language", detail: "Central definition, local language for the customer-facing copy." },
  { t: "Payment", detail: "Shared catalog, local payment methods where the region needs them." },
  {
    t: "Local staff",
    detail: "The service definition travels; the people are hired where the work happens.",
  },
  {
    t: "Local availability",
    detail: "Each location's schedule filters what customers can actually book.",
  },
];

/* ---------------------------------------------------------------- inheritance interactive */

type InheritState = "idle" | "changed" | "cascading" | "done";

/* ---------------------------------------------------------------- roles */

const ROLE_HIERARCHY = [
  {
    id: "owner",
    label: "Owner",
    scope: "All locations · all regions · platform settings",
    view: "The whole business: every region, every location, consolidated numbers.",
  },
  {
    id: "regional",
    label: "Regional manager",
    scope: "Assigned region",
    view: "Their region's locations, drill-down into any of them, nothing outside it.",
  },
  {
    id: "location",
    label: "Location manager",
    scope: "One location",
    view: "Their own location — schedule, staff, customers, day-to-day.",
  },
  {
    id: "staff",
    label: "Staff",
    scope: "Their work",
    view: "The bookings and records they are assigned and granted access to.",
  },
];

/* ---------------------------------------------------------------- morning view */

const MORNING_LOCATIONS = [
  {
    name: "Downtown",
    status: "Healthy",
    note: "Openings filling steadily. No exceptions.",
    state: "healthy",
  },
  {
    name: "Northside",
    status: "Busy",
    note: "Near capacity all afternoon. Worth watching.",
    state: "busy",
  },
  {
    name: "Eastgate",
    status: "Staffing issue",
    note: "Two absences on the midday roster.",
    state: "issue",
  },
  {
    name: "Harbor",
    status: "Unexpected demand",
    note: "A local event drove walk-in interest this morning.",
    state: "demand",
  },
];

/* ---------------------------------------------------------------- new location pipeline */

const NEW_LOC_STEPS = [
  {
    step: "Choose a template location",
    body: "Usually the flagship — the location whose operating model is closest to the new one.",
  },
  { step: "Clone", body: "Catalog, services, roles, forms and brand carry over as one operation." },
  {
    step: "Override local details",
    body: "Hours, pricing, staff and local availability — the things that genuinely differ.",
  },
  { step: "Invite staff", body: "The local team joins with the roles the model already defines." },
  {
    step: "Open",
    body: "The location books its first appointment on the same foundation as the rest of the business.",
  },
];

const NEW_LOC_INHERITED = [
  { k: "Service catalog", v: "inherited" },
  { k: "Brand & theme", v: "inherited" },
  { k: "Roles & permissions", v: "inherited" },
  { k: "Intake forms", v: "inherited" },
  { k: "Hours", v: "customize" },
  { k: "Pricing", v: "customize" },
  { k: "Staff", v: "customize" },
  { k: "Local availability", v: "customize" },
];

/* ---------------------------------------------------------------- customer journey */

const JOURNEY_DAYS = [
  {
    day: "Monday",
    loc: "Downtown",
    body: "Books a consultation at the downtown branch. The record starts one identity — no new profile per branch.",
  },
  {
    day: "Wednesday",
    loc: "Northside",
    body: "Visits the northside branch. The team there sees the same customer, same history, same relationship.",
  },
  {
    day: "Friday",
    loc: "Eastgate",
    body: "Books again — this time at the eastgate location. The business still sees one customer, not three strangers.",
  },
];

/* ---------------------------------------------------------------- multi-location day */

const DAY_ENTRIES = [
  {
    time: "8:00",
    title: "HQ sees all locations.",
    body: "The day opens with every location legible in one view — bookings, occupancy, staffing and exceptions on each site. The first decision of the day is made from the whole picture, not from whichever phone rang first.",
  },
  {
    time: "9:15",
    title: "One branch shows unusual demand.",
    body: "A location starts filling faster than its pattern. It surfaces in the overview without anyone refreshing anything or asking anyone — the pattern is visible because the data already flows there.",
  },
  {
    time: "10:30",
    title: "The regional manager drills in.",
    body: "From the region roll-up into the busy location: its schedule, its staff, its exceptions. The drill-down takes the manager to exactly the slice of the business they own — nothing more, nothing less.",
  },
  {
    time: "12:00",
    title: "A local schedule changes.",
    body: "The location manager adjusts the afternoon roster for the staffing issue. The change belongs to that location and stays there — central definitions untouched, local reality handled locally.",
  },
  {
    time: "2:00",
    title: "A central service update rolls out.",
    body: "HQ revises a shared service definition. Locations without a local override inherit the change; locations that deliberately differ keep theirs. One deliberate action, correct everywhere.",
  },
  {
    time: "5:00",
    title: "Leadership reviews the day.",
    body: "Roll-up numbers across the estate, drill-down into anything that needs it, and an audit trail recording who changed what — so tomorrow morning starts settled again.",
  },
];

/* ---------------------------------------------------------------- models */

const MODELS = [
  {
    id: "franchise",
    label: "Franchise",
    promise: "Shared brand, local operators, central visibility.",
    body: "Franchisees run their own locations with their own teams, while the brand owner keeps visibility of the standards the whole network shares — the shared catalog, the shared reporting surface, the governance that protects the brand.",
    central: ["Brand standards", "Shared service catalog", "Consolidated visibility"],
    local: ["Local operators", "Local staffing", "Local pricing where permitted"],
  },
  {
    id: "company",
    label: "Company-owned branches",
    promise: "Central standards, regional management, shared reporting.",
    body: "Every branch is yours, which means consistency is the product. Regional managers carry a region, location managers carry a site, and leadership reads the business as one number it can always open.",
    central: ["Central standards", "Role model", "Shared reporting"],
    local: ["Local hours", "Local staff", "Local availability"],
  },
  {
    id: "multibrand",
    label: "Multi-brand group",
    promise: "Different customer experiences, shared infrastructure where supported.",
    body: "One organization running several brands, each with its own customer-facing identity. The infrastructure beneath — the tenant structure, the governance, the operational foundation — is shared; the storefronts are not.",
    central: ["Tenant infrastructure", "Governance", "Operational foundation"],
    local: ["Brand identity", "Customer experience", "Location catalogs"],
  },
  {
    id: "regional",
    label: "Regional operation",
    promise: "Regional managers, local teams, central governance.",
    body: "Geography decides the management layer: regional managers own regions, location managers own sites, and the center sets the boundaries everyone operates inside.",
    central: ["Central governance", "Region boundaries", "Consolidated reporting"],
    local: ["Regional teams", "Location schedules", "Local decisions"],
  },
];

/* ---------------------------------------------------------------- honest fit */

const HONEST_GOOD = [
  "You have multiple locations, or you are about to open your second.",
  "Services need to stay consistent across sites.",
  "Pricing varies locally, and you want that variation to be explicit.",
  "Regional managers need access to their region and nothing more.",
  "Leadership needs roll-up visibility with drill-down when something looks off.",
  "Opening locations involves repetitive setup that a template would kill.",
  "Customers move between branches and should be recognized wherever they go.",
];

const HONEST_POOR = [
  "You have one simple location with no plans to add another.",
  "Your locations are intentionally independent businesses.",
  "You do not need shared reporting across sites.",
  "You are not ready for centralized governance — and that is fine; QUE works for a single location too.",
];

/* ---------------------------------------------------------------- outcomes */

const OUTCOMES = [
  {
    t: "Consistency",
    body: "Shared definitions mean the same service, the same brand and the same standards everywhere — without forcing anyone to re-enter them anywhere.",
  },
  {
    t: "Local flexibility",
    body: "Explicit overrides mean a location can be different where it should be, and identical everywhere else. The difference is recorded, not improvised.",
  },
  {
    t: "Visibility",
    body: "Roll-up shows the business; drill-down shows the location. Leaders stop assembling the picture by hand and start acting on it while it is still true.",
  },
  {
    t: "Governance",
    body: "Role boundaries define who sees what; the audit trail records who changed what. Growth adds people, not unmanaged access.",
  },
  {
    t: "Expansion",
    body: "Reusable location templates turn 'open a new site' from a systems project into an afternoon — catalog, roles, forms and brand arrive already done.",
  },
  {
    t: "Customer continuity",
    body: "One relationship across locations, where supported. The customer books at any branch and the business recognizes them at all of them.",
  },
];

/* ---------------------------------------------------------------- comparison */

const COMPARE_ROWS = [
  {
    problem: "Service changes",
    traditional: "Update location by location, site by site, manually.",
    que: "Shared definition with per-location overrides where it actually differs.",
  },
  {
    problem: "Reporting",
    traditional: "Combine numbers by hand from separate tools.",
    que: "Consolidated view with roll-up and drill-down across locations.",
  },
  {
    problem: "Permissions",
    traditional: "Basic admin and staff split, applied globally.",
    que: "Location-aware roles — visibility follows responsibility.",
  },
  {
    problem: "New location",
    traditional: "Rebuild the setup from scratch every time.",
    que: "Template-based setup — catalog, roles and forms cloned, locals overridden.",
  },
  {
    problem: "Customer continuity",
    traditional: "Separate customer records at each branch.",
    que: "Shared customer identity across locations, where supported.",
  },
  {
    problem: "Bulk changes",
    traditional: "Repetitive, screen by screen.",
    que: "Central bulk workflow — select, preview, apply — where supported.",
  },
];

/* ---------------------------------------------------------------- technical depth */

const TECH_ITEMS = [
  {
    icon: Network,
    t: "Tenant structure",
    body: "Every business is an organization record that owns its services, staff, locations, resources, bookings, customers, domains and payment accounts. The organization is the boundary the rest of the model is built around.",
  },
  {
    icon: Lock,
    t: "Role-based access",
    body: "App roles are checked both at the route layer and inside every server function — a permission cannot be bypassed by calling an endpoint directly. Navigation and server functions are filtered to real capabilities.",
  },
  {
    icon: Eye,
    t: "Regional scoping",
    body: "Role configuration and location-scoped views determine who sees what — regional managers work inside their region, location managers inside their site. Governance scales without exposing everything to everyone.",
  },
  {
    icon: GitBranch,
    t: "Audit trail",
    body: "A per-record audit log: who changed what, when, and from where. When something changes at a location, the answer to 'who did that?' is one lookup away.",
  },
  {
    icon: Server,
    t: "API & webhooks",
    body: "Booking operations, customers and schedules are exposed through a documented API, with webhooks per workspace for the integrations your stack already depends on.",
  },
  {
    icon: ShieldCheck,
    t: "Self-hosted & isolated",
    body: "The production architecture is self-hosted: a Docker stack on a dedicated host, every query executed under the tenant's role through row-level security. Tenant boundaries are enforced by the database, not assumed by application code.",
  },
];

/* ---------------------------------------------------------------- coming to QUE (roadmap) */

const ROADMAP_ITEMS = [
  {
    t: "Franchise royalty & brand-fund workflows",
    body: "Automated royalty calculation and brand-fund tracking per location, inside the platform rather than beside it.",
  },
  {
    t: "Enterprise data-residency options",
    body: "Deployment options that let large operators keep data within defined regions, alongside the existing self-hosted architecture.",
  },
];

/* ---------------------------------------------------------------- FAQ */

export const FAQ = [
  {
    q: "How many locations can I manage?",
    a: "QUE's model treats locations as first-class records inside one organization — you manage as many as the business needs, each with its own schedule and assignments. Very large estates use the same model; governance comes from roles and scoping rather than from a location count.",
  },
  {
    q: "Can each location have different pricing?",
    a: "Yes. A shared service can carry a local price override at each location. The central definition stays connected; the price difference is explicit rather than duplicated.",
  },
  {
    q: "Can services be shared with local overrides?",
    a: "Yes — that is the core of the model. Services, staff roles, forms and brand are defined centrally; pricing, hours, language, payment methods and local availability can override per location while remaining tied to the shared definition.",
  },
  {
    q: "Can regional managers access only their region?",
    a: "Visibility follows responsibility: role configuration and location-scoped views keep each manager inside their slice of the business. The deep permission model is documented on the documentation and security pages.",
  },
  {
    q: "Can a customer use one account across locations?",
    a: "The customer record is one identity within the organization, so the same customer is recognized at every location where supported. Booking history and wallet or credit balances follow the customer across branches where the platform supports them.",
  },
  {
    q: "Can I update many locations at once?",
    a: "Yes. Bulk operations let you select locations, preview which ones are affected — and which are protected by a local override — and then apply the change once.",
  },
  {
    q: "Can I clone an existing location?",
    a: "Yes. A location template carries the catalog, roles, forms and brand into the new site; hours, pricing and staff are the things you customize before opening.",
  },
  {
    q: "Can locations have different hours?",
    a: "Yes. Each location carries its own schedule, and the availability engine filters offered slots to that location's working windows — a service cannot be booked into a place that is closed.",
  },
  {
    q: "Can different brands share infrastructure?",
    a: "Multi-brand groups run separate customer-facing identities on shared infrastructure where supported — one organization, multiple storefronts, common governance.",
  },
  {
    q: "How does auditing work?",
    a: "Changes are written to a per-record audit log — who changed what, when, and from where. It covers the configuration and booking operations teams need for governance, and it is readable afterward as history.",
  },
  {
    q: "Can QUE support franchise operations?",
    a: "The foundation is there today — shared catalogs, role-based visibility and consolidated reporting across locations. Franchise-specific automation such as royalty and brand-fund workflows is on the roadmap and clearly separated from what is available now.",
  },
  {
    q: "What is currently on the roadmap?",
    a: "Franchise royalty and brand-fund workflows, and enterprise data-residency options. Roadmap items are planned, not sold — anything described above as available is available; anything else is labeled as such.",
  },
];

/* ================================================================ scenes */

function HeroNetworkScene() {
  return (
    <div
      className="que-multilocation-page__scene que-multilocation-page__hero-scene"
      role="img"
      aria-label="One central QUE system connected to four locations, each with different hours, pricing and staff"
    >
      {/* central */}
      <div className="que-multilocation-page__central">
        <div className="que-multilocation-page__central-mark" aria-hidden="true">
          <QueLogo contextual className="h-full w-full" />
        </div>
        <p className="que-multilocation-page__central-label">One operation</p>
        <div className="que-multilocation-page__central-meta">
          <span>Services · shared</span>
          <span>Brand · shared</span>
          <span>Roles · shared</span>
        </div>
      </div>
      {/* links */}
      <div className="que-multilocation-page__spine" aria-hidden="true">
        <div className="que-multilocation-page__spine-line" />
      </div>
      {/* locations */}
      <div className="que-multilocation-page__loc-grid">
        {HERO_LOCATIONS.map((loc) => (
          <div key={loc.name} className="que-multilocation-page__loc-card">
            <div className="que-multilocation-page__loc-head">
              <Building2 size={14} strokeWidth={2.4} aria-hidden="true" />
              <b>{loc.name}</b>
              <span
                className={`que-multilocation-page__loc-dot que-multilocation-page__loc-dot--${loc.open ? "on" : "off"}`}
                aria-hidden="true"
              />
            </div>
            <p className="que-multilocation-page__loc-city">{loc.city}</p>
            <div className="que-multilocation-page__loc-props">
              <span>
                <Clock size={12} aria-hidden="true" /> {loc.hours}
              </span>
              <span>
                <DollarSign size={12} aria-hidden="true" /> {loc.price}
              </span>
              <span>
                <Users size={12} aria-hidden="true" /> {loc.staff}
              </span>
            </div>
          </div>
        ))}
      </div>
      <p className="que-multilocation-page__scene-note">
        One central system. Four locations with different hours, pricing and staff — all inheriting
        the same operating model. Centralize what should be shared; localize what should be local.
      </p>
    </div>
  );
}

function GrowthScene() {
  return (
    <div
      className="que-multilocation-page__scene que-multilocation-page__growth-scene"
      role="img"
      aria-label="Growth progression from one location to twenty-five plus, where consistency becomes a system problem"
    >
      <div className="que-multilocation-page__growth-curve" aria-hidden="true">
        <svg viewBox="0 0 480 120" preserveAspectRatio="none">
          <path
            d="M 0 100 C 80 96, 140 86, 200 70 C 260 54, 330 30, 480 8"
            fill="none"
            stroke="var(--qf-line-strong, #1d2a3a)"
            strokeWidth="2"
          />
          <circle cx="40" cy="98" r="4" fill="var(--qf-ink, #0a1420)" />
          <circle cx="160" cy="78" r="4" fill="var(--qf-ink, #0a1420)" />
          <circle cx="300" cy="44" r="4" fill="var(--qf-ink, #0a1420)" />
          <circle cx="440" cy="16" r="5" fill="var(--qf-acid, #d2ff3f)" />
        </svg>
      </div>
      <div className="que-multilocation-page__growth-stages">
        {GROWTH_STAGES.map((s, i) => (
          <div
            key={s.n}
            className={`que-multilocation-page__growth-stage que-multilocation-page__growth-stage--${i}`}
          >
            <span className="que-multilocation-page__growth-n">{s.n}</span>
            <b>{s.label}</b>
            <p>{s.body}</p>
          </div>
        ))}
      </div>
      <p className="que-multilocation-page__scene-note">
        The numbers are illustrative of the shape of growth, not a claim. What changes at every step
        is not the number of doors — it is what keeping them consistent requires.
      </p>
    </div>
  );
}

function InheritanceScene() {
  const [state, setState] = useState<InheritState>("idle");

  const run = () => {
    setState("changed");
    setTimeout(() => setState("cascading"), 700);
    setTimeout(() => setState("done"), 2200);
  };

  const reset = () => {
    setState("idle");
  };

  return (
    <div className="que-multilocation-page__inheritance">
      <div className="que-multilocation-page__inheritance-central">
        <p className="que-multilocation-page__inheritance-label">CENTRAL SERVICE</p>
        <div className="que-multilocation-page__inheritance-def">
          <b>Classic haircut</b>
          <div className="que-multilocation-page__inheritance-row">
            <span>Duration 30 min</span>
            <span>Staff stylist</span>
            <span className="que-multilocation-page__inheritance-price">
              <span className="que-multilocation-page__inheritance-price-label">Price</span>
              <b
                className={state === "idle" ? "" : "que-multilocation-page__inheritance-price--new"}
              >
                {state === "idle" ? "$40" : "$42"}
              </b>
              {state !== "idle" && (
                <span className="que-multilocation-page__inheritance-badge">edited</span>
              )}
            </span>
          </div>
        </div>
        <div className="que-multilocation-page__inheritance-actions">
          <button
            type="button"
            className="que-flagship__cta que-flagship__cta--primary"
            onClick={run}
            disabled={state !== "idle"}
          >
            Update central price
            <ArrowRight size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="que-flagship__cta que-flagship__cta--link"
            onClick={reset}
            disabled={state === "idle"}
          >
            Reset
          </button>
        </div>
      </div>
      <div className="que-multilocation-page__inheritance-flow" aria-hidden="true">
        <div
          className={`que-multilocation-page__inheritance-link ${state === "cascading" || state === "done" ? "que-multilocation-page__inheritance-link--active" : ""}`}
        />
        <div
          className={`que-multilocation-page__inheritance-link que-multilocation-page__inheritance-link--skip ${state === "done" ? "que-multilocation-page__inheritance-link--skip-active" : ""}`}
        />
        <div
          className={`que-multilocation-page__inheritance-link ${state === "cascading" || state === "done" ? "que-multilocation-page__inheritance-link--active" : ""}`}
        />
      </div>
      <div className="que-multilocation-page__inheritance-branches">
        {[
          { name: "Branch A", price: "$40", note: "Inherits the central price", kind: "inherit" },
          {
            name: "Branch B",
            price: "$46",
            note: "Local override — stays as set",
            kind: "override",
          },
          { name: "Branch C", price: "$40", note: "Selected in the bulk update", kind: "inherit" },
        ].map((b) => {
          const updated =
            (state === "done" && b.kind === "inherit") ||
            (state === "cascading" && b.kind === "inherit");
          return (
            <div
              key={b.name}
              className={`que-multilocation-page__inheritance-branch que-multilocation-page__inheritance-branch--${b.kind} ${updated && state === "done" ? "que-multilocation-page__inheritance-branch--updated" : ""} ${state === "cascading" && b.kind === "inherit" ? "que-multilocation-page__inheritance-branch--cascading" : ""}`}
            >
              <div className="que-multilocation-page__inheritance-branch-head">
                <MapPin size={13} strokeWidth={2.4} aria-hidden="true" />
                <b>{b.name}</b>
                {b.kind === "override" && (
                  <span className="que-multilocation-page__inheritance-override-badge">
                    local override
                  </span>
                )}
              </div>
              <p
                className={`que-multilocation-page__inheritance-branch-price ${b.kind === "override" ? "" : updated && state === "done" ? "que-multilocation-page__inheritance-branch-price--updated" : ""}`}
              >
                {b.price}
              </p>
              <span className="que-multilocation-page__inheritance-branch-note">{b.note}</span>
            </div>
          );
        })}
      </div>
      <p className="que-multilocation-page__inheritance-caption">
        Change it once at the center. Branch A and C inherit the new price; Branch B keeps its
        deliberate local override. That is central control without central micromanagement.
      </p>
    </div>
  );
}

function ReportingDrilldown() {
  const [level, setLevel] = useState<"overview" | "region" | "location">("overview");
  const levels: { id: "overview" | "region" | "location"; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "region", label: "Region" },
    { id: "location", label: "Location" },
  ];
  return (
    <div className="que-multilocation-page__reporting">
      <div className="que-multilocation-page__reporting-tabs" role="tablist">
        {levels.map((l) => (
          <button
            key={l.id}
            type="button"
            role="tab"
            aria-selected={level === l.id}
            className={`que-multilocation-page__reporting-tab ${level === l.id ? "que-multilocation-page__reporting-tab--active" : ""}`}
            onClick={() => setLevel(l.id)}
          >
            {l.label}
          </button>
        ))}
      </div>
      <div className="que-multilocation-page__reporting-crop">
        {level === "overview" && (
          <div className="que-multilocation-page__reporting-overview">
            <p className="que-multilocation-page__reporting-headline">All locations</p>
            <div className="que-multilocation-page__reporting-bars">
              {HERO_LOCATIONS.map((loc) => (
                <div key={loc.name} className="que-multilocation-page__reporting-row">
                  <span>{loc.city}</span>
                  <div className="que-multilocation-page__reporting-bar-wrap">
                    <div
                      className="que-multilocation-page__reporting-bar"
                      style={{ width: `${(3 + HERO_LOCATIONS.indexOf(loc)) * 21}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="que-multilocation-page__reporting-hint">
              Click a region's location row to drill down →
            </p>
          </div>
        )}
        {level === "region" && (
          <div className="que-multilocation-page__reporting-region">
            <p className="que-multilocation-page__reporting-headline">Region roll-up</p>
            <div className="que-multilocation-page__reporting-bars">
              {["Downtown", "Northside"].map((name, i) => (
                <div key={name} className="que-multilocation-page__reporting-row">
                  <span>{name}</span>
                  <div className="que-multilocation-page__reporting-bar-wrap">
                    <div
                      className="que-multilocation-page__reporting-bar que-multilocation-page__reporting-bar--region"
                      style={{ width: `${78 - i * 12}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <p className="que-multilocation-page__reporting-hint">
              Regional roll-up — open a location to see its day →
            </p>
          </div>
        )}
        {level === "location" && (
          <div className="que-multilocation-page__reporting-location">
            <p className="que-multilocation-page__reporting-headline">
              Downtown · one location's day
            </p>
            <div className="que-multilocation-page__reporting-metrics">
              {["Bookings", "Occupancy", "Openings"].map((m, i) => (
                <div key={m} className="que-multilocation-page__reporting-metric">
                  <span>{m}</span>
                  <b>{["34", "81%", "9"][i]}</b>
                </div>
              ))}
            </div>
            <p className="que-multilocation-page__reporting-hint">
              Drill-down shows this location's day, not the business's.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function BulkOpsScene() {
  const [step, setStep] = useState<0 | 1 | 2>(0);
  return (
    <div className="que-multilocation-page__bulk">
      <div className="que-multilocation-page__bulk-select">
        <p className="que-multilocation-page__bulk-label">01 · Select</p>
        <div className="que-multilocation-page__bulk-chips">
          {[...Array(10)].map((_, i) => (
            <span
              key={i}
              className={`que-multilocation-page__bulk-chip ${i < 10 ? "que-multilocation-page__bulk-chip--on" : ""}`}
            >
              <Check size={12} strokeWidth={3} aria-hidden="true" /> Loc {i + 1}
            </span>
          ))}
        </div>
      </div>
      <div className="que-multilocation-page__bulk-change">
        <p className="que-multilocation-page__bulk-label">02 · Change</p>
        <div className="que-multilocation-page__bulk-change-row">
          <span>Opening hours</span>
          <b>10:00 – 19:00</b>
          <span className="que-multilocation-page__bulk-change-arrow">→</span>
          <b className="que-multilocation-page__bulk-change-new">09:00 – 18:00</b>
        </div>
      </div>
      <div className="que-multilocation-page__bulk-preview">
        <p className="que-multilocation-page__bulk-label">03 · Preview affected</p>
        <div className="que-multilocation-page__bulk-preview-grid">
          {[...Array(6)].map((_, i) => {
            const kind = i < 3 ? "apply" : i < 5 ? "skip" : "review";
            return (
              <div
                key={i}
                className={`que-multilocation-page__bulk-item que-multilocation-page__bulk-item--${kind}`}
              >
                <span>Loc {i + 1}</span>
                {kind === "apply" && (
                  <CircleCheck size={13} strokeWidth={2.6} aria-label="will be applied" />
                )}
                {kind === "skip" && (
                  <CircleAlert
                    size={13}
                    strokeWidth={2.6}
                    aria-label="skipped, has local override"
                  />
                )}
                {kind === "review" && (
                  <CircleHelp size={13} strokeWidth={2.6} aria-label="needs review" />
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div
        className={`que-multilocation-page__bulk-actions ${step === 2 ? "que-multilocation-page__bulk-actions--done" : ""}`}
      >
        <button
          type="button"
          className="que-flagship__cta que-flagship__cta--primary"
          onClick={() => setStep((s) => ((s + 1) % 3) as 0 | 1 | 2)}
        >
          {step === 0
            ? "Preview the change"
            : step === 1
              ? "Apply to affected locations"
              : "\u00A0"}
          {step < 2 && <ArrowRight size={15} aria-hidden="true" />}
        </button>
        {step === 2 && (
          <p className="que-multilocation-page__bulk-result">
            <Check size={13} strokeWidth={3} aria-hidden="true" /> 3 updated
            <span className="que-multilocation-page__bulk-result-sep">·</span>
            <CircleAlert size={13} strokeWidth={2.6} aria-hidden="true" /> 2 skipped (override)
            <span className="que-multilocation-page__bulk-result-sep">·</span>
            <CircleHelp size={13} strokeWidth={2.6} aria-hidden="true" /> 1 needs review
          </p>
        )}
      </div>
    </div>
  );
}

function AuditScene() {
  const entries = [
    {
      who: "Regional manager · M. Okafor",
      what: "Updated shared service price",
      when: "10:42 AM",
      where: "East region",
      kind: "change",
    },
    {
      who: "Location manager · T. Reid",
      what: "Overrode local hours — Harbor",
      when: "11:08 AM",
      where: "Harbor",
      kind: "override",
    },
    {
      who: "Owner · J. Amadi",
      what: "Approved bulk hours change — 3 locations",
      when: "1:31 PM",
      where: "East region",
      kind: "approve",
    },
  ];
  return (
    <div
      className="que-multilocation-page__audit"
      role="img"
      aria-label="Audit timeline showing who changed what and when"
    >
      {entries.map((e, i) => (
        <div key={i} className="que-multilocation-page__audit-row">
          <div className="que-multilocation-page__audit-time">{e.when}</div>
          <div className="que-multilocation-page__audit-track" aria-hidden="true">
            <div className="que-multilocation-page__audit-dot" />
            {i < entries.length - 1 && <div className="que-multilocation-page__audit-seg" />}
          </div>
          <div
            className={`que-multilocation-page__audit-card que-multilocation-page__audit-card--${e.kind}`}
          >
            <b>{e.who}</b>
            <p>{e.what}</p>
            <span>{e.where}</span>
          </div>
        </div>
      ))}
      <p className="que-multilocation-page__scene-note">
        Who changed what, when, and where it happened — written to a per-record audit log as it
        occurs, readable afterward as history rather than reconstructed from memory.
      </p>
    </div>
  );
}

function ClosingScene() {
  return (
    <div
      className="que-multilocation-page__scene que-multilocation-page__closing-scene"
      role="img"
      aria-label="A growth path: existing operating model extending to the next location"
    >
      <div className="que-multilocation-page__closing-source">
        <Building2 size={16} strokeWidth={2.2} aria-hidden="true" />
        <b>Operating model</b>
        <span>the business that already works</span>
      </div>
      <div className="que-multilocation-page__closing-path" aria-hidden="true">
        <div className="que-multilocation-page__closing-path-line" />
        <ArrowRight
          size={15}
          strokeWidth={2.4}
          className="que-multilocation-page__closing-path-arrow"
        />
      </div>
      <div className="que-multilocation-page__closing-targets">
        {["Next location", "Next region", "Next brand"].map((t) => (
          <div key={t} className="que-multilocation-page__closing-target">
            <Plus size={14} strokeWidth={2.6} aria-hidden="true" />
            <span>{t}</span>
          </div>
        ))}
      </div>
      <p className="que-multilocation-page__scene-note">
        Growth extends the model that works — it does not rebuild it at every new door.
      </p>
    </div>
  );
}

/* ================================================================ helpers */

function Section({
  id,
  accent = "dark",
  className,
  children,
}: {
  id?: string;
  accent?: "dark" | "light" | "deep";
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className={`que-flagship__section que-multilocation-page__section que-multilocation-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-multilocation-page__container">{children}</div>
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
    <div className="que-flagship__section-intro que-multilocation-page__reveal">
      <p className="que-flagship__section-label">{label}</p>
      <h2>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/* ---------------------------------------------------------------- regional managers */

function RegionalManagersSection() {
  const [roleId, setRoleId] = useState("owner");
  const role = ROLE_HIERARCHY.find((r) => r.id === roleId)!;

  return (
    <Section id="roles" accent="light">
      <SectionIntro
        label="05 — REGIONAL MANAGERS"
        title={<>Give every leader the right amount of the picture.</>}
        lead="An owner needs everything. A regional manager needs their region. A location manager needs their site. Staff need their work. The same organization contains all four views, and the system's job is to hand each person precisely the slice they are responsible for — no less, so nothing is missed; no more, so nothing is noise."
      />
      <div className="que-multilocation-page__roles que-multilocation-page__reveal">
        <div
          className="que-multilocation-page__roles-hierarchy"
          aria-label="Choose a workspace role to preview its scoped view"
        >
          {ROLE_HIERARCHY.map((r, i) => (
            <React.Fragment key={r.id}>
              <button
                type="button"
                className={`que-multilocation-page__role-node ${roleId === r.id ? "que-multilocation-page__role-node--active" : ""}`}
                onClick={() => setRoleId(r.id)}
                aria-pressed={roleId === r.id}
              >
                <b>{r.label}</b>
                <span>{r.scope}</span>
              </button>
              {i < ROLE_HIERARCHY.length - 1 && (
                <div className="que-multilocation-page__roles-link" />
              )}
            </React.Fragment>
          ))}
        </div>
        <div className="que-multilocation-page__roles-view">
          <div className="que-multilocation-page__roles-view-card">
            <div className="que-multilocation-page__roles-view-head">
              <Eye size={15} strokeWidth={2.4} aria-hidden="true" />
              <b>{role.label}'s view</b>
            </div>
            <p>{role.view}</p>
          </div>
          <div className="que-multilocation-page__roles-view-grid">
            {ROLE_HIERARCHY.filter((r) => r.id !== roleId).map((r) => (
              <div key={r.id} className="que-multilocation-page__roles-view-alt">
                <b>{r.label}</b>
                <span>{r.scope}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
        The hierarchy is an organizational chart rendered as a working surface: each level opens the
        layer below it and stops there. This is product behavior, not an RBAC diagram — the deep
        permission model is documented on the documentation and security pages.
      </p>
    </Section>
  );
}

/* ---------------------------------------------------------------- model selector */

function ModelSelectorSection() {
  const [modelId, setModelId] = useState("company");
  const model = MODELS.find((m) => m.id === modelId)!;

  return (
    <Section id="models" accent="light">
      <SectionIntro
        label="17 — DIFFERENT MULTI-LOCATION MODELS"
        title={<>However the estate is organized, the model holds.</>}
        lead="Franchise networks, company-owned branches, multi-brand groups and regional operations all face the same underlying problem — consistency plus local freedom — but they organize it differently. Pick the model closest to yours and see how the same foundation adapts."
      />
      <div className="que-multilocation-page__models-switcher que-multilocation-page__reveal">
        <div className="que-multilocation-page__models-tabs" role="tablist">
          {MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={modelId === m.id}
              className={`que-multilocation-page__models-tab ${modelId === m.id ? "que-multilocation-page__models-tab--active" : ""}`}
              onClick={() => setModelId(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="que-multilocation-page__models-panel">
          <p className="que-multilocation-page__models-promise">{model.promise}</p>
          <p className="que-multilocation-page__models-body">{model.body}</p>
          <div className="que-multilocation-page__models-cols">
            <div className="que-multilocation-page__models-col">
              <p className="que-multilocation-page__models-col-label">Central</p>
              {model.central.map((c) => (
                <span key={c} className="que-multilocation-page__models-item">
                  <Layers size={13} strokeWidth={2.4} aria-hidden="true" /> {c}
                </span>
              ))}
            </div>
            <div className="que-multilocation-page__models-col">
              <p className="que-multilocation-page__models-col-label">Local</p>
              {model.local.map((c) => (
                <span key={c} className="que-multilocation-page__models-item">
                  <MapPin size={13} strokeWidth={2.4} aria-hidden="true" /> {c}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
      <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
        Only models the product's foundation can actually support are shown here. The tenant model,
        role scoping and shared definitions are what make each of these four shapes possible — the
        differences between them live in how the same mechanism is configured.
      </p>
    </Section>
  );
}

/* ================================================================ page */

export function QueMultilocationPage() {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const { reduced } = readMotionContext();
    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-multilocation-page__hero-headline, .que-multilocation-page__hero-lede, .que-multilocation-page__hero-actions, .que-multilocation-page__hero-visual",
    );
    if (heroEls.length) {
      createRevealTimeline(heroEls, {
        delayMs: 120,
        staggerMs: 110,
        distancePx: 26,
        durationMs: 800,
      });
    }
    const intros = root.querySelectorAll<HTMLElement>(".que-multilocation-page__reveal");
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
  }, []);

  return (
    <section ref={rootRef} className="que-flagship que-multilocation-page">
      <PublicSiteNav />

      {/* ============ 01 HERO ============ */}
      <header className="que-flagship__hero que-multilocation-page__hero">
        <div className="que-flagship__container">
          <div className="que-flagship__hero-grid">
            <div>
              <p className="que-flagship__eyebrow que-multilocation-page__eyebrow">
                Solutions · Multi-location teams
              </p>
              <h1 className="que-multilocation-page__hero-headline">
                Grow every location
                <span className="que-multilocation-page__hero-accent">
                  {" "}
                  without losing control.
                </span>
              </h1>
              <p className="que-multilocation-page__hero-lede">
                As a business grows, consistency becomes harder. One location changes its pricing.
                Another shifts its hours. A regional manager needs visibility into places they never
                walk into. A customer expects the same business at every door. QUE gives
                multi-location teams a shared operational foundation — services, brand, roles and
                reporting defined once — while letting each location operate according to its own
                reality. Centralize what should be shared. Localize what should be local.
              </p>
              <div className="que-multilocation-page__hero-actions">
                <a
                  href={CTA_PRIMARY}
                  className="que-flagship__cta que-flagship__cta--primary"
                  onClick={() => CTA_CHILD("multi_hero_start")}
                >
                  Start with QUE
                  <ArrowRight size={17} aria-hidden="true" />
                </a>
                <a
                  href={CTA_TALK}
                  className="que-flagship__cta que-flagship__cta--ghost"
                  onClick={() => CTA_CHILD("multi_hero_talk")}
                >
                  Talk to sales
                </a>
              </div>
              <p className="que-flagship__hero-caption">
                One system · many locations · controlled variation — shared services with local
                prices, a shared brand with local hours, one customer recognized everywhere.
              </p>
            </div>
            <div className="que-multilocation-page__hero-visual">
              <HeroNetworkScene />
            </div>
          </div>
        </div>
      </header>

      <main id="que-main-content" tabIndex={-1}>
        {/* ============ 02 THE GROWTH PROBLEM ============ */}
        <Section id="growth" accent="light">
          <SectionIntro
            label="01 — THE GROWTH PROBLEM"
            title={<>The first location is a business. The tenth is a system.</>}
            lead="Nothing about adding locations is complicated in isolation — each one is just another site with its own calendar and staff. The complication is cumulative: every new location multiplies the number of places where consistency has to be maintained, and consistency only survives when somebody — or something — is holding it together."
          />
          <GrowthScene />
          <p className="que-multilocation-page__growth-coda que-multilocation-page__reveal">
            The first location runs on memory. The third runs on habits. The tenth needs rules
            written down. The twenty-fifth needs rules that are enforced by the system rather than
            by whoever happens to be diligent that week. This is not a warning about growth — it is
            the reason growth stops being progress when the operations do not grow with it.
          </p>
        </Section>

        {/* ============ 03 THE REAL PROBLEM ============ */}
        <Section id="split">
          <SectionIntro
            label="02 — THE REAL PROBLEM"
            title={<>Growth creates a choice you shouldn't have to make.</>}
            lead="Most multi-location operators end up pushed toward one of two extremes, and both are expensive. The first mistake is over-centralizing: headquarters controls everything and every local exception becomes a ticket. The second is over-decentralizing: every location runs its own version of the business and leadership loses the ability to see it. The choice between the two is a false one — the product exists precisely because the answer is both, made explicit."
          />
          <div className="que-multilocation-page__split que-multilocation-page__reveal">
            <div className="que-multilocation-page__split-col que-multilocation-page__split-col--centralized">
              <p className="que-multilocation-page__split-label">Too centralized</p>
              {SPLIT_TOO_CENTRALIZED.map((item) => (
                <div key={item.k} className="que-multilocation-page__split-item">
                  <b>{item.k}</b>
                  <p>{item.v}</p>
                </div>
              ))}
              <p className="que-multilocation-page__split-cost">
                The cost: speed. Local teams know their own streets, but they have to ask permission
                to act on it.
              </p>
            </div>
            <div className="que-multilocation-page__split-col que-multilocation-page__split-col--decentralized">
              <p className="que-multilocation-page__split-label">Too decentralized</p>
              {SPLIT_TOO_DECENTRALIZED.map((item) => (
                <div key={item.k} className="que-multilocation-page__split-item">
                  <b>{item.k}</b>
                  <p>{item.v}</p>
                </div>
              ))}
              <p className="que-multilocation-page__split-cost">
                The cost: coherence. Every location works, but nobody can see the whole business
                work — or prove it to anyone.
              </p>
            </div>
          </div>
          <div className="que-multilocation-page__split-reveal que-multilocation-page__reveal">
            <div className="que-multilocation-page__split-que-mark" aria-hidden="true">
              <QueLogo contextual className="h-full w-full" />
            </div>
            <h3>Shared foundation + explicit local control</h3>
            <p>
              Not a compromise between the two extremes — a structure that separates what the
              business should share from what each location should decide. The shared layer is
              defined once and enforced everywhere. The local layer is deliberate, recorded, and
              never silently drifts. Each location keeps the freedom to operate its own day; the
              business keeps the model that made it work in the first place.
            </p>
          </div>
        </Section>

        {/* ============ 04 SHARED NOT DUPLICATED ============ */}
        <Section id="shared" accent="light">
          <SectionIntro
            label="03 — SHARED, NOT DUPLICATED"
            title={<>Define it once. Change it where it actually differs.</>}
            lead="Duplication is how most multi-location businesses keep consistency today: someone copies the service list into each site's tool, updates prices in three places, and hopes the versions stay in sync. They do not. QUE's model works the other way around — one central definition that every location inherits, with overrides only where something genuinely differs."
          />
          <div
            className="que-multilocation-page__inherit-map que-multilocation-page__reveal"
            role="img"
            aria-label="Central haircut service inherited by three branches with different local prices and hours"
          >
            <div className="que-multilocation-page__inherit-central">
              <Layers size={16} strokeWidth={2.2} aria-hidden="true" />
              <div>
                <b>Central service</b>
                <span>Classic haircut · 30 min · stylist</span>
              </div>
            </div>
            <div className="que-multilocation-page__inherit-arrows" aria-hidden="true">
              <ArrowDown size={16} strokeWidth={2.4} />
              <ArrowDown size={16} strokeWidth={2.4} />
              <ArrowDown size={16} strokeWidth={2.4} />
            </div>
            <div className="que-multilocation-page__inherit-branches">
              {[
                { name: "Branch A", price: "$40", hours: "9–5" },
                { name: "Branch B", price: "$45", hours: "10–7" },
                { name: "Branch C", price: "$50", hours: "8–6" },
              ].map((b) => (
                <div key={b.name} className="que-multilocation-page__inherit-branch-card">
                  <b>{b.name}</b>
                  <div className="que-multilocation-page__inherit-branch-meta">
                    <span>
                      <DollarSign size={12} aria-hidden="true" /> {b.price}
                    </span>
                    <span>
                      <Clock size={12} aria-hidden="true" /> {b.hours}
                    </span>
                  </div>
                  <p className="que-multilocation-page__inherit-branch-note">
                    Same service definition — local price and hours are the only things that differ.
                  </p>
                </div>
              ))}
            </div>
          </div>
          <div className="que-multilocation-page__inherit-examples que-multilocation-page__reveal">
            {INHERITANCE_EXAMPLES.map((ex) => (
              <div key={ex.t} className="que-multilocation-page__inherit-example">
                <b>{ex.t}</b>
                <p>{ex.detail}</p>
              </div>
            ))}
          </div>
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            The central definition remains connected to every branch. What changes is only what
            genuinely needs to differ — and because the difference is recorded as an override rather
            than a copy, it can be reviewed, compared and changed back.
          </p>
        </Section>

        {/* ============ 05 INHERITANCE MOMENT ============ */}
        <Section id="inheritance">
          <SectionIntro
            label="04 — THE INHERITANCE MOMENT"
            title={<>Central control without central micromanagement.</>}
            lead="This is the idea the rest of the page is built on, demonstrated instead of explained. Below: one central service definition, three branches. Press the button and watch what a central change actually does — which branches inherit it, which keep their deliberate override, and why that combination is exactly what multi-location teams need."
          />
          <InheritanceScene />
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            Micromanagement is central control without this mechanism — someone checking each site's
            prices by hand. Autonomy without inheritance is the opposite failure: nobody knowing
            what the business actually charges where. Inheritance is the difference.
          </p>
        </Section>

        {/* ============ 06 REGIONAL MANAGERS ============ */}
        <RegionalManagersSection />

        {/* ============ 07 PERMISSIONS ============ */}
        <Section id="permissions">
          <SectionIntro
            label="06 — PERMISSIONS &amp; CONTROL"
            title={<>Visibility should follow responsibility.</>}
            lead="Permissions in a multi-location business are not a technical feature — they are the shape of trust. A regional manager should be able to fix anything in their region and unable to touch anything outside it. The system enforces that boundary on every surface and every server call, so governance survives staff changes, busy weeks and good intentions."
          />
          <div className="que-multilocation-page__perms que-multilocation-page__reveal">
            <div className="que-multilocation-page__perms-role">
              <p className="que-multilocation-page__perms-role-label">Regional manager</p>
              <div className="que-multilocation-page__perms-list">
                <p className="que-multilocation-page__perms-list-label">Can</p>
                {[
                  "View their region",
                  "Manage their region's locations",
                  "Drill into any location in the region",
                ].map((c) => (
                  <span
                    key={c}
                    className="que-multilocation-page__perms-item que-multilocation-page__perms-item--can"
                  >
                    <Check size={13} strokeWidth={3} aria-hidden="true" /> {c}
                  </span>
                ))}
                <p className="que-multilocation-page__perms-list-label">Cannot</p>
                {["Change another region", "Touch platform-level settings"].map((c) => (
                  <span
                    key={c}
                    className="que-multilocation-page__perms-item que-multilocation-page__perms-item--cannot"
                  >
                    <X size={13} strokeWidth={3} aria-hidden="true" /> {c}
                  </span>
                ))}
              </div>
            </div>
            <div className="que-multilocation-page__perms-role">
              <p className="que-multilocation-page__perms-role-label">Location manager</p>
              <div className="que-multilocation-page__perms-list">
                <p className="que-multilocation-page__perms-list-label">Can</p>
                {[
                  "Manage their location's schedule and staff",
                  "Override local hours and availability",
                  "Read their location's customers and bookings",
                ].map((c) => (
                  <span
                    key={c}
                    className="que-multilocation-page__perms-item que-multilocation-page__perms-item--can"
                  >
                    <Check size={13} strokeWidth={3} aria-hidden="true" /> {c}
                  </span>
                ))}
                <p className="que-multilocation-page__perms-list-label">Cannot</p>
                {["See other locations' operations", "Change shared service definitions"].map(
                  (c) => (
                    <span
                      key={c}
                      className="que-multilocation-page__perms-item que-multilocation-page__perms-item--cannot"
                    >
                      <X size={13} strokeWidth={3} aria-hidden="true" /> {c}
                    </span>
                  ),
                )}
              </div>
            </div>
          </div>
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            Roles are checked at the route layer and inside every server function — a permission
            cannot be bypassed by calling an endpoint directly. For the full permission model, read
            the <a href="/documentation?doc=access-control">documentation</a> and the{" "}
            <a href="/security">security page</a>.
          </p>
        </Section>

        {/* ============ 08 CONSOLIDATED REPORTING ============ */}
        <Section id="reporting" accent="light">
          <SectionIntro
            label="07 — CONSOLIDATED REPORTING"
            title={<>See every location without flattening them into one number.</>}
            lead="Leadership reporting usually fails in one of two directions: a single consolidated number that hides the location where things are going wrong, or twenty separate reports that nobody has time to read. QUE's reporting moves between the two deliberately — overview, region, location — so the same surface shows the whole business and then opens any part of it."
          />
          <ReportingDrilldown />
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            The drill-down is the point: the overview exists so leadership knows where to look; the
            location view exists so they can see why. Between them, the business stays legible at
            whatever scale it has reached.
          </p>
        </Section>

        {/* ============ 09 THE MORNING VIEW ============ */}
        <Section id="morning">
          <SectionIntro
            label="08 — THE MORNING VIEW"
            title={<>Open the dashboard. Know where the business needs you.</>}
            lead="The highest-value fifteen minutes of a multi-location leader's day are the first ones — when the whole estate is quiet enough to read at a glance. Four locations, four different stories: one is healthy, one is busier than usual, one has a staffing problem nobody has called about yet, and one is catching unexpected demand. The morning view shows all four before the phone calls start."
          />
          <div className="que-multilocation-page__morning que-multilocation-page__reveal">
            {MORNING_LOCATIONS.map((loc) => (
              <div
                key={loc.name}
                className={`que-multilocation-page__morning-card que-multilocation-page__morning-card--${loc.state}`}
              >
                <div className="que-multilocation-page__morning-head">
                  <MapPin size={14} strokeWidth={2.4} aria-hidden="true" />
                  <b>{loc.name}</b>
                </div>
                <p className="que-multilocation-page__morning-status">{loc.status}</p>
                <p className="que-multilocation-page__morning-note">{loc.note}</p>
              </div>
            ))}
          </div>
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            You do not need four phone calls to know where to focus. The dashboard shows which
            location needs a manager today — and the drill-down opens that location's day in one
            step. (The view reflects the data the system records; it does not claim real-time
            telemetry beyond what the platform supports.)
          </p>
        </Section>

        {/* ============ 10 OPENING A NEW LOCATION ============ */}
        <Section id="new-location" accent="deep">
          <SectionIntro
            label="09 — OPENING A NEW LOCATION"
            title={<>Start the new location from a foundation that already works.</>}
            lead="The hardest part of opening a location is usually the systems work: the catalog, the roles, the forms, the brand, the reporting — all of it built from zero while the rest of the business keeps running. A location template turns that into selection. Pick the location whose operating model is closest to the new one, clone what should carry over, override what genuinely differs, invite the local staff, open the doors."
          />
          <div className="que-multilocation-page__newloc que-multilocation-page__reveal">
            <div className="que-multilocation-page__newloc-pipeline">
              {NEW_LOC_STEPS.map((s, i) => (
                <div key={s.step} className="que-multilocation-page__newloc-step">
                  <span className="que-multilocation-page__newloc-num">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <b>{s.step}</b>
                  <p>{s.body}</p>
                </div>
              ))}
            </div>
            <div className="que-multilocation-page__newloc-matrix">
              <p className="que-multilocation-page__newloc-matrix-label">
                What the template carries
              </p>
              <div className="que-multilocation-page__newloc-items">
                {NEW_LOC_INHERITED.map((it) => (
                  <div
                    key={it.k}
                    className={`que-multilocation-page__newloc-item que-multilocation-page__newloc-item--${it.v}`}
                  >
                    {it.v === "inherited" ? (
                      <CircleCheck size={14} strokeWidth={2.6} aria-hidden="true" />
                    ) : (
                      <Copy size={14} strokeWidth={2.2} aria-hidden="true" />
                    )}
                    <b>{it.k}</b>
                    <span>{it.v}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            Every checkmark above is the operating model arriving finished. Every 'customize' is a
            deliberate local decision made once, at opening, and recorded from day one. The new
            location opens as a member of the business — not as a project.
          </p>
        </Section>

        {/* ============ 11 OWNER'S MOMENT ============ */}
        <Section id="owners-moment">
          <SectionIntro
            label="10 — THE OWNER'S MOMENT"
            title={<>The new location shouldn't feel like starting over.</>}
            lead="There is a specific feeling every growing operator knows: the new location is exciting, and simultaneously it is the seventh set of systems to configure, the fourth staff roster to build from scratch, the third time rewriting the service list with slightly different formatting. The feeling is 'we are doing this all again.' It should not be."
          />
          <div className="que-multilocation-page__owners que-multilocation-page__reveal">
            <div className="que-multilocation-page__owners-without">
              <p className="que-multilocation-page__owners-label">Without a template</p>
              <ul>
                <li>Rewrite the service catalog with slightly different formatting</li>
                <li>Rebuild the staff roster and roles from zero</li>
                <li>Reconfigure forms, brand details and reporting manually</li>
                <li>Hope the new site ends up consistent with the others</li>
              </ul>
            </div>
            <div className="que-multilocation-page__owners-with">
              <p className="que-multilocation-page__owners-label">With QUE</p>
              <ul>
                <li>Choose the operating model that already works — clone it</li>
                <li>Override only the things the new site genuinely differs on</li>
                <li>Invite local staff into roles the model already defines</li>
                <li>Open with the same foundation the rest of the business runs on</li>
              </ul>
            </div>
          </div>
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            The excitement of a new location deserves better than being buried under systems work.
            The operating model should travel — that is what this page is really selling.
          </p>
        </Section>

        {/* ============ 12 CUSTOMER CONTINUITY ============ */}
        <Section id="customers" accent="light">
          <SectionIntro
            label="11 — CUSTOMER CONTINUITY"
            title={<>Customers shouldn't feel your internal organization chart.</>}
            lead="Internally, the business is an org chart: regions, locations, roles, boundaries. To the customer, it should be one business with several doors. When a customer books at one branch, visits another, and books a third — the business should recognize the same person all three times, with the same history and the same relationship."
          />
          <div className="que-multilocation-page__journey que-multilocation-page__reveal">
            {JOURNEY_DAYS.map((d, i) => (
              <React.Fragment key={d.day}>
                <div className="que-multilocation-page__journey-card">
                  <span className="que-multilocation-page__journey-day">{d.day}</span>
                  <b>{d.loc}</b>
                  <p>{d.body}</p>
                </div>
                {i < JOURNEY_DAYS.length - 1 && (
                  <div className="que-multilocation-page__journey-arrow" aria-hidden="true">
                    <ArrowRight size={15} strokeWidth={2.4} />
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
          <div className="que-multilocation-page__journey-keeps que-multilocation-page__reveal">
            {[
              {
                t: "One identity",
                body: "The same customer record at every branch — no new profile per location.",
              },
              {
                t: "Booking history",
                body: "What they booked, where and when — visible as one relationship.",
              },
              {
                t: "Wallet &amp; credits",
                body: "Balances follow the customer across locations where supported.",
              },
              {
                t: "Consistent brand",
                body: "The customer-facing experience carries the same identity at every door.",
              },
              {
                t: "Location choice",
                body: "Customers pick the branch that suits them — the system handles the rest.",
              },
            ].map((k) => (
              <div key={k.t} className="que-multilocation-page__journey-keep">
                <b>{k.t}</b>
                <p>{k.body}</p>
              </div>
            ))}
          </div>
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            <b>To the customer, it should still feel like one business.</b> That sentence is the
            entire test of a multi-location operation — and the reason continuity is an operational
            capability, not a marketing line. Where the platform supports shared identity, wallet
            and credits across locations, it does so on the same tenant model that keeps everything
            else consistent.
          </p>
        </Section>

        {/* ============ 13 LOCAL AUTONOMY ============ */}
        <Section id="autonomy">
          <SectionIntro
            label="12 — LOCAL AUTONOMY"
            title={<>Central standards. Local decisions.</>}
            lead="Centralization that sounds like headquarters taking over is not what this page sells. The point is the opposite: central standards exist so that local teams are free to make local decisions about the things that genuinely belong to them — without re-negotiating the whole operating model every time."
          />
          <div className="que-multilocation-page__autonomy que-multilocation-page__reveal">
            <div className="que-multilocation-page__autonomy-col que-multilocation-page__autonomy-col--central">
              <p className="que-multilocation-page__autonomy-label">Central — defined once</p>
              {[
                "Brand",
                "Service definitions",
                "Roles &amp; permissions",
                "Templates &amp; forms",
                "Reporting model",
              ].map((c) => (
                <span key={c} className="que-multilocation-page__autonomy-item">
                  <Layers size={13} strokeWidth={2.4} aria-hidden="true" /> {c}
                </span>
              ))}
            </div>
            <div className="que-multilocation-page__autonomy-divider" aria-hidden="true">
              <Repeat size={16} strokeWidth={2.2} />
            </div>
            <div className="que-multilocation-page__autonomy-col que-multilocation-page__autonomy-col--local">
              <p className="que-multilocation-page__autonomy-label">Local — decided on site</p>
              {["Hours", "Price", "Staff", "Local availability", "Language"].map((c) => (
                <span key={c} className="que-multilocation-page__autonomy-item">
                  <MapPin size={13} strokeWidth={2.4} aria-hidden="true" /> {c}
                </span>
              ))}
            </div>
          </div>
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            Give locations room to operate without giving up the system. The line between the two
            columns is drawn deliberately, recorded as overrides, and reviewable at any time — which
            is what makes autonomy sustainable instead of accidental.
          </p>
        </Section>

        {/* ============ 14 BULK OPERATIONS ============ */}
        <Section id="bulk" accent="light">
          <SectionIntro
            label="13 — BULK OPERATIONS"
            title={<>Change 40 locations without changing 40 screens.</>}
            lead="Some changes belong to the whole business: a holiday hours update, a price revision, a catalog cleanup. Without bulk operations, each one is an afternoon of clicking through location after location — and every click is a chance to miss one. With them, scale turns repetition into one deliberate action."
          />
          <BulkOpsScene />
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            Notice the three results: applied, skipped because of a local override, and flagged for
            review. A bulk change that silently overwrites a deliberate local decision is not an
            improvement — it is centralization by another name. The preview step is what keeps bulk
            operations honest.
          </p>
        </Section>

        {/* ============ 15 AUDIT ============ */}
        <Section id="audit">
          <SectionIntro
            label="14 — AUDIT &amp; ACCOUNTABILITY"
            title={<>When something changes, you should know who changed it.</>}
            lead="In a multi-location business, 'who changed this?' is not a curiosity — it is a governance requirement. A price change at location 17, a hours override at Harbor, a bulk update across a region: each needs a record with a name, a timestamp and a place. Auditing is where trust in the system gets written down."
          />
          <AuditScene />
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            The audit trail covers the operations that matter for governance — configuration
            changes, booking operations, and the state changes teams need to reconstruct afterward.
            Combined with role boundaries, it means growth adds accountability rather than
            obscurity.
          </p>
        </Section>

        {/* ============ 16 CUSTOMER JOURNEY STORY ============ */}
        <Section id="journey-story" accent="deep">
          <SectionIntro
            label="15 — THE CUSTOMER'S WEEK"
            title={<>One relationship. Three doors.</>}
            lead="Stories make capabilities tangible. Here is one customer's week at a three-branch business — and underneath it, the operational fact that makes the story possible: the business sees one customer, not three strangers."
          />
          <div className="que-multilocation-page__story que-multilocation-page__reveal">
            <div className="que-multilocation-page__story-track" aria-hidden="true">
              {["Monday", "Wednesday", "Friday"].map((d, i) => (
                <React.Fragment key={d}>
                  <div className="que-multilocation-page__story-node">
                    <span className="que-multilocation-page__story-day">{d}</span>
                    <b>{["Downtown", "Northside", "Eastgate"][i]}</b>
                  </div>
                  {i < 2 && <div className="que-multilocation-page__story-seg" />}
                </React.Fragment>
              ))}
            </div>
            <p>
              Monday, the customer books a consultation at Downtown. Wednesday, they visit Northside
              — and the team there knows them, because the record is the same one. Friday, they book
              again at Eastgate. The internal machinery — tenant model, role scoping, per-record
              history — keeps the relationship continuous without anyone at any branch doing
              anything special.
            </p>
            <p className="que-multilocation-page__story-emphasis">
              The business still sees one relationship. The customer still feels one business. That
              is what shared customer identity is for.
            </p>
          </div>
        </Section>

        {/* ============ 17 MULTI-LOCATION DAY ============ */}
        <Section id="day">
          <SectionIntro
            label="16 — A MULTI-LOCATION DAY"
            title={<>One day at the estate, told through the system.</>}
            lead="The best way to understand whether a system can carry a growing business is to watch it through a single day. Same day, four layers of the organization, one continuous record — this is the operational equivalent of the studios day, told at estate scale."
          />
          <div className="que-multilocation-page__day">
            {DAY_ENTRIES.map((entry, i) => (
              <div
                key={entry.time}
                className={`que-multilocation-page__day-entry que-multilocation-page__reveal`}
              >
                <div className="que-multilocation-page__day-time">
                  <Clock size={14} strokeWidth={2.4} aria-hidden="true" />
                  <b>{entry.time}</b>
                </div>
                <div className="que-multilocation-page__day-track" aria-hidden="true">
                  <div className="que-multilocation-page__day-dot" />
                  {i < DAY_ENTRIES.length - 1 && (
                    <div className="que-multilocation-page__day-seg" />
                  )}
                </div>
                <div className="que-multilocation-page__day-body">
                  <b>{entry.title}</b>
                  <p>{entry.body}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            The day works because the system already holds the relationships: locations inside
            regions, roles inside the hierarchy, changes inside the audit trail. Nothing in this
            timeline is heroic — which is exactly the point.
          </p>
        </Section>

        {/* ============ 18 MODEL SELECTOR ============ */}
        <ModelSelectorSection />

        {/* ============ 19 HONEST FIT ============ */}
        <Section id="honest-fit">
          <SectionIntro
            label="18 — WHEN MULTI-LOCATION IS A GOOD FIT"
            title={<>You probably need this when growth starts creating coordination problems.</>}
            lead="Honesty improves the quality of the customers who sign up. If the description on the left matches your business, this page is about you. If the description on the right does, QUE still serves you well — just not for the multi-location reasons, and it is worth saying so plainly."
          />
          <div className="que-multilocation-page__honest que-multilocation-page__reveal">
            <div className="que-multilocation-page__honest-col que-multilocation-page__honest-col--good">
              <p className="que-multilocation-page__honest-label">Good fit</p>
              {HONEST_GOOD.map((g) => (
                <span key={g} className="que-multilocation-page__honest-item">
                  <Check size={13} strokeWidth={3} aria-hidden="true" /> {g}
                </span>
              ))}
            </div>
            <div className="que-multilocation-page__honest-col que-multilocation-page__honest-col--poor">
              <p className="que-multilocation-page__honest-label">Poor fit</p>
              {HONEST_POOR.map((g) => (
                <span key={g} className="que-multilocation-page__honest-item">
                  <X size={13} strokeWidth={3} aria-hidden="true" /> {g}
                </span>
              ))}
            </div>
          </div>
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            The multi-location surface is built for businesses whose complexity is growing faster
            than their staffing can absorb it. If your complexity is not growing, the single
            location experience — the same product, without the estate layer — is the right door.
          </p>
        </Section>

        {/* ============ 20 OUTCOMES ============ */}
        <Section id="outcomes" accent="light">
          <SectionIntro
            label="19 — WHAT THE BUSINESS GETS"
            title={<>Six outcomes, none of them generic.</>}
            lead="Not 'save time' or 'increase revenue' — those are consequences, not outcomes. These are the specific operational changes a multi-location team experiences, each one following directly from the shared/local structure demonstrated above."
          />
          <div className="que-multilocation-page__outcomes que-multilocation-page__reveal">
            {OUTCOMES.map((o) => (
              <div key={o.t} className="que-multilocation-page__outcome">
                <b>{o.t}</b>
                <p>{o.body}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ============ 21 COMPARISON ============ */}
        <Section id="compare">
          <SectionIntro
            label="20 — COMPARISON"
            title={<>Scale without multiplying the work.</>}
            lead="Six of the problems that multi-location growth reliably produces, side by side: how they are handled without a shared model, and how they are handled with one. Every row describes verified product behavior or clearly-supported capability."
          />
          <div className="que-multilocation-page__compare que-multilocation-page__reveal">
            <div className="que-multilocation-page__compare-head" role="row">
              <span role="columnheader">Problem</span>
              <span role="columnheader">Traditional setup</span>
              <span role="columnheader">QUE</span>
            </div>
            {COMPARE_ROWS.map((row) => (
              <div key={row.problem} className="que-multilocation-page__compare-row" role="row">
                <span role="cell">
                  <b>{row.problem}</b>
                </span>
                <span role="cell">{row.traditional}</span>
                <span role="cell" className="que-multilocation-page__compare-que">
                  <Check size={14} strokeWidth={3} aria-hidden="true" /> {row.que}
                </span>
              </div>
            ))}
          </div>
        </Section>

        {/* ============ 22 TECHNICAL DEPTH ============ */}
        <Section id="technical" accent="light">
          <SectionIntro
            label="21 — TECHNICAL DEPTH"
            title={<>Governance that still works when the organization gets complicated.</>}
            lead="For the technical evaluators: the multi-location surface rests on the same documented architecture as the rest of the platform. Every claim in this section links to documentation that can be verified rather than asserted."
          />
          <div className="que-multilocation-page__tech que-multilocation-page__reveal">
            {TECH_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.t} className="que-multilocation-page__tech-item">
                  <Icon size={16} strokeWidth={2.2} aria-hidden="true" />
                  <b>{item.t}</b>
                  <p>{item.body}</p>
                </div>
              );
            })}
          </div>
          <div className="que-multilocation-page__tech-links que-multilocation-page__reveal">
            <a href="/documentation" className="que-flagship__cta que-flagship__cta--ghost">
              Read Documentation
              <ArrowRight size={15} aria-hidden="true" />
            </a>
            <a href="/security" className="que-flagship__cta que-flagship__cta--ghost">
              Explore Security
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          </div>
        </Section>

        {/* ============ 23 BUILT TO GROW ============ */}
        <Section id="built-to-grow">
          <SectionIntro
            label="22 — BUILT TO GROW WITH THE ORGANIZATION"
            title={<>Architecture that does not need re-platforming at location twenty-five.</>}
            lead="Scale claims without methodology are marketing. What can be said honestly: QUE's architecture is self-hosted, tenant-isolated and governed by the database itself. The operational principles below are what make an estate of locations sustainable — whatever number that estate reaches."
          />
          <div className="que-multilocation-page__grow que-multilocation-page__reveal">
            {[
              {
                t: "Dedicated deployment",
                body: "A Docker stack on a dedicated host: edge, application, database, queue and observability on private networks. Your data never shares infrastructure with another business.",
              },
              {
                t: "Database-enforced boundaries",
                body: "Every query executes under the tenant's role through row-level security. Tenant isolation is not assumed by application code — it is enforced where the data lives.",
              },
              {
                t: "Observability included",
                body: "The self-hosted stack ships with the monitoring and logging surfaces an operating business needs, so growth shows up in the dashboards before it shows up in the complaints.",
              },
              {
                t: "No cloud lock-in",
                body: "The architecture is portable: standard containers, standard databases, standard queues. The estate can move with the stack, because the stack is yours.",
              },
            ].map((g) => (
              <div key={g.t} className="que-multilocation-page__grow-item">
                <Server size={15} strokeWidth={2.2} aria-hidden="true" />
                <b>{g.t}</b>
                <p>{g.body}</p>
              </div>
            ))}
          </div>
          <p className="que-multilocation-page__section-coda que-multilocation-page__reveal">
            No benchmark figures are marketed here — scale capability is demonstrated by the
            architecture, and the deployment details are documented for evaluation rather than
            asserted as a number.
          </p>
        </Section>

        {/* ============ 24 COMING TO QUE ============ */}
        <Section id="roadmap" accent="deep">
          <SectionIntro
            label="23 — COMING TO QUE"
            title={<>Planned, not sold.</>}
            lead="A customer must always know whether something is available now or planned. Everything above this section is available. The two items below are explicitly roadmap — shown here because multi-location buyers ask, and because promising nothing honestly beats promising everything vaguely."
          />
          <div className="que-multilocation-page__roadmap que-multilocation-page__reveal">
            {ROADMAP_ITEMS.map((item) => (
              <div key={item.t} className="que-multilocation-page__roadmap-item">
                <span className="que-multilocation-page__roadmap-badge">Planned</span>
                <b>{item.t}</b>
                <p>{item.body}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ============ 25 FAQ ============ */}
        <Section id="faq" accent="light">
          <SectionIntro
            label="24 — QUESTIONS, ANSWERED STRAIGHT"
            title={<>Everything a multi-location operator asks before deciding.</>}
            lead="These answers are written to be verifiable: capability questions point at what the platform does, roadmap questions are labeled as such, and nothing here is dressed up as more than it is."
          />
          <div className="que-multilocation-page__faq">
            {FAQ.map((item, i) => (
              <FaqItem key={item.q} item={item} index={i} />
            ))}
          </div>
        </Section>
      </main>

      {/* ============ 26 CLOSING CTA ============ */}
      <section className="que-flagship__closing que-multilocation-page__closing">
        <div className="que-flagship__container">
          <div className="que-flagship__closing-grid">
            <div className="que-flagship__closing-copy">
              <p className="que-flagship__closing-label">WHAT'S NEXT</p>
              <h2>
                Growth should feel like progress,
                <span> not multiplication.</span>
              </h2>
              <p>
                Give every location the structure of the whole business — and the freedom to operate
                its own day. The operating model that made the first location work extends to the
                next one without being rebuilt, and the complexity stops growing faster than the
                team.
              </p>
              <div className="que-flagship__closing-actions">
                <a
                  href={CTA_PRIMARY}
                  className="que-flagship__cta que-flagship__cta--primary"
                  onClick={() => CTA_CHILD("multi_cta_start")}
                >
                  Start with QUE
                  <ArrowRight size={17} aria-hidden="true" />
                </a>
                <a
                  href={CTA_TALK}
                  className="que-flagship__cta que-flagship__cta--ghost"
                  onClick={() => CTA_CHILD("multi_cta_talk")}
                >
                  Talk to sales
                </a>
                <a
                  href="/pricing"
                  className="que-flagship__cta que-flagship__cta--link"
                  onClick={() => CTA_CHILD("multi_cta_pricing")}
                >
                  See pricing
                </a>
              </div>
            </div>
            <div className="que-flagship__closing-visual">
              <ClosingScene />
            </div>
          </div>
        </div>
      </section>

      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- faq item */

function FaqItem({ item, index }: { item: { q: string; a: string }; index: number }) {
  const [open, setOpen] = useState(index === 0);
  return (
    <div
      className={`que-multilocation-page__faq-item ${open ? "que-multilocation-page__faq-item--open" : ""}`}
    >
      <button
        type="button"
        className="que-multilocation-page__faq-question"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span>{item.q}</span>
        <span className="que-multilocation-page__faq-toggle" aria-hidden="true">
          {open ? "−" : "+"}
        </span>
      </button>
      <div className="que-multilocation-page__faq-answer" aria-hidden={!open}>
        <p>{item.a}</p>
      </div>
    </div>
  );
}
