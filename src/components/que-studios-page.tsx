/**
 * QUE — Studios & Salons solution page.
 *
 * The story this page sells is not "classes, memberships, tips" — it is the
 * better operating day: a studio where the schedule carries more of the load,
 * so people spend their energy on the customers in front of them.
 *
 * Narrative arc (per brief):
 *   Recognition ("That's Tuesday") → The operating map → Product proof
 *   (schedule, waitlist, members, front desk, checkout, pay, walk-ins,
 *   brand, retention) → A Day with QUE → Studio types → The big idea →
 *   What you get → Comparison → FAQ → Close.
 *
 * Follows the flagship shell: same nav, footer, tokens, typography,
 * buttons and motion language as the other approved QUE pages. All scenes
 * are custom SVG / product-UI constructions — no stock imagery.
 */
import React, { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowRight,
  Check,
  X,
  Users,
  BellRing,
  CalendarDays,
  CreditCard,
  MessageSquare,
  Palette,
  Layers,
  Footprints,
  Scissors,
  Dumbbell,
  Music,
  Sparkles,
  Heart,
} from "@/components/icons";
import { track } from "@/lib/analytics";
import { PublicSiteNav } from "@/components/public-site-nav";
import { QueSiteFooter } from "@/components/que-site-footer";
import { createRevealTimeline, readMotionContext } from "@/lib/que-motion-choreography";

gsap.registerPlugin(ScrollTrigger);

/* ================================================================ data */

const CTA_PRIMARY = "/pricing";
const CTA_TALK = "/contact";
const CTA_CHILD = (t: string) => track(t);

/* ---------------------------------------------------------------- reality */

const REALITY = [
  {
    time: "9:00",
    title: "A 1:1 service",
    body: "A haircut lands on a specific chair and a specific stylist, with the client's history attached to the booking. The stylist knows it is the colour correction client, not just a name on a calendar. One chair, one person, forty-five minutes, buffered correctly.",
  },
  {
    time: "10:00",
    title: "A 25-person class",
    body: "A hot yoga class with 23 booked, 2 spots left and a waitlist of 5 waiting quietly. The room rule, the instructor's roster, the member-only pricing and the waitlist all live on the same event — not in three different places.",
  },
  {
    time: "11:30",
    title: "A walk-in",
    body: "No booking, no notice — they join a live queue and get a real wait estimate, not a shrug. An SMS tells them when their turn is near, and the appointments booked weeks ago are untouched.",
  },
  {
    time: "13:00",
    title: "A recurring course",
    body: "Week four of a six-week program. The cohort stays intact, the series remembers its members, and re-enrollment opens with a window instead of a paperwork scramble. The calendar treats the whole course as one unit.",
  },
  {
    time: "15:00",
    title: "A membership booking",
    body: "A member books at member rates without typing a coupon code. The plan's eligibility, remaining credits and billing state are checked inside the booking — the front desk never has to arbitrate who qualifies.",
  },
  {
    time: "18:00",
    title: "A full class + waitlist",
    body: "The evening flow hits its 25-spot capacity. Every cancellation re-offers the seat to the next person in line with a configurable response window — the class stays full without anyone manually chasing members.",
  },
  {
    time: "19:30",
    title: "A substitute instructor",
    body: "The evening teacher cancels. One click swaps in the substitute — enrolled members are notified, the pay rule follows the new assignment, and the rest of the recurring series doesn't blink.",
  },
  {
    time: "21:00",
    title: "The shift closes itself",
    body: "Cash-out, tips, attendance and revenue records are already written down for the pay cycle. Tomorrow's classes are filling and lapsed members are receiving a win-back message — no end-of-day data entry.",
  },
];

/* ---------------------------------------------------------------- map */

const MAP_NODES = [
  { term: "Classes", body: "Capacity, recurrence, waitlist." },
  { term: "Chairs", body: "1:1 services with buffers." },
  { term: "Instructors", body: "Assignment and substitutions." },
  { term: "Capacity", body: "Rooms, packs and availability." },
  { term: "Members", body: "Plans, packs, eligibility." },
  { term: "Walk-ins", body: "Live queue, protected schedule." },
  { term: "Waitlists", body: "Auto-promote on cancellation." },
  { term: "Payments", body: "Checkout, deposits, refunds." },
  { term: "Tips", body: "Attributed to the person who did the work." },
  { term: "Follow-up", body: "Confirmations, reminders, win-back." },
];

/* ---------------------------------------------------------------- schedule */

const SCHEDULE_BLOCKS = [
  {
    time: "9:00",
    kind: "Chair",
    title: "Haircut — Chair 2",
    detail: "45 min · stylist R. Okoye",
    width: "30%",
  },
  {
    time: "9:45",
    kind: "Queue",
    title: "Walk-in queue",
    detail: "2 waiting · est. 20 min",
    width: "16%",
  },
  {
    time: "10:00",
    kind: "Class",
    title: "Hot Yoga — Studio 1",
    detail: "23 / 25 booked · 5 waitlist",
    width: "46%",
  },
  {
    time: "11:00",
    kind: "Chair",
    title: "Bridal trial — Chair 1",
    detail: "60 min · consultation",
    width: "28%",
  },
  {
    time: "11:30",
    kind: "Course",
    title: "Strength program · wk 4",
    detail: "Cohort B · 6-week series",
    width: "34%",
  },
  {
    time: "13:00",
    kind: "Class",
    title: "Cycle — Studio 1",
    detail: "19 / 25 booked · 3 waitlist",
    width: "46%",
  },
  {
    time: "15:00",
    kind: "Queue",
    title: "Walk-in queue",
    detail: "1 waiting · est. 15 min",
    width: "18%",
  },
  {
    time: "17:00",
    kind: "Course",
    title: "Dance technique · term 2",
    detail: "Family plan seats · cohort",
    width: "40%",
  },
  {
    time: "18:00",
    kind: "Class",
    title: "Evening flow — FULL",
    detail: "Capacity reached · waitlist active",
    width: "34%",
  },
];

/* ---------------------------------------------------------------- waitlist */

const WAITLIST_STEPS = [
  {
    title: "Class full",
    body: "Evening flow at 18:00 hits its 25-spot capacity. New requests join the waitlist instead of being turned away — demand is recorded rather than lost, and the waitlist length tells the team which classes deserve a second session on the timetable.",
  },
  {
    title: "Cancellation",
    body: "A member cancels inside the notice window. The seat opens instantly, and the waitlist is notified before anyone has to ask — no checking a clipboard, no re-reading a group chat.",
  },
  {
    title: "Promotion",
    body: "The first person in line is offered the spot with a configurable response window. If they don't answer in time, the offer falls through to the next member automatically — no phone tag, no spreadsheet, no awkward follow-up calls.",
  },
  {
    title: "Confirmation",
    body: "The promoted member confirms in one tap. Their membership eligibility and pack balance update in the same action, so the booking arrives on the instructor's roster already validated.",
  },
  {
    title: "Capacity restored",
    body: "The class is full again and the waitlist shrinks by one, with every remaining position moving up. The day's math stays true without a human doing the arithmetic — and revenue that would have evaporated stays on the books.",
  },
];

/* ---------------------------------------------------------------- memberships */

interface MemberPlan {
  id: string;
  name: string;
  state: string;
  bars: { label: string; value: string; pct: number }[];
  note: string;
}

