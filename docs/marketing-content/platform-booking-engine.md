# platform-booking-engine.md
>
> **Skeleton:** nav → hero → zigzag-deep-dive → comparison-table → faq-final-cta
>
# QUE Platform: Booking Engine — Full Content System

> **SEO meta**
> - **Title tag:** `Booking Engine — Real-time availability, waves and waitlists | QUE` (61 chars)
> - **Meta description:** `QUE's booking engine: per-staff working windows, layered blackouts, first-class buffers, group bookings, recurring programs, waitlists that self-fill, and five reminder waves per booking. Built for real schedules.`
> - **Primary keywords:** booking engine, real-time availability booking, appointment scheduling software, waitlist booking software
> - **Secondary keywords:** recurring appointment scheduling, group booking software, booking reminder automation, buffer time scheduling

**Design intent.** This is the flagship deep-dive and the most technically scrutinized page on the site. Its reader is an operator who has been burned by booking tools before, plus the occasional engineer. The strategy: open with the reader's lived pain (loss aversion), then demonstrate engineering depth with concrete mechanics (the buffers-as-constraints model, wave planning, idempotency), because specificity is the only proof a burned buyer accepts.

---

## Hero section

**Eyebrow:** `PLATFORM · BOOKING ENGINE`

**H1:** `A booking engine built for schedules that have opinions.`

**Lede:** Most booking tools assume your business is a flat calendar: any slot, any staff member, any day. Yours is not. You have treatment rooms that only certain services can use, buffers that are not optional, staff whose weeks are mosaics of availability, and customers who book in groups, packs and recurring programs. QUE's engine was built from those constraints up — so the impossible slot is impossible by construction, and the bookable slot is always genuinely bookable.

**Dual CTA:** `See it run in a live demo` · `Read the mechanics`

**Hero visual:** tilted console panel of the Northgate Health demo — staff swim-lane calendar with buffers rendered as translucent blocks, a booking panel mid-flight.

---

## Section 2 — The problem, precisely (loss aversion)

**H2:** `Double-bookings cost more than lost bookings.`

**Body:** A lost booking is revenue you never had. A double-booking is revenue you had *and* a relationship you broke: the second customer arrives to find the slot promised to someone else, and the staff member who absorbs the collision starts distrustng the tool. The failure mode compounds — after the first double-booking, your team adds a manual check layer, which adds latency, which adds errors, which adds a second manual layer.

The root cause is almost always an availability model that treats your constraints as *suggestions*. The tool says the 2:30 is open because the staff member is free at 2:30. It does not know the 1:30 appointment runs thirty-five minutes plus a fifteen-minute turnover buffer into room three, and room three is the only room the 2:30 service can use. The customer books anyway. The collision happens at 2:30.

**H2:** `QUE treats your constraints as law.`

**Body:** In QUE, availability is computed — not listed. Working windows per staff member, per location, per service. Layered blackouts for holidays, training, personal time and equipment maintenance, each scoped to exactly what they block. Buffers before and after every appointment, modeled as first-class constraints: a slot is bookable only if the preceding appointment, its buffer, the turnover and the new service all fit. The engine says no to the impossible slot, which is the only feature that lets your team stop saying no by hand.

---

## Section 2b — The constraint model, formally

**H2:** `Your schedule is a constraint satisfaction problem. Treat it like one.`

**Body:** Engineering honesty requires naming what the engine actually is. QUE's availability computation is a constraint satisfaction problem over a small, closed set of dimensions: **staff** (eligibility, employment pattern, personal overrides), **time** (working windows, layered blackouts, buffers, turnover), **resources** (rooms by class, devices by service, multi-resource reservations), and **program** (series membership, pack draws, consultation-to-treatment pipelines). A slot is bookable if and only if it satisfies every dimension simultaneously — and the engine does not approximate that answer, because an approximate answer is where double-bookings come from.

This framing matters commercially, not just technically. The industry's dominant tools were built when "booking software" meant "a calendar with a form" — so their availability answers are heuristics painted over flat tables, and their collision behaviour is denial. QUE's answer is constructed: the impossible slot is excluded at the computation layer, which means the failure does not exist to be denied. Buyers from engineering-led companies recognize the difference instantly; buyers burned by denial-based tools recognize it faster, because they have lived the denial.

**H2:** `The dimensions your business has that the flat calendar cannot see`

