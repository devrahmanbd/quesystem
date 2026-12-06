/**
 * QUE — Clinics & MedSpas solution page.
 *
 * The story this page sells is not "appointments, forms, reminders" — it is
 * the calmer operation around every appointment: a front desk that stops
 * being the system connecting everything, because the context already is.
 *
 * Narrative arc (per brief):
 *   Recognition (front-desk reality) → The human problem → Product proof
 *   (booking + practitioner + room, intake, customer journey, staff view,
 *   rooms, rescheduling, reminders, deposits, follow-up) → A Day at the
 *   Clinic → Before/after → Clinic models → Core system diagram →
 *   Outcomes → Trust → Why QUE → Honest fit → FAQ → Close.
 *
 * Visual personality: calmer than Studios & Salons — composed, reassuring,
 * quietly technological. All scenes are custom SVG / product-UI
 * constructions. No stock imagery, no clinical hype, no medical claims,
 * no unsupported compliance claims.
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
  ClipboardList,
  DoorOpen,
  UserCheck,
  ShieldCheck,
  FileText,
  Stethoscope,
  Sparkles,
  ScanFace,
  Home,
  Building2,
  Link2,
  Repeat,
  Lock,
  GitBranch,
  ArrowDownRight,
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

/* ---------------------------------------------------------------- hero flow */

const HERO_FLOW = [
  {
    icon: CalendarDays,
    head: "Customer selects appointment",
    body: "9:40 · Initial skin consultation",
  },
  { icon: Stethoscope, head: "Service identified", body: "45 min · consult protocol" },
  { icon: UserCheck, head: "Practitioner available", body: "Dr. A. Reyes · next available" },
  { icon: DoorOpen, head: "Room reserved", body: "Consult room 2 · held for 45 min" },
  {
    icon: ClipboardList,
    head: "Information collected",
    body: "Intake form · required before confirm",
  },
  { icon: Check, head: "Booking confirmed", body: "Confirmation + deposit collected" },
  { icon: BellRing, head: "Team sees the commitment", body: "Schedule · roster · reminders set" },
];

/* ---------------------------------------------------------------- reality / decision chain */

const REALITY_MOMENTS = [
  {
    time: "9:00",
    title: "A patient asks to move an appointment.",
    body: '"Can I shift Thursday 2:00 to Friday?" On paper that is one sentence. In practice it is a chain of seven quiet questions nobody asked out loud — and most practices answer all seven in their heads before committing to anything.',
  },
  {
    time: "9:01",
    title: "Which practitioner?",
    body: "Thursday was booked with the senior provider. Does Friday need to be the same person, or is the associate acceptable? The patient doesn't know the difference — the operation does.",
  },
  {
    time: "9:01",
    title: "Which room, and is it free?",
    body: "Friday 4:00 looks open on the practitioner's calendar — but is consult room 2 available at that hour, or is there a device treatment running?",
  },
  {
    time: "9:02",
    title: "What does the service actually need?",
    body: "The consultation is 45 minutes with a 10-minute turnover buffer after. A slot that fits the person but not the room, the buffer or the service isn't a slot at all — it's a future problem wearing a booking.",
  },
  {
    time: "9:02",
    title: "Does anything change with payment?",
    body: "A deposit was collected for Thursday. When the appointment moves, does the deposit move with it — or does someone now have to reconcile it by hand?",
  },
  {
    time: "9:03",
    title: "Who needs to know?",
    body: "The patient, the practitioner, the front desk, the room schedule, the reminder engine. Every one of those is a separate thread unless they already share the same record — and in most practices, they don't.",
  },
  {
    time: "9:03",
    title: "What happens to the original slot?",
    body: "Thursday 2:00 should open back up cleanly — released, not abandoned — so the waitlist can take it and the calendar stays honest.",
  },
];

const CHAIN_DECISIONS = [
  { label: "Which practitioner?", detail: "Same provider, or is another qualified?" },
  { label: "Which room?", detail: "Consult room 2 or the treatment floor?" },
  { label: "Service duration + buffer?", detail: "45 min + 10 min turnover, per the protocol." },
  { label: "Is Friday 4:00 actually free?", detail: "For the person AND the room AND the device." },
  {
    label: "Does the patient need to provide anything?",
    detail: "Intake moves with the new slot.",
  },
  {
    label: "What happens to the deposit?",
    detail: "It follows the appointment — not a manual task.",
  },
  { label: "Who needs to know?", detail: "Patient, practitioner, team — from one change." },
];

/* ---------------------------------------------------------------- human problem / before-after */

const BEFORE_SYSTEMS = [
  { t: "Calendar", d: "Provider rows, but no rooms." },
  { t: "Messages", d: "Reminders sent from a different inbox." },
  { t: "Customer record", d: "A profile the booking doesn't know." },
  { t: "Payment", d: "Deposits tracked in a till or a tab." },
  { t: "Room schedule", d: "A whiteboard only the morning team reads." },
  { t: "Team schedule", d: "A roster in someone's head." },
  { t: "Spreadsheet / memory", d: "The system everyone falls back on." },
];

/* ---------------------------------------------------------------- practitioners */

const PRACTITIONER_RULES = [
  {
    k: "Availability",
    v: "Working windows, breaks and time off per practitioner — the engine never offers a slot that ignores them.",
  },
  {
    k: "Services",
    v: "Each practitioner carries their own service list and durations — the senior provider's consult is not the associate's.",
  },
  {
    k: "Rooms & equipment",
    v: "Rooms and devices are checked alongside the person, so availability means the whole appointment fits.",
  },
  {
    k: "Buffers",
    v: "Turnover time between treatments is part of the schedule, not a hope. A patient who arrives to a room that was supposed to be free deserves better than an apology — the buffer is what prevents the apology.",
  },
  {
    k: "Substitutions",
    v: "When a practitioner is out, the day reshapes around real availability instead of a scramble. The affected slots are found by the system, not by someone working through the calendar with a highlighter.",
  },
];

/* ---------------------------------------------------------------- intake */

const INTAKE_FLOW = [
  {
    step: "Customer-facing form",
    body: "Before confirming, the patient completes the intake — contact details, service history and the treatment-specific questions. Conditional fields only ask what matters: pregnancy questions only when relevant to the treatment booked.",
  },
  {
    step: "Required to confirm",
    body: "The form gates the calendar. A slot doesn't confirm until the intake is complete — so the team never meets a patient whose background is a question mark, and the patient never sits in the room repeating a history the form already asked for.",
  },
  {
    step: "Chasing handled",
    body: "Incomplete intakes get reminder messages on the schedule you set. The front desk never has to call to ask for paperwork that was promised twice.",
  },
  {
    step: "Signed & stored",
    body: "Consent arrives signed, attached to the appointment and the patient record, exportable on demand — encrypted at rest. The signed version of every consent is attached to the record where a regulator, a patient or the practice itself can find it in seconds rather than a filing cabinet.",
  },
  {
    step: "Team view",
    body: "The practitioner opens the appointment and the context is already there. What the team sees is shaped by their role — context where it belongs, nothing it isn't. Opening the day's first appointment takes a glance instead of a briefing.",
  },
];

/* ---------------------------------------------------------------- customer journey */

const JOURNEY = [
  {
    t: "Discover",
    body: "The patient finds the practice — and the booking carries the practice's identity: fonts, colours, domain.",
  },
  {
    t: "Choose",
    body: "A service with real availability — duration, practitioner and room already intersected, so nothing shown can't be honoured. The booking page never offers a fantasy; it offers the practice's actual schedule.",
  },
  {
    t: "Book",
    body: "Confirmation without an account wall; intake collected along the way, deposit held if the service requires one.",
  },
  {
    t: "Confirm",
    body: "The confirmation carries the details and a private link — the patient manages the booking themselves, within your policy window.",
  },
  {
    t: "Prepare",
    body: "Reminders, prep instructions and the intake completion chase land on the schedule you set — not on someone's memory.",
  },
  {
    t: "Arrive",
    body: "The patient walks in with the intake already signed and the room already theirs. The front desk sees the same context the practitioner does — no clipboard, no second form, no asking for the third time. The practice feels organized because it is organized, not because someone is juggling hard.",
  },
  {
    t: "Follow up",
    body: "After-care notes, the next booking and review requests continue the thread — the relationship doesn't end at the door. The most valuable moment of a clinic relationship is the week after the treatment, and that week runs on the system too.",
  },
];

/* ---------------------------------------------------------------- staff view */

