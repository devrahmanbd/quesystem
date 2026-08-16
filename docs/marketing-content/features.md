# features.md
>
> **Skeleton:** nav → hero → feature-bento → zigzag-deep-dive → comparison-table → faq-final-cta
>
# QUE Features Page — Full Content System

> **SEO meta**
> - **Title tag:** `QUE Features — Scheduling, payments, content and analytics, unified` (60 chars)
> - **Meta description:** `Every QUE capability on one map: booking engine with reminder waves, deposits and packs, a content pipeline that stays honest, analytics owners actually read, and integrations that stay quiet. Explore all six.`
> - **Primary keywords:** booking software features, appointment management features, service business features
> - **Secondary keywords:** booking reminder automation, deposit booking software, business analytics dashboard features

**Design intent.** The features page is the surface map of the company. It does not ask the reader to fall in love — it asks them to *locate themselves*. Six capability clusters, each a door into its own deep-dive page. The page's cognitive strategy is the self-reference effect: every cluster opens with the reader's sentence, not the product's sentence ("You lose revenue when…" rather than "QUE provides…").

---

## Hero section

**Eyebrow:** `FEATURES`

**H1:** `Six capabilities. One console. Zero reconciliation.`

**Lede:** Most "all-in-one" platforms are six tools taped to a shared login page. QUE is different in structure: every capability derives from the same object — the appointment. The booking is the calendar's truth, the payment's trigger, the content's source and the analytics' denominator. That is why nothing on your screen ever disagrees with anything else.

**Dual CTA:** `See the booking engine` · `Start free`

---

## Section 2 — The capability map (6 cluster cards, 2×3 grid)

**Cluster 1 — Scheduling.** **H3:** `Your calendar stops lying to you.` Buffers, blackouts, working windows per staff and room, group bookings, recurring programs, waitlists that self-fill. Every rule is a constraint the engine enforces — not a convention your team remembers.
**Cluster 2 — Reminders.** **H3:** `Five touches beat one reminder.` Confirmation, day-before, two-hours-before, post-visit, and the wave that asks for the review. Scheduled, retried, rate-limited, honestly suppressed. See /platform/booking-engine.
**Cluster 3 — Payments.** **H3:** `Money arrives before the appointment does.` Deposits, class packs, memberships, tips, tiered events, gift cards — all settled against the booking that actually happened. Per-tenant Stripe on every tier.
**Cluster 4 — Content.** **H3:** `Your website cannot lie about you.` Services, staff, hours and prices rendered from live data. Edit once; the booking form, the invoice, the marketing page agree forever.
**Cluster 5 — Analytics.** **H3:** `The five numbers that decide your month.` Revenue booked vs collected, utilisation, no-show rate, new vs returning, staff load. Each rendered in under ninety seconds each morning.
**Cluster 6 — Integrations.** **H3:** `Integrations that stay quiet.` Google Calendar, Outlook, SMS gateways, WhatsApp bridges, Stripe, and the voice slot for the teams that call. See /platform/integrations.

---

## Section 2b — The failure catalogue, honestly

**H2:** `What service businesses actually lose money to (the six leaks)`

**Body:** Before features are worth listing, the damage must be priced, because nobody upgrades against abstractions. Service businesses lose revenue through six specific, nameable leaks — and each leak has an architecture, which is what makes it defeatable. Understanding the leak is the first step to recognizing which one is active in your own operation right now.

