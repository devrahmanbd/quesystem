# QUE Pricing — Commercial clarity before commercial commitment

> **Commercial status:** The current repository does not contain an approved public price sheet, plan matrix, effective date, refund policy, or support schedule. This page therefore uses a transparent contact-for-terms model. It does not invent prices, discounts, savings, billing commitments, tax treatment, provider fees, or customer-specific outcomes.

## SEO and page contract

| Field             | Approved value                                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------------------------- |
| Canonical         | `/pricing`                                                                                                            |
| Intent            | Understand what determines QUE scope and how a responsible commercial evaluation works.                               |
| Audience          | Owners, operators, technical evaluators, procurement, and implementation partners.                                    |
| Primary CTA       | `Start with QUE`                                                                                                      |
| Secondary actions | `Review refund eligibility` · `Read Documentation` · `Contact QUE`                                                    |
| Required proof    | Versioned pricing source, plan matrix, effective date, legal review, provider boundaries, and consent-safe lead flow. |

## Hero — a useful price needs a truthful scope

**Eyebrow:** `PRICING · COMMERCIAL CLARITY`

# Start with the work. Confirm the number with the scope.

A pricing page should reduce uncertainty, not hide it behind a colorful card. For a booking-led platform, the commercial answer depends on the operating model: what is being booked, which people and resources shape availability, how many locations or teams are involved, which providers exchange data, who owns infrastructure, what support is required, and which policies govern money and communication.

QUE will not publish a number that has no accountable source. The current product record does not provide an approved public price sheet, so this page does not fabricate plan names, “starting at” amounts, discounts, savings, tax language, cancellation promises, or refund terms. Instead, it explains what is known, what must be confirmed, and how a buyer can reach a decision without being pressured into a commercial commitment.

If a versioned price sheet is approved later, it should replace the contact-for-terms state only after Product, Legal, Finance, and the responsible implementation owner agree on the plan matrix, effective date, provider exclusions, support boundaries, and publication rules. Until then, transparency is the product behavior.

**Primary CTA:** `Start with QUE`

**Secondary actions:** `Review refund eligibility` · `Read Documentation` · `Contact QUE`

---

## The commercial truth table

| Question                        | Current public state                                | Required source before publication                                       |
| ------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------ |
| Plan names and prices           | Not approved                                        | Versioned commercial matrix and effective date.                          |
| Billing frequency               | Not published                                       | Approved monthly, annual, usage, or negotiated terms.                    |
| Location, team, or tenant scope | Configuration-dependent                             | Role, resource, tenant, and deployment definition.                       |
| Payment processing              | Provider-dependent                                  | Provider fees, settlement, disputes, refunds, and tax responsibilities.  |
| Messaging delivery              | Provider- and deployment-dependent                  | Consent, channel, rate limits, delivery states, and carrier costs.       |
| Self-hosted operation           | Architecture direction with operator responsibility | Hosting, backup, secret, observability, maintenance, and recovery scope. |
| Support                         | Requires named commitment                           | Channels, hours, response expectations, escalation, and exclusions.      |
| Cancellation and refunds        | Requires legal approval                             | Effective policy, eligibility, timing, and monitored route.              |

The table is intentionally direct. A buyer can see the boundary between product capability and commercial commitment. A product team can see the inputs it must supply before a promise becomes publishable. A legal reviewer can see where a sentence requires an approved policy rather than optimistic copy.

---

## What the evaluation includes

QUE is a booking-led operating system for time-based work. The evaluation should examine the relationship between service, availability, customer, staff ownership, resource constraints, configured follow-up, and the records needed to understand change or failure. The exact feature set remains subject to the verified product evidence and deployment configuration.

Start with one real service or program. Define its duration, working windows, required resources, customer journey, change rules, and operator ownership. Test four states: a normal booking, a changed booking, an unavailable state, and a failed or permission-limited state. Inspect the public surface, staff workspace, operator view, and integration boundary. A pricing conversation that cannot describe these states will usually produce surprise later.

| Evaluation area | Question to answer                                               | Commercial relevance                                     |
| --------------- | ---------------------------------------------------------------- | -------------------------------------------------------- |
| Booking engine  | Can the service promise be represented with real constraints?    | Configuration and implementation scope.                  |
| Public booking  | Can customers understand availability and change rules?          | Brand, accessibility, and content scope.                 |
| Staff workspace | Can staff see owned work and next actions?                       | Role design, training, and rollout scope.                |
| Payments        | Which provider and policy govern money?                          | Fees, settlement, disputes, refunds, and taxes.          |
| Notifications   | Which channel, consent state, and provider response are visible? | Message cost, delivery responsibility, and legal review. |
| Integrations    | Which systems exchange data and how do they fail?                | Engineering, rate limits, monitoring, and support.       |
| Security        | How are roles, tenants, secrets, and outbound URLs governed?     | Technical review and deployment responsibility.          |
| Observability   | Can an operator investigate an event?                            | Infrastructure and incident-response scope.              |

