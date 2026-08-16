# QUE Home Page — The booking-led operating system for time-based teams

> **Skeleton:** nav → hero → proof-strip → feature-bento → zigzag-deep-dive → comparison-table → operating-model → audience-paths → architecture-trust → evidence-gallery → FAQ → final-CTA
>
> **Content contract:** Phase 4 Home page. Target: 4,000+ meaningful words. Current-product proof requires an approved evidence record. Conceptual visuals must be labeled. The primary CTA is `Start with QUE`.

## SEO and page contract

| Field                 | Approved value                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Canonical             | `/`                                                                                                                           |
| Search intent         | Understand whether QUE can organize a booking-led service operation.                                                          |
| Primary audience      | Owners and operators of time-based teams.                                                                                     |
| Secondary audiences   | Staff, technical evaluators, buyers, and customers reaching the public booking experience.                                    |
| Title direction       | QUE — The booking-led operating system for time-based teams                                                                   |
| Description direction | See how QUE brings bookings, capacity, customer movement, follow-up, and operational control into one evidence-backed system. |
| Primary CTA           | `Start with QUE`                                                                                                              |
| Secondary routes      | `/features`, `/pricing`, `/docs`, `/contact`, `/security`                                                                     |
| Schema candidates     | `SoftwareApplication`, `Organization`, `BreadcrumbList`, and `FAQPage` only when the visible FAQ is implemented and eligible. |
| Proof rule            | Do not publish a screenshot, metric, testimonial, logo, or integration claim without an approved evidence record.             |

## Hero — When the calendar becomes the operating surface

**Eyebrow:** `THE BOOKING-LED OPERATING SYSTEM`

# No-shows, double-bookings, and spreadsheet drift are not your operating system.

If your business sells time, the appointment is where almost every important decision meets. A customer chooses a service. A member of staff owns the work. A room, resource, or capacity limit becomes relevant. A payment or deposit may be collected. A reminder may need to be sent. A follow-up may be created after the visit. When those facts live in separate tools, the day becomes a reconciliation exercise before it becomes a day of service.

QUE gives time-based teams a clearer operating system for **bookings, capacity, customers, and follow-up**. The point is not to add another dashboard to the stack. The point is to make the booking the connective record from which the team can see what is next, make the next decision, keep customers moving, and retain control over the system that runs the work.

The experience begins with a simple question: **what does the team need to know before the next commitment arrives?** Availability, ownership, customer context, reminders, and operational state should not require a tour through five unrelated tools. They should be legible in the same operating model, with the dependencies and boundaries visible rather than implied.

**Primary CTA:** `Start with QUE`

**Secondary actions:** `Explore Features` · `Read Documentation` · `Review Pricing`

**Hero visual direction:** Use one approved seeded-demo product capture inside the Signal Atlas device scene. If the capture is not yet approved, use a labeled conceptual illustration rather than a fabricated dashboard. The static fallback must retain the caption, alt text, and CTA without motion.

---

## The first signal — your team should not have to reconstruct the day

A booking-led business does not begin with a spreadsheet. It begins with commitments that have a time, a service, a customer, and an owner. The spreadsheet appears later because the original tools do not expose the operating state that the team needs.

The result is familiar. One calendar shows a slot as open while another person has promised it in a message. A service page carries an old duration after the operator changed the schedule. A reminder is sent without the context needed to reschedule. A cancellation returns capacity to the calendar, but nobody knows who should be offered the opening. A manager asks whether the day is full, and someone exports a report because the answer is not visible in the work surface.

These are not isolated interface annoyances. They are coordination failures. Each failure asks a person to remember a relationship that the system should preserve: the relationship between a service and its duration, a booking and its owner, a cancellation and the capacity it releases, or a follow-up task and the appointment that caused it.

QUE’s home-page thesis is deliberately practical: **the system should make the relationship visible before it asks the operator to act.** That means a page should explain the mechanism, show the state, name the boundary, and offer a useful next route. It should not promise that every business problem disappears because software exists.

