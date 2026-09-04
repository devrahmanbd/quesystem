> [!WARNING]
> **CLAIMS FREEZE (2026-09-04, TODO.md step 4):** this page is **not rendered** on any public route
> (`/platform/headless-cms` currently 404s). Claims below are being gated until the content-platform
> MVP passes its release gate (TODO.md step 200). Capabilities marked *planned* must not be promoted
> to delivered language without the release-gate record.

# platform-headless-cms.md
>
> **Skeleton:** nav → hero → zigzag-deep-dive → comparison-table → faq-final-cta
>
# QUE Platform: Headless CMS — Full Content System

> **SEO meta**
> - **Title tag:** `Headless CMS for Service Businesses — Content That Stays True | QUE` (60 chars)
> - **Meta description:** `QUE's headless CMS renders your services, staff, hours and prices from live data, supports versioned publishing and multi-tenant content for agencies. Your website cannot lie about you.`
> - **Primary keywords:** headless CMS for service business, headless CMS booking website, multi-tenant CMS, versioned content publishing
> - **Secondary keywords:** service page generator, business website CMS, multilingual CMS rollout, agency multi-client CMS

**Design intent.** The CMS page speaks to two readers: the marketing operator tired of keeping the website honest, and the technical buyer who has seen "headless" used as a decoration word. Strategy: prove the headless claim with architecture (rendering pipeline, versioned publishing, multi-tenant isolation), then prove the business claim with the oldest problem in service marketing — the outdated price.

---

## Hero section

**Eyebrow:** `PLATFORM · HEADLESS CMS`

**H1:** `A CMS for teams that ship — and a website that cannot lie about them.`

**Lede:** The most expensive lie on a service business website is subtle: a price from last season, a practitioner who left in March, an hour that changed in January. Every one of those lies costs you a booking — either the customer arrives to a surprise, or, worse, never arrives at all. QUE's content layer is headless by architecture and honest by construction: your services, staff, hours and prices are rendered from the live system, so the website and the operation are the same document.

**Dual CTA:** `See content render live` · `Read the publishing model`

---

## Section 2 — The two problems, named

**H2:** `Problem one: your website drifts from your business.`

**Body:** A website is a copy of your business taken at some moment in time. Change anything — a price, a service, a staff member — and the copy is stale. Most businesses manage drift with a ritual: someone remembers to update the site, someone else checks, and the ritual fails on the weeks that matter most. Staleness is not a content problem. It is an architecture problem, and the only real fix is to stop maintaining a copy.

**H2:** `Problem two: "headless" usually means "headless for someone else."`

**Body:** Most headless CMS products are built for a different buyer: the enterprise with a content operations team and a developer bench. They give you an API and a dashboard and call the rest "ecosystem." Your studio does not have a content operations team. You have an owner who updates the site between appointments. QUE's CMS keeps the headless architecture — clean rendering API, versioned publishing, multi-tenant isolation — and removes the ceremony around it.

---

## Section 2b — Pricing the lie

**H2:** `What an outdated page costs, counted honestly`

**Body:** The drift is usually dismissed as cosmetic. Count it and it stops being dismissible. A customer who sees last season's price and books on it arrives to a confrontation at the front desk: the price went up in October and nobody told the website. The customer either leaves annoyed, accepts a discount to preserve goodwill, or — most commonly — leaves a review describing exactly that moment. The booking that never arrives is worse: the searcher comparing three studios finds the stale one, notices the mismatch between its prices and the fresh ones beside it, and quietly re-weights "attention to detail" — a quality judgement made from a data error. A departed practitioner whose page still smiles from the team page costs a phone call when the customer asks for them by name; the call is short, but its residue is the thought *they do not know their own staff*.

None of these failures is dramatic individually, which is why the ritual survives. The ritual — someone remembers, someone checks — fails precisely because the cost of each failure is small; the failures are individually survivable and cumulatively expensive, and they land in aggregate as a reputation the business cannot name. The architecture answer — content as projection rather than copy — does not merely remove the ritual. It removes the failure class: a projection cannot carry a stale price, because it has no memory of any price except the live one. That is the difference this page sells, stated as what it actually is: the expensive lie becomes structurally impossible, and the business stops paying its recurring cost.

