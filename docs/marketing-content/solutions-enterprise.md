# solutions-enterprise.md
>
> **Skeleton:** nav → hero → zigzag-deep-dive → comparison-table → faq-final-cta
>
# QUE Solutions: Enterprise & Multi-Location — Full Content System

> **SEO meta**
> - **Title tag:** `Enterprise Booking Platform — Multi-Location, SSO and Your Infrastructure | QUE` (74 chars → `Enterprise Booking Platform | QUE`)
> - **Meta description:** `QUE for enterprise and multi-location teams: multi-tenant content, round-robin allocation across sites, SSO and RBAC contracts, deployment inside your VPC, SLAs in plain language, and a documented exit — because your data was never ours.`
> - **Primary keywords:** enterprise booking platform, multi-location scheduling software, multi-tenant booking system
> - **Secondary keywords:** enterprise appointment software, SSO booking platform, deployment VPC booking, vendor exit strategy software

**Design intent.** The enterprise reader is the most sceptical person on the site: a procurement-influenced operator who has watched a promising tool become a hostage situation. Strategy: total honesty as the differentiator — the page opens by naming the four failures of enterprise software procurement (data hostage, integration theatre, roadmap hostage, exit cost) and closes each one with an architectural answer. The tone is drier and more senior than the consumer pages; the trust mechanism is verifiable structure, not aspiration. No fake enterprise logos — the page explicitly refuses the social-proof convention that enterprise buyers have learned to discount.

---

## Hero section

**Eyebrow:** `SOLUTIONS · ENTERPRISE & MULTI-LOCATION`

**H1:** `Enterprise software that never holds your data hostage.`

**Lede:** You know how this story ends. The tool you adopted at one location grows into the operations of twelve. The price rises. The feature you need moves behind a higher tier. The support degrades. And the thing you cannot leave — your booking history, your customer records, your revenue data — becomes the reason you stay. QUE is built as the inversion of that story: multi-location operations on one console, deployment inside *your* perimeter, contracts in plain language, and an exit procedure that is a paragraph instead of a negotiation.

**Dual CTA:** `Read the architecture` · `Start an enterprise conversation`

**Hero visual:** architecture diagram — QUE core, tenant-isolated location clusters, your VPC boundary drawn as the outermost element, audit spine in mono.

---

## Section 2 — The four failures, named and closed

**H2:** `Why enterprise software disappoints (and the four ways QUE is different)`

**Failure 1 — The data hostage.** *The problem:* your operational history accumulates inside the vendor's vault, and its value — to you — is what keeps you paying. *The closure:* QUE deploys to infrastructure you control. On the self-hosted platform, your database is in your perimeter from day one; on managed enterprise, deployment inside your VPC is a configuration, not a custom project. There is no export fee because there is no export step.

**Failure 2 — Integration theatre.** *The problem:* "enterprise-ready" means an SSO checkbox and a promised API that ships in quarters. *The closure:* SSO and role-based access are typed contracts with test suites, not roadmap items. The integration layer — calendar, messaging, payments, the voice slot — is adapter-contracted and versioned, so each connection behaves: fails visibly, degrades honestly, never silently corrupts the record everything derives from.

**Failure 3 — The roadmap hostage.** *The problem:* the features your industry needs arrive when the vendor's margin model wants them to, and the ones it never will are quietly never coming. *The closure:* the platform's contracts are open to inspection — you can read what the reminder waves actually do, what the risk score's weights are, what "idempotent" means in this codebase. A platform that publishes its mechanics cannot sell you mystery.

**Failure 4 — The exit negotiation.** *The problem:* leaving costs more than staying, so "staying" is not a decision. *The closure:* the enterprise contract includes the exit procedure, in writing, before signature. Your data's residency means the procedure is mostly a formality — which is exactly the property a healthy vendor relationship should have.

---

## Section 3 — The multi-location model (mechanics series, Z-layout)

**Flip 1 — Locations are complete business units.** A location in QUE carries its own services, staff, rooms, working windows, reminders and analytics — a full operation under a shared console. Cross-location reporting aggregates without flattening: you can see the system *and* the individual unit it is made of. This is the difference between a multi-location tool and a single-location tool wearing a org-chart costume.