**Leak one: the no-show.** Staffed, prepared, reserved — vanished. The no-show leaks revenue three times: the appointment itself, the gap it leaves behind, and the pipeline slot it consumed. Its architecture is weak commitment: a booking that costs nothing to abandon is a plan, not a promise. **Leak two: the unfillable gap.** A cancellation returns a slot to inventory, but the inventory has no distribution channel — nobody knows, nobody subscribes to that slot shape, so the seat expires at the door time. Perishable inventory with no clearance mechanism is the gentlest word for it: waste. **Leak three: the buffer fiction.** Back-to-back booking treats turnover as instantaneous. The 1pm runs twelve minutes over, the 2pm starts tense, and the day compounds tension on tension until someone quits. The buffer is real behaviour wearing a decoration's costume. **Leak four: the drifting website.** The price on your marketing page is last quarter's price. The staff photo is a staff member who left in March. Every discrepancy between what the website says and what the front desk knows is a small trust withdrawal, and trust withdrawals compound into "they seemed disorganized." **Leak five: the reconciliation spiral.** The booking tool, the payment tool and the spreadsheet each claim to be true. Every week, someone spends hours making three records agree with reality — work that produces no revenue and cannot be skipped, only rescheduled into someone's evening. **Leak six: the unfiled follow-up.** The no-show that never got a reschedule call. The deposit that expired with no visit behind it. The review that was never requested at the moment the customer felt best about you. These are not events; they are tasks, and a business without a task system for them carries them in human memory — the most lossy storage medium in operations.

The features on this page each close one of these leaks at the architecture level, not the policy level. That is the difference between a reminder email and a reminder wave, between a calendar and a constraint engine, between a report and a Morning Board.

**H2:** `How to diagnose which leak is active in your business`

**Body:** The diagnosis takes one quiet hour and no software. Count your last month's appointments and divide into what happened, what did not, and what was left unfilled: the no-show rate is the first number, the unfilled-gap rate is the second. Ask what your website says about your two most-booked services, then open your actual schedule: any drift is leak four, and it is usually worse than owners believe. Time how long your manager spends making the tools agree each week: that is leak five, priced in hours. Finally, list the no-shows from last month that got no reschedule attempt: if the list is longer than the list of attempts, leak six is the biggest one you have not noticed, because tasks that are never filed are losses that are never counted. Most businesses find two leaks screaming and one leak whispering — and the whispering one is usually the most expensive, because it is the one nobody has built a ritual around.

---

## Section 3 — The structural argument (zig-zag)

**H2:** `Why the appointment is the only object that matters`

**Body:** Consider what a booking *is* in your business. It is a promise of time (scheduling), a promise of money (payments), a promise of experience (content), and a record of truth (analytics). Tools that treat these as four products force four reconciliations every week — and every reconciliation is a place where revenue quietly fails.

QUE inverts the architecture. The appointment is the primary key of your operation. The calendar is a view of appointments. The invoice is a claim against appointments. The report is a roll-up of appointments. The website is a projection of your available appointments. Remove the appointment and nothing else has a reason to exist; keep it accurate and everything else inherits the accuracy.

**H2:** `What this means on Tuesday morning`

**Body:** Tuesday morning is when operations businesses live or die. Under the old architecture, Tuesday morning is four screens: the booking tool you do not trust, the payment tool that has not synced, the spreadsheet your manager maintains, and the group chat where someone asks "who's covering the 2pm?" Under QUE it is one screen — the Morning Board — queue depth, arrivals, no-show risk flags and the day's revenue forecast, rendered from the same data your customers see when they book.

---

## Section 4 — Feature series under the hero (Z/flip layout)

**H2:** `The details that separate "works" from "works at scale"`

**Flip 1 — Buffers are behaviour, not decoration.** A buffer between appointments is not padding; it is the space where turnover, cleaning, chart notes and breathing happen. QUE models buffers as first-class constraints: the 2pm is bookable only if the 1pm plus its buffer plus turnover actually fits. Back-to-back becomes impossible by construction, not by policy.

**Flip 2 — Waitlists are inventory management.** An empty slot is perishable inventory with a countdown. QUE's waitlist subscribes customers to *slot types*, not to individual appointments. When a cancellation returns seats to inventory, the wave reaches exactly the customers who wanted that kind of slot — at 10:15am on a Tuesday, not after your front desk has made six phone calls.