For an owner, that can mean starting the morning with one operational view instead of a sequence of reconciliations. For a staff member, it can mean seeing which commitment is next and what action is assigned. For a technical evaluator, it means being able to trace where data, permissions, integrations, and observability live. For a buyer, it means understanding what QUE provides and what the deploying team remains responsible for.

This is why the product story begins with clarity rather than novelty. A business does not need a more theatrical calendar. It needs a system that respects the consequences of a calendar decision.

---

## Proof strip — replace borrowed trust with inspectable structure

The Home page should not open with invented customer logos or unsupported adoption numbers. The proof strip should make a quieter promise: **you can inspect how the system is organized.**

Use the following proof cues only when their evidence records are approved:

| Proof cue             | What it demonstrates                                                   | Evidence required                                          |
| --------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------- |
| Public booking path   | A customer-facing route can present a service and a next step.         | `EVID-HOME-BOOKING-READY` or a later approved capture.     |
| Operator work surface | A booking-related work item can have visible ownership and context.    | `EVID-OPS-ROLE-READY` or an approved role capture.         |
| Workflow diagram      | A supported event can move from booking to operational follow-up.      | Registered workflow diagram with text equivalent.          |
| Deployment boundary   | Self-hosted dependencies and operator responsibility are visible.      | `EVID-ARCH-SELF-HOSTED` plus reviewed architecture source. |
| Security posture      | Route, tenant, and data boundaries are documented rather than implied. | Security documentation and tested policy references.       |

The strip is not a statistics band. It is a decision aid. A skeptical technical reader should be able to tell the difference between a live product capture, an approved fixture, a workflow diagram, and a conceptual illustration. A customer should not need to understand the entire architecture before choosing a booking path. Each proof cue has a different job, and the caption should state that job.

This distinction matters because a product image can be persuasive while still being uninformative. A dark panel with luminous numbers can look like an operating system without showing how a booking is made, who owns it, what happens when the data is stale, or what the operator does next. QUE’s visual system should treat the screenshot as a window into a workflow, not as a trophy.

---

## The operating model — four outcomes, one connected record

QUE’s public narrative uses four operator outcomes. They are not four disconnected feature categories. They describe the sequence by which a booking-led team works.

### See the day

The team needs a view of the schedule, availability, and next commitment that can be understood before work begins. Seeing the day does not mean placing every possible number on a screen. It means giving the right role enough context to recognize what is happening, what is due, and what needs attention.

A useful view may include the day’s bookings, service and staff context, capacity signals, customer movement, and operational notes. The exact fields depend on the implemented surface and role. Public copy must never invent a dashboard value merely because it sounds useful. If a value is not in the approved capture or documentation, describe the decision the surface supports rather than fabricating the field.

The design principle is attention with restraint. One live state should be allowed to carry the strongest visual signal. Empty, loading, stale, unavailable, and error states should remain understandable. A partially loaded work surface should not look like a complete day. A permission-limited view should explain that the role does not expose a field rather than suggesting the data does not exist.

### Make the decision

Once the team can see the day, it needs a path to act. A conflict should lead to a resolve path. A follow-up should have an owner. A cancellation should produce an explicit capacity decision. A failed integration should be classified as failed or needing attention, not disguised as a quiet success.

Decision quality is supported by context. The booking is the unit that connects the customer, service, timing, owner, and next action. A task that cannot be traced to the booking or event that created it becomes another inbox. A reminder that cannot show whether it was queued, sent, accepted, or failed becomes another reason to distrust the system.

QUE’s copy should therefore use operational verbs: **assign, confirm, reschedule, cancel, publish, observe, retry, review, and close**. These verbs have a visible object. “Optimize” does not. “Transform” does not. Concrete language helps the reader imagine the work without pretending the software makes the decision for them.

### Keep customers moving

Customers move through a booking relationship, not just a calendar slot. They ask questions, choose a service, receive a confirmation, change a time, arrive, complete the service, and may need a follow-up. The system should make those transitions more coherent without promising that every customer will respond or every reminder will be seen.

