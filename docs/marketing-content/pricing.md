# pricing.md
>
> **Skeleton:** nav → hero → zigzag-deep-dive → comparison-table → pricing → faq-final-cta
>
# QUE Pricing Page — Full Content System

> **SEO meta**
> - **Title tag:** `QUE Pricing — Self-hosted booking platform, no per-seat tolls` (57 chars)
> - **Meta description:** `Transparent QUE pricing: a free self-hosted platform, a managed team tier, and an enterprise tier with your own infrastructure. No per-seat charges. No exit fees. See every tier side by side.`
> - **Primary keywords:** booking software pricing, self-hosted SaaS pricing, appointment software cost, que pricing
> - **Secondary keywords:** enterprise booking platform, multi-location booking pricing, payments platform pricing

**Design intent.** Pricing pages are where trust is proven or broken. The cognitive job here is *certainty*: the reader must leave knowing exactly what they pay, what they get, and — most importantly — what happens if they leave. QUE's answer to "what if we leave?" is the single strongest pricing asset any SaaS can offer: nothing, because the data was never ours. JetBrains Mono prices everywhere; the featured tier carries a glow border, not a badge that screams.

---

## Hero section

**Eyebrow:** `PRICING`

**H1:** `Pay for what the platform does. Never for how many people sit at it.`

**Lede:** Most booking software charges per seat, which punishes you for hiring. QUE charges for the platform, not the headcount. Your receptionist, your new hire, your part-time staff — all of them see the same console at no extra cost. Pick the deployment that fits your operation; change it later without re-entering a single booking.

**Dual CTA:** `Start free` · `Talk to us about enterprise`

---

## Section 1b — The question behind the question

**H2:** `What a pricing page is really asking you to trust`

**Body:** Reading a pricing table is never really about the numbers on it. Every buyer silently runs the same four tests, and every vendor knows the answers they would rather not write down. *Will this price surprise me in year two?* — most SaaS pricing does, through feature gates and per-unit creep that the table never models. *Will adding people surprise me?* — per-seat models make every hire an invoice line. *Will leaving surprise me?* — the tools that own your customer records price the exit implicitly, because pain is a retention feature. *Will scope creep surprise me?* — the capabilities you discover you need after month six become line items on a renewal you did not plan for.

QUE's table passes each test structurally rather than rhetorically. The feature set is the same across tiers, so a feature gate cannot migrate revenue between columns. Seats are free because the architecture makes them free, not because a retention team decided to subsidize them this quarter. Exports are native on infrastructure you hold, so the exit was priced at zero before you arrived. And scope creep has no mechanism: when you need a capability the platform already has, it is already on the table — the table simply cannot acquire new rows.

**H2:** `The honest trade: what you give up for each tier`

**Body:** A trustworthy pricing page also tells you what each tier does not do. The free Platform tier is complete in features and incomplete in operation: you gain control and accept responsibility — updates, backups and infrastructure are your department, exactly as they would be for software you bought and installed. The Managed tier trades that responsibility for a settings panel: no servers, no migrations, no 3am queue failures to debug — and the trade is honest, because "we operate the platform" is a service with a price, not a feature with a mystery. The Enterprise tier trades flexibility for perimeter: dedicated deployment, SSO contracts, SLAs in writing, and onboarding that loads your operation rather than asking you to load it. No tier hides its trade. The table's quiet virtue is that it is readable by someone who has been burned before — because the fine print answers the question the headline avoided.

---

## Section 2 — The framing table (toggle: Monthly / Annual / Self-hosted)

Three cards, mono prices, featured middle card 4% taller:

**Tier 1 — Platform (Free / self-hosted)**
`$0 — forever`
The full platform compiled for your own infrastructure. Booking engine, reminder waves, deposits, content pipeline, the five-number analytics, every employee seat.
- Every booking and scheduling feature
- All five reminder waves per booking
- Deposits, packs and memberships
- The Morning Board and follow-up tasks
- Your data on your own Supabase instance
**Fine print:** You operate the deployment. Documentation and the six reference-business seeds are included.

