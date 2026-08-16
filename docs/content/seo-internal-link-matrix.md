# QUE Internal-Link Matrix

**Phase:** 1 — Product truth, audience, information architecture, and SEO foundation
**Status:** Baseline for implementation

## Linking principles

Internal links should help a reader make a decision, not merely increase page depth. Every link must have a destination that fulfills the promise of its anchor text. Product pages should link to evidence or documentation when a claim needs explanation. Educational pages should link to the product only when the product is a useful next step. Legal and policy pages should remain easy to reach without becoming promotional landing pages.

The matrix uses three relationship types: **discovery** introduces the next relevant concept; **proof** supports a claim or reduces uncertainty; **action** gives the reader a deliberate next step. A primary page should have at least one link of each type where the destination exists.

## Primary page matrix

| Source | Discovery links | Proof links | Action links | Anchor guidance |
|---|---|---|---|---|
| Home `/` | Features, Solutions, Why QUE | Documentation, Security | Pricing, Contact, Start with QUE | “See how the workflow works,” “Review deployment and security,” “Explore plans.” |
| Features `/features` | Solutions, Resources | Documentation, Security | Start with QUE, Contact | “Explore the operating surfaces,” “Read the integration guide.” |
| Why QUE `/why-que` | Features, Solutions | Security, Documentation | Pricing, Contact | “Compare operating patterns,” not “best alternative.” |
| Solutions `/solutions` | Solution details, Features | Home workflow, Documentation | Contact, Start with QUE | Use context-specific anchors that match the detail page. |
| Pricing `/pricing` | Features, Solutions | Documentation, Legal, Refund Policy | Start with QUE, Contact | “Review what is included,” “Read refund eligibility.” |
| Documentation `/docs` | Resources, Blog | Security, deployment/integration articles | Contact, Start with QUE | Prefer task anchors such as “Configure calendar access.” |
| Resources `/resources` | Blog, Documentation | Relevant guide or product evidence | Features, Contact | Anchor the practical outcome, not a keyword string. |
| Blog `/blog` | Topic articles, Resources | Documentation or source references | Features, Solutions, Contact | Product links must be contextual to the article. |
| Contact `/contact` | Features, Solutions | Documentation, Security, Legal | Submit form, Help | Give a non-form escape route when appropriate. |
| Legal `/legal` | Security, Refund Policy | Individual policy documents | Contact | Keep policy links descriptive and non-promotional. |
| Refund `/legal/refunds` | Pricing, Legal | Terms and eligibility source | Contact support | Use “Review eligibility” rather than urgency language. |

## Supporting-route matrix

| Supporting route | Must link to | Must not compete with |
|---|---|---|
| About `/about` | Home, Why QUE, Contact, Legal | Why QUE’s product differentiation intent |
| Security `/security` | Documentation, Features, Legal, Contact | Generic “why trust us” claims without controls |
| Help `/help` | Contact, Documentation, authentication recovery | Contact’s high-intent product conversation |
| Blog article `/blog/:slug` | Blog index, one relevant product page, one relevant resource or documentation page | Home keyword intent unless the article is explicitly introductory |
| Documentation article `/docs/:slug` | Docs index, related task, Security where relevant, Contact for implementation questions | Resources’ broad educational intent |
| Solution detail `/solutions/:slug` | Solutions index, Features, Contact | Broad claims that apply only to a different context |
| Legal detail `/legal/:slug` | Legal index, Contact, related policy | Pricing or product persuasion |

## Required link attributes and behavior

Links must use the application’s typed router where they target application routes. External policy, documentation, or vendor links must use a clear external-link treatment and must not silently open a new tab unless the interaction explains that behavior. Canonical links and navigation links are different concerns: a page may link to a supporting route while retaining one canonical URL.

A link’s visible text must remain meaningful when read out of context. Avoid repeated “learn more,” “click here,” or “get started” links in a long card grid. If multiple cards point to the same destination, vary the visible context or collapse the repeated action so the page does not become a wall of identical controls.

## Phase 1 link validation rules

The validator should require every primary page to appear exactly once in the canonical inventory, require every source page to declare at least one discovery/proof/action destination or a documented exception, reject links to authenticated or API routes from indexable marketing navigation, and flag anchors that are generic, unsupported, or inconsistent with the destination. A missing route should produce a review-required finding, not an invented fallback URL.

## Change log

| Date | Change | Owner |
|---|---|---|
| 2026-08-17 | Initial eleven-page internal-link matrix created for Phase 1. | SEO + Product Marketing |