The public story should explain state transitions honestly. A message can be queued, sent, accepted, or failed. A reschedule can be requested, confirmed, or still awaiting action. A waitlist can identify interest in a released capacity, but the team still owns the policy and the decision about how the opening is offered. A deposit can express a commercial rule, but it does not by itself guarantee attendance.

This is the difference between customer movement and customer manipulation. The goal is to reduce uncertainty and make the next action clear. It is not to create false urgency or to imply that a customer has agreed to something they have not.

### Retain control

Control has a technical meaning and an operational meaning. Technically, it includes roles, data boundaries, deployment responsibilities, secrets, integrations, and observability. Operationally, it means the owner can understand how the system reaches a state and what to do when a dependency fails.

QUE is designed for a self-hosted operating model described by the repository’s architecture and runbooks. That language must remain precise. Self-hosted does not mean zero operations. It means the deploying team has responsibility for the documented application, data services, infrastructure, backups, secret rotation, monitoring, and provider relationships. The Home page should make that boundary legible so the right reader can continue to Documentation or Security.

Control also includes the ability to say no to an unsupported claim. Phone calling, internal calling, chat, conference features, and future communication projects must not appear as current Home-page capabilities unless their separate project is implemented and approved. A serious platform earns trust by making its scope visible.

---

## Product surface — one operating story, not a feature pile

### Availability that respects the service

Availability is not simply a list of open calendar cells. It is the resulting shape of working windows, service duration, capacity, buffers, blackout periods, lead time, notice windows, and role or location constraints. Each rule changes what a customer can reasonably book.

The Home page should explain this as a chain. A team defines the service. The service has a duration and may have capacity or resource requirements. The team defines when the work can happen. The system applies the relevant constraints and presents the resulting availability. The customer sees a next step rather than the implementation details, while the operator retains a model they can inspect and adjust.

Evidence for this section should show the configuration or resulting workflow, not only a decorative calendar. If a rule is conditional, the caption should say so. If a connection or external calendar changes the result, Documentation should explain the dependency and the failure path.

### Booking as the source of operational context

A booking should be more than a timestamp. It is the record that lets the team connect service, customer, staff, location, payment context, reminders, and follow-up. The Home page can use this idea to explain why a booking-led system feels different from a group of point tools.

The claim is not that every object is stored in one table or that every integration becomes invisible. The claim is that the public story is organized around the appointment because that is where time, customer intent, capacity, and staff work intersect. A calendar view, a customer view, a follow-up task, and an operational report can each be useful representations of the same operating relationship without becoming identical screens.

This is also where the content must stay honest. If a surface is only available to a particular role, say so. If a payment provider must be configured, say so. If the booking path requires a tenant theme or service setup, say so. The absence of friction language is not evidence that friction does not exist.

### Customer movement and follow-up

A booking is not complete when a button is clicked. The next state may be confirmation, change, cancellation, arrival, completion, or follow-up. QUE’s public narrative can describe a workflow in which the team can see these states and the actions associated with them, provided the evidence manifest confirms the implementation.

Follow-up is particularly important because it is where many service businesses rely on memory. A task should show what created it, who owns it, what state it is in, and what closing it changes. This reduces the chance that an important customer request becomes a sentence in a chat thread. It does not remove the need for judgment. It makes the judgment easier to locate.

Use “keep customers moving” to explain continuity, not pressure. A reminder should make a customer’s next step clearer. A reschedule path should make a change possible where policy allows it. A waitlist should express an operating rule. The product should not be described as forcing a response.

### The operator’s morning view

A morning view is valuable when it compresses the time between opening the system and understanding the work. It should not be represented as a universal set of metrics or a guaranteed ritual duration unless the product evidence supports that claim.

The page can describe a practical sequence: inspect the day, identify exceptions, open the booking or task that explains the exception, assign or resolve the next action, and return to the operating view. This sequence is useful even when the specific visual fields change between roles. It also gives the reader a way to evaluate the product: can the team move from signal to context to decision without losing the thread?