**H2:** `The audit that exposes your drift`

**Body:** One afternoon, five checks. First, open your two most-booked services: does the website's price match this week's schedule? Second, count the staff pages that show people who no longer work with you. Third, check your hours against the calendar's actual open windows. Fourth, search for the last promotional page you retired — does it still render, still indexed, still promising something you stopped doing? Fifth, count the lead forms on your site and trace one: where does that submission actually land, and how long before a human sees it? Most businesses fail three of the five checks, and the number that fails is the size of the problem the CMS layer exists for. The audit is free, takes an afternoon, and it converts an abstraction — "content drift" — into a ledger of named, priced, fixable failures. That ledger is why the rest of this page is worth reading.

---

## Section 3 — The rendering contract (mechanics series, Z-layout)

**Flip 1 — Content is generated from operations data.** Service pages, staff pages, pricing tables and hour blocks are projections of the booking system. Create a service and its page exists. Retire a practitioner and their page retires with them — no orphan pages, no 404s wearing someone's face. The website is a view, and views do not drift.

**Flip 2 — The headless rendering API.** Content delivers through a typed rendering contract: pages, blocks, forms and navigation as structured documents your front end assembles. Your site can live on any framework, any host, any domain — QUE renders content; it does not own your URL. This is what "headless" should mean: the content layer serves, and your presentation layer stays sovereign.

**Flip 3 — Versioned publishing, not "save and pray."** Every publish is a version with an identity. Roll back in one action. Preview unpublished versions before they reach customers (draft preview is planned; today preview is the workspace render). Long-form drafts for your blog coexist with same-day price edits for your services, and neither can accidentally clobber the other.

**Flip 4 — Forms that are actually connected.** Lead forms, newsletter signups and booking embeds render as first-class blocks — and they write to the same system the rest of the platform runs on. A lead form on your site is not a form that emails someone; it is an object in your pipeline, visible from the Morning Board, follow-up-able, attributable.

**Flip 5 — Language rollouts (planned).** Serving several languages is roadmap work, not delivered today. The design goal: translation arrives as versions of the same documents rather than a fork of the site. This section must not be promoted to delivered language until a language layer ships.

**Flip 6 — Multi-tenant content for the teams that serve teams.** Agencies and consultancies run many brands from one seat. QUE's tenant isolation means each client's content, forms and publishing history are walled from every other — one console, strict boundaries, no spreadsheet of client logins.

---

## Section 4 — The use-case series

**H2:** `What this looks like when it is working`

**Use case 1 — The weekly long-form publisher.** A coaching studio publishes one deep article a week. Draft, preview, version, schedule, publish — the pipeline is the same one that carries a same-day price change. Content cadence stops being an infrastructure question.

**Use case 2 — Landing pages at campaign speed.** A medspa runs a promotion. The landing page is a composed document: hero, service cards pulled live from the booking engine, a form that writes to the pipeline, hours rendered from the real calendar. Build it in an afternoon; retire it without touching the main site.

**Use case 3 — Versioned product documentation.** A multi-location team documents its service standards. Docs live as versioned content with the same rollback discipline as marketing pages — because the discipline should not depend on the page type.

**Use case 4 — The EU rollout (planned).** Target flow: five languages on one model, translators working in versions, publishing per locale when ready. Requires the planned locale layer — do not present as current behavior.

**Use case 5 — Multi-tenant content for clients.** An agency serves twelve local businesses. Each tenant: its own content, forms, domains and publishing history. The agency's team works one console with twelve strict walls.

**Use case 6 — The internal wiki for ops teams.** The same content layer serves internal pages — opening procedures, room protocols, staff handbooks — versioned and searchable, next to the public site that customers see.

---

## Section 4b — The publishing rhythm, designed for the person who is also running the business

**H2:** `A content cadence your owner can actually keep`

**Body:** Content systems fail at the human layer long before they fail at the technical one: the cadence promised in the sales demo dies somewhere around the third busy week. The failure is not laziness — it is that most publishing pipelines assume a dedicated operator, and the typical service business has an owner editing between appointments. QUE's publishing model is built for the operator who does not exist: a five-minute content session should produce something real. That is why the layer treats a price edit, a staff update and a long-form article as the same class of object — versioned, previewable, publishable — because the person who changes a price at 4pm on a Tuesday is the same person who wrote the article, and their tool should not pretend they are two teams.