const PLANS: MemberPlan[] = [
  {
    id: "unlimited",
    name: "Unlimited",
    state: "Active · auto-billing",
    bars: [
      { label: "This week", value: "4 classes", pct: 70 },
      { label: "Billing", value: "Renews Apr 1", pct: 40 },
    ],
    note: "Member-only services open; no coupon codes needed.",
  },
  {
    id: "pack",
    name: "10-class pack",
    state: "7 of 10 remaining",
    bars: [
      { label: "Credits", value: "7 / 10", pct: 70 },
      { label: "Expires", value: "Jun 12", pct: 55 },
    ],
    note: "Low-balance warning fires at 3 credits. Auto-consume on booking.",
  },
  {
    id: "family",
    name: "Family plan",
    state: "4 seats · one bill",
    bars: [
      { label: "Seat 1", value: "12 classes", pct: 85 },
      { label: "Seat 2", value: "8 classes", pct: 62 },
    ],
    note: "Separate profiles and progress, one billing identity.",
  },
  {
    id: "paused",
    name: "Paused",
    state: "Grace period · 9 days left",
    bars: [
      { label: "Seat held", value: "Until Apr 9", pct: 65 },
      { label: "Resume", value: "One tap", pct: 25 },
    ],
    note: "The seat survives the pause; nothing has to be rebuilt.",
  },
];

const MEMBER_FLOW = [
  {
    step: "Books",
    body: "Member picks a class and the system knows exactly who they are — plan, pack balance and pause state all travel with the booking request.",
  },
  {
    step: "Eligibility",
    body: 'Plan coverage is checked automatically — no front-desk guesswork, no "does my pack cover this?" conversation.',
  },
  {
    step: "Usage",
    body: "Pack credit or membership access is consumed in the same action as the booking — one atomic update, no double entry.",
  },
  {
    step: "Status",
    body: "Billing and plan state are reflected where staff can see them: low-balance warnings, auto-renewals and grace periods all visible at the desk.",
  },
  {
    step: "Returns",
    body: "The member walks in and arrives cleanly — plan checked, spot booked, nothing to verify by hand.",
  },
];

/* ---------------------------------------------------------------- studio types */

interface StudioType {
  id: string;
  label: string;
  icon: typeof Scissors;
  promise: string;
  visual: React.ReactNode;
  caption: string;
}

const STUDIO_TYPES: StudioType[] = [
  {
    id: "yoga",
    label: "Yoga studio",
    icon: Sparkles,
    promise: "Programs + memberships + waitlists",
    visual: (
      <>
        <div className="que-studios-page__type-chip">Programs</div>
        <div className="que-studios-page__type-bars">
          <div className="que-studios-page__type-bar" style={{ width: "100%" }}>
            <span>Mon · Vinyasa flow · 20 / 22</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "100%" }}>
            <span>Tue · Yin · 14 / 22 · waitlist 3</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "100%" }}>
            <span>Wed · Prenatal series · wk 4 / 6</span>
          </div>
        </div>
      </>
    ),
    caption:
      "Weekly programs, drop-ins and memberships share the same schedule — and the same waitlist.",
  },
  {
    id: "salon",
    label: "Salon",
    icon: Scissors,
    promise: "Stylists + services + tips",
    visual: (
      <>
        <div className="que-studios-page__type-chip">Appointment + checkout</div>
        <div className="que-studios-page__type-bars">
          <div className="que-studios-page__type-bar" style={{ width: "64%" }}>
            <span>Balayage · Chair 3 · 120 min</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "82%" }}>
            <span>Service £60 + tip £12 → stylist split</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "46%" }}>
            <span>Shift cash-out reconciled</span>
          </div>
        </div>
      </>
    ),
    caption:
      "Per-stylist pricing, tip attribution and end-of-shift cash-out — without a spreadsheet.",
  },
  {
    id: "strength",
    label: "Strength studio",
    icon: Dumbbell,
    promise: "Classes + capacity + attendance",
    visual: (
      <>
        <div className="que-studios-page__type-chip">Class state</div>
        <div className="que-studios-page__type-bars">
          <div className="que-studios-page__type-bar" style={{ width: "100%" }}>
            <span>6:00 pm HIIT · 8 / 8 · waitlist 4</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "68%" }}>
            <span>6:30 pm Strength · 6 / 8 · member-only</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "40%" }}>
            <span>Substitute assigned · notified</span>
          </div>
        </div>
      </>
    ),
    caption: "Attendance reporting and member-only access turn the class list into the membership.",
  },
  {
    id: "barbershop",
    label: "Barbershop",
    icon: Footprints,
    promise: "Walk-ins + appointments",
    visual: (
      <>
        <div className="que-studios-page__type-chip">Queue + schedule</div>
        <div className="que-studios-page__type-bars">
          <div className="que-studios-page__type-bar" style={{ width: "55%" }}>
            <span>Appt · 4:15 · fade · chair 1</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "100%" }}>
            <span>Walk-in queue · 3 · est. 25 min</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "30%" }}>
            <span>SMS → "next is you"</span>
          </div>
        </div>
      </>
    ),
    caption:
      "Walk-ins join a live queue with an SMS when their turn is near — appointments stay protected.",
  },
  {
    id: "dance",
    label: "Dance school",
    icon: Music,
    promise: "Courses + families + memberships",
    visual: (
      <>
        <div className="que-studios-page__type-chip">Cohort schedule</div>
        <div className="que-studios-page__type-bars">
          <div className="que-studios-page__type-bar" style={{ width: "100%" }}>
            <span>Term 2 · Ballet · cohort 8 seats · 6 / 8</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "74%" }}>
            <span>Family plan · 3 seats enrolled</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "52%" }}>
            <span>Re-enrollment → 30-day window</span>
          </div>
        </div>
      </>
    ),
    caption: "Term-based courses and family memberships re-enroll automatically at term end.",
  },
  {
    id: "wellness",
    label: "Massage & wellness",
    icon: Heart,
    promise: "Services + add-ons + repeat visits",
    visual: (
      <>
        <div className="que-studios-page__type-chip">Booking + add-ons</div>
        <div className="que-studios-page__type-bars">
          <div className="que-studios-page__type-bar" style={{ width: "72%" }}>
            <span>Deep tissue 60 min + hot stone</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "100%" }}>
            <span>Repeat visit · "book same therapist"</span>
          </div>
          <div className="que-studios-page__type-bar" style={{ width: "38%" }}>
            <span>Gift card · redeem £40</span>
          </div>
        </div>
      </>
    ),
    caption:
      "Add-ons, gift cards and repeat-visit booking redeem anywhere the wallet follows the customer.",
  },
];

/* ---------------------------------------------------------------- day */

const DAY_WITH_QUE = [
  {
    time: "8:30",
    title: "The morning is already clear.",
    body: "Before the doors open, today's schedule is settled: which classes run, who teaches, which chairs are booked, how many walk-ins to expect. The day starts with a plan instead of a puzzle.",
  },
  {
    time: "10:00",
    title: "The 10 am class fills.",
    body: "Bookings land on the calendar in real time. Capacity counts tick up on every screen at once — front desk, instructor app, door list.",
  },
  {
    time: "10:12",
    title: "A cancellation opens a seat.",
    body: "The waitlist is offered the spot automatically. One member taps yes, eligibility checks itself, and the class is full again within a minute — no one chased anyone.",
  },
  {
    time: "12:30",
    title: "A walk-in joins the queue.",
    body: "No appointment, no problem: they get a live wait estimate, and the queue slots between scheduled chairs without disturbing them. An SMS tells them when to come back in — the walk-in gets a fair deal, and the booked client gets their promise kept.",
  },
  {
    time: "15:00",
    title: "The evening teacher needs cover.",
    body: "One click swaps in the substitute. Enrolled members get the change, the pay rule follows the new assignment, and the rest of the recurring series doesn't blink.",
  },
  {
    time: "18:00",
    title: "The front desk welcomes people.",
    body: "During the evening rush the team handles members, not systems — arrivals, tips, checkouts. Everything behind it is one shared operational view.",
  },
  {
    time: "21:00",
    title: "The day closes itself.",
    body: "Shift cash-outs, pay-cycle records, attendance and revenue are already written down. Tomorrow's classes are filling, and lapsed members are receiving their win-back message.",
  },
];