For the visual implementation, use an approved capture with an explicit caption. Do not add a fake ticker, artificial risk score, or invented revenue number to make the scene feel alive. Signal Atlas uses motion to clarify state transitions, not to simulate data.

---

## What QUE replaces — and what it does not

Patchwork tools are not automatically bad. Calendars, payment providers, email services, analytics systems, and content tools can each be useful. The problem is the gap between them when the team has to re-enter facts or remember which tool owns the truth.

| Operating question                 | Patchwork pattern                                 | QUE’s intended operating pattern                                          |
| ---------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------- |
| What is available?                 | Compare calendars, messages, and staff knowledge. | Read the configured availability model and resulting booking path.        |
| Who owns the next action?          | Ask in a group thread or remember it.             | Use the role-aware surface and booking-linked follow-up context.          |
| What changed?                      | Search for an old message or export.              | Inspect the relevant booking or state transition where supported.         |
| What should the customer do next?  | Compose a one-off reply.                          | Use the configured confirmation, change, cancellation, or follow-up path. |
| What does the deployment team own? | Discover it during a failure.                     | Read the architecture and runbook boundary before adoption.               |

This table is not a claim that QUE eliminates every other system. It is a model for evaluating coordination. If a provider remains external, the integration boundary should be visible. If a workflow requires configuration, the setup should be documented. If an action fails, the system should leave a recoverable state rather than silently discarding the request.

The right comparison is not “old software versus magical software.” It is **reconstructing the operating state versus reading an explicit operating state**. That distinction is valuable to a small studio, a clinic, a coaching team, a multi-location service company, and a technical buyer for different reasons.

---

## Adoption path — start with the pain that is visible

A system can be comprehensive without requiring a team to change everything on the same day. The Home page should present adoption as a sequence of decisions rather than a transformation story.

Start with the booking path and the availability model. Confirm that the services, staff, working windows, capacity rules, and customer-facing route represent the operation. Then test the states that matter: a normal booking, a change, a cancellation, an unavailable window, and an error or permission boundary.

Next, connect the follow-up behavior that the team already needs. A confirmation or reminder is only useful when its state is visible and its recovery path is known. Teams should understand what the system sends, which provider carries it, what rate limits or configuration apply, and what happens when delivery fails.

Then evaluate commercial and content relationships. If the business takes deposits, document the provider connection and the policy. If the public site shows services, staff, hours, or prices from the product, confirm which surface is the source and which approval process controls changes. If analytics is used, define the questions the team wants to answer before adding more charts.

Finally, review deployment and operating responsibility. Self-hosting can be the right decision when control, data location, and system ownership matter. It also requires disciplined runbooks. Documentation and Security should answer the questions that the Home page should not attempt to compress into a slogan.

The adoption path is deliberately reversible. A reader can move from Home to Features for capability detail, Documentation for configuration, Pricing for approved terms, Security for technical boundaries, or Contact for a question that the public material cannot answer. That is a better conversion experience than forcing every visitor into the same sales funnel.

---

## Who QUE is for

### Clinics and appointment-led care teams

Clinics and medspas coordinate services, staff, rooms, duration, customer communication, and follow-up. Their risk is not only an empty slot. It is the mismatch between what a customer was promised, what a practitioner can deliver, and what the schedule can actually support.

The Home page should speak to the operating shape without making clinical or patient-outcome claims. Show how a team can reason about service availability, ownership, reminders, and follow-up. Do not imply that QUE is a medical record, telehealth platform, or clinical decision system unless the product documentation explicitly establishes that scope.

### Studios, salons, coaches, and classes

These teams often manage recurring services, class capacity, substitutions, packages, waitlists, and different staff preferences. Their work is time-based, but the shape of the capacity differs from a one-to-one appointment. A useful system should make the rule visible: what can be booked, by whom, when, and with which resource.

Use examples that show the relationship between service policy and customer movement. Avoid claiming that a reminder guarantees attendance or that a waitlist automatically produces revenue. The honest benefit is a clearer operating path from released capacity to a decision about who can be offered it.

