# platform-payments.md
>
> **Skeleton:** nav → hero → feature-bento → zigzag-deep-dive → comparison-table → faq-final-cta
>
# QUE Platform: Payments — Full Content System

> **SEO meta**
> - **Title tag:** `Payments for Appointments — Deposits, Packs and Memberships | QUE` (61 chars)
> - **Meta description:** `QUE payments close the loop: deposits at booking time, class packs and memberships, tip-friendly checkout, tiered events, gift cards, and bring-your-own-Stripe per tenant. Money arrives before the appointment does.`
> - **Primary keywords:** appointment deposits software, payments for booking, class pack software, membership billing software
> - **Secondary keywords:** tip checkout for services, event ticketing tiers, gift card booking software, Stripe booking integration

**Design intent.** Money is where trust is absolute, so this page's cognitive register is *calm certainty*: no urgency theatre, no "start earning in 5 minutes!" The money question every skeptical buyer asks first is "who holds my money?" — so the page answers that in the hero's second sentence and proves it structurally in section 3 (per-tenant Stripe). The second register is the no-show financial argument: deposits as applied behavioural economics, stated honestly.

---

## Hero section

**Eyebrow:** `PLATFORM · PAYMENTS`

**H1:** `Money that arrives before the appointment does.`

**Lede:** A booking is a promise in both directions: your business promises time, your customer promises to show and pay. Most tools only enforce half of it. QUE closes the loop at the moment the promise forms: deposits hold the customer's commitment, packs and memberships convert single visits into relationships, tips and tiered events monetize the experience itself — and every dollar is settled against the booking it belongs to, through a Stripe connection that is *yours*.

**Dual CTA:** `See the settlement model` · `Start free`

---

## Section 2 — The financial argument (loss aversion, honestly framed)

**H2:** `A no-show without a deposit is a donation.`

**Body:** When a customer books a ninety-minute appointment and does not arrive, your business has donated ninety minutes of its scarcest resource — staffed, prepared, reserved time — to the void. The no-show rate in service industries runs from 15 to 25 percent, and the businesses that absorb it treat it as weather: something that happens, not something that can be engineered down.

It can be. The engineering has two levers, and QUE pulls both. The first lever is behavioural: a deposit converts an appointment from a plan into a commitment, and people protect what they have paid for — this is one of the most reliable findings in the economics of commitment devices. The second lever is operational: when the customer does not show, the deposit you held is no longer weather damage; it is partial recovery, applied by policy you set. Together with the reminder waves from the booking engine — five scheduled touches per booking — the no-show problem shrinks from a monthly grief to a managed metric.

**H2:** `The settlement question nobody asks until it bites`

**Body:** Most booking tools take your payments *through* their account, and your revenue sits inside their reconciliation cycle, their fees stack, their payout schedule. When the relationship sours — price rise, feature lock, exit fee — your cash flow is part of what you are negotiating. QUE's model is structurally different: the Stripe connection belongs to your tenant, from the first booking to the last. Money moves from customer to your Stripe account; QUE records, reconciles and reports. We are the ledger, never the vault.

---

## Section 3 — The six payment instruments (bento grid)

**Tile 1 (2×2):** **Deposits to hold cards.** Capture at booking time, refundable or non-refundable by your policy, applied against the visit or forfeited on no-show — settled against the booking, always. `Motion: booking panel demo with deposit step.`
**Tile 2:** **Class packs and memberships.** Sell the relationship, not the visit. Packs draw sessions; memberships renew on schedule; both report true utilisation — how many purchased visits were actually used.
**Tile 3:** **Tip-friendly checkout.** Tips surface at the moment of gratitude — checkout and post-visit — not in a second tool your staff has to remember.
**Tile 4:** **Tiered ticketed events.** Early-bird, standard, VIP — tiers as first-class objects on event bookings, with capacity per tier and waitlists that behave.
**Tile 5:** **Gift cards across locations.** Purchase anywhere, redeem anywhere; balances are objects in the same system as bookings, so a redeemed gift card and the appointment it funded can never disagree.
**Tile 6 (2×1):** **Bring-your-own-Stripe, per tenant.** The structural heart of the whole system: every tenant connects its own Stripe account; payouts never touch QUE's accounts. This is the property that makes "your money is yours" a description of the architecture rather than a marketing sentence.

