# platform-integrations.md
>
> **Skeleton:** nav → hero → feature-bento → zigzag-deep-dive → comparison-table → faq-final-cta
>
# QUE Platform: Integrations — Full Content System

> **SEO meta**
> - **Title tag:** `Integrations That Stay Quiet — Calendar, SMS, Stripe and Voice | QUE` (61 chars)
> - **Meta description:** `QUE integrations: two-way calendar sync with Google and Outlook, SMS gateways and WhatsApp bridges, per-tenant Stripe, and a forward-compatible voice slot for phone-first industries. Every integration is a typed, versioned contract.`
> - **Primary keywords:** booking software integrations, calendar sync software, SMS reminder integration, Stripe booking integration
> - **Secondary keywords:** WhatsApp booking integration, voice appointment reminders, business software API integration

**Design intent.** This page is for two readers: the operator asking "does it connect to what I already use?", and the engineer asking "how badly will this leak?". The strategy is the title's promise — *quiet* integrations: connections that do their job without ceremonies, dashboards or failure theatrics. The second act is the honest architecture story: typed contracts, versioned adapters, forward-compatible voice slot. That combination (operator reassurance + engineer confidence) is what separates integration pages that convert from ones that stall.

---

## Hero section

**Eyebrow:** `PLATFORM · INTEGRATIONS`

**H1:** `Integrations that stay quiet.`

**Lede:** The best integration is the one you stop noticing. It syncs your calendar without asking permission every morning. It sends reminders through the gateway you chose, at the rate your sender reputation needs. It pays into the Stripe account that was always yours. And when a new channel matters — the voice call for the patient who never reads texts — the slot for it already exists. QUE's integration layer was built on typed, versioned contracts so every connection behaves: it fails visibly, degrades honestly, and never silently corrupts the one record everything else derives from.

**Dual CTA:** `See the connection map` · `Read the adapter contracts`

**Hero visual:** architecture diagram — QUE core at center, six integration spokes, each with a status pulse (live aqua) and a version tag in mono.

---

## Section 2 — The philosophy, stated plainly

**H2:** `An integration is a contract, not a feature.`

**Body:** Most platforms treat integrations as a checklist: logos on a page, "works with" badges, a settings modal. When an integration fails, the failure mode is the part nobody priced — the reminder that silently never sent, the calendar double-write, the payment that arrived in nobody's ledger. These failures are not bad luck. They are what happens when an integration is a feature instead of a contract: no version, no typed boundary, no auditable behaviour, no degradation path.

QUE models every integration as a versioned adapter contract. The adapter declares what it provides, what it can fail at, how it retries, and how it degrades when the outside world misbehaves. A failure becomes a visible object — a record with a reason — and a missing capability becomes an honest gap, not a silent lie. Your operations run on the contract, and the contract is testable, which is why the platform ships with integration tests in the suite rather than "it works on our machine" confidence.

---

## Section 3 — The six integration domains (bento grid)

**Tile 1 (2×2):** **Calendar sync, honestly scoped.** Two-way sync with Google Calendar and Outlook, projected to what QUE owns: your appointments and the blocks your availability needs to respect. Shared team calendars are read as constraints by default. Every sync event is an auditable object; nothing silently overwrites anything. `Motion: sync diagram with draw-in strokes.`
**Tile 2:** **SMS gateways.** Twilio-class and UltraMsg-class adapters behind one selection contract. Rate-limited (a twenty-per-minute burst cap), retried (three attempts with backoff), and honest — when a send fails or is suppressed, the record says why. Your traffic never looks like a spam run, which is what keeps your numbers deliverable.
**Tile 3:** **WhatsApp bridges.** A bridged adapter for the industries where WhatsApp is the channel: same consent rules, same wave planning, same suppression honesty.
**Tile 4:** **Stripe, per tenant.** The structural integration: payouts route to your own Stripe account; QUE records and reconciles. Adapter boundary means alternative processors arrive without re-platforming.
**Tile 5:** **The voice slot.** Forward-compatible telephony: phone numbers, consent records and scheduled call plans are first-class objects today. When a voice provider connects — the phone-first industries get their calls — reminder waves gain a sixth channel. No re-platforming, no ceremony.
**Tile 6 (2×1):** **Email as the universal fallback.** Every wave degrades gracefully: when a targeted channel fails or is unavailable, email and in-app delivery carry the message so the customer's appointment is never stranded on a broken channel.