The rhythm that actually survives has three moves. **Same-day edits** — prices, hours, staff — publish directly with a version snapshot behind them; the projection pattern makes them safe, and rollback exists for the rare mistyped zero. **Scheduled publishing** — promotions, announcements, blog posts — queues with a preview projection, so the owner composes on Friday and the page arrives Monday at 8am without anyone being awake for it. **The weekly long-form** — one article, one draft, one version — because the audience that finds a business through search arrives through its accumulated depth, and one honest article a week compounds for years in a way ten mediocre ones never will. The system's job is to make each move small enough that skipping it feels like a loss; the discipline is the design, not the guilt.

**H2:** `Previewing is where trust is built — internally first`

**Body:** The preview projection deserves its own paragraph, because it is the feature that *will* change how the team feels about the website (planned; not implemented today). Every unpublished change — a restructured service page, a new promotion, a locale update — renders on a preview environment identical to production except for the change itself. The owner sees the before and after, the manager checks the price table, the front desk confirms the hours. Publishing stops being an act of faith performed by whoever holds the login, and becomes a small, visible, reversible ceremony. Teams that work with preview projections publish more often, because the fear that previously guarded every change — *what if it breaks the live site* — has been converted into a routine. That conversion is worth more than any single feature on this page: a website that gets updated weekly, without drama, by the people who know the business, is a marketing asset that most competitors' websites structurally cannot become.

---

## Section 5 — Comparison

**H2:** `Where the CMS layer sits against the alternatives`

| Concern | WordPress + plugins | Traditional SaaS site builder | QUE headless layer |
|---|---|---|---|
| Price drift | Manual forever | Manual forever | Impossible — rendered live |
| Forms | Plugin stack | Builder's form silo | Pipeline objects |
| Rollback | Plugin-dependent | Limited history | First-class versions |
| Multi-locale (planned) | Plugin migration | Rework | Model-native (design goal) |
| Multi-tenant | Separate installs | Separate accounts | Isolated tenants, one console |
| Framework lock-in | PHP | Their stack | Any — the API is sovereign |

---

## Section 6 — The self-hosting footnote that matters

**H2:** `Your content is already where your data is`

**Body:** Because QUE deploys to your own infrastructure, the CMS layer inherits the property that no hosted site-builder can offer: the content database is yours, in your perimeter, on day one. There is no content migration on exit because there was never a destination to migrate from. For regulated industries and privacy-conscious brands, this is not a footnote — it is the decision criterion.

---

## Section 6b — The compounding asset most businesses never build

**H2:** `What five years of honest publishing buys`

**Body:** Content systems sell the update; they rarely sell the accumulation. The accumulation is the asset. A service business that publishes one honest, useful article a week — written by the person who actually runs the business, which is the credibility signal no content mill can counterfeit — ends a year with fifty pages a search engine can trust, each answering a real question a real customer asked: *how long does a deep-tissue session actually take, is a deposit refundable, what should I wear to my first class*. Search engines rank pages that answer questions completely and stay correct over time. The projection architecture gives QUE's published pages both properties for free: completeness comes from the writer, and correctness comes from the architecture, because a page that cannot carry a stale price cannot decay into inaccuracy the way manually maintained pages do. Five years of that accumulation is a moat: competitors can copy your services page in an afternoon, but they cannot copy four hundred pages of accumulated, correct, locally-relevant answers without four hundred honest weeks. Most businesses never start those weeks because the publishing friction eats the intent; the CMS layer's job is to make the friction small enough that the accumulation becomes inevitable.

**H2:** `The week the website went wrong`