const STAFF_VIEW = {
  practitioner: [
    {
      t: "09:40",
      d: "Initial skin consultation · Room 2",
      extra: "Intake signed · deposit held · history attached",
    },
    {
      t: "11:10",
      d: "Follow-up treatment · Room 1",
      extra: "Series session 3 of 6 — series continues after today",
    },
    {
      t: "13:30",
      d: "Consultation · Room 2",
      extra: "New patient · intake pending, chased at 12:00",
    },
    {
      t: "15:00",
      d: "COMBINED · filler + skin · Room 1",
      extra: "Two services, one visit, buffers included — booked as one slot",
    },
  ],
  frontdesk: [
    {
      t: "09:40",
      d: "Initial skin consultation · Room 2",
      extra: "Arrival ready — intake signed, context visible to all surfaces",
    },
    {
      t: "10:30",
      d: "Walk-in consult · Room 3",
      extra: "Held for walk-ins — protected without blocking booked patients",
    },
    {
      t: "11:10",
      d: "Follow-up treatment · Room 1",
      extra: "Room turnover 11:00–11:10 — buffer honored before the next arrival",
    },
    { t: "14:15", d: "Moved appointment · Dr. Reyes", extra: "Was Thu 2:00 — deposit transferred" },
  ],
  admin: [
    { t: "09:40", d: "Initial skin consultation · Room 2", extra: "Full record · payment state" },
    {
      t: "Day view",
      d: "All rooms · all practitioners",
      extra: "Utilization · outstanding deposits · tomorrow's demand",
    },
    {
      t: "Audit",
      d: "Every change, readable",
      extra: "Who moved what, when — the week's rescheduling is a history, not a mystery",
    },
    { t: "Rooms", d: "3 rooms · 1 device shared", extra: "Conflicts surfaced before they land" },
  ],
};

/* ---------------------------------------------------------------- rooms */

const ROOMS_BEFORE = [
  { name: "Treatment Room 1", state: "AVAILABLE", note: "" },
  { name: "Treatment Room 2", state: "BOOKED", note: "Dr. Reyes · until 11:05" },
  { name: "Consultation Room", state: "AVAILABLE", note: "" },
];

const ROOMS_AFTER = [
  { name: "Treatment Room 1", state: "AVAILABLE", note: "11:10 follow-up lands here" },
  { name: "Treatment Room 2", state: "NOW BOOKED", note: "09:40 consult · held 45 min + buffer" },
  { name: "Consultation Room", state: "AVAILABLE", note: "Walk-in consult 10:30 still intact" },
];

/* ---------------------------------------------------------------- reschedule */

const RESCHEDULE_CHAIN = [
  {
    t: "Patient requests Friday 4:00",
    body: "The request re-runs the whole pipeline — practitioner, room, service duration, buffers, notice window — before it is allowed.",
  },
  {
    t: "Appointment moves",
    body: "Thursday 2:00 is released cleanly; the waitlist is offered it the moment it opens.",
  },
  {
    t: "Deposit follows",
    body: "The deposit state travels with the appointment — no new charge, no reconciliation task.",
  },
  {
    t: "Everyone is told",
    body: "The patient's confirmation updates, the practitioner's day reshapes, the room's state changes — one operation, not a cleanup project.",
  },
  {
    t: "The record remembers",
    body: "Confirmed → rescheduled is a real state change with full history — what moved, when, and what the operation did about it.",
  },
];

/* ---------------------------------------------------------------- reminders */

const REMINDER_FLOW = [
  {
    t: "Booking confirmed",
    body: "The confirmation email arrives with the private management link — reschedule and cancel are the patient's to control.",
  },
  {
    t: "Reminder sent",
    body: "SMS or email on the intervals you set. Prep instructions, parking notes, what to bring — the consistency of a system, not a person's memory.",
  },
  {
    t: "Intake chased",
    body: "Incomplete intake gets its own reminders at your intervals. The front desk never carries this list, and the patient never gets the slightly embarrassed phone call about paperwork they forgot.",
  },
  {
    t: "Appointment happens",
    body: "The day runs on the same record everyone already read — the patient, the front desk and the practitioner are all reading from the same page because it is, literally, the same record.",
  },
  {
    t: "Follow-up sent",
    body: "After-care notes and the next-booking prompt continue the thread automatically — the relationship is maintained by the system between visits, not just at the desk.",
  },
];

/* ---------------------------------------------------------------- deposits */

const DEPOSIT_FLOW = [
  {
    step: "Booking",
    body: "A slot for a 45-minute treatment — with the deposit requirement attached to the service, not remembered per patient.",
  },
  {
    step: "Deposit collected",
    body: "The deposit is captured at booking and held on file. The slot is now a commitment on both sides — not a hope. No-shows stop being a cost the practice quietly absorbs.",
  },
  {
    step: "Appointment moves or completes",
    body: "Deposit state travels with the appointment: transferred on a move, settled or refunded on completion.",
  },
  {
    step: "Policy window respected",
    body: "Inside the window, cancellations refund per the policy. Outside it, the policy applies automatically — and the conversation is never awkward.",
  },
  {
    step: "Team sees the commercial state",
    body: "Confirmed, deposited, refunded, no-showed — the front desk knows what is actually committed. Money conversations stop being improvised at the counter because the policy already said everything that needed saying.",
  },
];

/* ---------------------------------------------------------------- follow-up */

const FOLLOWUP_FLOW = [
  {
    t: "Appointment completed",
    body: "The record carries what happened — service, practitioner, room, payment state. The appointment ends; the thread doesn't. Most practices lose patients between visits not because the care was poor but because nothing connected the visits.",
  },
  {
    t: "After-care lands",
    body: "The post-procedure message goes out on the schedule you set — instructions attached to the exact treatment they had, because generic after-care sheets are how instructions get ignored.",
  },
  {
    t: "Review prompt",
    body: "A review request that reaches the patient when the outcome is fresh — from the same record, not a mailing list. Timing matters: the week after the treatment is when the patient actually feels the result.",
  },
  {
    t: "Next step offered",
    body: "The follow-up course, the next session of the series, the maintenance plan — the easy next booking is already one tap away.",
  },
];

/* ---------------------------------------------------------------- a day */

const DAY = [
  {
    time: "8:00",
    title: "The day opens already settled.",
    body: "Before the doors open, today's appointments are visible — practitioners, rooms, intakes, deposits. The front desk starts with the picture instead of rebuilding it.",
  },
  {
    time: "9:15",
    title: "A patient arrives.",
    body: "The context is already there — intake signed, deposit settled, room assigned. Nobody scrambles. Nobody apologizes. The front desk welcomes instead of searches, because the first ninety seconds of an appointment decide whether the patient feels handled or cared for.",
  },
  {
    time: "11:00",
    title: "A booking changes.",
    body: "The patient moves their afternoon consult. The operation reflects it — practitioner, room, deposit, reminders — from one operation. There is no moment where the day is half-updated and someone has to work out what the calendar actually means.",
  },
  {
    time: "13:30",
    title: "Room availability shifts.",
    body: "A treatment finishes early; the room's state updates and the team sees the new availability the moment it exists. Fifteen minutes of free room is worth something — a walk-in, an earlier follow-up — but only if the team can actually see it.",
  },
  {
    time: "15:00",
    title: "Another patient books.",
    body: "Only availability the practice can actually honour is offered — practitioner, room and service already aligned. The booking confirms with intake complete, and the day reshapes around it without anyone being told — because everyone is already looking at the same record.",
  },
  {
    time: "17:30",
    title: "The day closes with the work visible.",
    body: "Outstanding intakes, pending deposits, tomorrow's confirmations and the rescheduling history of the day — all readable, nothing reconstructed from memory. The team that closes the shift knows exactly what tomorrow opens with.",
  },
];

/* ---------------------------------------------------------------- clinic models */

interface ClinicModel {
  id: string;
  label: string;
  promise: string;
  caption: string;
  visual: React.ReactNode;
}

function ModelClinic() {
  return (
    <div className="que-clinics-page__model-scene" aria-hidden="true">
      <div className="que-clinics-page__model-cols">
        <div className="que-clinics-page__model-col">
          <b>Practitioners</b>
          <span>Working windows, service lists, rooms and buffers per person.</span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Services</b>
          <span>Durations, requirements and deposit rules per service.</span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Rooms</b>
          <span>Rooms scheduled alongside practitioners — availability means both.</span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Intake</b>
          <span>Required forms gate the calendar; signed context travels with the visit.</span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Follow-up</b>
          <span>After-care and the next visit continue the thread automatically.</span>
        </div>
      </div>
    </div>
  );
}

function ModelMedspa() {
  return (
    <div className="que-clinics-page__model-scene" aria-hidden="true">
      <div className="que-clinics-page__model-cols">
        <div className="que-clinics-page__model-col">
          <b>Providers</b>
          <span>
            Each provider's calendar, services and rooms intersect before a slot is offered.
          </span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Treatments</b>
          <span>
            45-minute protocols with buffers — the schedule respects the treatment, not just the
            clock.
          </span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Rooms</b>
          <span>Treatment and consult rooms scheduled as real capacity.</span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Add-ons</b>
          <span>
            Combined visits — filler plus skin treatment — book as one slot with the right buffers.
          </span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Deposits</b>
          <span>Deposits held at booking; policy applies automatically, never awkwardly.</span>
        </div>
      </div>
    </div>
  );
}