### Multi-location and growing teams

Growth introduces more than more bookings. It introduces location boundaries, role boundaries, shared services, different working windows, and a larger need for consistent content and reporting. The Home page can present QUE as a system for making those relationships visible, while sending technical evaluators to Documentation and Security for deployment, permissions, and tenant boundaries.

Do not use “enterprise-grade” as a substitute for evidence. If a claim matters to procurement, attach the architecture, security, and operational source that supports it. A larger team deserves more specificity, not louder language.

---

## Architecture trust block — control is a practice

QUE is implemented as a self-hosted-oriented platform with a React and TanStack front end, server-side application behavior, Supabase-backed data services, Redis support, typed contracts, security policies, and self-hosted observability components documented elsewhere in the repository. The Home page should describe that architecture at the level useful to an evaluator, then link to Documentation and Security for details.

The architectural promise is not that deployment is effortless. It is that the boundary can be read. The deploying team can inspect the application, data services, integration policies, logs, metrics, alerting, and secret-rotation procedures. The system’s security work includes explicit outbound URL policy for sensitive integrations, tenant-isolation tests, and automated pull-request gates. Those are evidence categories, not marketing trophies; each must remain current and reviewable.

A self-hosted model also changes responsibility. The owner must provide infrastructure, protect secrets, operate backups, monitor dependencies, and define recovery procedures. The Home page should say this plainly because a reader choosing self-hosting is making an operational decision. Control without responsibility is a misleading slogan.

The same rule applies to integrations. A calendar or messaging provider may be supported, but authorization, quotas, delivery behavior, and provider availability remain part of the system boundary. The correct copy says what QUE configures and what the provider or deploying team owns. It does not say “everything just works.”

---

## Evidence gallery — show the work, label the state

The Home page gallery should be built as a sequence of questions rather than a sequence of decorative screenshots.

**Question one: what does a customer see?** Show the public booking route using an approved seeded capture. The caption should identify the service selection or next step and confirm that the data is synthetic or approved. The alt text should describe the visible action, not the color treatment.

**Question two: what does the operator see?** Show a role-appropriate work surface with a booking-related item and visible ownership. If the capture does not yet have role and redaction approval, display a review-required placeholder in the internal production process, not on the public page.

**Question three: what happens between states?** Use a workflow diagram with directional arrows and a text equivalent. The diagram should show a trigger, the booking or event, the next action, and a recovery path. If a provider is external, show the boundary.

**Question four: who retains control?** Use the architecture diagram or a concise system explanation. The visual should communicate dependencies and operator responsibility without implying that every deployment has the same topology.

Each image should work without motion. The gallery should remain useful when JavaScript is delayed, images are blocked, reduced motion is enabled, or a visitor is navigating with a keyboard. A visual system that only persuades at one viewport is not a product-led system; it is a screenshot composition.

---

## FAQ — the questions that decide fit

### What is QUE?

QUE is a booking-led operating system for time-based teams. Its public product story connects bookings, capacity, customers, follow-up, and operational control. The exact capabilities available to a workspace depend on the implemented module, configuration, role, integration, and deployment boundary. Use Features and Documentation for the current detail.

### Is QUE self-hosted?

QUE is designed for a self-hosted-oriented operating model documented in the repository. The deploying team owns the application environment, data services, secrets, backups, monitoring, and provider relationships described by the runbooks. Self-hosting is not a claim of zero operational work. Review Documentation and Security before making a deployment decision.

### Does QUE replace every calendar, payment, content, and analytics tool?

No universal replacement claim is approved. QUE’s purpose is to organize the booking-led operating relationship and connect supported workflows. Some providers or services may remain part of the architecture. The relevant question is whether the boundaries, data ownership, and failure paths are clear enough for your operation.

### Can a team begin with one workflow?

The adoption path is designed to support a focused starting point, subject to the current product setup. Teams should begin with the pain that is visible, such as availability clarity, customer booking, or follow-up ownership, then validate the configuration and states before expanding. The product should not require a reader to pretend every module is already configured.