**Body:** A few examples make the model concrete. **The room-class constraint:** two facial services, one treatment room with the device both need; the flat calendar books both at 10am and calls it "a staffing issue." QUE excludes the second slot because the resource dimension is unsatisfiable. **The turnover gradient:** a laser session ends with a mandated cooling window; the following service's buffer is not decoration, it is the cooling window wearing its real name. **The mosaic staff week:** part-time, two locations, one day of training, a holiday blackout scoped to that staff member's services only — five overlapping rules that a painted-on calendar cannot intersect without hiding a bookable slot, and hiding a bookable slot is revenue leaking at the speed of the tool. **The pipeline dependency:** a consultation books a treatment only if the consultation record exists and carries intent; the engine refuses to orphan the sequence. Each of these is a dimension the flat calendar does not have, which is why the flat calendar's collision rate is a feature of its architecture rather than a bug in its configuration.

---

## Section 3 — The mechanics series (Z-layout flips)

**Flip 1 — Working windows are layered, not painted on.** A staff member's availability in QUE is the intersection of their employment pattern, their personal overrides, location hours and service eligibility. Layer a holiday blackout and the engine re-computes; remove a personal override and it recomputes again. Nothing is ever "just hidden" from the customer — hidden slots leak through as bookable slots eventually. Computed availability cannot leak.

**Flip 2 — Group bookings share one form.** A birthday party, a team physical, a bridal suite block — each is one booking object with multiple attendees, one payment event, one reminder wave that reaches every attendee. Your staff see one reservation, not six scattered entries.

**Flip 3 — Recurring programs build themselves.** Twelve sessions, same day, same time, for eight weeks. QUE generates the series from one rule, honors the buffers between sessions, and — when a customer misses week four — rebuilds the remainder rather than orphaning it. Packages and programs are first-class: the pack is the inventory, the sessions are its draws.

**Flip 4 — Waitlists subscribe to slot types, not slots.** Customers waiting for "any Thursday evening with Maria" receive the wave the moment that exact shape of slot opens. No browsing, no begging the front desk, no phone tree. The waitlist is the tool that turns your cancellations into recovered revenue — and cancellation recovery is the cheapest revenue any business earns.

**Flip 5 — Two-way calendar sync, honestly scoped.** QUE reads and writes your Google or Outlook calendar in a scoped projection: appointments it owns, blocks it needs to respect. It does not claim your personal life, and it does not silently overwrite — every sync event is an object you can audit.

**Flip 6 — The engine is a typed contract, not a monolith.** Booking rules, wave plans and availability computations are versioned contracts with tests. When a rule changes, the change is a version; when something breaks, the break is a failing test, not a rumor. This is the part of the product your engineers will appreciate and your operations team will never have to think about.

---

## Section 4 — The reminder waves, in full

**H2:** `Five waves. Scheduled, retried, rate-limited, honestly logged.`

**Body:** When a booking is confirmed, QUE plans its reminder waves immediately — not when the cron next wakes, but at the moment the booking exists, so the plan is always present and always idempotent (running the planner twice produces one plan, never two). Each wave targets the right recipients: the customer, the appointee when a booking involves a second party, and your own staff whose day depends on showing up.

The dispatch engine carries the weight of real infrastructure: three send attempts per wave with exponential backoff; a twenty-per-minute SMS burst cap so your traffic never looks like a spam run; honest suppression records — when a wave is deliberately not sent (customer opted out, consent withdrawn, booking cancelled in the window), the record says why. Broadcast fallback reaches everyone a wave was meant for when a targeted send fails. This is the machinery; what it produces is a simple, boring, reliable fact: your customers remember their appointments.

| Wave | Trigger | Content | Purpose |
|---|---|---|---|
| Confirmation | Booking created | Details + reschedule link | Commitment + friction-free change |
| Day-before | T−24h | Reminder + move/cancel | Self-service rescheduling reduces no-shows |
| Two-hours-before | T−2h | Final guardrail | Last-mile attendance |
| Post-visit | T+after service | Review request | Reputation compound interest |
| Re-engagement | Post-visit window | Return prompt | Recurring revenue |

**H2:** `Why "ask them to reschedule the day before" works`