The purpose is not to turn every buyer into an engineer. It is to ensure that the commercial conversation names the work that the buyer will otherwise discover after signing.

---

## Plan architecture — structure without invented numbers

Until an approved commercial source exists, the following architecture is a qualification framework, not a published menu. It organizes scope without presenting unapproved prices or guarantees.

### Foundation scope

Foundation scope establishes fit. It covers the first service or program, the public booking journey, the role map, environment assumptions, customer-data boundaries, and the evidence required to approve the workflow. It does not promise a free trial, fixed implementation time, or a universal bundle.

### Operations scope

Operations scope addresses the live day: resource constraints, staff views, change and cancellation states, customer follow-up, configured notifications, and operational review. Each item requires a capability record and a responsibility boundary. If a provider or policy determines the outcome, that dependency must be visible.

### Expansion scope

Expansion scope applies when the team introduces locations, roles, service categories, integrations, or additional environments. Expansion should be staged. The team should verify isolation, permissions, data freshness, observability, recovery, and ownership before treating a second location as a simple copy of the first.

### Technical responsibility scope

A self-hosted deployment changes responsibility; it does not erase it. The commercial discussion must identify who owns deployment, databases, Redis or cache services, backups, secrets, monitoring, alerts, patching, incident response, and provider credentials. “Self-hosted” cannot honestly mean “no operating cost.”

### Support scope

Support must be defined through an approved service statement. The statement should name channels, hours, response expectations, escalation, implementation guidance, exclusions, and ownership. QUE must not imply a 24-hour response, white-glove program, or guaranteed success without a reviewed source.

---

## What changes scope

The first variable is operating shape. One provider and one service is not the same implementation as many providers, rooms, devices, locations, or approval paths. More users may change permissions and training, while more locations may change tenant boundaries, data ownership, and rollout controls.

The second variable is integration depth. A standalone booking surface differs from a workflow connected to calendars, payments, messaging, identity, analytics, or external records. Every connection introduces credentials, provider terms, rate limits, failure modes, monitoring, and recovery questions.

The third variable is deployment responsibility. A self-hosted environment may require internal ownership for hosting, backups, secret rotation, dashboards, alert routing, patching, and recovery drills. The buyer should receive that responsibility in writing rather than finding it hidden in the word “enterprise.”

The fourth variable is migration. Moving from spreadsheets, a legacy booking tool, or several disconnected systems includes data mapping, permissions, reconciliation, training, acceptance tests, and a rollback plan. The source of truth must be agreed before records move.

The fifth variable is commercial policy. Payments, refunds, taxes, cancellation, and messaging can be governed by different providers and legal documents. QUE can explain the application boundary; it cannot invent a provider’s fee schedule or a buyer’s legal obligation.

---

## Qualification path — a calm first conversation

Bring one real service or program, one recent exception, one example of customer change, and one question current software cannot answer. The first conversation establishes fit: what is being booked, what limits availability, who owns the workflow, which locations or tenants exist, what is public, and what must remain self-hosted.

The second conversation establishes proof. Walk through a seeded or sanitized example. Test normal, changed, unavailable, failed, and permission-limited states. Record what the customer sees, what staff sees, what is queued, what is suppressed, and what requires manual recovery. A polished visual is not a substitute for this test.

The third conversation establishes scope. Record required capabilities, integrations, deployment responsibilities, support expectations, acceptance criteria, assumptions, exclusions, and open questions. Nothing becomes a public price claim until the source is versioned and reviewed.

The fourth conversation establishes the decision. The buyer should receive a written summary that separates included scope, optional scope, provider costs, implementation responsibility, assumptions, exclusions, effective date, and next action. It should be understandable without a sales call.

---

## Lead-generation states — helpful, not coercive

When pricing is not published, the contact-for-terms path must still behave like a product. Ask only for information needed to route the request: name, approved contact route, organization context, operating shape, approximate team or location scope when relevant, and the question the buyer wants answered.

Submitting a pricing question must not create an account, start a contract, or silently subscribe the person to unrelated communications. Consent for a response is separate from optional marketing consent. The privacy notice should explain collection, purpose, retention, access, and monitored ownership. If the route is not monitored, the page must not present it as available.