**Flip 3 — Deposits are psychology, priced honestly.** A deposit converts an appointment from a plan into a commitment, and the neuroscience is boringly reliable: people protect what they have paid for. QUE keeps the pricing honest — deposit amounts are yours to set, refunds follow your policy, and every deposit is settled against a real booking so the money and the calendar never disagree.

**Flip 4 — Content is generated, not decorated.** The most expensive lie on a service business website is an outdated price or a departed staff member. QUE generates service pages, staff pages and pricing from the live system, so the website cannot drift from reality. Marketing stops being a maintenance chore and becomes a by-product of operating correctly.

**Flip 5 — Analytics is a morning ritual, not a report.** Nobody reads monthly reports in time to act on them. QUE renders the five numbers each morning: revenue booked versus collected, utilisation against capacity, no-show rate, new versus returning split, and staff load. If any one number is off, you know at 9:06am, not on the thirty-first.

**Flip 6 — The voice slot, ready when you are.** Some industries need a phone call, not a text. The telephony layer ships as a forward-compatible contract: numbers, consent and scheduled call slots are first-class objects today, and when you plug in a voice provider, the reminder waves simply gain a sixth channel. No re-platforming, no rework, no vendor ceremony.

---

## Section 5 — Comparison: one platform vs the stack it replaces

**H2:** `What six tools become`

| The stack today | The cost of the stack | QUE's answer |
|---|---|---|
| Booking tool | $X/mo per calendar | One engine, unlimited calendars |
| Reminder app | $Y/mo per 1,000 sends | Five waves per booking, included |
| Payment link | Z% per transaction + separate tooling | Deposits native to the booking |
| Website + CMS | Design debt + update chore | Generated from live data |
| Spreadsheet reporting | Hours per week of reconciliation | Five numbers, automatic |
| Integration scripts | Fragile, unmaintained | Typed contracts, versioned |

---

## Section 5b — The adoption sequence

**H2:** `In what order should a business actually adopt six capabilities?`

**Body:** Feature pages rarely answer the question every evaluator eventually asks: in what order does this become valuable? The honest answer for QUE is a sequence, because the capabilities compound and the compounding is directional — each step makes the next one arrive already half-deployed.

**Step one, scheduling.** The calendar becomes trustworthy: constraints enforced, buffers real, no more "the calendar said yes and the room said no." This step alone is worth adopting, and it is the step your front desk notices on day one. **Step two, reminder waves.** The calendar's bookings start converting from plans into commitments: five touches per booking, channel-aware, consent-checked, honestly suppressed. The no-show rate becomes a number with a direction, and for most businesses this step pays for the entire platform within a month. **Step three, payments.** Deposits attach to the bookings the waves have strengthened, packs and memberships attach to the customers the deposits have retained, and revenue booked versus collected becomes one number instead of a cross-tool mystery. **Step four, content.** The website stops being a maintenance chore and becomes a projection of the live system — and the team that adopted it in week six discovers the hardest part of their old website work was never the design. **Step five, analytics.** The Morning Board renders from everything the earlier steps made true; it is not a new data discipline, it is the five-number ritual that the previous four steps finally make possible. **Step six, integrations.** Quiet and last, because the platform's internals are already complete — the integrations step connects what the business already trusts rather than importing what it does not. The sequence is not enforced; it is the path the reference businesses actually walked, and it is published here so nobody has to discover the order by trial.

**H2:** `The reference businesses as the adoption map`

**Body:** Each of the six seeded reference businesses is not just a demo — it is a completed adoption story. Northgate Health shows scheduling and reminders adopted by a clinic. Momentum Coaching shows packs and round-robin live in a multi-practitioner studio. The others carry their own stage of the sequence. Walking a reference business means watching a system at a specific point in the adoption curve, which answers the evaluator's real question — *what does my business look like at this stage?* — faster than any feature list could. The demos are live, versioned and audit-referenced, because the page's honesty convention holds even for its illustrations.