/* ---------------------------------------------------------------- what you get */

const CAPABILITY_GROUPS = [
  {
    group: "Scheduling",
    items: [
      "Class scheduling with capacity",
      "Recurring courses and cohorts",
      "Waitlists with auto-promote",
      "Walk-in queues with live estimates",
      "Instructor assignment and substitutions",
      "Resources, rooms and chair rules per service",
      "Buffers and blackout periods per service type",
    ],
  },
  {
    group: "Membership",
    items: [
      "Unlimited, capped and family plans",
      "Class packs with expiry and gifting",
      "Eligibility checked at booking",
      "Paused memberships and grace periods",
      "Low-balance warnings and auto-renewal",
      "Member-only pricing without coupon codes",
    ],
  },
  {
    group: "Team",
    items: [
      "Instructor scheduling and swaps",
      "Work records per pay cycle",
      "Tips attributed to staff",
      "End-of-shift cash-outs",
      "Pay rules: per-class, per-head, revenue share",
      "Payroll-ready exports",
    ],
  },
  {
    group: "Customer",
    items: [
      "Booking on any device",
      "Membership self-service",
      "Confirmations and reminders",
      "Win-back and review requests",
      "Repeat-visit booking with the same provider",
      "Live wait estimates for walk-ins",
    ],
  },
  {
    group: "Experience",
    items: [
      "Fonts, colours and custom domain",
      "Schedule embed on any site",
      "Customer-facing booking",
      "Gift cards with a shared wallet",
      "Add-ons at checkout",
      "SMS notifications for queue position",
    ],
  },
];

/* ---------------------------------------------------------------- compare */

const COMPARE = [
  {
    need: "Classes + appointments",
    generic: "Often separate tools",
    que: "Unified where supported",
  },
  { need: "Waitlist", generic: "Basic or manual", que: "Supported workflow" },
  { need: "Memberships", generic: "External workaround", que: "Product-supported" },
  { need: "Instructor work records", generic: "Manual", que: "Product-supported" },
  { need: "Tips with staff attribution", generic: "Cash notebook", que: "Attributed at checkout" },
  { need: "Walk-ins", generic: "Separate process", que: "Integrated where supported" },
  { need: "Recurring courses and cohorts", generic: "Generic event", que: "Course-aware calendar" },
  { need: "Studio-specific workflow", generic: "Generic", que: "Designed around operation" },
];

/* ---------------------------------------------------------------- faq */

export const FAQS = [
  {
    q: "Can I run classes and one-to-one appointments together?",
    a: "Yes. Group classes, recurring courses, 1:1 chair services and walk-in queues share one calendar — each with its own capacity, duration, recurrence, waitlist, staffing and resource rules.",
  },
  {
    q: "Can members use packages?",
    a: "Yes. Pack memberships consume credits automatically when a class is booked, warn when they run low, and can be paused or gifted. Members book at member rates without coupon codes, and eligibility is checked inside the booking rather than at the door — so pack members never stand in the lobby having their balance argued over.",
  },
  {
    q: "How do waitlists work?",
    a: "When a member cancels inside the notice window, the seat is offered to the next person on the waitlist with a configurable response window. If they don't answer in time it falls through to the next member — automatically. Every cancellation re-offers revenue instead of leaving it on the table, and you always know exactly how much demand you are turning away from the waitlist length.",
  },
  {
    q: "Can instructors be substituted?",
    a: "Yes. Swapping an instructor on a single occurrence is one click; enrolled members are notified, the pay rule follows the new assignment, and the rest of the recurring series stays intact. The class never needs to be cancelled and re-booked, so members keep their spots and the cohort keeps its momentum.",
  },
  {
    q: "Can I handle walk-ins?",
    a: "Yes. Walk-ins join a live queue with a real-time wait estimate, and an SMS goes out when their turn is near. Appointments are protected — walk-ins slot between them instead of pushing them off.",
  },
  {
    q: "How do tips work?",
    a: "Tips are prompted at checkout and attributed to the staff member who delivered the service. They are separated from business revenue in reports, ready to include in payroll exports if your scheme distributes tips through payroll. Staff see what they earned per shift, which is good for morale — and good for the end-of-month conversation.",
  },
  {
    q: "How are staff work records handled?",
    a: "QUE records hours, classes and sessions per staff member each pay cycle, applies the pay rules you configured (per-class, per-head or revenue share) and exports a payroll-ready record. It feeds your payroll workflow rather than replacing it.",
  },
  {
    q: "Can I embed the schedule on my website?",
    a: "Yes. One script tag drops the schedule inline, in a popup, or as a floating action button on any site. It resizes itself and carries your branding — it looks like your site, not ours. That matters commercially: every booking that starts on your domain stays on your domain, and the trust you spent years building on your website doesn't disappear when a customer reaches the booker.",
  },
  {
    q: "Can the experience match my brand?",
    a: "Yes. Your fonts, your colours and your domain on the booking experience. Public-facing pages feel like an extension of your studio, and the booking infrastructure disappears behind your customer experience.",
  },
  {
    q: "What happens when a member cancels?",
    a: "The cancellation opens the seat to the waitlist automatically. If the member cancels their membership entirely, an opinionated win-back campaign reaches them at 3, 7 and 30 days with a tailored offer and a one-click rejoin link.",
  },
];

/* ================================================================ scenes */

const TINY = {
  chip: "que-studios-page__scene-chip",
  rail: "que-studios-page__scene-rail",
  bar: "que-studios-page__scene-bar",
  dot: "que-studios-page__scene-dot",
  note: "que-studios-page__scene-note",
};