| State            | Required behavior                                                        |
| ---------------- | ------------------------------------------------------------------------ |
| Idle             | Explain the information needed and the next step.                        |
| Editing          | Validate clearly and avoid sensitive data in URLs or analytics.          |
| Submitting       | Prevent duplicate submission and show truthful progress.                 |
| Success          | Confirm receipt without an unapproved response-time promise.             |
| Validation error | Name the field and recovery action.                                      |
| Rate limited     | Explain that the request was not sent and offer an approved alternative. |
| Provider failure | Explain the failure and offer a monitored fallback.                      |
| Consent missing  | Do not send optional communications.                                     |

The primary CTA `Start with QUE` means begin an evaluation. It does not promise a price, an account, or an implementation slot. The destination must make that meaning explicit.

---

## What this page will not publish

QUE will not publish a fake discount, a countdown, a fabricated savings estimate, an unapproved “free forever” claim, a made-up “unlimited” limit, or an invented plan comparison. It will not say that self-hosting is free, provider fees disappear, reminders guarantee attendance, or a plan guarantees revenue. It will not claim “all integrations” when provider support and rate limits differ. It will not say “cancel anytime” until the effective policy is approved.

This restraint is not anti-conversion. It removes the ambiguity that causes procurement delays, implementation disputes, and buyer regret. Clear boundaries make the next conversation more specific and make a later commercial page easier to trust.

## Read the commercial model through the operating unit

A buyer should not begin by asking how many employees can log in. Begin with the unit of work that creates the customer promise. Is the unit a location, a program, a room, a practitioner schedule, a mobile team, or a tenant with independent policies? The answer affects the configuration and the review, but it should never be obscured by a seat count that looks simple and is operationally irrelevant.

A location can contain several roles. A front desk operator may create or move a booking. A practitioner may need a focused view of assigned work. An owner may need a wider view of capacity and exceptions. An implementation lead may need to inspect configuration and logs. Those are different responsibilities, not necessarily different commercial seats. The product and the commercial source must state where role limits exist rather than letting a pricing card imply a universal answer.

Resources matter as much as people. A treatment room, chair, device, vehicle, or shared space can limit availability even when staff are free. A program can have seats, sessions, waitlists, and recurring capacity. A multi-location operator may need independent hours, services, and permissions. The evaluation should model these constraints before the buyer chooses a plan. Otherwise, the first plan comparison is built on an incomplete representation of the work.

This is why the current page describes commercial architecture instead of publishing a number. The number is downstream of the operating model. It should be generated from a reviewed source that names the unit, the included behavior, the boundary, and the effective date. A price without those fields creates a false sense of precision.

## Provider costs and application responsibility

Payment processing is an important example of a boundary that deserves plain language. The application can expose payment workflow states, connect to an approved provider, record the result that the provider returns, and make reconciliation visible to the operator. The provider may control fees, settlement timing, disputes, refunds, tax documents, account review, and service availability. Those costs and responsibilities cannot be merged into a QUE license sentence unless a commercial and legal source explicitly says so.

Messaging works the same way. A reminder or follow-up workflow may be configured inside the platform, but delivery can depend on a selected email, SMS, or other provider. Consent, suppression, rate limits, carrier filtering, delivery responses, retries, and provider billing all matter. The page must not imply that a configured message guarantees receipt or that carrier costs are absorbed without an approved source.

Calendar connectivity also needs a boundary. A supported connection may still depend on account permissions, provider availability, synchronization rules, time zones, conflict handling, and recovery behavior. The buyer should know whether the commercial scope includes configuration help, monitoring, support, or only documented integration behavior. “Supported” is not the same as “every provider state is operated by QUE.”

Self-hosting adds a different type of cost. The buyer may already have infrastructure, but someone still owns patching, backups, secret rotation, alert response, database health, cache behavior, capacity, and disaster recovery. A managed offer, if approved, may move some responsibilities to QUE, but the exact boundary must be written. The word managed cannot stand in for a service-level definition.

## Procurement questions to answer before approval

Procurement teams need a durable record, not a persuasive page. The following questions should be answered in the commercial source or explicitly marked as pending.

| Procurement question          | Required answer shape                                                         |
| ----------------------------- | ----------------------------------------------------------------------------- |
| Who is the contracting party? | Legal entity, jurisdiction, and approved contract route.                      |
| What is being purchased?      | Product, implementation, hosting, support, and optional services separated.   |
| How is scope measured?        | Location, tenant, resource, usage, deployment, or negotiated scope.           |
| What is included?             | Capability list with version and exclusions.                                  |
| What is external?             | Provider fees, infrastructure, taxes, migration, and buyer-owned operations.  |
| When does a term begin?       | Effective date, activation condition, and renewal treatment.                  |
| What happens on failure?      | Support route, incident boundary, recovery ownership, and communication path. |
| What happens on exit?         | Data access, export format, retention, deletion, and contract timing.         |
| What is the policy source?    | Pricing, privacy, legal, refund, and support documents with reviewers.        |