function ModelIndependent() {
  return (
    <div className="que-clinics-page__model-scene" aria-hidden="true">
      <div className="que-clinics-page__model-cols">
        <div className="que-clinics-page__model-col">
          <b>Personal schedule</b>
          <span>
            One practitioner, full control — working windows, buffers and breaks respected.
          </span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Services</b>
          <span>Your service list with durations and deposit rules set once, applied always.</span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Customer history</b>
          <span>Repeat visitors arrive with their context attached — no re-explaining.</span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Payments</b>
          <span>Deposits and completed payments settled in one record, readable at a glance.</span>
        </div>
      </div>
    </div>
  );
}

function ModelMulti() {
  return (
    <div className="que-clinics-page__model-scene" aria-hidden="true">
      <div className="que-clinics-page__model-cols">
        <div className="que-clinics-page__model-col">
          <b>Teams</b>
          <span>
            Multiple providers, one workspace — every practitioner's availability in the same place.
          </span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Resources</b>
          <span>Shared rooms and devices surface conflicts before they land on the day.</span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Availability</b>
          <span>Only slots where practitioner, room and service all align are ever offered.</span>
        </div>
        <div className="que-clinics-page__model-col">
          <b>Central visibility</b>
          <span>
            The practice sees the whole day; each role sees the part that matters to them.
          </span>
        </div>
      </div>
    </div>
  );
}

const CLINIC_MODELS: ClinicModel[] = [
  {
    id: "clinic",
    label: "Medical / wellness clinic",
    promise: "Practitioners, rooms, services and intake that travel with every visit.",
    caption:
      "The consultation calendar respects the clinical rhythm — buffers, turnover and the intake that comes before the door — so every visit starts with the paperwork done and the room ready, not with the practitioner asking the same questions twice.",
    visual: <ModelClinic />,
  },
  {
    id: "medspa",
    label: "Medspa",
    promise: "Providers, treatments and deposits coordinated per visit.",
    caption:
      "Combined visits, treatment protocols and deposits handled as one slot with the right buffers — the two-hour appointment that is actually three procedures, booked honestly.",
    visual: <ModelMedspa />,
  },
  {
    id: "independent",
    label: "Independent practitioner",
    promise: "One practitioner, fully coordinated.",
    caption:
      "The same operational depth without the multi-provider complexity — a schedule that finally matches how you work, with rooms, intake and reminders doing the background work that used to be yours.",
    visual: <ModelIndependent />,
  },
  {
    id: "multi",
    label: "Multi-provider clinic",
    promise: "Teams, rooms and central visibility.",
    caption: "Shared rooms and devices surfacing only the slots where everything actually aligns.",
    visual: <ModelMulti />,
  },
];

/* ---------------------------------------------------------------- core system */

const CORE_EDGES = [
  { from: "Customer", to: "Booking" },
  { from: "Service", to: "Booking" },
  { from: "Practitioner", to: "Booking" },
  { from: "Room / Resource", to: "Booking" },
  { from: "Payment", to: "Booking" },
  { from: "Communication", to: "Booking" },
  { from: "Service", to: "Practitioner" },
];

/* ---------------------------------------------------------------- outcomes */

const OUTCOMES = [
  {
    t: "Less front-desk coordination",
    body: "The system carries more of the context, so the front desk spends its energy on people rather than on reconciling systems. The skill stays in the room; the searching stops.",
  },
  {
    t: "Fewer avoidable handoffs",
    body: "Relevant information is easier to find because it already lives where the work happens — the booking record, not a second inbox.",
  },
  {
    t: "Better customer experience",
    body: "Booking, preparation and follow-up feel like one connected experience — because they run on one connected record. Patients can't see the system, but they can feel it — in the absence of the calls they no longer receive.",
  },
  {
    t: "Clearer daily operations",
    body: "The team can see what needs attention — outstanding intakes, room states, tomorrow's confirmations — without asking around.",
  },
  {
    t: "More room to grow",
    body: "A stronger operational foundation supports increasing complexity where QUE capabilities allow — more providers, more rooms, more locations — without the daily chaos that usually scales with them. The practice adds the next provider instead of adding the next crisis.",
  },
];

/* ---------------------------------------------------------------- trust */

const TRUST_ITEMS = [
  {
    icon: Lock,
    t: "Permissions & tenant isolation",
    body: "Roles define what each surface can read and change, and tenant-isolated access means what one surface can see is defined by its credentials. Patient context reaches the practitioner's view — administrative data doesn't reach places it shouldn't. Who can see what is enforced by the platform, not by a folder discipline everyone hopes people follow.",
  },
  {
    icon: ShieldCheck,
    t: "Data handling",
    body: "Form data, including intake and signed consent, is encrypted at rest. Data export is built in — patients can request their records in machine-readable formats.",
  },
  {
    icon: GitBranch,
    t: "Auditability",
    body: 'The platform keeps a per-record audit log. Every state change — booked, moved, cancelled, paid — is readable afterward, so a week of rescheduling is a history, not a mystery. When someone asks "who changed this?" the answer is one lookup away.',
  },
  {
    icon: FileText,
    t: "Authentication & infrastructure options",
    body: "The authentication model, deployment options and self-hosted architecture are documented openly — on the security page and the documentation, not in a sales deck.",
  },
];

/* ---------------------------------------------------------------- why QUE */

const WHY = [
  {
    t: "Not another calendar.",
    body: "Because an appointment affects more than time — the practitioner, the room, the service, the payment and the communication around it. A calendar that only knows the when is answering only one of the six questions.",
  },
  {
    t: "Not just a form.",
    body: "Because information needs operational context. An intake form attached to nothing is just paperwork waiting to be lost.",
  },
  {
    t: "Not just a CRM.",
    body: "Because the work needs to move. A record of the patient is not the same as a room booked, a deposit held and a reminder sent.",
  },
  {
    t: "Not just a payment system.",
    body: "Because the appointment still needs coordination — a paid slot with no practitioner and no room is still a problem.",
  },
  {
    t: "QUE",
    body: "Because the operational relationship lives around the booking — everything that appointment touches is visible in one place.",
  },
];

/* ---------------------------------------------------------------- honest fit */

const HONEST = [
  "Your workflow is straightforward — one service, one person, no rooms. If that is true today, revisit the fit when the work changes.",
  "You only need a basic booking link and nothing more.",
  "You run a single-booker practice where the owner does everything and nothing else is ever in play. You don't need staff, room or resource coordination at all.",
  "You don't need the operational context around the appointment — everything about each booking is already obvious to everyone without a system.",
  "Your team isn't ready to change the current workflow yet.",
];

/* ---------------------------------------------------------------- faq */

export const FAQS = [
  {
    q: "Can I manage different practitioners?",
    a: "Yes. Each practitioner carries their own working windows, service list, rooms and buffers. The engine never offers a slot that ignores a practitioner's rules — and when someone is out, the day reshapes around real availability instead of requiring someone to manually untangle it.",
  },
  {
    q: "Can appointments use rooms and resources?",
    a: "Yes. Rooms and equipment are scheduled alongside practitioners, so a slot is only offered when the person, the room and the service duration all fit together — with the turnover buffers included. Shared devices get the same treatment: if two treatments need the same machine, the conflict surfaces before the bookings land on the day.",
  },
  {
    q: "Can customers submit information before booking?",
    a: "Yes. Intake forms can be required to confirm a booking, so the calendar never holds a slot with missing context. Conditional fields only ask what matters to the booked service, and incomplete intakes are chased by reminders on your schedule.",
  },
  {
    q: "Can customers reschedule?",
    a: "Yes — within the policy window you set. The reschedule re-validates against every rule before it is allowed — practitioner, room, service, buffers — and the deposit, reminders and team notifications follow the move automatically, so the team never has to rebuild the day by hand.",
  },
  {
    q: "How do reminders work?",
    a: "SMS or email on the intervals you choose — confirmation, prep instructions, incomplete-intake chases and after-care. Webhooks let your own messaging tools join the flow if you already use one. The consistency comes from the system, not someone's memory, and the interval for each message type is set once rather than re-decided every day.",
  },
  {
    q: "Can I take deposits or payments?",
    a: "Yes. Deposits are collected at booking and held on file, with the deposit state traveling with the appointment — transferred on a move, settled or refunded on completion. Cancellation policy applies automatically inside or outside your window.",
  },
  {
    q: "Can staff see different information?",
    a: "Yes. Roles shape the view: practitioners see the appointments and the customer context they need, front desk sees arrivals and room state, and administrative data stays where it belongs. What each surface can read is defined by its credentials — the separation is enforced, not just written in a staff handbook.",
  },
  {
    q: "Can I support multiple locations?",
    a: "Yes. One workspace with multiple locations — shared services, location-specific pricing and central visibility, so the practice sees the whole day across sites.",
  },
  {
    q: "Can I embed booking into my website?",
    a: "Yes. One script tag drops the schedule inline, in a popup, or as a floating button on any site — with your fonts, colours and domain, so the booking experience looks like your practice, not ours.",
  },
  {
    q: "Can I customize the customer experience?",
    a: "Yes. Fonts, colours and a custom domain on the booking pages, your own confirmation and reminder messages, and your own workflows attached through webhooks. The patient's experience should feel like your practice's, not a booking widget's — which is why the branding controls cover the whole surface.",
  },
  {
    q: "How does QUE handle customer information?",
    a: "Form data is collected into the patient record and attached to the appointment, encrypted at rest, with per-record audit logging and built-in export for patient data requests. Who can see what is defined by roles — and the technical controls are documented on the security page, because a practice that trusts you with patient information deserves to be able to verify how it's held.",
  },
];