**Tier 2 — Managed (Team)**
`from $49 / month per location`
We run the infrastructure so your team never touches a server. Same feature set, managed Supabase, managed queue workers, managed cron for reminder waves.
- Everything in Platform
- Managed hosting and backups
- Calendar sync support included
- Email support, business-hours response
- White-label domain on your subdomain
**Fine print:** Price scales by location count, not staff count. Annual billing saves two months.

**Tier 3 — Enterprise**
`Let's talk`
Your infrastructure, your compliance perimeter, our engineers. Dedicated deployment, SSO, audit-locked SLAs, voice-channel integration support.
- Everything in Managed
- Deployment inside your VPC
- SSO and role-based access contracts
- SLA with uptime and support response terms
- Onboarding with your services and staff loaded
**Fine print:** Contracts are plain-language and include a documented exit procedure — because your data never needs to be "exported."

---

## Section 3 — The honesty block (loss-aversion inversion)

**H2:** `The real cost question is not what you pay. It is what leaving costs.`

**Body:** The booking tools most businesses run on have a business model you only discover in year three: your calendar history, your customer list and your revenue data become the thing you cannot afford to lose. Raise the price and you pay it. Reduce the support and you pay it. Lock a feature behind a higher tier and you pay that too.

QUE's model is different in a way you can verify from the architecture. The platform deploys to infrastructure you control; on the free tier it deploys to infrastructure you *already* control. There is no data hostage because there is no third vault. The exit procedure is a paragraph in the contract, not a negotiation.

**Three verification rows (mono):**
`Deployment target: your infrastructure → verifiable` · `Customer records: yours, always → verifiable` · `Contract exit clause: one paragraph → verifiable`

---

## Section 4 — Feature delta table

**H2:** `Every column. No asterisks.`

| Capability | Platform (self-hosted) | Managed | Enterprise |
|---|---|---|---|
| Booking engine + waves | Included | Included | Included |
| Deposits / packs / memberships | Included | Included | Included |
| Content pipeline + SEO | Included | Included | Included |
| Analytics (five numbers) | Included | Included | Included |
| Employee seats | Unlimited | Unlimited | Unlimited |
| Hosting & ops | You | Us | Us, in your perimeter |
| Calendar sync | Included | Included + support | Included + support |
| SSO | Via your stack | — | Included |
| Voice channel integration | Slot ready | Slot ready | Included, supported |
| SLA | Community | Business-hours email | Contracted |
| Onboarding | Reference seeds | Self-serve + docs | Guided, your data loaded |

---

## Section 5 — The "what a location actually is" section

**H2:** `One location, every role it needs`

**Body:** A location in QUE is a complete business unit: its own services, staff, rooms, working windows, reminders and analytics. A single-chair studio is one location. A clinic with three practitioners is one location. A cleaning company that serves three districts from one office is one location. You are billed for the unit of operation that matters, not for the humans who serve it. This is the difference between a tool that grows with you and a tool that taxes your growth.

---

## Section 6 — Annual vs monthly, honestly

**H2:** `Annual saves two months. That is the whole story.`

**Body:** Some companies bury annual pricing inside a maze of add-ons. There is no maze here: annual billing for Managed equals ten months paid for twelve, applied at checkout, cancelable at the end of the term. If your volume makes the self-hosted route obvious, the Platform tier is free and stays free — there is no "enterprise-only discount" theatre.

---

## Section 7 — Comparison vs the alternatives

**H2:** `Why the per-seat model exists (and why it is bad for you)`

**Body:** Per-seat pricing exists because it grows the vendor's revenue every time *you* succeed — every new hire becomes a line item. For a reception-heavy business that is the worst possible alignment: the tools you depend on most get charged hardest. QUE prices against the unit of value the platform creates — the location, the operation — so hiring your third receptionist changes nothing on your invoice.

| Vendor model | What happens when you hire | What happens when you leave |
|---|---|---|
| Per-seat booking tools | Invoice grows | Data export fee, calendar loss |
| Per-location tools | Invoice stable | Migration project |
| QUE Managed | Invoice stable | Cancel at term end |
| QUE Platform | No invoice | You keep running |

---

## Section 7b — Reading the table the way procurement should