**Flip 2 — Round-robin across sites.** Events and demand that span locations allocate staff by eligibility, preference and fairness — computed, audited and rebalanced. A travelling consultant, a floating specialist, a shared equipment fleet: the allocation is a rule visible to every site, which is what ends the "headquarters always gets the good slots" politics.

**Flip 3 — Multi-tenant content, strict walls.** Marketing and internal content per location, per brand, per client — with publishing histories and domains isolated tenant-to-tenant. An agency or parent company runs one console across many walls, and the walls are the product, not the documentation.

**Flip 4 — The audit spine.** Every meaningful action — booking rule changes, consent modifications, refund adjustments, access grants — lands on a versioned, queryable audit record. Not "logs you can request." Records you can query. For regulated industries and for internal governance alike, the audit spine is the property that turns "trust the vendor" into "verify the vendor."

**Flip 5 — SSO and RBAC as contracts.** Roles, permissions and identity federation are typed and tested, the same way the booking engine is. What a role can see and change is a declared property of the system, not an emergent behaviour of a settings panel — which is what makes access reviews survivable.

**Flip 6 — SLAs you can actually read.** Plain-language SLA terms: uptime commitments, support response windows, and — deliberately — the termination and data-return terms. An SLA whose exit clause is the clearest paragraph is an SLA written by a company that does not need the exit clause to be vague.

---

## Section 3b — The migration nobody sees coming

**H2:** `Twelve locations, one cutover weekend`

**Body:** Enterprise migrations fail in the same place regardless of vendor: the cutover weekend. The pilot location goes smoothly — it always does — and then the rollout reaches the sites that were skeptical, whose data is messiest, and whose staff have been running the old tool for years with workarounds the old tool never knew about. The failure modes are known and boring: a mapping error that silently drops historical bookings, a staff-training gap discovered on the first live Monday, a location whose local calendar conventions the central team never asked about. QUE's architecture shrinks each mode rather than soothing it. The platform's typed booking objects mean migration is a mapping exercise with a validation suite — every migrated booking round-trips through the type layer, and records that fail validation fail visibly before cutover rather than corrupting a live site after it. The per-location deployment model means the rollout is inherently phased: each location is a complete business unit that goes live independently, so a problem at location seven does not touch locations one through six, and the pilot's lessons carry forward as a playbook instead of as recovered confidence. And because the platform's mechanics are inspectable, the skeptical site can read what the new system does with their data before trusting it — verification before signature, which is the only training that works on experienced staff.

**H2:** `The first ninety days, as a contract`

**Body:** Enterprise buyers have been burned less by bad software than by unowned rollouts — vendors who deliver the tool and leave the adoption to chance. QUE's enterprise onboarding is written as the thing it is: a scoped, sequenced contract. The pilot location runs first, deliberately small, with the validation suite proving the mapping before the schedule depends on it. The second wave takes the two sites whose data the pilot proved the model handles; the third wave takes the difficult sites with the lessons encoded. Between waves, the Morning Board becomes the adoption instrument — each location's booked-versus-collected, utilisation and no-show numbers are visible to both the local manager and the central team, so adoption stops being a training question and becomes a visibility question: managers who can see their own numbers defending the schedule defend the new system, because it is now *their* evidence rather than headquarters' mandate. The ninety-day contract ends with the audit spine carrying the first quarter of governance records — rule changes, consent modifications, access grants — which is the artifact procurement will ask for at the year-end review, produced as a byproduct of operating rather than assembled under deadline.

---

## Section 4 — The procurement conversation, pre-empted

**H2:** `The questions your procurement team will ask (asked early, answered structurally)`

**Where does the data live?** On your infrastructure — self-hosted in your perimeter, or managed deployment inside your VPC. Data residency is a deployment decision, not a policy promise.

**How is access controlled?** SSO federation plus role-based contracts; every grant and change is on the audit spine.

**How do integrations behave when they fail?** Adapter contracts: visible failure records, honest degradation, retry and backoff policies declared in the contract, not discovered in production.

**What happens at exit?** The procedure is in the contract, before signature, and your data's residency means it is mostly a formality.