A buyer should be able to save the answers and compare them with another vendor without needing to remember a conversation. That is one reason a transparent contact-for-terms page is preferable to a detailed but unsupported price table.

## The evaluation worksheet

A short worksheet makes the next conversation faster and improves the quality of any eventual quote. It should contain the service or program name, duration, working windows, resource limits, staff roles, customer-facing change rules, locations, providers, current data source, and the most important failure state. It should also identify the person who can approve product behavior and the person who can approve commercial terms.

The worksheet should distinguish requirements from preferences. “Customers must not book a room twice” is a requirement. “The calendar should feel familiar” is a preference. “Messages must be suppressed after an opt-out” may be a legal or policy requirement. “We would like a dashboard with a blue accent” is a design preference. This distinction prevents a discovery call from turning every wish into an implied commitment.

It should record acceptance conditions. For example, the team may need to prove that a customer can book an available service, that a staff member can see the assigned work, that a conflict is rejected or surfaced, that a cancellation follows the approved policy, and that an administrator can investigate the event. These are more useful than an unqualified claim that a plan includes “advanced scheduling.”

The final worksheet field should be uncertainty. What is not known? Which provider account is missing? Which policy is awaiting approval? Which location has different hours? Which migration record is incomplete? A commercial source that records uncertainty is safer than one that converts uncertainty into an attractive adjective.

## Lifecycle and change management

Pricing is not only a purchase event. It is a lifecycle. A team evaluates, configures, launches, operates, expands, pauses, changes provider, and eventually exits or renews. The page should help the reader understand each transition without promising a process that has not been staffed.

During evaluation, the useful output is a decision record and a proof path. During implementation, the useful output is a configuration baseline, ownership map, seeded test data, acceptance criteria, and rollback plan. During launch, the useful output is an observed operating window, support route, and known limitation list. During operation, the useful output is an audit trail, visible failures, and a way to review capacity and follow-up. During expansion, the useful output is a repeatable isolation and migration checklist.

A change in provider is not automatically a change in platform scope. It may still require credentials, mapping, testing, consent review, and a period where both systems are compared. A change in location may require different operating hours, resources, taxes, policies, and staff. A change in a public service may affect existing bookings. The commercial record should say which changes are included, which are optional, and which require a new review.

Exit is also part of the lifecycle. The buyer should know where records live, how access is maintained, how exports are produced, what retention applies, and when deletion occurs. QUE’s product-truth ledger treats data ownership and export behavior as evidence requirements. The pricing page should not use “easy exit” as a slogan unless those procedures are documented and tested.

## Fair comparison without competitor theater

A responsible comparison does not name competitors or invent their pricing. It compares commercial models by questions that a buyer can verify: What is the operating unit? Are role and staff counts treated separately? Which provider fees are external? Who owns infrastructure? What happens when a resource is unavailable? Can the team inspect normal and failure states? How are records and permissions handled on exit?

| Comparison dimension | Questions for any platform                                           |
| -------------------- | -------------------------------------------------------------------- |
| Unit of value        | Does pricing reflect the location, team, tenant, usage, or seat?     |
| Scope clarity        | Can included and excluded capabilities be read without a sales call? |
| Provider boundary    | Are payment, messaging, calendar, and identity costs visible?        |
| Deployment           | Who runs hosting, backups, secrets, monitoring, and recovery?        |
| Change path          | What happens when a service, provider, location, or policy changes?  |
| Exit                 | How are data access, export, retention, and deletion handled?        |
| Evidence             | Can the buyer see approved current states rather than only a mockup? |

This structure helps the reader compare QUE fairly without asking QUE to make unverified claims about another vendor. It also makes the page resilient: if another platform changes a plan name, the questions remain useful.

## FAQ — commercial questions deserve exact answers

### Why does the page not show a number?

Because the current approved product source does not contain a public price sheet or effective plan matrix. Publishing a number would create a commercial commitment without an accountable source. The contact-for-terms state is temporary only in the sense that an approved source may replace it; it is not permission to invent a placeholder.

### Can I request a written scope?

Yes, through the approved contact route. The useful output should separate product capability, configuration, implementation, infrastructure, provider costs, support, exclusions, assumptions, effective date, and next action.