**Body:** Every business that has run a website long enough has lived the incident: the promotion that was supposed to end Sunday is still rendering Thursday, and customers are still booking it; the hours page showed the holiday schedule in June; the price update the owner made from their phone never left the draft queue because nobody hit publish twice. The incident is never dramatic — it is a quiet hour of refunding, apologizing, and explaining — but it is recurring, and its recurrence has a name: publishing without ceremony. The versioned pipeline is the ceremony, and it is deliberately small: every change is a draft, every draft a preview, every preview one click from live, and every live publish a version that can be rolled back in one action if the preview missed something. The incident rate falls not because anyone becomes more careful but because the system's error model changed — an error that survives to production now has a one-action reversal, so the cost of being wrong drops from a weekend of damage-control to sixty seconds of rollback, and decisions that were previously paralyzed by fear of breaking the site become routine. That conversion — fear into routine — is the actual productivity gain of versioned publishing, and it compounds: the more the team publishes, the more publishing capacity the business accumulates, and the website stops being the asset the team dreads and becomes the asset the team feeds.

---

## Section 6c — The agency's quiet crisis, addressed

**H2:** `Twelve clients, twelve logins, one mistake per month`

**Body:** Agencies that manage many local businesses live inside a specific failure mode: the client-login spreadsheet. Twelve CMS accounts, twelve different permission models, twelve billing states to remember, and one wrong password typed into the wrong client's billing portal per month — with the attendant apology call. The multi-tenant content model dissolves the spreadsheet at the source: every client is a strict tenant with its own content, forms, domains and publishing history, walled at the data layer, and the agency's team works one console against all twelve. Tenant isolation is the property that lets the model scale without scaling the failure surface — a mistake in one tenant is structurally unable to touch another, which is the kind of guarantee no spreadsheet of logins can ever offer, because spreadsheets do not enforce walls, only memory. The second-order prize is operational: publishing histories per tenant make the monthly client report automatic (what shipped, when, what is queued), and the preview-per-tenant flow makes client approvals a link rather than a screen-share call. Agencies that move off the spreadsheet rediscover the margin they were paying as login archaeology.

---

**H2:** `The migration that does not exist`

**Body:** Businesses hesitate at "new CMS" because the word carries a memory: the migration project, the URL rewrite, the 404s, the rankings that took a year to rebuild. QUE's layer dissolves that fear with its architecture rather than soothing it. The rendering API serves your content from any front end, so adoption has two gates: *full*, where the layer renders the entire public site and old URLs redirect to their new projections, or *partial*, where only the sections that drift — services, staff, pricing, hours — render through QUE while your existing shell stays untouched. The partial gate is the one most businesses should walk through: it changes nothing about your design or your domain, it fixes exactly the pages that lose bookings, and it leaves the full gate open for later. Either way, there is no import of content in the old sense, because the content was never in the old system — prices, services, staff and hours already lived in your booking system, and the CMS layer was reading them the whole time. The migration was happening anyway; this page is about choosing which version of it to keep.

---

## Section 7 — FAQ (seed)

1. **Do I still need a web developer?** For the initial site shell, yes or a template. For every update after that — prices, services, staff, pages — no. The content layer is operated like the booking console.
2. **Can my blog live here?** Yes — long-form drafts and versions are part of the same layer today; scheduled publishing exists at the database layer and is being wired into the governed publishing UI (TODO.md step 62).
3. **Does the CMS replace my existing website?** It can render your entire public site, or serve only the sections that tend to drift (services, staff, pricing) while your main site keeps its shell. Both are supported.
4. **How do versions and rollbacks work?** Every publish creates a versioned snapshot. Rollback is one action from the console; draft preview renders unpublished versions in the workspace.
5. **Is the rendering API rate-limited?** Yes — transparently, like every other surface. Your traffic patterns shape the limits; there is no tier-gated rationing.
6. **Can clients of my agency see only their content?** Tenant isolation is strict: content, forms, publishing history and domains are walled per tenant.
7. **What about SEO?** Rendered pages carry your meta, schema and sitemap; the CMS ships SEO-titled, section-complete content per page as a first-class workflow.

---

## Section 8 — Final CTA

**H2:** `Publish like your operations team — versioned, previewed, never stale.`

**Body:** Watch a service page update itself when the price changes, or bring your own services and see the website become the same document as your calendar.

**CTA:** `Start free` · Secondary: `See the rendering demo`

---

## Motion cues

Hero: console panel with a live price-edit moment (number changes, page regenerates — one scripted event, 2s). Mechanics flips alternate direction. Use-case tiles enter staggered once. Comparison table: row hover, mono headers. Final CTA: aurora wash.