/* ================================================================ scenes */

function HeroBookingScene() {
  return (
    <div
      className="que-clinics-page__hero-visual-frame que-clinics-page__reveal"
      aria-hidden="true"
    >
      {/* product-UI visual: hero-day — generated when image quota resets */}
      <div className="que-clinics-page__hero-flow">
        {HERO_FLOW.map((f, i, arr) => (
          <React.Fragment key={f.head}>
            <div
              className={`que-clinics-page__flow-card ${i === 0 ? "que-clinics-page__flow-card--first" : ""} ${i === arr.length - 1 ? "que-clinics-page__flow-card--end" : ""}`}
            >
              <div className="que-clinics-page__flow-card-head">
                <f.icon size={15} strokeWidth={2} aria-hidden="true" />
                <span>{f.head}</span>
              </div>
              <div className="que-clinics-page__flow-card-body">
                <span>{f.body}</span>
              </div>
            </div>
            {i < arr.length - 1 && (
              <svg
                className="que-clinics-page__flow-connector"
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
            )}
          </React.Fragment>
        ))}
      </div>
      <p className="que-clinics-page__hero-flow-caption">
        One booking becomes an operationally complete appointment — before anyone on the team has to
        ask a single question about it.
      </p>
    </div>
  );
}

function DecisionChainScene() {
  return (
    <div className="que-clinics-page__scene que-clinics-page__reveal" aria-hidden="true">
      <div className="que-clinics-page__quote-bubble">
        <MessageSquare size={16} strokeWidth={2} aria-hidden="true" />
        <span>"Can I move my Thursday 2:00 appointment to Friday?"</span>
      </div>
      <div className="que-clinics-page__chain">
        {CHAIN_DECISIONS.map((d, i, arr) => (
          <div key={d.label} className="que-clinics-page__chain-item">
            <span className="que-clinics-page__chain-index">{String(i + 1).padStart(2, "0")}</span>
            <strong>{d.label}</strong>
            <span className="que-clinics-page__chain-detail">{d.detail}</span>
            {i < arr.length - 1 && (
              <span className="que-clinics-page__chain-arrow" aria-hidden="true">
                <ArrowDownRight size={13} strokeWidth={2.6} />
              </span>
            )}
          </div>
        ))}
      </div>
      <p className="que-clinics-page__scene-note">
        One sentence from a patient is seven decisions for the front desk — and each one reaches a
        different system.
      </p>
    </div>
  );
}

function BeforeAfterScene() {
  return (
    <div className="que-clinics-page__two-systems que-clinics-page__reveal" aria-hidden="true">
      <div className="que-clinics-page__system que-clinics-page__system--before">
        <div className="que-clinics-page__system-head">
          <h3>Without the context layer</h3>
          <span>The front desk is the system connecting everything.</span>
        </div>
        <div className="que-clinics-page__system-items">
          {BEFORE_SYSTEMS.map((s) => (
            <div key={s.t} className="que-clinics-page__system-item">
              <b>{s.t}</b>
              <span>{s.d}</span>
            </div>
          ))}
        </div>
        <p className="que-clinics-page__system-sum">
          Seven surfaces, one person holding them together.
        </p>
      </div>
      <div className="que-clinics-page__system que-clinics-page__system--after">
        <div className="que-clinics-page__system-head">
          <h3>With QUE</h3>
          <span>One connected operational context.</span>
        </div>
        <div className="que-clinics-page__system-center">
          <div className="que-clinics-page__system-core">
            <CalendarDays size={24} strokeWidth={1.8} aria-hidden="true" />
            <b>The booking record</b>
          </div>
          <div className="que-clinics-page__system-rings">
            {["Practitioner", "Room", "Intake", "Payment", "Reminders", "Team"].map((t) => (
              <span key={t} className="que-clinics-page__system-ring-item">
                {t}
              </span>
            ))}
          </div>
        </div>
        <p className="que-clinics-page__system-sum">
          {" "}
          Let the system carry more of the coordination — every relationship around the appointment,
          held together where it can be seen. When the relationships are visible, the decisions take
          care of themselves, and the team stops being the glue.
        </p>
      </div>
    </div>
  );
}

function PractitionerScene() {
  return (
    <div className="que-clinics-page__scene" aria-hidden="true">
      <div className="que-clinics-page__scene-head">
        <h3>Thursday — availability the practice can honour</h3>
        <div className="que-clinics-page__scene-tags">
          <span className="que-clinics-page__chip">Service: initial consult · 45 min</span>
          <span className="que-clinics-page__chip">Buffer: 10 min turnover</span>
          <span className="que-clinics-page__chip">Room: consult room 2</span>
        </div>
      </div>
      <div className="que-clinics-page__practitioners">
        {[
          { name: "Dr. A. Reyes", note: "Qualifies · next aligned slot 9:40", state: "offered" },
          {
            name: "Dr. M. Okafor",
            note: "Qualifies · consult room 2 free at 13:30",
            state: "offered",
          },
          {
            name: "Associate · L. Park",
            note: "Qualifies — intake-first consults only",
            state: "conditional",
          },
        ].map((p) => (
          <div
            key={p.name}
            className={`que-clinics-page__practitioner-card que-clinics-page__practitioner-card--${p.state}`}
          >
            <b>{p.name}</b>
            <span>{p.note}</span>
          </div>
        ))}
      </div>
      <div className="que-clinics-page__scene-row">
        <div className="que-clinics-page__dot" />
        <div className="que-clinics-page__chip">
          Slot offered = practitioner AND room AND duration AND buffer all agree.
        </div>
      </div>
      <p className="que-clinics-page__scene-note">
        The calendar never offers a slot the practice can't honour — because the booking page was
        built from the rules, not after them. What the patient sees is the truth of the schedule.
      </p>
    </div>
  );
}

function IntakeScene() {
  return (
    <div className="que-clinics-page__scene" aria-hidden="true">
      <div className="que-clinics-page__intake-cols">
        <div className="que-clinics-page__intake-col">
          <b>Customer-facing form</b>
          <div className="que-clinics-page__intake-fields">
            <div className="que-clinics-page__intake-field">
              <span>Contact details</span>
              <span className="que-clinics-page__check">
                <Check size={13} strokeWidth={2.6} />
              </span>
            </div>
            <div className="que-clinics-page__intake-field">
              <span>Service history</span>
              <span className="que-clinics-page__check">
                <Check size={13} strokeWidth={2.6} />
              </span>
            </div>
            <div className="que-clinics-page__intake-field">
              <span>Treatment-specific questions</span>
              <span className="que-clinics-page__check">
                <Check size={13} strokeWidth={2.6} />
              </span>
            </div>
            <div className="que-clinics-page__intake-field">
              <span>Consent — signed</span>
              <span className="que-clinics-page__check">
                <Check size={13} strokeWidth={2.6} />
              </span>
            </div>
            <div className="que-clinics-page__intake-field que-clinics-page__intake-field--conditional">
              <span>Conditional: pregnancy · only when relevant</span>
              <span className="que-clinics-page__check">
                <X size={13} strokeWidth={2.6} />
              </span>
            </div>
          </div>
        </div>
        <div className="que-clinics-page__intake-arrow" aria-hidden="true">
          <ArrowRight size={18} strokeWidth={2} />
        </div>
        <div className="que-clinics-page__intake-col">
          <b>Stored context</b>
          <div className="que-clinics-page__intake-fields">
            <div className="que-clinics-page__intake-field">
              <span>Attached to patient + appointment</span>
              <span className="que-clinics-page__check">
                <Check size={13} strokeWidth={2.6} />
              </span>
            </div>
            <div className="que-clinics-page__intake-field">
              <span>Encrypted at rest</span>
              <span className="que-clinics-page__check">
                <Check size={13} strokeWidth={2.6} />
              </span>
            </div>
            <div className="que-clinics-page__intake-field">
              <span>Exportable on demand</span>
              <span className="que-clinics-page__check">
                <Check size={13} strokeWidth={2.6} />
              </span>
            </div>
          </div>
        </div>
        <div className="que-clinics-page__intake-arrow" aria-hidden="true">
          <ArrowRight size={18} strokeWidth={2} />
        </div>
        <div className="que-clinics-page__intake-col">
          <b>Team view</b>
          <div className="que-clinics-page__intake-fields">
            <div className="que-clinics-page__intake-field">
              <span>Practitioner: clinical context</span>
              <span className="que-clinics-page__check">
                <Check size={13} strokeWidth={2.6} />
              </span>
            </div>
            <div className="que-clinics-page__intake-field">
              <span>Front desk: arrival state</span>
              <span className="que-clinics-page__check">
                <Check size={13} strokeWidth={2.6} />
              </span>
            </div>
            <div className="que-clinics-page__intake-field">
              <span>Admin: full record</span>
              <span className="que-clinics-page__check">
                <Check size={13} strokeWidth={2.6} />
              </span>
            </div>
          </div>
        </div>
      </div>
      <p className="que-clinics-page__scene-note">
        What is collected, where it goes, who can see it — decided once, enforced always. Trust in a
        patient-facing practice is built in these small, invisible consistencies.
      </p>
    </div>
  );
}