---

## Section 4 — The mechanics series (Z-layout flips)

**Flip 1 — Selection, not configuration theatre.** Needing an SMS gateway does not mean wiring credentials into a modal and hoping. `selectSmsAdapter` resolves your configured provider to the right adapter at dispatch time, with graceful degradation to email when nothing is configured — the platform ships working, not half-wired.

**Flip 2 — Consent is a first-class object.** A2P rules are real law with real penalties, so consent lives in the phone registry: per owner, per channel, per purpose, with an explicit set action. No wave sends without a consent check; suppressed waves log the reason. This is the part of the product that protects you when regulators come asking.

**Flip 3 — Idempotency is the quiet hero.** Running the reminder planner twice produces one plan. Dispatching the same due wave twice sends one message. The `idempotency_key` on every reminder object means retries, cron overlaps and operator re-runs can never double-send, double-book or double-charge. You do not think about this property. That is the point.

**Flip 4 — Failure is an object, not a mood.** Every failed dispatch carries an attempt counter, a backoff schedule and a reason. Broadcast fallback reaches everyone a wave was meant for when targeted sending collapses. The console shows you the honest state — sent, failed, suppressed, rate-limited — because an operations team can only manage what it can see.

**Flip 5 — Rate limits protect your reputation at scale.** The SMS burst cap is not a rationing trick; it is sender-reputation engineering. Traffic that looks like a burst gets filtered at the carrier; traffic that looks like a business gets delivered. The limit shapes your sends to look like a business.

**Flip 6 — The API is typed, and the type is the contract.** Server functions and REST routes are generated from the platform's typed layer; the booking engine, the waves and the analytics all speak the same types your integration calls. An integration built on the typed contract cannot drift out of agreement with the platform — the drift that breaks most booking-tool integrations is structurally impossible here.

---

## Section 4b — What integration failures actually cost

**H2:** `The four silent failures that quietly run service businesses`

**Body:** Integration failures rarely announce themselves; they announce their *consequences*, weeks later, at the front desk. The reminder that silently never sent costs a no-show that the customer never saw coming — and a review written from the other side of it. The calendar double-write costs the awkward phone call to reschedule the second appointment that does not exist. The payment that arrived in nobody's ledger costs the month-end argument and the lost receipt that never becomes a tax record. The sync that silently stopped costs every appointment you stopped seeing from your Google Calendar — invisible until the week it costs you one. Each failure is individually survivable, which is exactly why nobody ever adds them up. Added up, they are a standing tax: most platforms quietly absorb this tax as "the cost of using software," and the platforms with the thickest integration checklists usually levy it the highest, because each logo is a new contract that was never actually written.

**H2:** `The recovery math that justifies the architecture`

**Body:** The adapter contract's real payoff shows up in recovery time, and recovery time is what the spreadsheet never measures. A silent failure recovers when a human eventually notices — median recovery measured in weeks, and the damage done is the damage of the entire silent period. A visible failure recovers when an operator responds — median recovery measured in hours, because the record with its reason tells the operator exactly what failed and what to do. The difference between *a message that was never sent* and *a message that is recorded as failed with reason* is not a UI detail; it is the difference between a failure that owns your month and a failure your team owns in the same morning. The architecture's honest-failure discipline — visible records, retry budgets, broadcast fallback — is the platform's insurance policy, and unlike most insurance, it costs nothing per message and pays on every claim.

---

## Section 5 — The voice story, honestly scoped

**H2:** `The voice slot: ready before you need it`

**Body:** Some industries are phone-first: the patient who never reads texts, the elderly client, the appointment that changes a life and deserves a human voice. Building voice infrastructure into every booking platform up front is expensive theatre; never having a path to it is a real strategic cost.