**H2:** `The three questions your CFO will ask, answered before the meeting`

**Body:** Price pages are read twice — once by the operator who feels the pain, and once by the person who signs. The CFO's questions are never about features; they are about predictability, control and downside. **What is the five-year cost?** Model it yourself: Platform is zero license plus your infrastructure, which you already run; Managed is the per-location rate, seats excluded from the math by construction; Enterprise is scoped in writing before signature, with the scope clause in the proposal. No hidden column can appear in year three, because the feature set cannot change between tiers — that is a property of the product, not a promise from sales. **What happens if we underutilize?** The location rate prices the operational unit, which persists regardless of slow weeks; the mitigation is structural, not discounted — a quiet clinic pays for presence, the way rent works, and the analytics page tells you, every morning, whether the presence is earning. **What is the switching cost if this does not work?** Exports are native, the deployment is yours to hold, and the exit clause is a paragraph. The switching cost is the honest cost of moving any scheduling record — which is to say, low by design, because we would rather keep you by being worth it.

**H2:** `The anchor we refuse to use`

**Body:** Most pricing pages open with a discount, a strikethrough, a countdown or a "normally $X, today $Y" — anchoring theatre that tells the reader, more honestly than the vendor intends, that the real number is negotiable and the urgency is fake. This page has no anchor, because the table cannot be embarrassed into a lower number: features do not gate between columns, seats do not multiply, and the self-hosted tier is free in perpetuity, which means there is no premium to discount. The psychological property the page keeps instead is *floor security*: the reader can stop wondering whether the displayed price is the honest one. Wondering costs attention; confidence about the number itself is a conversion asset most pricing pages destroy for the sake of a short-term lift. We chose the reader's trust over the theatre, and the table is the receipt.

---

## Section 7c — The page's integrity rules, published

**H2:** `What this page promises not to do`

**Body:** Every pricing page performs a set of tricks the reader has learned to flinch at, and most vendors count on the flinch being worth more than the trust. This page publishes its refusals so the reader can hold it to them. **No anchor pricing:** no strikethrough, no "normally $X," no urgency countdown — the table is the price, and it cannot be embarrassed into moving. **No feature-gated tiers:** the capability set is identical across the three columns; tier differences are operational scope (who runs the infrastructure) and perimeter (where it runs), never feature subtraction — a property you can verify against the feature table above. **No per-seat charges, ever:** seats are free on every tier, and this refusal is architectural, so it cannot be quietly reintroduced on a renewal. **No exit friction monetization:** exports are native and the exit clause is a paragraph; the relationship continues because of service quality, not because leaving is expensive. **No carrier-dependence as lock-in:** messaging costs flow to gateways you choose, so the platform's reminder value does not depend on our vendor relationships. Each refusal corresponds to something the reader has been burned by before; publishing them converts flinches into verifications.

**H2:** `How to negotiate with this page (you cannot — and here is why)`

**Body:** Experienced buyers ask for the discount anyway, because discount culture is deep. The honest answer is structural, not rhetorical: there is nothing to discount. The Managed rate prices operational scope; discounting it means underpricing the infrastructure the deployment actually runs on, which either degrades the service or shifts the cost to other tenants — both outcomes a buyer should not want to trigger. The Enterprise scope is priced by proposal because scope genuinely varies, and the proposal is written before signature precisely so the price conversation happens once, honestly, with the scope visible on both sides. What buyers *can* negotiate is scope itself: which services run where, what onboarding includes, what the SLA covers. That conversation is real, it happens in every Enterprise deal, and it is the conversation that should be having, because negotiating scope improves the deployment while negotiating price only redistributes who pays for it.

---

## Section 8 — FAQ (seed)

1. **Can I start self-hosted and move to Managed later?** Yes, and the reverse also holds. Bookings, customers, services and content move with the deployment because they were always yours.
2. **What counts as a location?** The operational unit: its services, staff, rooms and calendar. Multi-practitioner single sites count as one.
3. **Is the free tier limited in features?** No. It is the full platform. The difference is who operates the infrastructure.
4. **Do you charge for reminder volume?** No. Waves are scheduled and rate-limited inside the platform; carrier costs (SMS/WhatsApp) are paid by you directly to your chosen gateway, which is also your protection against vendor lock-in on messaging.
5. **What does enterprise onboarding include?** Our engineers load your services, staff, rooms, prices and historical bookings into a deployment inside your perimeter.
6. **Can I use my own Stripe?** Always, on every tier. Per-tenant Stripe is a first-class feature.
7. **Is there a setup fee?** Managed: no. Enterprise: scoped in the proposal, stated in writing before signature.