function StaffViewScene({ viewId }: { viewId: "practitioner" | "frontdesk" | "admin" }) {
  const view = STAFF_VIEW[viewId];
  return (
    <div className="que-clinics-page__scene" aria-hidden="true">
      <div className="que-clinics-page__scene-head">
        <h3>Today — as this role sees it</h3>
        <div className="que-clinics-page__scene-tags">
          <span className="que-clinics-page__chip">Same record · different view</span>
        </div>
      </div>
      <div className="que-clinics-page__appointments">
        {view.map((a) => (
          <div key={`${a.t}-${a.d}`} className="que-clinics-page__appointment-card">
            <b>{a.t}</b>
            <span>{a.d}</span>
            <small>{a.extra}</small>
          </div>
        ))}
      </div>
      <p className="que-clinics-page__scene-note">
        The practitioner starts the appointment knowing what matters — and nothing they don't.
      </p>
    </div>
  );
}

function RoomsScene() {
  return (
    <div className="que-clinics-page__scene" aria-hidden="true">
      <div className="que-clinics-page__rooms">
        {ROOMS_BEFORE.map((r) => (
          <div
            key={r.name}
            className={`que-clinics-page__room que-clinics-page__room--${r.state.toLowerCase()}`}
          >
            <b>{r.name}</b>
            <span className="que-clinics-page__room-state">{r.state}</span>
            <small>{r.note}</small>
          </div>
        ))}
      </div>
      <div className="que-clinics-page__rooms-connector" aria-hidden="true">
        <ArrowRight size={16} strokeWidth={2} />
        <span>09:40 consult confirms →</span>
      </div>
      <div className="que-clinics-page__rooms">
        {ROOMS_AFTER.map((r) => (
          <div
            key={r.name}
            className={`que-clinics-page__room que-clinics-page__room--${r.state.toLowerCase().replace("now ", "")}`}
          >
            <b>{r.name}</b>
            <span className="que-clinics-page__room-state">{r.state}</span>
            <small>{r.note}</small>
          </div>
        ))}
      </div>
      <p className="que-clinics-page__scene-note">
        A room becomes occupied, the state changes, and the next booking options adjust with it. No
        announcement needed — the day simply reflects itself, and the team keeps working from a
        picture that is always current.
      </p>
    </div>
  );
}