**Body:** It feels counterintuitive to hand customers an easy exit. It is not. A customer who reschedules the day before is a customer who engaged — and engaged customers show up at their new time. A customer who never replied to anything is the one who does not show at all. The day-before wave converts silent ghosts into scheduled humans, and the no-show rate moves with it. The data is deterministic and explainable: every booking carries a computed no-show risk score built from weighted, auditable factors (prior no-show rate, confirmation behaviour, visit history) — no opaque model, no black box, a number your team can read and act on.

---

## Section 4b — When things go wrong, the engine tells you

**H2:** `The difference between a quiet failure and an honest one`

**Body:** Every booking system fails at the edges — a gateway times out, a calendar sync stalls, a sync provider rate-limits. The difference between products is not whether the edges exist; it is what the product does at them. A quiet failure is a silent no-send: the reminder never went out, nobody was told, and the no-show arrives as a surprise that the system could have prevented. An honest failure is a recorded, visible, recoverable event: three send attempts with exponential backoff, the failure captured in the wave's dispatch log, the suppression or retry reason queryable from the console, and the broadcast fallback reaching the audience the targeted send was meant for.

QUE's dispatch engine is designed around honest failure, because the business cost of a quiet failure is always higher than the engineering cost of a loud one. Every wave carries a lifecycle: planned at booking time, dispatched with retries, suppressed with reasons, and finally recorded in the per-booking dispatch history that the console renders. When a front-desk person asks "did the reminder go out?" the answer is not a shrug or a log file hunt — it is a line in the booking's record. That property, small on a feature list, is the entire reason the engine's failures are survivable.

**H2:** `The operational playbook for the engine itself`

**Body:** Running the engine well has a short, learnable rhythm. **Calibrate buffers against reality, not aspiration:** a month of booking history tells you what services actually overrun — set the buffer to the ninety-percentile overrun, not the marketing brochure. **Name your slot types for the waitlist:** "Thursday evening with Maria" outperforms "any slot with Maria" because specificity is what makes a subscription actionable; vague subscriptions generate waves nobody acts on. **Trust the impossible-slot denial:** when a customer calls insisting the 2:30 "must be free," the engine's no is the ground truth — resist the urge to backdoor a manual booking, because the manual booking is where the collision lives. **Read the dispatch history weekly:** the suppression reasons aggregate into policy — if customers are opting out of a particular wave at a particular service, the wave content is the problem, not the customer. **Let the risk score start cold:** new customers arrive at the medium baseline and earn their scores; the deterministic weighting means the model is legible from day one, with no ramp-up mystery.

---

## Section 5 — Capacity and scale

**H2:** `Built for the week that breaks your old tool.`

**Body:** QUE's engine does not page-size your ambition. Multi-location availability is one query; staff swim lanes render hundreds of appointments without stutter because the console renders derived views, not raw tables; waitlist waves fire across locations because slot-type subscriptions are computed against all inventory you expose. The rate limits in the dispatch engine exist to protect your sender reputation at scale, not to ration you a free tier's worth of sending.

---

## Section 5b — The migration question, answered before you ask

**H2:** `Moving your schedule off the old tool without losing a week`

**Body:** The question behind every evaluation is the same: what does the move cost me? For a booking engine specifically, the fear is concrete — the schedule is the business's beating heart, and a calendar migration that drops appointments, mangles buffers or resets customer histories is a catastrophe you cannot walk back. So the honest answer comes in three parts. **What moves:** services, staff, locations, rooms, and every future appointment with its attendees, plus the customer records that attach to them — as objects, in their typed form, not as a spreadsheet dump that re-imports itself with errors. **What does not move:** the old tool's heuristics. Its painted-on availability, its silent collision behaviour, its approximation of your constraints — none of those are assets, and QUE's engine will not pretend otherwise; the new schedule will enforce constraints your old tool never saw, which is the point of moving. **What you do first:** import, then run the old tool and QUE in parallel for two weeks, then cut over. The parallel window exists precisely because QUE's calendar sync and audit trail make the two systems comparable week by week — you switch on evidence, not faith.

**H2:** `The first fortnight in the new engine`

**Body:** Week one is calibration. Buffers get set against the reality the import revealed — the overrun tail of your actual appointments, not the brochure. Blackouts get layered: the holiday that is global, the blackout that is per-staff, the training block that blocks one service class. Staff windows get intersected properly for the first time, which usually surfaces hidden inventory — slot shapes the old tool never showed because its overlap rules ate them. Week two is trust-building. The front desk books live, discovers the impossible-slot denial holds, watches waitlist waves fire at real cancellations, and reads dispatch histories for the first time. By the end of the fortnight the two things that were true of the old tool — "the calendar lies sometimes" and "someone always checks bookings by hand" — are both false, and that is the migration's actual deliverable. The data moved in a day; the truth moved in a fortnight.

