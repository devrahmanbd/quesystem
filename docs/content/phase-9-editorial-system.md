# Phase 9 Editorial System — QUE Blog

The QUE Blog is an editorial product, not a stream of announcements. Its job is to help operators, product leaders, technical evaluators, and service-business owners reason about time-based work with more precision. It should earn discovery through useful explanations, earn trust through transparent evidence, and create a qualified next step only when a reader has enough context to make one.

## Editorial promise

Every article must answer a real operational question, identify the reader’s decision, distinguish observed product behavior from general practice, and leave the reader with a testable next action. Articles must not turn a product limitation into a hidden sales objection or present an aspiration as a current QUE capability.

## Taxonomy

| Cluster                   | Reader question                                       | Article types                                     | Product bridge            |
| ------------------------- | ----------------------------------------------------- | ------------------------------------------------- | ------------------------- |
| Booking operations        | How do we make time-based work reliable?              | Pillars, field notes, state guides                | `/features`, `/solutions` |
| Service-team systems      | How should owners and staff share operational truth?  | Essays, role guides, implementation notes         | `/why-que`, `/docs`       |
| Availability and capacity | How do we model time, resources, and exceptions?      | Technical explainers, decision guides             | `/features`, `/docs`      |
| Customer movement         | How do we reduce avoidable uncertainty after booking? | Journey guides, communication notes               | `/features`, `/solutions` |
| Self-hosted operations    | What do we own when we control deployment?            | Architecture notes, runbooks, security explainers | `/security`, `/docs`      |
| Product craft             | Why do certain workflows feel easier to operate?      | Point-of-view essays, design notes                | `/why-que`, `/resources`  |

The taxonomy is intentionally narrower than a generic SaaS blog. A topic belongs only when it improves a reader’s understanding of time-based operations, QUE’s product decisions, or the responsibilities around deploying and operating the system.

## Pillar and supporting architecture

The first editorial map uses six pillars. Each pillar needs one durable article before supporting articles are published at scale. A pillar explains the category-level model; supporting articles answer narrower questions and link back to the pillar. No supporting article should compete with a primary marketing page for the same intent.

| Pillar                              | Supporting topics                                               | Required evidence                                    |
| ----------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------- |
| The booking operating model         | booking states, exceptions, ownership, end-of-day review        | product truth ledger plus carefully labeled examples |
| Availability is a policy            | capacity, buffers, resources, conflicts, overrides              | documentation and approved product behavior          |
| From booking to follow-up           | customer communication, staff context, incomplete work          | current workflow evidence and provider boundary      |
| Self-hosting without denial         | deployment ownership, backups, observability, incident practice | architecture and security documentation              |
| Designing calm operational software | hierarchy, attention, state feedback, reduced motion            | design-system contract and accessibility evidence    |
| Evaluating a booking system         | procurement questions, migration readiness, proof requests      | pricing, security, documentation, and resources      |

## Authorship and review

Author identity must be real, attributable, and appropriate to the article. A named author is responsible for the argument and source quality; a reviewer is responsible for product-truth and safety boundaries. Technical or security articles require a technical reviewer. Commercial articles require Product and Finance review. Policy or privacy articles require Legal review. If no approved author is available, publish under “QUE Editorial” and record the accountable internal owner in the editorial log.

Every article carries a status: draft, evidence review, copy review, legal review, scheduled, published, update required, archived, or withdrawn. Status is not a decorative label. It determines whether the article can be indexed, linked from product pages, or used as evidence.

## Publishing lifecycle

A proposal begins with a question, audience, intent, owner, and reason to publish now. Research then identifies the minimum sources and product claims. Drafting follows the approved outline. Evidence review checks every current-product statement. Copy review checks clarity, tone, accessibility, and search intent. A final reviewer checks metadata, links, authorship, update date, and disclosure of uncertainty. Only then can the article be scheduled.

Published articles receive a review date. High-change product articles should be reviewed after each material release. Architecture, security, pricing, legal, and provider articles need review whenever the relevant contract changes. Evergreen essays should be reviewed at least annually. If an article is no longer accurate, mark it for update or archive it; never leave a stale article indexed simply because it continues to receive visits.

## Evidence and claims

An article may contain four kinds of statements: current QUE behavior, deployment-dependent behavior, general operational guidance, and future direction. These must be distinguishable in prose. Current behavior requires an evidence ID or a link to an approved documentation contract. Deployment-dependent behavior names the variable. General guidance is framed as guidance rather than product proof. Future direction is labeled as future-only and must not be used to close a sale.

Customer stories, logos, quantitative results, certifications, and provider guarantees require provenance and permission. A generic scenario is acceptable when labeled as a scenario. A scenario cannot be written with the tone or structure of a testimonial.

## Accessibility and editorial quality

Article pages must preserve semantic headings, readable line length, meaningful link text, keyboard access, visible focus, alt text for informative imagery, captions for diagrams, and a text equivalent for visual explanations. Motion is optional and must have a reduced-motion equivalent. Tables must remain understandable on small screens. Code examples need labels, safe placeholders, and explanation of permissions and rollback.

## Measurement

Measure article discovery, engaged reading, internal-link progression, qualified contact starts, documentation continuation, and update completion. Do not infer a business outcome from a page visit. Analytics must use privacy-safe event names and must not capture article text, form contents, or personal data in event properties. A high-performing article is one that helps the right reader make a better decision, not merely one that creates a large unqualified audience.

## Editorial acceptance checklist

Before publication, the owner confirms audience and intent. The author confirms that the article answers a real question. The reviewer confirms current-product claims and evidence. The editor confirms title, description, canonical path, headings, links, author, date, update date, schema, and accessibility. The security or legal reviewer is added when the subject requires it. The final record stores the source files, review decisions, unresolved questions, and next review date.