function ReminderScene() {
  return (
    <div className="que-clinics-page__scene" aria-hidden="true">
      <div className="que-clinics-page__reminders">
        {[
          { t: "Booking confirmed", d: "Confirmation + private management link" },
          { t: "Reminders sent", d: "SMS / email at your intervals" },
          { t: "Intake chased", d: "Until complete — automatically" },
          { t: "Appointment happens", d: "On the record everyone read" },
          { t: "Follow-up sent", d: "After-care + next booking prompt" },
        ].map((s, i, arr) => (
          <React.Fragment key={s.t}>
            <div
              className={`que-clinics-page__reminder-card ${i === 0 ? "que-clinics-page__reminder-card--first" : ""}`}
            >
              <b>{s.t}</b>
              <span>{s.d}</span>
            </div>
            {i < arr.length - 1 && (
              <div className="que-clinics-page__reminder-arrow" aria-hidden="true">
                <ArrowDownRight size={13} strokeWidth={2.6} />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
      <p className="que-clinics-page__scene-note">
        Important steps become consistent when they are part of the system — not part of someone's
        memory. On a busy week, the patient should receive exactly the same care in communication
        whether the front desk remembered or not.
      </p>
    </div>
  );
}

function DepositScene() {
  return (
    <div className="que-clinics-page__scene" aria-hidden="true">
      <div className="que-clinics-page__deposit-cols">
        <div className="que-clinics-page__deposit-col">
          <b>The service</b>
          <span>45-minute treatment</span>
          <span>Deposit required to confirm</span>
        </div>
        <div className="que-clinics-page__deposit-arrow" aria-hidden="true">
          <ArrowRight size={16} strokeWidth={2} />
        </div>
        <div className="que-clinics-page__deposit-col">
          <b>At booking</b>
          <span>Deposit held on file</span>
          <span>Slot becomes a commitment</span>
        </div>
        <div className="que-clinics-page__deposit-arrow" aria-hidden="true">
          <ArrowRight size={16} strokeWidth={2} />
        </div>
        <div className="que-clinics-page__deposit-col">
          <b>The policy</b>
          <span>Window respected</span>
          <span>Refund / no-show applied automatically</span>
        </div>
      </div>
      <div className="que-clinics-page__deposit-states">
        {[
          { s: "Confirmed", note: "Deposit collected" },
          { s: "Moved", note: "Deposit follows the appointment" },
          { s: "Completed", note: "Settled" },
          { s: "Cancelled in window", note: "Refunded per policy" },
          { s: "No-show", note: "Policy applies" },
        ].map((d) => (
          <div key={d.s} className="que-clinics-page__deposit-state">
            <b>{d.s}</b>
            <span>{d.note}</span>
          </div>
        ))}
      </div>
      <p className="que-clinics-page__scene-note">
        The team knows what is actually committed — without opening a second system. And the policy
        does the talking at the counter, so the practice never has to improvise a money
        conversation.
      </p>
    </div>
  );
}

function FollowupScene() {
  return (
    <div className="que-clinics-page__scene" aria-hidden="true">
      <div className="que-clinics-page__followup">
        {[
          { t: "Completed", d: "Service · practitioner · payment state recorded" },
          { t: "After-care", d: "Sent on your schedule, attached to the treatment" },
          { t: "Review prompt", d: "From the same record, not a mailing list" },
          { t: "Next step", d: "The next booking is already one tap away" },
        ].map((s, i, arr) => (
          <React.Fragment key={s.t}>
            <div className="que-clinics-page__followup-card">
              <b>{s.t}</b>
              <span>{s.d}</span>
            </div>
            {i < arr.length - 1 && (
              <div className="que-clinics-page__followup-arrow" aria-hidden="true">
                <ArrowRight size={13} strokeWidth={2.6} />
              </div>
            )}
          </React.Fragment>
        ))}
      </div>
      <p className="que-clinics-page__scene-note">
        The appointment ending shouldn't mean the relationship disappears. The follow-up is where
        retention is actually decided — and this is where most practices quietly lose patients they
        worked hard to win.
      </p>
    </div>
  );
}

function CoreSystemScene() {
  return (
    <div className="que-clinics-page__core que-clinics-page__reveal" aria-hidden="true">
      <div className="que-clinics-page__core-grid">
        <div className="que-clinics-page__core-left">
          <div className="que-clinics-page__core-node que-clinics-page__core-node--center">
            <CalendarDays size={20} strokeWidth={1.8} aria-hidden="true" />
            <b>The booking</b>
          </div>
          <div className="que-clinics-page__core-nodes">
            {[
              "Customer",
              "Service",
              "Practitioner",
              "Room / Resource",
              "Payment",
              "Communication",
            ].map((t) => (
              <div key={t} className="que-clinics-page__core-node">
                <span>{t}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="que-clinics-page__core-line" aria-hidden="true" />
        <div className="que-clinics-page__core-right">
          <p>
            One appointment. One operational context. Every relationship around the appointment —
            who, what, where, paid, told — stays visible from the same record, so the team never has
            to reconstruct the picture of their own day.
          </p>
        </div>
      </div>
    </div>
  );
}

function TrustLinks() {
  return (
    <div className="que-clinics-page__trust-links">
      <a href="/security" className="que-clinics-page__trust-link">
        Security &amp; deployment <ArrowRight size={14} strokeWidth={2.4} aria-hidden="true" />
      </a>
      <a href="/documentation" className="que-clinics-page__trust-link">
        Documentation <ArrowRight size={14} strokeWidth={2.4} aria-hidden="true" />
      </a>
    </div>
  );
}

function ClosingScene() {
  return (
    <div className="que-flagship__closing-visual-frame" aria-hidden="true">
      <div className="que-clinics-page__closing-scene">
        <div className="que-clinics-page__closing-row">
          <span className="que-clinics-page__closing-chip">Today · 24 appointments</span>
          <span className="que-clinics-page__closing-chip">All intakes complete</span>
          <span className="que-clinics-page__closing-chip">Deposits settled</span>
        </div>
        <div className="que-clinics-page__closing-rail">
          <div style={{ width: "92%" }}>
            <span>Practitioner day · 6 consults + 4 treatments</span>
          </div>
          <div style={{ width: "78%" }}>
            <span>Rooms · 3 / 3 utilized</span>
          </div>
          <div style={{ width: "60%" }}>
            <span>Follow-ups queued · 9</span>
          </div>
        </div>
        <div className="que-clinics-page__closing-row">
          <span className="que-clinics-page__closing-chip">Tomorrow already filling</span>
          <span className="que-clinics-page__closing-chip">Waitlist holds 4</span>
        </div>
        <p>
          The day closes on its own — and the front desk keeps its calm for the people walking
          through the door.
        </p>
      </div>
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
      className={`que-flagship__section que-clinics-page__section que-clinics-page__section--${accent} ${className ?? ""}`}
      aria-labelledby={id ? `${id}-title` : undefined}
    >
      <div className="que-flagship__container que-clinics-page__container">{children}</div>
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
    <div className="que-flagship__section-intro que-clinics-page__reveal">
      <p className="que-flagship__section-label">{label}</p>
      <h2>{title}</h2>
      {lead && <p>{lead}</p>}
    </div>
  );
}

/* ================================================================ page */

export function QueClinicsPage() {
  const rootRef = useRef<HTMLElement>(null);
  const [modelId, setModelId] = useState("clinic");
  const [staffView, setStaffView] = useState<"practitioner" | "frontdesk" | "admin">(
    "practitioner",
  );
  const [rescheduleStep, setRescheduleStep] = useState(0);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = rootRef.current;
    if (!root) return;
    const { reduced } = readMotionContext();
    const heroEls = root.querySelectorAll<HTMLElement>(
      ".que-clinics-page__hero-headline, .que-clinics-page__hero-lede, .que-clinics-page__hero-actions, .que-clinics-page__hero-visual",
    );
    if (heroEls.length) {
      createRevealTimeline(heroEls, {
        delayMs: 120,
        staggerMs: 110,
        distancePx: 26,
        durationMs: 800,
      });
    }
    const intros = root.querySelectorAll<HTMLElement>(".que-clinics-page__reveal");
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

  const model = CLINIC_MODELS.find((m) => m.id === modelId)!;

  return (
    <section ref={rootRef} className="que-flagship que-clinics-page">
      <PublicSiteNav />

      {/* ============ 01 HERO ============ */}
      <header className="que-flagship__hero que-clinics-page__hero">
        <div className="que-flagship__container">
          <div className="que-flagship__hero-grid">
            <div>
              <p className="que-flagship__eyebrow que-clinics-page__eyebrow">
                Solutions · Clinics &amp; MedSpas
              </p>
              <h1 className="que-clinics-page__hero-headline">
                Give every appointment
                <span className="que-clinics-page__hero-accent"> a calmer beginning.</span>
              </h1>
              <p className="que-clinics-page__hero-lede">
                A clinic or medspa appointment is rarely just a time on a calendar. It involves the
                right practitioner, the right room, the right service, customer information,
                payments, reminders, follow-up — and a team that needs to know what changed. QUE
                brings that context together around every booking, so the front desk spends less
                time coordinating and more time with the people in the room. That is the whole
                proposition, stated once: the operation around the appointment, settled.
              </p>
              <div className="que-clinics-page__hero-actions">
                <a
                  href={CTA_PRIMARY}
                  className="que-flagship__cta que-flagship__cta--primary"
                  onClick={() => CTA_CHILD("clinics_hero_start")}
                >
                  Start with QUE
                  <ArrowRight size={17} aria-hidden="true" />
                </a>
                <a
                  href="#reality"
                  className="que-flagship__cta que-flagship__cta--ghost"
                  onClick={() => CTA_CHILD("clinics_hero_see")}
                >
                  See how it works
                </a>
              </div>
              <p className="que-flagship__hero-caption">
                Practitioners · rooms · intake · deposits · reminders — one operational context
                around every appointment, held where the team can see it.
              </p>
            </div>
            <div className="que-clinics-page__hero-visual">
              <div className="que-clinics-page__asset que-clinics-page__asset--slot">
                <span aria-hidden="true">
                  Clinic reception — the morning the front desk already knows the day
                </span>
              </div>
              <HeroBookingScene />
            </div>
          </div>
        </div>
      </header>

      <main id="que-main-content" tabIndex={-1}>
        {/* ============ 02 THE REALITY ============ */}
        <Section id="reality">
          <SectionIntro
            label="01 — THE REALITY"
            title={<>The appointment is simple. The work around it isn't.</>}
            lead="It starts with a sentence any front desk knows by heart — and behind it sits a chain of quiet decisions that most booking tools never make. The appointment itself is twenty minutes of calendar. The work around it touches every system the practice owns, and most of that work is invisible until something goes wrong."
          />
          <DecisionChainScene />
          <div className="que-clinics-page__timeline">
            {REALITY_MOMENTS.map((r, i) => (
              <div key={i} className="que-clinics-page__timeline-item que-clinics-page__reveal">
                <div className="que-clinics-page__timeline-time">{r.time}</div>
                <div className="que-clinics-page__timeline-body">
                  <h3>{r.title}</h3>
                  <p>{r.body}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="que-clinics-page__human que-clinics-page__reveal">
            The patient feels waiting. The team feels noise. Both are symptoms of the same thing —
            context that nobody is holding together. Neither one is the other's fault; both are the
            cost of coordination living in a person instead of a system.
          </p>
        </Section>

        {/* ============ 03 HUMAN PROBLEM ============ */}
        <Section id="human-problem" accent="light">
          <SectionIntro
            label="02 — THE HUMAN PROBLEM"
            title={<>Your front desk shouldn't have to be the system connecting everything.</>}
            lead="Right now, coordination lives in the head of the most human person in the practice. The calendar doesn't know about the room schedule. The messages don't know about the payment. The record doesn't know about the booking. And the front desk — the person patients trust most — becomes the glue between all of it, which is exactly why they are so hard to replace and so easy to burn out."
          />
          <BeforeAfterScene />
          <p className="que-clinics-page__human que-clinics-page__reveal">
            Let the system carry more of the coordination — so the front desk can carry the human
            part. The patients remember the person; the practice just shouldn't need a superhuman
            one.
          </p>
        </Section>

        {/* ============ 04 PRACTITIONER + ROOM ============ */}
        <Section id="booking-context">
          <SectionIntro
            label="03 — BOOKING + PRACTITIONER + ROOM"
            title={<>Book the right appointment, not just an empty time slot.</>}
            lead="An appointment is the intersection of a service, a practitioner, a room and a set of rules — and almost every booking tool only computes one corner of that intersection. QUE computes all of it before a slot is ever shown, so what the customer books is something the practice can actually honour, every time."
          />
          <div className="que-clinics-page__two-col">
            <div className="que-clinics-page__two-col-visual que-clinics-page__reveal">
              <div className="que-clinics-page__asset que-clinics-page__asset--slot">
                <span aria-hidden="true">
                  Practitioner view — Thursday availability the practice can honour
                </span>
              </div>
              <PractitionerScene />
            </div>
            <div className="que-clinics-page__two-col-copy">
              <div className="que-clinics-page__coexist que-clinics-page__reveal">
                {PRACTITIONER_RULES.map((c) => (
                  <div key={c.k} className="que-clinics-page__coexist-item">
                    <b>{c.k}</b>
                    <span>{c.v}</span>
                  </div>
                ))}
              </div>
              <p className="que-clinics-page__human que-clinics-page__reveal">
                Fewer "one more thing" messages after the customer has already booked — the kind
                that make patients double-check they arrived at the right place.
              </p>
            </div>
          </div>
        </Section>

        {/* ============ 05 INTAKE ============ */}
        <Section id="intake" accent="light">
          <SectionIntro
            label="04 — INTAKE"
            title={<>Start with the information your team actually needs.</>}
            lead="The calmest appointment begins before the patient arrives — with the paperwork already done. Conditional forms ask only what matters to the booked service, the intake gates the calendar until it's complete, and the signed context travels with the appointment to exactly the people who need it, in exactly the form they need it."
          />
          <div className="que-clinics-page__intake-wrap que-clinics-page__reveal">
            <IntakeScene />
          </div>
          <div className="que-clinics-page__intake-flow que-clinics-page__reveal">
            {INTAKE_FLOW.map((f, i) => (
              <div key={i} className="que-clinics-page__step">
                <div className="que-clinics-page__step-num">{String(i + 1).padStart(2, "0")}</div>
                <h3>{f.step}</h3>
                <p>{f.body}</p>
              </div>
            ))}
          </div>
          <p className="que-clinics-page__human que-clinics-page__reveal">
            Less back-and-forth before the appointment begins.
          </p>
        </Section>

        {/* ============ 06 CUSTOMER EXPERIENCE ============ */}
        <Section id="customer-journey">
          <SectionIntro
            label="05 — THE CUSTOMER EXPERIENCE"
            title={<>Make the experience feel organized before the customer ever arrives.</>}
            lead="A calm appointment starts before the appointment. From discovery to follow-up, every touchpoint runs on the same record — so the patient never feels the seams between your systems, because there are no seams to feel. Seven moments, one thread."
          />
          <div className="que-clinics-page__journey que-clinics-page__reveal">
            {JOURNEY.map((j, i) => (
              <div key={i} className="que-clinics-page__journey-step">
                <div className="que-clinics-page__journey-num">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <h3>{j.t}</h3>
                <p>{j.body}</p>
              </div>
            ))}
          </div>
          <p className="que-clinics-page__human que-clinics-page__reveal">
            For the patient it feels like one smooth experience. For the team it's just one record
            working.
          </p>
        </Section>

        {/* ============ 07 STAFF VIEW ============ */}
        <Section id="staff-view" accent="light">
          <SectionIntro
            label="06 — THE TEAM'S SIDE"
            title={<>Give practitioners the context they need—and nothing they don't.</>}
            lead="One booking record, shaped by role. The practitioner sees appointments and patient context. The front desk sees arrivals and room state. Administration sees the full picture. Nobody is flooded; nobody is left guessing — and nobody has to translate between three different versions of the same day."
          />
          <div
            className="que-clinics-page__staff-tabs que-clinics-page__reveal"
            role="tablist"
            aria-label="Staff views"
          >
            {(
              [
                { id: "practitioner", label: "Practitioner", icon: Stethoscope },
                { id: "frontdesk", label: "Front desk", icon: DoorOpen },
                { id: "admin", label: "Administration", icon: ShieldCheck },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                role="tab"
                aria-selected={staffView === v.id}
                className={`que-clinics-page__staff-tab ${staffView === v.id ? "que-clinics-page__staff-tab--active" : ""}`}
                onClick={() => {
                  setStaffView(v.id);
                  CTA_CHILD(`clinics_staff_${v.id}`);
                }}
              >
                <v.icon size={16} strokeWidth={2} aria-hidden="true" />
                {v.label}
              </button>
            ))}
          </div>
          <div className="que-clinics-page__asset que-clinics-page__asset--slot que-clinics-page__reveal">
            <span aria-hidden="true">
              The practitioner's wall display — the day, already settled before the first arrival
            </span>
          </div>
          <div className="que-clinics-page__staff-panel que-clinics-page__reveal" role="tabpanel">
            <StaffViewScene viewId={staffView} />
          </div>
          <p className="que-clinics-page__human que-clinics-page__reveal">
            The practitioner starts the appointment knowing what matters.
          </p>
        </Section>

        {/* ============ 08 ROOMS ============ */}
        <Section id="rooms">
          <SectionIntro
            label="07 — ROOMS & RESOURCES"
            title={<>Know which spaces are actually available.</>}
            lead="A person being free and a room being free are two different questions, and clinics that only answer the first one learn it the hard way every afternoon. QUE asks both — and when a booking confirms, the room's state changes and the next set of options adjusts with it."
          />
          <div className="que-clinics-page__asset que-clinics-page__asset--slot que-clinics-page__reveal">
            <span aria-hidden="true">
              Treatment floor — room states updating the moment availability changes
            </span>
          </div>
          <div className="que-clinics-page__rooms-wrap que-clinics-page__reveal">
            <RoomsScene />
          </div>
          <p className="que-clinics-page__human que-clinics-page__reveal">
            No more "sorry, that room is taken" — the room was never offered in the first place.
          </p>
        </Section>

        {/* ============ 09 CHANGES ============ */}
        <Section id="changes" accent="light">
          <SectionIntro
            label="08 — CHANGES & RESCHEDULING"
            title={<>Because patients and clients change their plans.</>}
            lead="The move itself is simple: Thursday 2:00 becomes Friday 4:00. What usually isn't simple is everything the move touches — the deposit, the reminders, the practitioner's afternoon, the room's state. On QUE, a reschedule re-runs the whole pipeline as one atomic operation — and the cleanup is not a project."
          />
          <div className="que-clinics-page__reschedule que-clinics-page__reveal">
            <div className="que-clinics-page__reschedule-head">
              <div className="que-clinics-page__reschedule-state">
                <span className="que-clinics-page__chip que-clinics-page__chip--dark">Was</span>
                <b>Thursday 2:00</b>
                <span>Dr. Reyes · Consult room 2 · deposit held</span>
              </div>
              <div className="que-clinics-page__reschedule-switch" aria-hidden="true">
                <ArrowRight size={20} strokeWidth={2} />
              </div>
              <div className="que-clinics-page__reschedule-state">
                <span className="que-clinics-page__chip que-clinics-page__chip--acid">Now</span>
                <b>Friday 4:00</b>
                <span>Practitioner + room + service re-validated · deposit transferred</span>
              </div>
            </div>
            <div className="que-clinics-page__reschedule-progress">
              {RESCHEDULE_CHAIN.map((r, i) => (
                <button
                  key={i}
                  className={`que-clinics-page__reschedule-dot ${rescheduleStep >= i ? "que-clinics-page__reschedule-dot--done" : ""} ${rescheduleStep === i ? "que-clinics-page__reschedule-dot--active" : ""}`}
                  onClick={() => {
                    setRescheduleStep(i);
                    CTA_CHILD("clinics_reschedule_step");
                  }}
                  aria-label={`Reschedule step ${i + 1}`}
                >
                  <span>{String(i + 1).padStart(2, "0")}</span>
                </button>
              ))}
            </div>
            <div className="que-clinics-page__reschedule-body que-clinics-page__reveal">
              <h3>{RESCHEDULE_CHAIN[rescheduleStep].t}</h3>
              <p>{RESCHEDULE_CHAIN[rescheduleStep].body}</p>
            </div>
          </div>
          <p className="que-clinics-page__human que-clinics-page__reveal">
            A change should update the operation — not create another cleanup task.
          </p>
        </Section>

        {/* ============ 10 REMINDERS ============ */}
        <Section id="reminders">
          <SectionIntro
            label="09 — REMINDERS"
            title={<>The important message should not depend on someone's memory.</>}
            lead="Important steps are easier to make consistent when they are part of the system. Confirmation, prep instructions, intake chases, after-care — each one lands on the schedule you set, from the same record, without anyone remembering to send it. Consistency stops being a personality trait and becomes an infrastructure property."
          />
          <div className="que-clinics-page__reminders-wrap que-clinics-page__reveal">
            <ReminderScene />
          </div>
          <p className="que-clinics-page__human que-clinics-page__reveal">
            The team still writes the messages. The system makes sure they go out.
          </p>
        </Section>

        {/* ============ 11 DEPOSITS ============ */}
        <Section id="deposits" accent="light">
          <SectionIntro
            label="10 — PAYMENTS & DEPOSITS"
            title={<>Keep the commercial state connected to the appointment.</>}
            lead="A deposit that isn't attached to the booking is just a note somewhere else. On QUE the deposit requirement lives on the service, the deposit state travels with the appointment, and the policy applies itself — so the team always knows what is actually committed, and the practice stops absorbing no-shows as a quiet cost."
          />
          <div className="que-clinics-page__deposit-wrap que-clinics-page__reveal">
            <DepositScene />
          </div>
          <p className="que-clinics-page__human que-clinics-page__reveal">
            The awkward money conversation, handled by policy instead of personality.
          </p>
        </Section>

        {/* ============ 12 FOLLOW-UP ============ */}
        <Section id="followup">
          <SectionIntro
            label="11 — FOLLOW-UP"
            title={<>The appointment ending shouldn't mean the relationship disappears.</>}
            lead="The day after a treatment is when the relationship is easiest to strengthen — and easiest to drop. QUE keeps the thread going: after-care on your schedule, a review prompt from the same record, and the next booking already within reach. The visits are connected by the system, so the relationship survives the gaps between them."
          />
          <div className="que-clinics-page__followup-wrap que-clinics-page__reveal">
            <FollowupScene />
          </div>
          <p className="que-clinics-page__human que-clinics-page__reveal">
            Make the next step easier to see.
          </p>
        </Section>

        {/* ============ 13 A DAY AT THE CLINIC ============ */}
        <Section id="day">
          <SectionIntro
            label="12 — A DAY AT THE CLINIC"
            title={<>A day that breathes.</>}
            lead="The emotional center of this page is not a feature — it's a working day. Every beat below is a real product flow, in the order it actually happens, from the moment the doors open to the moment the shift closes. This is what the operation looks like when the system carries the coordination instead of the person."
          />
          <div className="que-clinics-page__asset que-clinics-page__asset--slot que-clinics-page__reveal">
            <span aria-hidden="true">
              The shift, already settled — every beat of the working day on one record
            </span>
          </div>
          <div className="que-clinics-page__day">
            {DAY.map((d, i) => (
              <div key={i} className="que-clinics-page__day-item que-clinics-page__reveal">
                <div className="que-clinics-page__day-time">{d.time}</div>
                <div className="que-clinics-page__day-body">
                  <h3>{d.title}</h3>
                  <p>{d.body}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        {/* ============ 14 BEFORE / AFTER ============ */}
        <Section id="before-after">
          <SectionIntro
            label="13 — THE SHIFT"
            title={<>From appointment management to operational confidence.</>}
            lead="A visual transformation, not a paragraph. The same patient question, answered two different ways — one where the front desk does the connecting, and one where the system already did. The difference between the two chains is the difference between a search and an answer."
          />
          <div className="que-clinics-page__transformation que-clinics-page__reveal">
            <div className="que-clinics-page__transformation-col que-clinics-page__transformation-col--before">
              <div className="que-clinics-page__transformation-head">
                <h3>Before</h3>
                <span>A question starts a search.</span>
              </div>
              <div className="que-clinics-page__transformation-chain">
                {[
                  "Customer asks a question",
                  "Someone searches",
                  "Someone asks a teammate",
                  "Someone checks another system",
                  "Someone replies",
                ].map((s, i, arr) => (
                  <React.Fragment key={s}>
                    <div className="que-clinics-page__transformation-item">{s}</div>
                    {i < arr.length - 1 && (
                      <div className="que-clinics-page__transformation-arrow" aria-hidden="true">
                        <ArrowDownRight size={13} strokeWidth={2.6} />
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
            <div className="que-clinics-page__transformation-divider" aria-hidden="true">
              <ArrowRight size={20} strokeWidth={2} />
            </div>
            <div className="que-clinics-page__transformation-col que-clinics-page__transformation-col--after">
              <div className="que-clinics-page__transformation-head">
                <h3>With QUE</h3>
                <span>The context is already there.</span>
              </div>
              <div className="que-clinics-page__transformation-chain">
                {[
                  "Customer request",
                  "QUE context",
                  "Relevant availability & state",
                  "Clear action",
                ].map((s, i, arr) => (
                  <React.Fragment key={s}>
                    <div className="que-clinics-page__transformation-item">{s}</div>
                    {i < arr.length - 1 && (
                      <div className="que-clinics-page__transformation-arrow" aria-hidden="true">
                        <ArrowDownRight size={13} strokeWidth={2.6} />
                      </div>
                    )}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </Section>

        {/* ============ 15 CLINIC MODELS ============ */}
        <Section id="models" accent="light">
          <SectionIntro
            label="14 — YOUR OPERATING MODEL"
            title={<>Pick the practice that sounds like yours.</>}
            lead="One product, many operating shapes. The scene changes — the foundation doesn't. Pick the practice that sounds like yours and see which operational relationships lead the day."
          />
          <div className="que-clinics-page__models">
            <div className="que-clinics-page__model-tabs" role="tablist" aria-label="Clinic models">
              {CLINIC_MODELS.map((m) => (
                <button
                  key={m.id}
                  role="tab"
                  aria-selected={modelId === m.id}
                  className={`que-clinics-page__model-tab ${modelId === m.id ? "que-clinics-page__model-tab--active" : ""}`}
                  onClick={() => {
                    setModelId(m.id);
                    CTA_CHILD(`clinics_model_${m.id}`);
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="que-clinics-page__model-panel que-clinics-page__reveal" role="tabpanel">
              <div className="que-clinics-page__model-head">
                <div>
                  <h3>{model.label}</h3>
                  <p className="que-clinics-page__model-promise">{model.promise}</p>
                </div>
              </div>
              {model.visual}
              <p className="que-clinics-page__model-caption">{model.caption}</p>
            </div>
          </div>
        </Section>

        {/* ============ 16 CORE SYSTEM ============ */}
        <Section id="core" className="que-clinics-page__core-section">
          <SectionIntro
            label="15 — THE CORE SYSTEM"
            title={<>One appointment. One operational context.</>}
            lead="Everything around the appointment — who, what, where, paid, told — connects back to the booking. Drop any one of those relationships and the picture goes fuzzy; keep them all and the operation largely runs itself, because every question anyone could ask already has an answer attached."
          />
          <CoreSystemScene />
          <p className="que-clinics-page__human que-clinics-page__reveal">
            QUE keeps the relationships around the appointment visible — so the operation can be
            read at a glance instead of reconstructed from three conversations.
          </p>
        </Section>

        {/* ============ 17 OUTCOMES ============ */}
        <Section id="outcomes" accent="light">
          <SectionIntro
            label="16 — WHAT CHANGES"
            title={<>The working day, measured honestly.</>}
            lead="No invented ROI — just the five changes a calmer operational foundation actually produces, where QUE capabilities allow. These are the things teams notice in the first month, stated without exaggeration."
          />
          <div className="que-clinics-page__outcomes">
            {OUTCOMES.map((o, i) => (
              <div key={i} className="que-clinics-page__outcome que-clinics-page__reveal">
                <div className="que-clinics-page__outcome-num">
                  {String(i + 1).padStart(2, "0")}
                </div>
                <h3>{o.t}</h3>
                <p>{o.body}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ============ 18 TRUST ============ */}
        <Section id="trust">
          <SectionIntro
            label="17 — UNDERNEATH IT ALL"
            title={
              <>Operational control should come with clarity about the system underneath it.</>
            }
            lead="Patient-facing operations deserve a restrained answer to this question — so here is the actual one. The controls are documented, checkable and not dressed up, because the technical evaluator reading this page will verify them anyway."
          />
          <div className="que-clinics-page__trust-grid">
            {TRUST_ITEMS.map((t, i) => (
              <div key={i} className="que-clinics-page__trust-item que-clinics-page__reveal">
                <t.icon size={20} strokeWidth={2} aria-hidden="true" />
                <h3>{t.t}</h3>
                <p>{t.body}</p>
              </div>
            ))}
          </div>
          <TrustLinks />
          <p className="que-clinics-page__human que-clinics-page__reveal">
            Trust is checked, not claimed — the security page and documentation carry the details a
            technical evaluator actually wants.
          </p>
        </Section>

        {/* ============ 19 WHY QUE ============ */}
        <Section id="why" accent="light">
          <SectionIntro
            label="18 — WHY QUE"
            title={<>Where QUE sits in the landscape.</>}
            lead="Most tools solve one slice of the appointment. The slice is not the problem — the coordination between slices is, and that is where the practice's working day is actually spent. QUE was built around the coordination first."
          />
          <div className="que-clinics-page__why-grid">
            {WHY.map((w, i) => (
              <div
                key={i}
                className={`que-clinics-page__why-item ${w.t === "QUE" ? "que-clinics-page__why-item--que" : ""} que-clinics-page__reveal`}
              >
                <h3>{w.t}</h3>
                <p>{w.body}</p>
              </div>
            ))}
          </div>
        </Section>

        {/* ============ 20 HONEST FIT ============ */}
        <Section id="honest-fit">
          <SectionIntro
            label="19 — AN HONEST FIT"
            title={<>When QUE may not be the right choice.</>}
            lead="Credibility matters more than a sign-up. If any of these describe you, a simpler tool probably serves you better right now — and saying that out loud is part of why the teams who do need QUE end up trusting it."
          />
          <div className="que-clinics-page__honest">
            {HONEST.map((h, i) => (
              <div key={i} className="que-clinics-page__honest-item que-clinics-page__reveal">
                <X size={14} strokeWidth={2.6} aria-hidden="true" />
                <span>{h}</span>
              </div>
            ))}
          </div>
          <p className="que-clinics-page__human que-clinics-page__reveal">
            If none of those describe you, keep reading — this page was written for your operating
            day.
          </p>
        </Section>

        {/* ============ 21 FAQ ============ */}
        <Section id="faq" accent="light">
          <SectionIntro
            label="20 — QUESTIONS"
            title={<>The answers, straight.</>}
            lead="Everything here reflects how the product actually behaves. If you've read this far, you're evaluating the operational depth — so here are the practical questions, answered straight."
          />
          <div className="que-clinics-page__faq">
            {FAQS.map((f) => (
              <details key={f.q} className="que-clinics-page__faq-item que-clinics-page__reveal">
                <summary>
                  <span>{f.q}</span>
                  <span aria-hidden="true">+</span>
                </summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </Section>

        {/* ============ 22 FINAL CTA ============ */}
        <section className="que-flagship__closing que-clinics-page__closing">
          <div className="que-flagship__container que-clinics-page__container">
            <div className="que-flagship__closing-grid">
              <div className="que-flagship__closing-copy">
                <p className="que-flagship__closing-label">WHAT'S NEXT</p>
                <h2>
                  Give your front desk
                  <span> a calmer system to work from.</span>
                </h2>
                <p>
                  QUE connects the work around every appointment so your team can spend less time
                  coordinating and more time with the people they serve. The day starts settled,
                  changes move the operation instead of creating cleanup, and the relationship
                  continues after the door closes.
                </p>
                <div className="que-flagship__closing-actions">
                  <a
                    href={CTA_PRIMARY}
                    className="que-flagship__cta que-flagship__cta--primary"
                    onClick={() => CTA_CHILD("clinics_cta_start")}
                  >
                    Start with QUE
                    <ArrowRight size={17} aria-hidden="true" />
                  </a>
                  <a
                    href={CTA_TALK}
                    className="que-flagship__cta que-flagship__cta--ghost"
                    onClick={() => CTA_CHILD("clinics_cta_talk")}
                  >
                    Talk to QUE
                  </a>
                  <a
                    href="/pricing"
                    className="que-flagship__cta que-flagship__cta--link"
                    onClick={() => CTA_CHILD("clinics_cta_pricing")}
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