---

## Section 6 — Comparison: engine vs the familiar alternatives

**H2:** `How the engine answers the questions your old tool dodged`

| Question | Typical booking tool | QUE |
|---|---|---|
| "Can I block only room 2 on Tuesdays?" | No — global blackouts only | Layered blackouts per dimension |
| "Does 2:30 include the turnover after 1:30?" | Hope | Constraint, enforced |
| "Can the waitlist book itself?" | No — manual calls | Wave on slot-type openings |
| "What happens when the send fails?" | Silence | Three attempts, backoff, honest log |
| "Why did we get a double-booking?" | "It shouldn't happen" | Impossible by construction |

---

## Section 6b — The engine as the source of truth for the whole business

**H2:** `What the rest of the platform inherits from the engine`

**Body:** The booking engine is presented here as a scheduling product, but its deeper role is architectural: it is the platform's source of truth, and everything else is downstream. The analytics dashboard cannot fake its five numbers because it computes from appointments; the Morning Board's revenue forecast is a projection of the engine's booked calendar; the content layer's service pages and live availability widgets are views of the engine's rules; the payments layer's settlement attaches to bookings the engine made possible; and the reminder waves exist only because the engine produced bookings worth remembering. This inheritance is the argument for the platform over the stack — six tools, each owning its own partial record, force the business to keep those records in agreement forever. One engine makes agreement a property of the architecture.

Read it from the other direction too: the engine's quality is measurable only through what it feeds. A trustworthy calendar produces honest utilisation numbers. Enforced buffers produce stress-free staff schedules and the retention that follows. Waitlist waves that actually book produce the recovered-revenue column nobody used to count. If you evaluate this engine only on collisions prevented, you are reading half the story — the other half is every system that downstream of it inherits its honesty.

**H2:** `The staff who never see the engine are its best product`

**Body:** One consequence deserves naming. The front desk person, the practitioner, the room — the people who live inside the schedule all day — rarely evaluate the tool that runs their week; they simply live inside better or worse versions of it. A calendar that double-books makes the front desk defensive: every booking is a potential conflict they must pre-check by hand. Buffers that ignore turnover make practitioners start each appointment already behind. The engine's quiet product is the reverse: a front desk that books confidently because the impossible slot cannot be booked, practitioners who start on time because the schedule respects the previous appointment's tail, and rooms that are where the service says they are. Customer-facing polish is what a demo shows. Staff-facing calm is what a year of operation shows — and staff calm is the retention mechanism no feature list can describe in a row.

---

## Section 7 — FAQ (seed)

1. **Can buffers differ by service?** Yes — the buffer is a property of the service, scoped to location and staff where needed.
2. **Does the engine handle appointments that span multiple rooms?** Yes — a booking's resource requirements are modeled, and availability excludes any slot where the required rooms cannot be simultaneously reserved.
3. **What happens to a recurring series when a holiday lands inside it?** The engine re-plans the series around the blackout rather than orphaning sessions, and flags any change your customers need to know about.
4. **Can customers book for someone else?** Yes — appointee bookings carry a second party with their own contact and reminder waves.
5. **Do reminder waves work for group bookings?** Every attendee receives the waves their role requires; the booking owner receives all of them.
6. **Is the calendar sync safe for shared team calendars?** Sync is scoped to the projection QUE owns; team calendars are respected as read-only constraints unless you configure otherwise.
7. **Can I see why a wave was suppressed?** Every suppression is a record with a reason, queryable from the console — the audit never hides.

---

## Section 8 — Final CTA

**H2:** `The impossible slot stays impossible. The bookable slot is always real.`

**Body:** Watch the engine run inside a live reference business, or load your own services and let the constraints do their job.

**CTA:** `Start free` · Secondary: `See the live demo`

---

## Motion cues

Hero panel scrubbed tilt on scroll. Mechanics flips alternate image-side direction with fade+rise entrances, once. Wave table: row hover, mono headers. No-show risk mention carries a live score micro-visual (animated bar, 900ms once). FAQ accordion 180ms.