---

## Section 4 — The mechanics series (Z-layout flips)

**Flip 1 — Settlement is an attribute of the booking.** Every payment event carries the booking it belongs to. Refunds apply to bookings; deposits apply to bookings; pack draws apply to bookings. This is why the Morning Board can show "revenue booked vs collected" as one honest comparison instead of two spreadsheets that never reconcile.

**Flip 2 — Refund policy is yours, enforced by the system.** Full refund inside your window, partial after, forfeit on no-show — the policy you publish is the policy the system enforces, because the system is the only thing standing between the customer's card and your account. No admin overrides a published policy in a way the customer cannot see; the audit trail makes every adjustment visible.

**Flip 3 — Pack and membership economics, honestly reported.** A pack sold is not revenue earned; it is revenue *deferred* until sessions are delivered. QUE reports packs that way — sold, drawn, expired, outstanding liability — so your monthly numbers tell you whether you sold a good month or borrowed from the next one. Most tools show you only the sold number and call it a day.

**Flip 4 — Tips are context-aware.** Checkout-time tips ride the payment event; post-visit tips ride the review wave; staff attribution splits by your rules. The tip flow is part of the appointment record, so end-of-month reconciliation never asks "whose tips were these?"

**Flip 5 — Event tiers with real capacity.** A tiered event is one booking object with multiple capacity pools. When standard sells out, early-bird does not reopen unless you say so; waitlists subscribe to the tier, not the event; cancellations return seats to the exact tier pool they came from.

**Flip 6 — Gift cards as balance objects.** A gift card is a balance with a lifespan, redeemable against any booking across your locations. Partial redemptions leave a balance that is still one object — which is why a card used twice at two locations reconciles without a single manual entry.

---

## Section 4b — Setting a deposit policy that actually works

**H2:** `The deposit is a dial, not a dogma`

**Body:** A deposit policy that is too soft moves no behaviour; a policy that is too hard chases customers to the competitor with the easier form. The right setting sits between those failures and is discoverable with one honest experiment. Start from the service's cost of failure: a ninety-minute treatment with a single practitioner absorbs roughly half a day of constrained capacity when missed, which argues for a deposit sized as a meaningful fraction of that — not the full price, because the deposit's job is commitment, not compensation. The booking engine's reminder waves do the persuasion work; the deposit merely makes the commitment concrete. For low-ticket, high-frequency services the correct answer is often *no deposit*, because the friction outweighs the recovery — QUE's per-service policy makes that a configuration, not a compromise.

Watch two numbers for six weeks: the no-show rate and the booking-abandonment rate at checkout. A deposit that halves no-shows but doubles abandonment is a losing policy wearing a winning one's clothes. Adjust the fraction, adjust the refund window, and let the two numbers move until the combination beats the no-deposit baseline. The policy is published on the booking page, so every customer books under the same terms your system enforces — and that symmetry is itself a trust signal: the customer who knows the forfeit rule in advance does not dispute it at cancellation, because there was never a negotiation.

**H2:** `What forfeiture actually pays for`

**Body:** Be precise about what a forfeited deposit buys, because the honest framing matters more than the money. It does not pay for the lost hour — ninety minutes of a practitioner's week is worth more than most deposit fractions. It pays for the *signal*: forfeiture converts an invisible no-show into a priced one, and priced events get managed. Clinics track forfeiture by service line and discover which services attract plan-not-commitment bookers. Studios learn which class types hold members and which leak them. The forfeiture column of the analytics is not a revenue line — it is a behaviour line wearing a currency, and reading it that way is what turns a payments feature into an operations insight.