function ScheduleScene() {
  return (
    <div className="que-studios-page__scene que-studios-page__scene--schedule" aria-hidden="true">
      <div className="que-studios-page__scene-head">
        <span className={TINY.chip}>Tuesday — one calendar, every kind of session</span>
      </div>
      <AssetVisual
        src="/studios/schedule-capacity.webp"
        alt="Today's schedule with capacity per room, chair bookings and staff & resources panels"
      />
      {SCHEDULE_BLOCKS.map((b, i) => (
        <div key={i} className="que-studios-page__schedule-row">
          <span className="que-studios-page__schedule-time">{b.time}</span>
          <div className={TINY.rail}>
            <div
              className={`${TINY.bar} que-studios-page__kind--${b.kind.toLowerCase()}`}
              style={{ width: b.width }}
            >
              <span>
                <b>{b.title}</b> · {b.detail}
              </span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
function WaitlistScene() {
  return (
    <div className="que-studios-page__scene" aria-hidden="true">
      <div className={TINY.chip}>18:00 · Evening flow · 25 / 25</div>
      <AssetVisual
        src="/studios/waitlist-engine.webp"
        alt="Waitlist engine sequence: full class, cancellation, first-in-line offer, confirmation, slot filled"
      />
      <div className={TINY.rail}>
        <div className={TINY.bar} style={{ width: "100%" }}>
          <span>Capacity full · waitlist promoted automatically</span>
        </div>
      </div>
      <div className="que-studios-page__scene-row">
        <div className={TINY.dot} />
        <div className={TINY.chip}>Cancels → seat opens</div>
        <div className={TINY.dot} />
        <div className={TINY.chip}>Offered in 1 tap</div>
        <div className={TINY.dot} />
        <div className={TINY.chip}>25 / 25 again</div>
      </div>
      <div className={TINY.note}>A full class should stay full — without anyone chasing it.</div>
    </div>
  );
}

function MemberScene() {
  return (
    <div className="que-studios-page__scene" aria-hidden="true">
      <div className={TINY.chip}>Member · pack 7 / 10 remaining</div>
      <AssetVisual
        src="/studios/member-flow.webp"
        alt="Member self-service flow: pack balance, eligibility check, credit auto-consumed, booking confirmed"
      />
      <div className={TINY.rail}>
        <div className={TINY.bar} style={{ width: "70%" }}>
          <span>Booking checked → eligible → 6 / 10 after this class</span>
        </div>
      </div>
      <div className="que-studios-page__scene-row">
        <div className={TINY.dot} />
        <div className={TINY.chip}>No coupon codes</div>
        <div className={TINY.dot} />
        <div className={TINY.chip}>Billing state visible</div>
      </div>
      <div className={TINY.note}>Eligibility is checked in the booking — not at the door.</div>
    </div>
  );
}

function FrontDeskScene() {
  return (
    <div className="que-studios-page__scene" aria-hidden="true">
      <div className={TINY.chip}>Front desk — 5:45 pm rush</div>
      <AssetVisual
        src="/studios/front-desk.webp"
        alt="A studio front desk at rush hour — the team attends members while the live view carries the day"
      />
      <div className="que-studios-page__scene-foh">
        <div className="que-studios-page__foh-item que-studios-page__foh--arriving">
          <span>Member arrives · plan checks out</span>
        </div>
        <div className="que-studios-page__foh-item que-studios-page__foh--question">
          <span>"Does my pack cover this?" → answered on screen</span>
        </div>
        <div className="que-studios-page__foh-item que-studios-page__foh--filling">
          <span>Evening class filling · 22 / 25</span>
        </div>
        <div className="que-studios-page__foh-item que-studios-page__foh--walkin">
          <span>Walk-in · est. 20 min · slot protected</span>
        </div>
        <div className="que-studios-page__foh-item que-studios-page__foh--tip">
          <span>Tip £8 → stylist M. Chen · shift total updates</span>
        </div>
        <div className="que-studios-page__foh-item que-studios-page__foh--change">
          <span>Schedule change · instructor sub → members notified</span>
        </div>
      </div>
      <div className={TINY.dot} />
      <div className={TINY.note}>Six moments, one view. The front desk stays human.</div>
    </div>
  );
}

function CheckoutScene() {
  return (
    <div className="que-studios-page__scene" aria-hidden="true">
      <div className={TINY.chip}>Checkout — after a balayage</div>
      <div className={TINY.rail}>
        <div className={TINY.bar} style={{ width: "60%" }}>
          <span>Service £95</span>
        </div>
        <div className={TINY.bar} style={{ width: "24%" }}>
          <span>Add-on gloss +£18</span>
        </div>
        <div className={TINY.bar} style={{ width: "18%" }}>
          <span>Tip £12 → stylist</span>
        </div>
      </div>
      <div className="que-studios-page__scene-row">
        <div className={TINY.dot} />
        <div className={TINY.chip}>Paid · receipt sent</div>
        <div className={TINY.dot} />
        <div className={TINY.chip}>Shift summary: £125 + tips</div>
      </div>
      <div className={TINY.note}>
        The last five minutes stay about the customer — not the calculator.
      </div>
    </div>
  );
}

function PayScene() {
  return (
    <div className="que-studios-page__scene" aria-hidden="true">
      <div className={TINY.chip}>Pay cycle · Apr 1–15 · Instructor pay rule: revenue share 45%</div>
      <AssetVisual
        src="/studios/team-pay.webp"
        alt="Staff pay cycle flow: staff profile, sessions logged, pay rule applied, cycle total, payroll-ready export"
      />
      <div className={TINY.rail}>
        <div className={TINY.bar} style={{ width: "100%" }}>
          <span>12 classes · 41 clients · revenue share calculated</span>
        </div>
      </div>
      <div className="que-studios-page__scene-row">
        <div className={TINY.dot} />
        <div className={TINY.chip}>Work record: hours + sessions</div>
        <div className={TINY.dot} />
        <div className={TINY.chip}>Tips included</div>
        <div className={TINY.dot} />
        <div className={TINY.chip}>Exported for payroll</div>
      </div>
      <div className={TINY.note}>
        One record per cycle, auditable — no end-of-period archaeology.
      </div>
    </div>
  );
}

function QueueScene() {
  return (
    <div className="que-studios-page__scene" aria-hidden="true">
      <div className={TINY.chip}>Walk-in queue · 3 waiting · est. 25 min</div>
      <div className={TINY.rail}>
        <div className={TINY.bar} style={{ width: "100%" }}>
          <span>Next: chair 2 · 4:30 → SMS "your turn is near"</span>
        </div>
      </div>
      <div className="que-studios-page__scene-row">
        <div className={TINY.dot} />
        <div className={TINY.chip}>Appointments protected</div>
        <div className={TINY.dot} />
        <div className={TINY.chip}>Queue fills the gaps</div>
      </div>
      <div className={TINY.note}>
        The unexpected part of the day shouldn't break the planned part.
      </div>
    </div>
  );
}

function BrandScene() {
  return (
    <div className="que-studios-page__scene que-studios-page__scene--brand" aria-hidden="true">
      <div className="que-studios-page__brand-frame">
        <div className="que-studios-page__brand-bar">
          <span className="que-studios-page__brand-logo">SOLSTICE STUDIOS</span>
          <span className="que-studios-page__brand-pill">Book a class</span>
        </div>
        <div className="que-studios-page__brand-body">
          <div className="que-studios-page__brand-head">
            <span>Tuesday classes</span>
            <span>6:00 pm · 3 of 25 left</span>
          </div>
          <div className="que-studios-page__brand-grid">
            <span>Vinyasa · Studio 1</span>
            <span>Yin · Studio 2</span>
            <span>Cycle · Studio 3</span>
            <span>Prenatal · Series wk 4</span>
          </div>
        </div>
        <div className="que-studios-page__brand-foot">
          <span>Powered by QUE</span>
          <span>books.solsticestudios.com</span>
        </div>
      </div>
      <div className={TINY.note}>
        Your fonts. Your colours. Your domain. The infrastructure disappears behind your brand.
      </div>
    </div>
  );
}

/* ================================================================ hero flow */

function HeroFlowScene() {
  return (
    <div
      className="que-studios-page__hero-visual-frame que-studios-page__reveal"
      aria-hidden="true"
    >
      <div className="que-studios-page__hero-flow">
        <div className="que-studios-page__flow-card">
          <div className="que-studios-page__flow-card-head">
            <MessageSquare size={15} strokeWidth={2} aria-hidden="true" />
            <span>Customer books</span>
          </div>
          <div className="que-studios-page__flow-card-body">
            <span>18:00 · Evening flow</span>
            <span>Member · pack 7/10</span>
          </div>
        </div>
        <svg
          className="que-studios-page__flow-connector"
          width="26"
          height="14"
          viewBox="0 0 26 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2 7 L20 7 M15 2 L22 7 L15 12"
            stroke="var(--qf-acid)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="que-studios-page__flow-card">
          <div className="que-studios-page__flow-card-head">
            <Users size={15} strokeWidth={2} aria-hidden="true" />
            <span>Class becomes occupied</span>
          </div>
          <div className="que-studios-page__flow-card-body">
            <div className="que-studios-page__flow-capacity">
              <div style={{ width: "88%" }}>
                <span>22 / 25 booked</span>
              </div>
            </div>
          </div>
        </div>
        <svg
          className="que-studios-page__flow-connector"
          width="26"
          height="14"
          viewBox="0 0 26 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2 7 L20 7 M15 2 L22 7 L15 12"
            stroke="var(--qf-acid)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="que-studios-page__flow-card">
          <div className="que-studios-page__flow-card-head">
            <BellRing size={15} strokeWidth={2} aria-hidden="true" />
            <span>Instructor sees the change</span>
          </div>
          <div className="que-studios-page__flow-card-body">
            <span>Roster updated · sub options ready</span>
          </div>
        </div>
        <svg
          className="que-studios-page__flow-connector"
          width="26"
          height="14"
          viewBox="0 0 26 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2 7 L20 7 M15 2 L22 7 L15 12"
            stroke="var(--qf-acid)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="que-studios-page__flow-card">
          <div className="que-studios-page__flow-card-head">
            <CreditCard size={15} strokeWidth={2} aria-hidden="true" />
            <span>Front desk sees the day</span>
          </div>
          <div className="que-studios-page__flow-card-body">
            <span>Arrivals · queue · walk-ins · tips</span>
          </div>
        </div>
        <svg
          className="que-studios-page__flow-connector"
          width="26"
          height="14"
          viewBox="0 0 26 14"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2 7 L20 7 M15 2 L22 7 L15 12"
            stroke="var(--qf-acid)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <div className="que-studios-page__flow-card que-studios-page__flow-card--end">
          <div className="que-studios-page__flow-card-head">
            <Check size={15} strokeWidth={2.4} aria-hidden="true" />
            <span>Customer gets confirmation</span>
          </div>
          <div className="que-studios-page__flow-card-body">
            <span>Reminder set · plan updated · ready</span>
          </div>
        </div>
      </div>
      <p className="que-studios-page__hero-flow-caption">
        A booking travels the whole operation — schedule, capacity, people, front desk and the
        customer's phone — without anyone passing notes.
      </p>
    </div>
  );
}

function RetentionScene() {
  return (
    <div className="que-studios-page__scene" aria-hidden="true">
      <div className={TINY.chip}>Win-back · paused 21 days</div>
      <div className={TINY.rail}>
        <div className={TINY.bar} style={{ width: "42%" }}>
          <span>Day 3 · "we miss you" + class pick</span>
        </div>
        <div className={TINY.bar} style={{ width: "30%" }}>
          <span>Day 7 · offer: week on us</span>
        </div>
        <div className={TINY.bar} style={{ width: "28%" }}>
          <span>Day 30 · one-tap rejoin</span>
        </div>
      </div>
      <div className="que-studios-page__scene-row">
        <div className={TINY.dot} />
        <div className={TINY.chip}>Return booking lands on the calendar</div>
      </div>
      <div className={TINY.note}>Keeping the relationship alive after the booking ends.</div>
    </div>
  );
}

/* ================================================================ product-UI asset visual */

function AssetVisual({
  src,
  alt,
  className = "",
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <div
      className={`que-studios-page__asset que-studios-page__reveal ${className}`}
      aria-hidden="true"
    >
      <img src={src} alt={alt} loading="lazy" width={2560} height={1440} />
    </div>
  );
}

/* ================================================================ helpers */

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
      className={`que-flagship__section que-studios-page__section que-studios-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-studios-page__container">{children}</div>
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
    <div className="que-flagship__section-intro que-studios-page__reveal">
      <p className="que-flagship__section-label">{label}</p>
      <h2>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/* ================================================================ page */

export function QueStudiosPage() {
  const rootRef = useRef<HTMLElement>(null);
  const [studioId, setStudioId] = useState("salon");

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const { reduced } = readMotionContext();
    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-studios-page__hero-headline, .que-studios-page__hero-lede, .que-studios-page__hero-actions, .que-studios-page__hero-visual",
    );
    if (heroEls.length) {
      createRevealTimeline(heroEls, {
        delayMs: 120,
        staggerMs: 110,
        distancePx: 26,
        durationMs: 800,
      });
    }
    const intros = root.querySelectorAll<HTMLElement>(".que-studios-page__reveal");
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

  const studio = STUDIO_TYPES.find((s) => s.id === studioId)!;

  return (
    <section ref={rootRef} className="que-flagship que-studios-page">
      <PublicSiteNav />

      {/* ============ 01 HERO ============ */}
      <header className="que-flagship__hero que-studios-page__hero">
        <div className="que-flagship__container">
          <div className="que-flagship__hero-grid">
            <div>
              <p className="que-flagship__eyebrow que-studios-page__eyebrow">
                Solutions · Studios &amp; Salons
              </p>
              <h1 className="que-studios-page__hero-headline">
                Keep the day moving
                <span className="que-studios-page__hero-accent">
                  {" "}
                  without chasing the schedule.
                </span>
              </h1>
              <p className="que-studios-page__hero-lede">
                Studios and salons sell time in many forms — classes, appointments, memberships,
                packages, walk-ins, repeat visits and one-off experiences. QUE brings that
                operational rhythm together: one calendar that carries the load, so the studio
                spends less time managing the day and more time doing what it does best.
              </p>
              <div className="que-studios-page__hero-actions">
                <a
                  href={CTA_PRIMARY}
                  className="que-flagship__cta que-flagship__cta--primary"
                  onClick={() => CTA_CHILD("studios_hero_start")}
                >
                  Start with QUE
                  <ArrowRight size={17} aria-hidden="true" />
                </a>
                <a
                  href="#reality"
                  className="que-flagship__cta que-flagship__cta--ghost"
                  onClick={() => CTA_CHILD("studios_hero_see")}
                >
                  See how it works
                </a>
              </div>
              <p className="que-flagship__hero-caption">
                One calendar · memberships · waitlists · walk-ins · tips · pay — built for the
                rhythm of a studio, not a meeting room.
              </p>
            </div>
            <div className="que-studios-page__hero-visual">
              <div
                className="que-studios-page__hero-asset que-studios-page__reveal"
                aria-hidden="true"
              >
                <img
                  src="/studios/hero-day.webp"
                  alt="QUE Studio Day — booking, staff, capacity, customers and schedule in one view"
                  loading="eager"
                  width={2560}
                  height={1440}
                />
              </div>
              <HeroFlowScene />
            </div>
          </div>
        </div>
      </header>

      <main id="que-main-content" tabIndex={-1}>
        {/* ============ 02 THE REALITY ============ */}
        <Section id="reality">
          <SectionIntro
            label="01 — THE REALITY"
            title={<>A studio doesn't run on one kind of booking.</>}
            lead="Tuesday, like most days: a haircut at nine, a packed class at ten, walk-ins all afternoon and a substitute teacher at night. Different booking shapes, different rules, one day. Each of these moments has its own physics — capacity, duration, eligibility, staffing, notice — and the cost of the day is carried by the team that has to keep all those rules in their head at once."
          />
          <div className="que-studios-page__timeline">
            {REALITY.map((r, i) => (
              <div key={i} className="que-studios-page__timeline-item que-studios-page__reveal">
                <div className="que-studios-page__timeline-time">{r.time}</div>
                <div className="que-studios-page__timeline-body">
                  <h3>{r.title}</h3>
                  <p>{r.body}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="que-studios-page__reality-tagline que-studios-page__reveal">
            That's not an edge case. <span>That's Tuesday.</span>
          </p>
          <div
            className="que-studios-page__reality-visual que-studios-page__reveal"
            aria-hidden="true"
          >
            <img
              src="/studios/day-timeline.webp"
              alt="Tuesday operating day timeline — 9:00 to 21:00 with color-coded booking types"
              loading="lazy"
              width={2560}
              height={1440}
            />
          </div>
        </Section>

        {/* ============ 03 THE PROBLEM / OPERATING MAP ============ */}
        <Section id="operating-map" accent="light">
          <SectionIntro
            label="02 — THE PROBLEM"
            title={<>When every booking behaves differently, the calendar isn't enough.</>}
            lead="Classes have capacity. Chairs have buffers. Walk-ins have no notice. Memberships have rules. Treat each as its own system — a separate tool, sheet or notebook for each — and the team becomes the glue between them. Every morning the studio rebuilds the picture of its own day by hand. QUE holds them as one operational map instead."
          />
          <div className="que-studios-page__map que-studios-page__reveal">
            <div className="que-studios-page__map-core">
              <CalendarDays size={26} strokeWidth={1.8} aria-hidden="true" />
              <span>One calendar</span>
              <small>every booking type, one timeline</small>
            </div>
            <div className="que-studios-page__map-orbit">
              {MAP_NODES.map((n, i) => (
                <div key={i} className="que-studios-page__map-node que-studios-page__reveal">
                  <b>{n.term}</b>
                  <span>{n.body}</span>
                </div>
              ))}
            </div>
          </div>
          <p className="que-studios-page__map-caption que-studios-page__reveal">
            Not eight tools held together by one very patient person — one system where classes,
            chairs, instructors, capacity, members, walk-ins, waitlists, payments, tips and
            follow-up all live around the same calendar.
          </p>
        </Section>

        {/* ============ 04 CLASSES + APPOINTMENTS ============ */}
        <Section id="schedule">
          <SectionIntro
            label="03 — SCHEDULING"
            title={<>One schedule for every way you sell time.</>}
            lead="A haircut, a yoga class, a strength session, a bridal trial, a walk-in queue and a recurring course — same day, same calendar, each keeping its own capacity, duration, recurrence, waitlist, staff and resource rules. The schedule should read like a truthful account of the business, because it is the single document the whole team works from."
          />
          <div className="que-studios-page__two-col">
            <div className="que-studios-page__two-col-visual que-studios-page__reveal">
              <AssetVisual
                src="/studios/schedule-capacity.webp"
                alt="Today's schedule with capacity per room, chair bookings and staff panels in one calendar"
              />
            </div>
            <div className="que-studios-page__two-col-copy">
              <div className="que-studios-page__coexist que-studios-page__reveal">
                {[
                  { k: "Capacity", v: "25 spots for the class, one body for the chair." },
                  { k: "Duration", v: "45-minute fades sit next to 6-week programs." },
                  { k: "Recurrence", v: "Cohorts stay intact when the schedule shifts." },
                  { k: "Waitlist", v: "Per-class queues that promote themselves." },
                  { k: "Staff", v: "Who teaches what, with substitutions that cascade." },
                  { k: "Resources", v: "Rooms, chairs, bikes and equipment rules per service." },
                ].map((c) => (
                  <div key={c.k} className="que-studios-page__coexist-item">
                    <b>{c.k}</b>
                    <span>{c.v}</span>
                  </div>
                ))}
              </div>
              <p className="que-studios-page__human que-studios-page__reveal">
                Your schedule finally looks like the business — not like a workaround.
              </p>
            </div>
          </div>
        </Section>

        {/* ============ 05 WAITLISTS ============ */}
        <Section id="waitlists" accent="light">
          <SectionIntro
            label="04 — WAITLISTS"
            title={<>When a spot opens, don't make your team chase it.</>}
            lead="The most wasted minutes in a studio are spent re-filling a seat that was already wanted. QUE watches the calendar and moves the waitlist before anyone notices there was a gap."
          />
          <div className="que-studios-page__steps">
            {WAITLIST_STEPS.map((s, i) => (
              <div key={i} className="que-studios-page__step que-studios-page__reveal">
                <div className="que-studios-page__step-num">{String(i + 1).padStart(2, "0")}</div>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            ))}
          </div>
          <div className="que-studios-page__steps-visual que-studios-page__reveal">
            <WaitlistScene />
          </div>
          <p className="que-studios-page__human que-studios-page__reveal">
            A full class should stay full.
          </p>
        </Section>

        {/* ============ 06 MEMBERSHIPS + PACKAGES ============ */}
        <Section id="membership">
          <SectionIntro
            label="05 — MEMBERSHIP"
            title={<>Sell memberships the way your studio actually sells them.</>}
            lead="Unlimited, ten-class packs, family plans, corporate seats, paused members and drop-ins — configured as real plan shapes, not workarounds."
          />
          <div className="que-studios-page__plans">
            {PLANS.map((p) => (
              <div key={p.id} className="que-studios-page__plan que-studios-page__reveal">
                <div className="que-studios-page__plan-head">
                  <b>{p.name}</b>
                  <span>{p.state}</span>
                </div>
                <div className="que-studios-page__plan-bars">
                  {p.bars.map((b) => (
                    <div key={b.label} className="que-studios-page__plan-bar-row">
                      <span className="que-studios-page__plan-bar-label">{b.label}</span>
                      <div className="que-studios-page__plan-bar">
                        <div style={{ width: `${b.pct}%` }}>
                          <span>{b.value}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <p>{p.note}</p>
              </div>
            ))}
          </div>
          <div className="que-studios-page__member-flow que-studios-page__reveal">
            <div className="que-studios-page__member-flow-head">
              <h3>What happens when a member books</h3>
              <p>
                The whole eligibility question — does the pack cover this class, is the plan active,
                how much is left — is answered inside the booking.
              </p>
            </div>
            <div className="que-studios-page__member-flow-steps">
              {MEMBER_FLOW.map((m) => (
                <div key={m.step} className="que-studios-page__member-flow-step">
                  <b>{m.step}</b>
                  <span>{m.body}</span>
                </div>
              ))}
            </div>
            <div className="que-studios-page__member-flow-visual">
              <MemberScene />
            </div>
          </div>
          <p className="que-studios-page__human que-studios-page__reveal">
            Less <em>"does this membership cover it?"</em> — more <em>"you're booked."</em>
          </p>
        </Section>

        {/* ============ 07 FRONT DESK ============ */}
        <Section id="front-desk" accent="light">
          <SectionIntro
            label="06 — FRONT OF HOUSE"
            title={<>Give the front desk fewer things to juggle.</>}
            lead="A customer arrives. Someone asks about their membership. A class is filling. A walk-in is waiting. A tip needs to be handled. A schedule just changed. That's one minute at a busy desk — and traditionally it means six different systems. The front desk is the most human part of the studio; it shouldn't spend its energy being the glue between tools."
          />
          <div className="que-studios-page__two-col que-studios-page__two-col--reverse">
            <div className="que-studios-page__two-col-copy">
              <div className="que-studios-page__juggle que-studios-page__reveal">
                <p className="que-studios-page__juggle-label">
                  Without a shared view, each of these is a different system:
                </p>
                {[
                  "The calendar for who is where",
                  "The spreadsheet for memberships",
                  "A notebook for the waitlist",
                  "The till for tips",
                  "A group chat for schedule changes",
                ].map((t) => (
                  <p key={t}>
                    <X size={13} strokeWidth={2.6} aria-hidden="true" />
                    {t}
                  </p>
                ))}
              </div>
              <div className="que-studios-page__juggle que-studios-page__juggle--with que-studios-page__reveal">
                <p className="que-studios-page__juggle-label">
                  With QUE, it is one operational view:
                </p>
                {[
                  "Arrivals show plan status",
                  "Eligibility answers itself",
                  "Capacity updates live",
                  "The queue has a number and an estimate",
                  "Tips, changes and shifts land in place",
                ].map((t) => (
                  <p key={t}>
                    <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                    {t}
                  </p>
                ))}
              </div>
              <p className="que-studios-page__human que-studios-page__reveal">
                The front desk should welcome people — not act as air traffic control.
              </p>
            </div>
            <div className="que-studios-page__two-col-visual que-studios-page__reveal">
              <FrontDeskScene />
            </div>
          </div>
        </Section>

        {/* ============ 08 TIPS + CHECKOUT ============ */}
        <Section id="checkout">
          <SectionIntro
            label="07 — CHECKOUT"
            title={<>Keep the last five minutes of the visit about the customer.</>}
            lead="Service, add-on, tip, checkout — with staff attribution and a shift summary that writes itself. Tipping is prompted at the moment of checkout and attributed to the person who did the work."
          />
          <div className="que-studios-page__two-col">
            <div className="que-studios-page__two-col-visual que-studios-page__reveal">
              <CheckoutScene />
            </div>
            <div className="que-studios-page__two-col-copy">
              <div className="que-studios-page__coexist que-studios-page__reveal">
                {[
                  {
                    k: "Add-ons",
                    v: "Gloss, hot stone, extensions — suggested at the moment of checkout and recorded against the service, not scribbled on a loyalty card that may never be found.",
                  },
                  {
                    k: "Tips",
                    v: "Prompted at checkout and split by who delivered the service — separated from business revenue in reports, so the till reconciles and nobody disputes their share.",
                  },
                  {
                    k: "Shift summary",
                    v: "End-of-shift cash-out includes tips, retail and adjustments automatically — the person closing up knows the day's real numbers in one view.",
                  },
                  {
                    k: "Receipt",
                    v: "Receipt and next-booking options go out on completion, turning the last moment of the visit into the start of the next one.",
                  },
                  {
                    k: "Payroll split",
                    v: "Stylist-attributed totals feed the pay-cycle record, so the checkout that rewards the team is the same checkout that pays them.",
                  },
                ].map((c) => (
                  <div key={c.k} className="que-studios-page__coexist-item">
                    <b>{c.k}</b>
                    <span>{c.v}</span>
                  </div>
                ))}
              </div>
              <p className="que-studios-page__reveal">
                The business effect is quieter than the mechanism: clients leave feeling looked
                after instead of processed, and staff leave knowing exactly what they earned.
              </p>
              <p className="que-studios-page__human que-studios-page__reveal">
                The goodbye matters more than the invoice.
              </p>
            </div>
          </div>
        </Section>

        {/* ============ 09 INSTRUCTOR PAY ============ */}
        <Section id="pay" accent="light">
          <SectionIntro
            label="08 — TEAM PAY"
            title={<>Turn the work they did into the numbers payroll needs.</>}
            lead="Per-class, per-head and revenue-share rules live on the staff profile. QUE records the work those rules run on — hours, classes and sessions — and exports a pay-cycle record your payroll workflow already speaks."
          />
          <div className="que-studios-page__pay-flow que-studios-page__reveal">
            {[
              { t: "Staff profile", b: "Pay rule, rate and tier set once." },
              { t: "Sessions & classes", b: "Work records as they happen." },
              { t: "Pay rule", b: "Per-class · per-head · revenue share." },
              { t: "Pay-cycle record", b: "Totals, tips and splits per cycle." },
              { t: "Export", b: "Payroll-ready file, auditable." },
            ].map((s, i) => (
              <div key={s.t} className="que-studios-page__pay-step">
                <div className="que-studios-page__pay-num">{String(i + 1).padStart(2, "0")}</div>
                <h3>{s.t}</h3>
                <p>{s.b}</p>
              </div>
            ))}
          </div>
          <div className="que-studios-page__pay-visual que-studios-page__reveal">
            <PayScene />
          </div>
          <p className="que-studios-page__reveal">
            QUE is the single source of work records — it feeds your payroll software rather than
            pretending to be it.
          </p>
          <p className="que-studios-page__human que-studios-page__reveal">
            Less spreadsheet archaeology at the end of the pay period.
          </p>
        </Section>

        {/* ============ 10 WALK-INS ============ */}
        <Section id="walkins">
          <SectionIntro
            label="09 — WALK-INS"
            title={<>Keep the walk-in queue moving without losing the appointments.</>}
            lead="Walk-ins are the lifeblood and the chaos of a studio at the same time. With a live queue, appointments keep their promise and walk-ins get an honest estimate instead of a maybe."
          />
          <div className="que-studios-page__two-col que-studios-page__two-col--reverse">
            <div className="que-studios-page__two-col-copy">
              <div className="que-studios-page__queue-merge que-studios-page__reveal">
                <div className="que-studios-page__queue-side">
                  <b>Appointments</b>
                  <span>Scheduled, protected, buffered.</span>
                </div>
                <div className="que-studios-page__queue-side que-studios-page__queue-side--in">
                  <b>Walk-ins</b>
                  <span>
                    Live queue · current wait · next up · estimated timing · SMS when near · no
                    booking required.
                  </span>
                </div>
                <div className="que-studios-page__queue-result">
                  <Layers size={18} aria-hidden="true" />
                  <span>One operational queue</span>
                  <small>Walk-ins fill the gaps — they never push a booked chair off.</small>
                </div>
              </div>
              <p className="que-studios-page__human que-studios-page__reveal">
                The unexpected part of the day shouldn't break the planned part.
              </p>
            </div>
            <div className="que-studios-page__two-col-visual que-studios-page__reveal">
              <QueueScene />
            </div>
          </div>
        </Section>

        {/* ============ 11 BRAND ============ */}
        <Section id="brand" accent="light">
          <SectionIntro
            label="10 — BRAND"
            title={<>Your studio should still look like your studio.</>}
            lead="Your fonts, your colours, your domain. The booking experience sits on your website as an inline block, a popup or a floating button — and carries your identity through the whole flow."
          />
          <div className="que-studios-page__brand-visual que-studios-page__reveal">
            <BrandScene />
          </div>
          <div className="que-studios-page__brand-points que-studios-page__reveal">
            {[
              {
                t: "Fonts & colours",
                b: "The booker inherits your visual identity instead of announcing ours.",
              },
              { t: "Your domain", b: "Book on your address — the booking page is your page." },
              {
                t: "Embed anywhere",
                b: "One script tag drops the flow on any site; it resizes itself and fits the layout.",
              },
            ].map((c) => (
              <div key={c.t} className="que-studios-page__brand-point">
                <Palette size={18} strokeWidth={1.8} aria-hidden="true" />
                <b>{c.t}</b>
                <span>{c.b}</span>
              </div>
            ))}
          </div>
          <p className="que-studios-page__human que-studios-page__reveal">
            The infrastructure can disappear behind your customer experience.
          </p>
        </Section>

        {/* ============ 12 RETENTION ============ */}
        <Section id="retention">
          <SectionIntro
            label="11 — RETENTION"
            title={<>The relationship shouldn't end when the class does.</>}
            lead="Most studios lose members quietly — a pause that becomes a goodbye, and nobody ever quite knows when the goodbye happened. QUE keeps the relationship alive after the booking, with messages and offers that give people an easy way back, so a lapsed member is a conversation rather than a lost revenue line."
          />
          <div className="que-studios-page__steps">
            {[
              {
                title: "Member goes quiet",
                body: "A member stops booking. QUE notices the pause — no manual list-scanning required.",
              },
              {
                title: "Trigger",
                body: "The win-back rule fires on the schedule you set: days 3, 7 and 30.",
              },
              {
                title: "Message",
                body: "A personal, studio-voiced message goes out — not a bulk blast.",
              },
              {
                title: "Offer & rejoin",
                body: "A tailored offer and a one-click rejoin link. The plan picks up where it paused.",
              },
              {
                title: "Return booking",
                body: "The comeback lands on the calendar like any other booking — with eligibility checked.",
              },
            ].map((s, i) => (
              <div key={i} className="que-studios-page__step que-studios-page__reveal">
                <div className="que-studios-page__step-num">{String(i + 1).padStart(2, "0")}</div>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </div>
            ))}
          </div>
          <div className="que-studios-page__steps-visual que-studios-page__reveal">
            <RetentionScene />
          </div>
          <p className="que-studios-page__human que-studios-page__reveal">
            Keeping the relationship alive after the booking.
          </p>
        </Section>

        {/* ============ 13 A DAY WITH QUE ============ */}
        <Section id="day" accent="light">
          <SectionIntro
            label="12 — A DAY WITH QUE"
            title={<>Tuesday, told properly.</>}
            lead="The same Tuesday from the start of the page — now told from inside the system. Every beat is a real product flow, in the order it actually happens. Nothing here is marketing theatre; this is the operating day as the calendar experiences it."
          />
          <div className="que-studios-page__day">
            {DAY_WITH_QUE.map((d, i) => (
              <div key={i} className="que-studios-page__day-item que-studios-page__reveal">
                <div className="que-studios-page__day-time">{d.time}</div>
                <div className="que-studios-page__day-body">
                  <h3>{d.title}</h3>
                  <p>{d.body}</p>
                </div>
              </div>
            ))}
          </div>
          <AssetVisual
            src="/studios/day-with-que.webp"
            alt="A day with QUE — six checkpoints from morning clear through day close"
          />
        </Section>

        {/* ============ 14 STUDIO TYPES ============ */}
        <Section id="studio-types">
          <SectionIntro
            label="13 — REAL TEAMS"
            title={<>Pick the studio that sounds like yours.</>}
            lead="One product, many operating shapes. Each of these runs on the same calendar — the scene changes, the foundation doesn't."
          />
          <div className="que-studios-page__types">
            <div className="que-studios-page__type-tabs" role="tablist" aria-label="Studio types">
              {STUDIO_TYPES.map((s) => (
                <button
                  key={s.id}
                  role="tab"
                  aria-selected={studioId === s.id}
                  className={`que-studios-page__type-tab ${studioId === s.id ? "que-studios-page__type-tab--active" : ""}`}
                  onClick={() => {
                    setStudioId(s.id);
                    CTA_CHILD(`studios_type_${s.id}`);
                  }}
                >
                  <s.icon size={17} strokeWidth={2} aria-hidden="true" />
                  {s.label}
                </button>
              ))}
            </div>
            <div className="que-studios-page__type-panel que-studios-page__reveal" role="tabpanel">
              <div className="que-studios-page__type-head">
                <div>
                  <h3>{studio.label}</h3>
                  <p className="que-studios-page__type-promise">{studio.promise}</p>
                </div>
              </div>
              {studio.visual}
              <p className="que-studios-page__type-caption">{studio.caption}</p>
            </div>
          </div>
        </Section>

        {/* ============ 15 BIG IDEA ============ */}
        <Section id="big-idea" accent="dark" className="que-studios-page__big-idea">
          <div className="que-flagship__container que-studios-page__container">
            <p className="que-flagship__section-label que-studios-page__reveal">
              14 — THE BIG IDEA
            </p>
            <h2 className="que-studios-page__big-headline que-studios-page__reveal">
              The calendar should
              <span className="que-studios-page__big-accent"> carry the load.</span>
            </h2>
            <div className="que-studios-page__big-flow que-studios-page__reveal">
              {[
                "Bookings",
                "Capacity",
                "People",
                "Customers",
                "Memberships",
                "Resources",
                "Payments",
              ].map((t) => (
                <span key={t} className="que-studios-page__big-item">
                  {t}
                </span>
              ))}
              <div className="que-studios-page__big-arrow" aria-hidden="true">
                <svg width="34" height="34" viewBox="0 0 34 34" fill="none">
                  <path
                    d="M17 4 L17 26 M8 17 L17 27 L26 17"
                    stroke="var(--qf-acid)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <span className="que-studios-page__big-result">ONE OPERATING CONTEXT</span>
            </div>
            <p className="que-studios-page__big-lead que-studios-page__reveal">
              So your team can spend more of the day with people.
            </p>
          </div>
        </Section>

        {/* ============ 16 WHAT YOU GET ============ */}
        <Section id="capabilities" accent="light">
          <SectionIntro
            label="15 — WHAT YOU GET"
            title={<>Everything, grouped by how you actually use it.</>}
            lead="This is the dense part of the page — on purpose. Five operating systems, each one a real slice of the product."
          />
          <div className="que-studios-page__caps">
            {CAPABILITY_GROUPS.map((g) => (
              <div key={g.group} className="que-studios-page__cap que-studios-page__reveal">
                <h3>{g.group}</h3>
                <ul>
                  {g.items.map((item) => (
                    <li key={item}>
                      <Check size={13} strokeWidth={2.6} aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>

        {/* ============ 17 COMPARISON ============ */}
        <Section id="compare">
          <SectionIntro
            label="16 — COMPARISON"
            title={<>Built for the way studios actually operate.</>}
            lead="A short orientation — no caricatures, no made-up competitor lists."
          />
          <div className="que-studios-page__compare-wrap que-studios-page__reveal">
            <table className="que-studios-page__compare">
              <thead>
                <tr>
                  <th>Need</th>
                  <th>Generic booking tool</th>
                  <th>QUE</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((r) => (
                  <tr key={r.need}>
                    <td>{r.need}</td>
                    <td className="que-studios-page__compare-generic">{r.generic}</td>
                    <td className="que-studios-page__compare-que">{r.que}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        {/* ============ 18 FAQ ============ */}
        <Section id="faq" accent="light">
          <SectionIntro
            label="17 — QUESTIONS"
            title={<>The answers, straight.</>}
            lead="Everything here reflects how the product actually behaves."
          />
          <div className="que-studios-page__faq">
            {FAQS.map((f) => (
              <details key={f.q} className="que-studios-page__faq-item que-studios-page__reveal">
                <summary>
                  <span>{f.q}</span>
                  <span aria-hidden="true">+</span>
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* ============ 19 FINAL CTA ============ */}
        <section className="que-flagship__closing que-studios-page__closing">
          <div className="que-flagship__container que-studios-page__container">
            <div className="que-flagship__closing-grid">
              <div className="que-flagship__closing-copy">
                <p className="que-flagship__closing-label">WHAT'S NEXT</p>
                <h2>
                  Keep the energy in the studio
                  <span> — not in the spreadsheet.</span>
                </h2>
                <p>
                  QUE gives studios one operational place for bookings, classes, members, people and
                  the moments that happen between them. The schedule carries the load so the team
                  can spend their energy on the customers in front of them.
                </p>
                <div className="que-flagship__closing-actions">
                  <a
                    href={CTA_PRIMARY}
                    className="que-flagship__cta que-flagship__cta--primary"
                    onClick={() => CTA_CHILD("studios_cta_start")}
                  >
                    Start with QUE
                    <ArrowRight size={17} aria-hidden="true" />
                  </a>
                  <a
                    href={CTA_TALK}
                    className="que-flagship__cta que-flagship__cta--ghost"
                    onClick={() => CTA_CHILD("studios_cta_talk")}
                  >
                    Talk to sales
                  </a>
                  <a
                    href="/pricing"
                    className="que-flagship__cta que-flagship__cta--link"
                    onClick={() => CTA_CHILD("studios_cta_pricing")}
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
      </main>

      <div className="que-site-palette">
        <QueSiteFooter />
      </div>
    </section>
  );
}

/* ================================================================ closing scene */

function ClosingScene() {
  return (
    <div className="que-flagship__closing-visual-frame" aria-hidden="true">
      <div className="que-studios-page__closing-scene">
        <div className="que-studios-page__closing-row">
          <span className="que-studios-page__closing-chip">Tomorrow</span>
          <span className="que-studios-page__closing-chip">9 classes</span>
          <span className="que-studios-page__closing-chip">148 booked</span>
        </div>
        <div className="que-studios-page__closing-rail">
          <div style={{ width: "100%" }}>
            <span>Mon · classes · 148 / 190</span>
          </div>
          <div style={{ width: "82%" }}>
            <span>Members active · 312</span>
          </div>
          <div style={{ width: "56%" }}>
            <span>Waitlist promoted · 6</span>
          </div>
        </div>
        <div className="que-studios-page__closing-row">
          <span className="que-studios-page__closing-chip">Pay cycle ready</span>
          <span className="que-studios-page__closing-chip">Win-back sent · 4</span>
        </div>
        <p>
          The day closes on its own — and the studio keeps its energy for the people walking through
          the door.
        </p>
      </div>
    </div>
  );
}