QUE chose the third option: the slot. Phone numbers, consent and scheduled call plans exist as first-class objects today — a telephony provider contract with a deliberately unclaimed implementation slot. When your industry's voice provider arrives, integration is a configuration, not a project: the reminder waves gain a call channel, the consent registry already has the flags, the wave planner already schedules the touch. This is what forward compatibility looks like when it is honest — prepared infrastructure, zero promised features, no roadmap hostage.

---

## Section 5b — The messaging supply chain you should be able to name

**H2:** `The supply chain your reminders run on, and who owns each link`

**Body:** Most businesses do not know their reminder supply chain — the message leaves the booking tool and arrives somewhere, and the links in between are a vendor's interior. Price each link and the map becomes legible: the gateway you choose (your account, your sender identity, carrier costs you pay directly), the carrier class each gateway serves (domestic A2P on the Twilio class, bridged delivery on the UltraMsg class), the consent registry that sits upstream of every send (your records, auditable per purpose), and the rate shaper upstream of the gateway (the twenty-per-minute burst cap that keeps your traffic looking like a business rather than a campaign). The structural property that matters is that no link is proprietary to the platform: swap gateways and your consent records, sending history and wave plans all survive, because the adapter boundary never held your data hostage. This is the supply-chain argument most booking platforms cannot make — on a hosted tool, the reminders run on *their* messaging account, their sender identity, their carrier relationships, and switching tools means re-building the entire sending reputation you accumulated over months. Deliverability reputation is an asset: numbers that look like businesses get delivered, and reputation is built slowly and burned fast. QUE's architecture lets you accumulate that asset under your own name and carry it wherever you go, which converts the messaging supply chain from a vendor dependency into a piece of infrastructure you actually own.

**H2:** `The calendar relationship you never wanted to re-negotiate`

**Body:** Calendar sync is the integration service businesses lean on most and trust least, because every sync outage is an outage you discover by accident — the double-booked Friday, the client's Google Calendar appointment with nobody on the other side. The sync layer's design answers the trust gap at the architecture rather than at the apology: QUE's calendar is the source of truth for bookings, and the sync exists to keep external calendars honest against it, not to mediate them. Shared team calendars are read as constraints by default — your availability respects what is already on the calendar without needing permission negotiated every morning — and every sync event is an auditable object with a reason, so when Google or Microsoft hiccups, the failure is a visible record the operator can read rather than a mystery the front desk inherits. The boundary that keeps the relationship honest is the direction of authority: QUE writes its appointments to your Google and Outlook calendars under your credentials, which means the relationship between you and the calendar vendors is direct — QUE is the translator in a conversation that belongs to you, and the translator is replaceable without the conversation being. Any sync vendor whose outages force you to re-negotiate the underlying calendar relationships has quietly made your Google and Outlook accounts their moat; that is the failure this page was built against.

---

## Section 6 — Comparison

**H2:** `How the integration layer answers the failure questions`

| Failure scenario | Typical integration | QUE adapter contract |
|---|---|---|
| SMS gateway times out | Message silently lost | 3 attempts, backoff, then honest failure record |
| Consent withdrawn mid-campaign | Message sent anyway | Consent check at every dispatch; suppression with reason |
| Cron runs twice | Duplicate sends | Idempotency key; one plan, one message |
| No provider configured | Booking works, nobody reminded | Graceful degradation to email/in-app |
| Carrier rate-limits you | Traffic filtered | Burst cap shapes sends to business-shaped traffic |
| Voice channel needed later | Re-platform | Voice slot: configuration, not project |

---

## Section 5a — The webhook spine, before the webhook is requested

**H2:** `The events your automations will eventually ask for`