### Does self-hosted mean there are no costs?

No. It means the operating responsibility is placed with the organization that runs the infrastructure. Hosting, backups, monitoring, patching, secrets, recovery, and provider accounts still require people, systems, and policy.

### Are payment and messaging fees included?

They are provider-dependent and must be confirmed in the approved commercial source. The page does not claim that external fees are absorbed or that delivery is guaranteed.

### Can several roles use the workspace?

Role-aware workspaces are part of the product discussion, but commercial limits and support scope must come from the approved plan matrix. The page does not promise unlimited seats or a specific role count.

### What if we have several locations?

The team should define each location’s services, staff, resources, hours, permissions, data boundaries, and rollout sequence. Expansion scope should be written rather than assumed.

### Does the page promise a refund?

No. Refund eligibility, cancellation timing, and retention are governed by the approved Refund Policy and legal review. Use `Review refund eligibility` to inspect the current policy rather than relying on a marketing sentence.

### Is there a guaranteed response time?

Not unless the support source states one. The page intentionally avoids implying a service level that has not been approved.

### Can the platform support future phone or conference features?

Future phone, internal chat, and conference functionality are not presented as current product capabilities. Any future integration belongs to a separately reviewed roadmap and commercial decision.

### What should I bring to a qualification call?

Bring one real service, one recent exception, your operating roles, resource constraints, locations, provider dependencies, current data source, deployment preference, and the question you most need the platform to answer.

## Motion, accessibility, and commercial trust

Pricing interaction must never depend on motion, hover, color, or a hidden toggle. If a comparison table uses a visual emphasis state, the same distinction must appear in text and remain available in the static DOM. Keyboard users must reach every link, row, FAQ control, and form field. Tables must preserve headers on small screens through a readable responsive treatment.

Animations should support orientation, not manufacture urgency. No countdown, pulsing price, flashing discount, or moving scarcity signal is allowed. Reduced-motion users receive the same commercial sequence and information through a reduced-motion equivalent. Focus indicators must remain visible against the mineral-night surface and electric-signal accents. Error messages must identify the recovery action.

The page should use high-salience contrast for truth boundaries: current, pending, external, and review-required states should not be communicated by color alone. Captions should state when a visual is conceptual. A pricing decision is a high-consequence interaction; the design should lower cognitive load through hierarchy, spacing, progressive disclosure, and explicit labels rather than using pressure.

## Internal links and final CTA

The page should connect readers to `/features` for capability detail, `/solutions` for operating patterns, `/docs` for implementation responsibility, `/security` for technical controls, `/resources` for evaluation material, `/blog` for editorial context, `/contact` for monitored qualification, and `/refund-policy` or the approved refund route for policy review. These links are not decorative. Each resolves a different uncertainty.

**Final CTA:** `Start with QUE`

Start with one real service, one difficult exception, and one written question. QUE’s next commercial step should make the work more legible, not make the decision more urgent. When the commercial source is approved, this page can show the number with the same discipline: version, scope, responsibility, policy, and evidence in view.

## Editorial references

This page is governed by the Phase 0 product-truth ledger and evidence policy, the Phase 1 pricing brief and SEO matrix, the Phase 2 messaging and conversion contracts, the Phase 3 visual-production contract, and the prior Home, Features, Why QUE, and Solutions content contracts. Any future price, plan, discount, refund term, support promise, provider cost, customer result, certification, or outcome claim requires an approved evidence record before publication.

## The approval record behind a public price

A publishable price needs more than a number. It needs an owner, a version, an effective date, a scope definition, a currency rule, a billing rule, a provider boundary, a tax treatment, a support description, and a policy route. It should identify whether the amount applies to a location, tenant, deployment, usage band, or negotiated package. It should say what happens when the scope changes and who can approve an exception.

The record should be tested against the page before release. A reviewer should compare every visible card, table row, FAQ answer, form message, structured-data field, and metadata description with the source. A stale footer can create the same confusion as a stale price card. If the source is withdrawn, the page should fall back to contact-for-terms rather than leave a number that appears current.

This approval process also protects the sales team. A buyer should not hear one number from a landing page, another from an email, and a third from a proposal because the content system had no version boundary. The page, proposal, and contract should use the same vocabulary for included scope, optional work, external fees, support, renewal, and exit. When there is an exception, it should be written as an exception rather than quietly changing the definition of a plan.

The result is a pricing surface that can become more specific without becoming less trustworthy. When Product and Legal approve the source, the page can add numbers. Until then, it gives the buyer a usable route to a real answer and gives the organization a checklist for making that answer safe to publish.