### How should I evaluate reminder behavior?

Ask which event creates the reminder, what state it enters, which provider delivers it, how retries and rate limits behave, and what the operator sees if delivery fails. QUE’s public copy must not promise that a reminder guarantees attendance or response. It can explain how the workflow supports a clearer next action when the implementation is approved.

### Does QUE guarantee fewer no-shows or more revenue?

No. Business outcomes depend on services, policies, customer behavior, operations, pricing, and many factors outside the software. QUE can be described in terms of the workflow it supports: clearer availability, configured customer movement, booking-linked follow-up, and operational visibility. Claims about percentages, revenue, ROI, or guarantees require approved evidence and are otherwise prohibited.

### What does self-hosting require from an engineering team?

It requires the team to operate the documented environment, protect and rotate secrets, maintain data services, monitor application and provider health, manage backups and restoration, and understand recovery paths. The exact requirements belong in the deployment runbooks. The Home page should set the expectation, not replace the runbook.

### Can QUE call customers or employees by phone?

The current Home page must not present future phone calling, internal calling, chat, or conference work as shipped product functionality. Those projects may have separate future plans, but they are outside the current Phase 4 product claim set. Contact the team only for questions that are not answered by the current documentation.

### Does the public page use real customer data?

It must not. Product visuals use approved seeded or fixture data with redaction and accessibility review. Conceptual illustrations are labeled and cannot be presented as live product proof. Any reference business or testimonial requires a separate evidence record and approval.

### Where should a technical evaluator continue?

Read Documentation for configuration and deployment detail, Security for security boundaries and verification, Features for supported product behavior, Pricing for approved commercial scope, and Contact for a specific question. Each route exists for a different intent; none should be forced to answer every question in one hero section.

### Where should an owner or operator continue?

Start with the operating pattern in this page, then explore Features and Solutions. If the next decision is commercial, review Pricing. If the next decision is technical, read Documentation and Security. `Start with QUE` is the primary action when the visitor is ready to enter the approved product path.

---

## Final CTA — choose the next clear action

# Make the next commitment easier to run.

Your business does not need another page that says everything is effortless. It needs a system story that can survive a real question: what happens when a booking changes, a capacity rule conflicts, a customer needs a next step, an integration fails, or an operator’s role does not expose the same information?

QUE is built around those questions. See the day. Make the decision. Keep customers moving. Retain control. Start with the operating problem that is visible, inspect the evidence, and use the route that answers the next question.

**Primary CTA:** `Start with QUE`

**Secondary actions:** `Explore Features` · `Read Documentation` · `Contact QUE`

**Peak-end line:** The clearest operating system is the one that tells you what is true, what needs attention, and what you can do next.

## Motion and accessibility notes

The hero may use a restrained aurora drift and product-panel tilt only within the existing imagery policy. The proof strip should not count invented metrics. The feature sequence may reveal relationships on scroll, but the same copy and evidence must be available statically. Diagrams require a text equivalent. FAQ expansion must be keyboard accessible and must not hide the answer from assistive technology. All transitions need reduced-motion behavior. Coral is reserved for attention or risk and cannot be the only signal for an error or state change.

## Internal links

The Home page links to `/features` for capability depth, `/solutions` for operating contexts, `/pricing` for approved commercial detail, `/docs` for deployment and configuration, `/security` for trust and security evidence, `/resources` for practical guidance, `/blog` for editorial context, and `/contact` for unresolved questions. These links are contextual rather than decorative; each is placed where the reader’s next intent is likely to change.

## Editorial references

This page is governed by the internal product-truth ledger, evidence-and-claim ledger, SEO/IA baseline, Phase 1 page briefs, Phase 1 internal-link matrix, Phase 2 messaging and conversion contracts, Phase 3 evidence library, and Phase 3 visual production contract. These internal sources are the authority for implementation and review. External claims, customer outcomes, and product metrics must not be added without a new evidence record.