---

## Section 6 — The employee surface

**H2:** `Your team gets a console, not just your customers`

**Body:** QUE's features are not only what customers touch. Staff see the Morning Board and their own day at a glance. Managers run follow-up tasks that the system generates automatically when a no-show happens — call the patient, reschedule the client, reconcile the deposit. Owners read the ops briefing before the first appointment: what is happening now, what is next, what is at risk. The platform is an operating system in the literal sense: software the whole operation boots from.

---

## Section 6b — Reading this page as a buyer

**H2:** `How to use this page the way it was built`

**Body:** This page is a map with six doors, and each door is a deep-dive page with a different buyer question at its center. Reading the page in order is useful; reading it against your own diagnosis is better. Match your active leak — from the catalogue above — to the door that closes it, and go deep on that page first. The no-show leaking hardest? The booking-engine deep dive carries the full wave mechanics and the deposit model. Money arriving late or leaking at cancellation? Payments, with the settlement architecture and the fee honesty. The website drifting from reality? The content deep dive shows generation at the object level. Nobody knows your numbers, and this page pretends nothing of the sort — it hands the diagnosis back to you and trusts you with the order.

The six doors and their questions: the booking engine answers *how does availability actually get computed*; payments answers *when does money move and who holds what*; analytics answers *what do I need to read each morning*; content answers *why the website can never lie*; integrations answers *what connects and what stays ours*; and the scheduling cluster — reachable from the home page — answers *why the calendar stops lying*. A buyer who has walked their leak to its door arrives at each deep dive already knowing why they are there, which is the shortest path between a features page and a deployment decision.

**H2:** `The proof convention this page holds`

**Body:** Every claim on this page corresponds to a platform object, and the convention is deliberate: no capability is described by what it promises, only by what it does. The reminder waves are described by their retry and suppression records, because that is what the waves are. The calendar is described by constraints it enforces by construction, because enforced is the word that separates it from every other calendar. The analytics are described by the ninety-second morning ritual, because a report nobody opens is a feature that does not exist. This register is not a stylistic choice; it is the page's answer to the scepticism the reader brought with them, and it is the same convention the rest of the site keeps.

---

## Section 7 — FAQ (seed)

1. **Can I use only part of the platform?** Yes, but you will not want to — the value compounds. Scheduling alone works; scheduling plus payments plus reminders is why businesses stay.
2. **Do I need to migrate all at once?** No. Start with scheduling and reminders — the highest-leverage pair — and adopt payments and content when the calendar is trusted.
3. **What does "no reconciliation" mean in practice?** It means you never maintain a second record. The dashboard, the invoice and the website are views of one data set.
4. **Are the five reminder waves configurable?** Fully. Per service, per staff, per location. Some services need three waves; high-value bookings can carry five.
5. **Does the platform handle deposits and refunds?** Yes — deposit capture at booking time and refund flows that follow your stated policy, both settled against bookings.
6. **Can my website stay on its own domain?** Yes. The content pipeline renders to your domain; QUE is headless by design.
7. **What is the voice slot?** A forward-compatible telephony contract. Numbers, consent and scheduled call plans exist today; when you connect a voice provider, reminder waves gain a call channel without changing your setup.

---

## Section 8 — Final CTA

**H2:** `Stop reconciling. Start operating.`

**Body:** Every feature on this page shares one architecture: the appointment as truth. See any of them up close on its deep-dive page, or load one of the six reference businesses and watch the console run itself.

**CTA:** `Start free` · Secondary: `Explore the booking engine`

---

## Motion cues

Six cluster cards enter with staggered fade+rise; hover lifts the card with a glow matching its cluster color (energy violet for reminders, action blue for scheduling, live aqua for analytics). Flip sections alternate image-side tilt direction. Comparison table: row hover only. Final CTA: aurora wash.