**What is the vendor's growth model?** Platform pricing per location — not per seat, not per message, not per integration. The model that would otherwise punish your growth is structurally absent.

**Can you be audited?** The mechanics are inspectable — deterministic weights, typed contracts, test suites. You are not asked to trust a black box; you are invited to read it.

---

## Section 4b — Governance across the fleet

**H2:** `Central standards, local autonomy, visible everywhere`

**Body:** Multi-location operations die in one of two ways: centralization that crushes the locations' local knowledge, or autonomy that dissolves into twelve businesses that share a logo. The governance model that survives both is the one QUE's architecture forces into existence — standards enforced where they must be uniform, autonomy preserved where local knowledge decides, and both visible from the same console. Deposit policies, cancellation windows, reminder wave plans and consent rules are configurable at three levels — system-wide default, location override, service-level exception — and every override is an auditable object on the spine. The central team knows which locations deviate from the standard and why, because deviation carries a recorded reason; the local manager keeps the autonomy to tune pricing and scheduling to their market, because the override layer was designed for it rather than bolted on. The Morning Board is where the model proves itself: a regional director reads twelve locations' five numbers on one screen and sees both the fleet and the exceptions — the Austin location whose no-show rate is diverging, the Denver location whose utilisation quietly topped ninety percent. Governance, in other words, is not a quarterly audit exercise; it is the daily reading habit, which is the only kind of governance that compounds instead of decaying.

**H2:** `The role hierarchy your access review will thank`

**Body:** In growing multi-location organizations, access drift is the silent governance killer: the regional manager promoted without role review, the ex-employee whose account survived the offboarding list, the contractor whose temporary grant became permanent. QUE's RBAC contracts make the drift visible at formation rather than at discovery: every role's permissions are a declared, tested property of the system, every grant and change lands on the audit spine, and access reviews become a query against records instead of a reconstruction from tickets. The hierarchy the enterprise buyer needs — system administrators, regional roles with scoped location access, location managers with unit-level authority, front-desk roles with booking-scope limits — maps onto typed roles rather than emergent settings-panel behaviour, which is what makes the year-end access review survivable in a week instead of a month. For regulated enterprises the same spine answers the second-order question: not just *who had access*, but *what a role could have done* — because declared permissions make the capability question answerable, and capability, not activity, is what the auditor eventually asks about.

---

## Section 4c — The perimeter argument, in the language your security review will use

**H2:** `The questions your security team will ask, answered at the architecture`

**Body:** Enterprise procurement of a booking platform is ultimately a security procurement wearing an operations costume: the security review writes most of the RFP, and the answers determine whether the conversation survives past the first audit questionnaire. The perimeter argument answers the questions in the language they deserve. *Where does our customer data live?* On infrastructure you control — the self-hosted deployment places the database, the reminders traffic and the webhook endpoints inside your network boundary, with row-level security isolating every tenant at the row level rather than at the application layer where policies leak. *Who can see our messaging traffic?* Nobody outside the perimeter; the SMS gateways, consent registry and broadcast records run in your deployment, which is an answer no hosted booking SaaS can structurally make, because their traffic lives in their perimeter by definition. *What happens on incident?* The audit spine makes reconstruction mechanical — every booking event, every role change, every dispatch attempt carries an identity, a timestamp and a reason — so the forensic question shifts from *did we record it?* to *who was assigned the record?*, which is a staffing question rather than a capability question. *What is the exit posture?* All of it is portable, because nothing in the architecture depends on the vendor's infrastructure: the schema, the API contracts and the consent records survive deployment moves intact. The architecture's honest property here is that these are not marketing claims attached to a product; they are consequences of the deployment model, which is what makes them survivable under a hostile auditor. When your security review reads "row-level security, self-hosted, auditable consent registry" and finds the evidence in the architecture rather than in the sales brochure, the procurement conversation stops being a risk negotiation and becomes a deployment discussion — which is precisely where enterprises want it.

---

## Section 5 — Comparison

**H2:** `The enterprise vendor scorecard, honestly filled`

