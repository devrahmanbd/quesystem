# QUE Phase 5 QA Record

**Phase:** 5 — Features and Why QUE pages, each 4,000+ meaningful words with evidence
**Date:** 2026-08-17
**Status:** Phase-specific content contract passes; final visual capture approval remains a production evidence gate.

## Checks executed

| Check | Result | Notes |
|---|---|---|
| Features word count | Pass | `docs/marketing-content/features.md` contains 4,279 words. |
| Why QUE word count | Pass | `docs/marketing-content/why-que.md` contains 4,288 words. |
| Required page architecture | Pass | Both pages include SEO contract, hero, substantive narrative sections, comparison/adoption content, FAQ, final CTA, accessibility notes, and internal-link guidance. |
| CTA contract | Pass | Both pages use the sanctioned `Start with QUE` primary CTA. Repeated placements are permitted; competing primary labels are rejected. |
| Evidence-language contract | Pass | Both pages distinguish approved evidence, conceptual visuals, provenance/review status, and product-proof boundaries. |
| Accessibility contract | Pass | Both pages document captions, alt text, text equivalents, responsive behavior, focus, and reduced-motion equivalence. |
| Internal-link contract | Pass | Required discovery, trust, product, documentation, security, pricing, and contact routes are present. |
| Unsupported-claim scan | Pass | The negative claims in the pages are explicit denials or boundary statements; no unsupported outcome claim is presented as a product promise. |
| Focused unit suite | Pass | 3/3 tests passed in `tests/unit/phase-5-content-contract.test.ts`. |
| TypeScript | Pass | `pnpm exec tsc --noEmit` completed successfully. |
| ESLint | Pass | New Phase 5 source and test files are lint-clean. |
| Prettier | Pass | Phase 5 Markdown, source, and test files are formatted. |
| Git diff whitespace | Pass | `git diff --check` completed successfully. |

## Content integrity decisions

The previous Features draft contained unsupported fixed reminder counts, invented reference-business proof, unapproved pricing placeholders, and future telephony language. The Phase 5 rewrite replaces those claims with mechanism-led explanations, explicit provider and deployment boundaries, evidence requirements, recovery questions, and a staged adoption sequence.

The Why QUE page was created as a canonical artifact because no dedicated source file existed in `docs/marketing-content`. It explains the booking-led operating model without claiming that the architecture eliminates inconsistency, guarantees revenue, guarantees attendance, removes human judgment, or makes self-hosting universally appropriate.

Both pages use ethical neuroscience-informed communication as a comprehension discipline: recognition before persuasion, progressive disclosure, meaningful salience, visible boundaries, agency-preserving CTAs, and reduced-motion equivalence. No psychological, medical, or guaranteed behavioral claim is made.

## Toolchain observations

The test runner continues to report existing Vite/TanStack route-generation warnings for non-route files and generated SVG/XML parameter names. These warnings were not introduced by Phase 5. The repository-wide unit baseline failures recorded in earlier phases remain unchanged and are outside this page-content checkpoint.

## Acceptance decision

The Features and Why QUE content artifacts are ready for the next content-production phase. Before either page is presented as live product proof, approved seeded-demo captures must complete redaction, accessibility, product, and security review under the Phase 3 evidence registry. Until then, implementations should use approved conceptual visuals or clearly marked review-state placeholders.

## Route integration evidence — 2026-08-17

The canonical `/features` and `/why-que` routes now render their governed long-form Markdown artifacts through `GovernedMarketingContentPage`. The renderer reuses the existing sanitized Markdown pipeline, exposes a section guide, displays evidence-labelled context, preserves contextual CTA routes, and provides reduced-motion-safe responsive styling.

| Artifact | Governed word count | Route | Status |
|---|---:|---|---|
| `docs/marketing-content/features.md` | 4,279 | `/features` | Wired locally |
| `docs/marketing-content/why-que.md` | 4,288 | `/why-que` | Wired locally |

The Phase 5 content contract passes **3/3**. TypeScript, Prettier, ESLint on changed implementation files, and `git diff --check` pass. The route generator continues to emit pre-existing warnings for non-route dashboard files and dotted SVG/XML parameters; these warnings are recorded but are not silently treated as Phase 5 failures.

Remaining gates are browser visual review at 360px, 768px, 1280px, and 1536px, production deployment verification, and live metadata/structured-data inspection against the deployed commit.