---

## Section 5 — Comparison

**H2:** `Where your money actually lives`

| Model | Who holds payouts | Exit cost on payments | Reconciliation |
|---|---|---|---|
| All-in-one tools with built-in payments | Their account | Payout schedule hostage | Two spreadsheets |
| Booking tool + separate payment link | Fragmented | Re-link everything | Three spreadsheets |
| QUE (your Stripe, per tenant) | Your Stripe account | Zero — it was always yours | One system |

---

## Section 5b — The reconciliation that never happens

**H2:** `What the end of month looks like with settlement attributes`

**Body:** Under the old architecture, month-end is a three-document ritual: the Stripe dashboard, the booking tool's payments page, and the spreadsheet where someone manually bridged them — line by line, weekend by weekend — hunting for the payment with no booking and the booking with no payment. The ritual costs hours, it cannot be skipped, and its failure mode is silent: a missed match is a refund dispute waiting six weeks to become loud.

With settlement attributes the ritual collapses into a glance. Every payment event *is* a booking attribute, so the Morning Board's booked-versus-collected line is computed, not assembled. The month-end task reduces to three verifications: refunds reconcile to policy (every adjustment carries its audit record), pack liability matches draws (the deferred-revenue report and the Stripe payout summary agree because both observe the same objects), and tips split to staff under the published rules. Businesses that adopted the model report the first clean month-end within four weeks of payments going live — because there is nothing left to clean. The hours that month-end used to consume do not disappear; they return to the operation, which is the quietest argument on this page and the one that survives every feature demo.

**H2:** `When the money side of the business has a bad day`

**Body:** Payments systems fail differently from booking systems, and the failure honesty matters doubly when money is involved. A checkout that times out mid-payment must leave no partial capture — the capture and the booking record are one transaction, and the transaction either happened or did not; QUE's settlement design makes the half-happened transaction structurally impossible, which is what "atomic" means in a room full of non-engineers: the money and the calendar can never be mid-disagreement. A refund that fails to reach the customer becomes a visible task with an owner, not a silent queue item — the refund object carries its state and its deadline, and the manager's follow-up list is generated, not remembered. A disputed charge surfaces against its booking with the full context attached: the policy the customer booked under, the reminders that were sent, the attendance history. Disputes lose their fog. The pattern is the platform's everywhere: failures exist, they are visible, they are owned, and none of them is a surprise that arrives from the spreadsheet.

---

## Section 6 — Trust block (verification, not claims)

**H2:** `Five properties you can verify from the architecture`

1. Payouts route to tenant-owned Stripe accounts — visible in your Stripe dashboard, not ours.
2. Every payment event references a booking; the ledger and the calendar share an identity.
3. Refund policy is published, versioned and enforced — adjustments are auditable.
4. Pack liability is reported as deferred revenue, not vanity sales.
5. The integration contract is typed and versioned — a migration changes a configuration, not a reconciliation.

---

## Section 6b — The money operating rhythm

**H2:** `Four numbers your week should end with`

**Body:** Payments features ship as a checkout; they mature as a rhythm. Businesses that get real value from the money layer run the same four checks every week, each taking under a minute because the system's objects make them checks rather than investigations. **Collected versus booked:** the gap between what the calendar promised and what the Stripe account shows — if it moves, something at the point of sale changed, and the settlement attributes tell you what. **Forfeited versus forgiven:** the deposit column, read as behaviour rather than revenue — which services leak commitments, and whether the reminder waves are landing. **Draws versus liability:** the pack position — how many purchased sessions remain undelivered, because that number is money you owe in labour, and a growing liability with flat draws is the earliest smoke signal a studio can have. **Tips attributed versus paid:** the staff ledger against the payout — one comparison that used to be a monthly argument and is now a line.