**Body:** Every business reaches the same moment: the operator wants the booking data *out* — into their spreadsheet, their Slack, their custom dashboard — and discovers that their booking tool's export button was never designed for events, only for snapshots. QUE's webhook spine carries the events as typed objects from the first day: bookings created, statuses changed, payments settled, waves dispatched — each event a structured payload against the platform's type layer, delivered to your endpoints with retry discipline and a replayable history so that a downed receiver loses nothing. The second-order prize is what the spine makes possible later: the automations that do not yet exist, the internal tool that does not yet have a name, the integration with the system you will adopt in two years. A platform whose events are typed contracts and whose webhook history is replayable makes your future automations a configuration problem; a platform whose data is a CSV export makes your future automations a data-engineering project. The spine is invisible today. It is the most important integration on the page, because it is the integration that carries every integration you will build next.

---

## Section 5b — The migration that integrations usually make impossible

**H2:** `Why your integrations do not own your data`

**Body:** The deepest cost of most platform integrations is not monthly — it is exit. The business that builds on a booking tool whose reminders ride on the tool's own messaging account, whose payments live in the tool's aggregated payouts, and whose calendar sync hides inside the tool's vendor keys discovers on exit day that the integrations were never theirs: switching means re-wiring every channel, re-collecting every consent record, and rebuilding every automation — a project measured in months, priced in churned customers. That architecture makes the integrations the moat, and the customer the water.

QUE inverts the ownership on every adapter. The SMS gateway is yours — you configure your own provider, your own account, your own sender identity — so the consent registry and the sending history travel with the deployment. The Stripe account is yours by construction; the ledger records what the adapter observed, and the adapter contract means a future processor change is configuration work against an existing boundary. The calendar sync reads and writes under your credentials, so your Google and Outlook relationships are between you and Google and Microsoft — QUE is only the translator. On exit day, every integration either stays yours or leaves nothing behind that you needed. The moat, in other words, is pointed the other way: at the alternatives.

**H2:** `The self-hosted integrations footnote that matters`

**Body:** On the self-hosted platform, the integrations inherit the same perimeter property as everything else: your cron scheduler, your webhook endpoints and your gateway configurations run inside your deployment, with your keys, on your infrastructure. A compliance team will eventually ask who can see your reminder traffic and where the webhook payloads land; the self-hosted answer is *nobody outside the perimeter*, which is an answer hosted SaaS cannot structurally give. For regulated clinics, for privacy-conscious studios and for any business whose vendor list is itself a risk inventory, the integrations page is where the architecture stops being a feature list and starts being the procurement argument — because the connections your operations depend on are also the connections that touch your data most often, and they should live exactly where the data does.

---

## Section 7 — FAQ (seed)

1. **Which SMS gateways are supported?** Twilio-class and UltraMsg-class adapters ship today; the selection contract makes additional gateways an adapter, not a rewrite.
2. **Do I need to configure consent for each customer?** The registry tracks consent per owner and per channel; customers set it explicitly, and you can set it on their behalf through documented, auditable actions.
3. **What happens if my calendar sync breaks?** Sync failures surface as visible records; QUE keeps operating on its own calendar while the sync recovers, so a Google outage never freezes your booking engine.
4. **Is there a REST API?** Yes — typed server functions and REST routes behind member authentication, generated from the platform's type layer.
5. **Can I self-host the integrations too?** Yes — gateways, webhooks and cron all run inside your deployment on the self-hosted platform.
6. **How does the voice slot become real?** A telephony provider implements the provider contract; your numbers, consent and wave plans are already in place. Integration is configuration.
7. **Do integrations add cost?** Carrier costs (SMS, WhatsApp, voice) are paid to your chosen gateway; QUE charges nothing per integration, per message or per webhook on any tier.

---

## Section 8 — Final CTA

**H2:** `Connect what you have. Keep what you trust. Prepare for what's next.`

**Body:** Map your current stack against the six domains, or read the adapter contracts if you are the engineer in the room.

**CTA:** `Start free` · Secondary: `Read the adapter contracts`

---

## Motion cues

Hero: architecture diagram draws in — spokes stroke 600ms, status pulses live aqua, version tags mono. Bento tiles stagger once. Mechanics flips alternate direction. Comparison table: row hover. Voice slot tile carries a subtle energy-violet glow as the forward-compat promise. Final CTA: aurora wash.