| Property | Typical enterprise SaaS | QUE Enterprise |
|---|---|---|
| Data residency | Their cloud, your promise | Your perimeter, your decision |
| Per-seat pricing | Grows with your headcount | Absent — priced per location |
| SSO | Checkbox, timeline TBD | Typed contract, tested |
| Audit records | "Logs available on request" | Queryable, versioned spine |
| Exit procedure | Negotiated, late | In contract, before signature |
| Mechanics transparency | Roadmap theatre | Inspectable contracts and weights |

---

## Section 5c — The procurement timeline, honestly sequenced

**H2:** `What the next ninety days actually look like`

**Body:** Enterprise adoption decisions die in the gap between the pilot's promise and the rollout's paperwork, so the honest picture of the ninety days is worth more than the feature list. **Days one through thirty**, the pilot: one location, real volume, the Morning Board running against your actual operations — and the pilot's evaluation criterion stated up front, because a pilot with no pre-agreed criterion becomes an open-ended proof session that never concludes. **Days thirty through sixty**, the security review: the perimeter documentation, the row-level isolation evidence and the audit-spine sample answers land during the pilot rather than after it, which compresses the review into a verification exercise instead of a discovery one. **Days sixty through ninety**, the rollout sequence: location two and three follow the pilot's template — schema, roles, consent rules, wave plans copied as configuration rather than re-decided per site — and the fleet's first Morning Board across locations exists by day ninety. The architectural property that makes the sequence mechanical is the same one that makes everything on this page mechanical: the standards live as configuration, not as software; the locations are tenants, not projects; and the rollout's work is mostly decisions you would have made anyway, captured once and applied everywhere. Most booking-platform enterprise deals fail at day ninety not because the product disappointed but because the rollout became twelve parallel implementations. Tenants, typed roles and one configuration spine keep the enterprise rollout at one implementation, twelve applications — which is the difference between an onboarding and an expedition.

---

## Section 6 — The honesty block (why no logo wall)

**H2:** `You will not find a logo wall on this page.`

**Body:** Enterprise marketing usually compensates for uncertainty with logos — and buyers have learned to discount them, because logo walls are purchased, not earned. QUE's evidence is different in kind: six seeded reference businesses shipped as live, versioned demos whose data captures are audit-referenced; a platform whose mechanics you can read; and a contract whose exit clause is its clearest paragraph. If you would like to see the platform run against your own workload, the enterprise conversation starts with a scoped trial inside your perimeter — the only demo format that proves what the architecture promises.

---

## Section 7 — FAQ (seed)

1. **What does deployment inside our VPC involve?** Our engineers deploy the platform to your infrastructure under a scoped onboarding plan; ongoing operations stay with our team under the SLA terms.
2. **Is the self-hosted platform suitable for enterprise?** Yes — the feature set is identical; the difference is who operates the infrastructure. Many enterprises self-host precisely to control the perimeter.
3. **How does multi-tenant content isolation work?** Per-tenant content, forms, domains and publishing history are walled at the data layer, not at the UI layer — the walls are structural.
4. **Can we run our own messaging gateways?** Yes — adapter selection is yours; carrier costs route to your accounts, keeping the messaging supply chain in your perimeter too.
5. **What support response times are contracted?** Response windows are stated per severity in the SLA; the terms are the same plain-language document that carries the exit procedure.
6. **Do you support data retention policies?** Retention operates on your infrastructure under your policies; the platform's objects (bookings, consent, audit records) all carry lifecycle attributes you control.
7. **Can the voice slot be included in the enterprise scope?** Yes — telephony provider integration is a configuration against the existing contract, with consent registry and wave planning already in place.

---

## Section 8 — Final CTA

**H2:** `The contract where the exit clause is the clearest paragraph.`

**Body:** Start an enterprise conversation with your architecture requirements — or read the adapter contracts and the audit spine documentation first, the way your team would want to.

**CTA:** `Start an enterprise conversation` · Secondary: `Read the architecture docs`

---

## Motion cues

Hero: architecture diagram draws in — VPC boundary strokes last (600ms), audit spine pulses slowly in mono aqua. Mechanics flips alternate direction. Procurement section: the six Q&As use an accordion with 180ms motion; this is the only accordion on the page. Comparison table: row hover. Final CTA: restrained aurora wash — this page keeps the motion budget lowest of the funnel, matching its register.
