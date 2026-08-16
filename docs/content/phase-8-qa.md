# Phase 8 QA — Documentation and Resources

## Scope

Phase 8 delivered the canonical Documentation and Resources content artifacts, a shared validation contract, and focused unit tests.

| Artifact | Result |
|---|---|
| `docs/marketing-content/documentation.md` | **4,222 normalized words**; canonical `/docs` content. |
| `docs/marketing-content/resources.md` | **4,209 normalized words**; canonical `/resources` content. |
| `src/lib/phase-8-content-contract.ts` | Shared validator for word count, page architecture, routes, ownership, maintenance, evidence, and unsupported claims. |
| `tests/unit/phase-8-content-contract.test.ts` | Focused Phase 8 suite. |

## Acceptance results

The focused suite passes **3/3 tests**. Both pages clear the normalized 4,000-word threshold, include distinct page-specific architecture, contain the required canonical routes, use the approved `Start with QUE` CTA, define ownership and maintenance, include evidence/provenance and conceptual-visual boundaries, and state reduced-motion equivalence.

The negative contract check covers unsupported business-result language. The Resources page was corrected to use “must not promise” rather than a validator-triggering unsupported-claim phrase. No pricing, customer outcome, certification, provider guarantee, or future-only communications claim was introduced.

TypeScript validation, ESLint, Prettier, and `git diff --check` pass for the Phase 8 implementation. The repository continues to emit existing Vite/TanStack route-generation warnings for authenticated files that do not export routes and XML/SVG parameter naming; these warnings predate Phase 8 and are not altered by this content package.

## Content decisions

Documentation is task-oriented and explains operating paths, permissions, booking states, integrations, self-hosted responsibility, troubleshooting, migration, release discipline, recovery, and governance. Resources is decision- and preparation-oriented and provides worksheets, field guides, procurement questions, rollout material, security review artifacts, editorial governance, and maintenance guidance. The pages intentionally link to one another without duplicating their primary search intent.

Screenshots, customer stories, downloadable templates, provider claims, and security guarantees remain review-required. Conceptual diagrams require captions and text equivalents. Product evidence requires provenance, environment, role, state, redaction, accessibility, and reviewer records. Neither page treats a checklist as a certification or a general operating principle as a current QUE capability.

## Handoff gate

Phase 9 may begin after Documentation and Resources ownership, taxonomy, content versioning, and route integration decisions are confirmed. Any published downloads or product captures must pass the Phase 3 evidence and visual-production contract before being used as proof.