The weekly rhythm compounds the same way the reminder waves do: small, scheduled, honest. It is also the onboarding sequence — week one, connect Stripe and set the deposit policy; week two, turn on packs for the returning-customer anchor; week three, read the four numbers for the first time with real data. By week four the money layer has stopped being a feature and started being the business's financial perimeter: payouts in your account, policy in the system, liability on the report, disputes in context. That is the whole promise of the page, and it is denominated in minutes, not features.

**H2:** `What the self-hosted tier means for the money layer`

**Body:** The self-hosted Platform tier extends the same structural honesty one level deeper, and the detail matters for a specific class of buyer. On self-hosted QUE, the ledger runs inside your perimeter too: payment events, refund records, pack liability and tip attributions are rows in a database you operate, alongside the bookings they describe. Stripe remains the vault — nothing changes there — but the ledger that reconciles against it is now infrastructurally yours. For regulated clinics, for businesses whose data-residency requirements are contractual rather than aspirational, and for teams whose security posture treats third-party SaaS dashboards as an exposure, the distinction between "their dashboard" and "your table" is the decision criterion. It is the same argument the pricing page makes about customer records, applied to money records, and it holds for the same reason: an architecture property beats a policy promise on every audit that ever happens.

---

## Section 7 — FAQ (seed)

1. **Do you take a cut of my transactions?** No. Fees are Stripe's, paid to Stripe, visible in your Stripe account. QUE does not touch the money.
2. **Can I use a payment gateway other than Stripe?** The contract layer is designed for adapter pluggability; Stripe is the shipping implementation, and the adapter boundary means alternatives arrive without re-platforming.
3. **How do deposits work with tips?** Deposits hold the booking; tips settle at checkout or post-visit; both attributes land on the same booking record.
4. **What happens to a pack when a customer relocates to another branch?** Packs are scoped by your configuration — per-location, per-region or system-wide.
5. **Can I offer installment payments on packages?** The model supports split payments on a booking object; the shipping release covers deposits and full capture first, with installment scheduling on the roadmap inside the same contract.
6. **How are refunds taxed/reported?** QUE records the gross, the refund and the net per booking; export the ledger for your accountant — the records match your Stripe statements because they are views of the same events.
7. **Is PCI scope my problem or yours?** With Stripe-hosted checkout, card data never touches your servers or ours; your scope reduces to SAQ-A.

---

## Section 7b — The go-live checklist, sequenced to stay safe

**H2:** `Five moves, in this order`

**Body:** Payment features hurt most when enabled out of order: a deposit policy set before the cancellation terms are published, packs sold before the liability report exists, tips split before the attribution rules are written. The sequence below is the order that keeps every move reversible. **One:** connect the Stripe account and confirm payouts land in the right place — the first verification costs a minute and prevents the most expensive class of error. **Two:** publish the deposit and cancellation policy on the booking page, before any deposit is ever collected; the fairness is the policy's precondition. **Three:** enable deposits on your highest no-show service only, read the forfeit column for three weeks, then expand — the phased rollout converts a policy decision into an evidence-based one. **Four:** turn on packs for your anchor service — the returning-customer mechanism — and watch the liability report from week one. **Five:** enable tips with published attribution rules and run the ledger against payouts for the first two cycles. Each move stands alone and each is live within an afternoon; the sequence is what keeps the money side of the business honest from day one instead of honest by eventual discovery.

---

## Section 8 — Final CTA

**H2:** `The ledger, never the vault.`

**Body:** Connect your own Stripe, set your deposit policy, and watch revenue booked and revenue collected become one honest comparison.

**CTA:** `Start free` · Secondary: `See a live settlement demo`

---

## Motion cues

Hero: settlement diagram draws in (stroke-dashoffset, 600ms). Bento tiles stagger on entry; the Stripe tile carries a subtle glow as the structural heart. Mechanics flips alternate direction. Comparison table: row hover. Final CTA: aurora wash.