---

## Section 9a — The economics of the model, from the vendor's side

**H2:** `Why we can price this way (the model explained honestly)`

**Body:** Every buyer eventually wonders the same thing: if the platform is this complete and the price is this low, where does the money come from? The honest answer is structural. Traditional per-seat vendors bill against your headcount because their marginal cost of serving you is nearly zero and their growth model is your growth — every new hire is revenue. The platform tier of QUE is different in kind: the self-hosted platform is the product's core, distributed as compiled software; the marginal cost of an additional employee seat is nothing, so charging for it would be monetizing a property the architecture already has.

The Managed tier is where operations revenue lives — infrastructure, queue workers, backup discipline and support, priced per location because the location is the unit of operational scope: its services, staff, rooms, calendar and reminder load. Enterprise revenue comes from guided onboarding and sustained managed deployment inside customer perimeters. None of these three streams requires your headcount to grow the invoice, which is the alignment the pricing table expresses and this section explains.

**H2:** `The total-cost lens most buyers skip`

**Body:** Pricing pages are read as price-per-month, and the reading is incomplete. The actual cost of a booking platform over three years has five components: the subscription, the add-on stack (the reminder app, the payment link, the reporting tool that the platform did not include), the migration labor when the tool proves inadequate, the operational labor of reconciling what the tools disagree about, and the exit cost when you leave. A vendor can make the first number look small by inflating the other four.

QUE's honest structure: the subscription is stated, the add-on stack is empty (the capabilities ship included), migration labor is bounded because the reference seeds carry most of the setup, reconciliation labor is structurally zero (one record, many views), and the exit cost is a paragraph in the contract. When you compare platforms, compare all five columns. Most of the industry is priced to lose that comparison.

---

## Section 9b — Migration and commitment, honestly

**H2:** `Switching from your current tool, without the usual hostage negotiation`

**Body:** The highest-friction moment in buying booking software is not the price — it is the migration. Your current tool holds your customer records, your booking history and your calendar relationships, and most vendors have designed the exit to be painful enough to prevent it. QUE approaches migration as a data-portability property of the architecture rather than a service you purchase.

The migration path has three stages. **Export:** your current tool's data — customers, services, historical bookings where available — exports to the structured format QUE's import pipeline accepts; the format is documented publicly, so the export step is verifiable before you commit. **Seed:** the reference-business seeds carry the operational scaffolding — services structures, staff patterns, reminder policies — so your team imports into a system that already behaves like a running business, not an empty database. **Parallel run:** for the first two weeks, QUE runs alongside your current tool; the Morning Board proves itself against reality before the old tool retires. Nobody asks you to leap on faith, because the platform's evidence is live, not staged.

**H2:** `The commitment question, answered directly`

**Body:** Self-hosted Platform tier: no commitment, no term, no minimum. Managed tier: monthly or annual; annual saves two months and cancels at term end — the cancellation is a settings action, not a ticket, not a retention call. Enterprise: scoped contract with the exit procedure in writing. Across all three, the property that matters most is the one pricing tables never show: your data was never in our vault, so no commitment is ever enforced by hostage.

---

## Section 10 — Final CTA

**H2:** `The invoice that never punishes growth`

**Body:** Start with the free self-hosted platform today, or let us run it for you at Managed pricing. Either way, your data is yours before you pay us anything — and after.

**CTA:** `Start free — no credit card` · Secondary: `Get enterprise pricing`

---

## Motion cues

Card entrance: fade+rise staggered 80ms; featured tier glow pulses once on load then stops. Toggle: 180ms width animation. Delta table: row hover only. Final CTA: aurora wash, magnetic primary. Prices animate count-up once on entry.
