# QUE Phase 4 QA Record

**Phase:** 4 — Home page, 4,000+ meaningful words, product story, gallery, FAQ, and CTA
**Date:** 2026-08-17
**Status:** Phase-specific Home content contract passes; final visual capture approval remains a production evidence gate.

## Checks executed

| Check                         | Result | Notes                                                                                                                                                                                  |
| ----------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home content word count       | Pass   | `docs/marketing-content/home.md` contains 4,889 words, exceeding the 4,000-word minimum.                                                                                               |
| Required section architecture | Pass   | Hero, proof strip, operating model, product surface, comparison, adoption, audiences, architecture, evidence gallery, FAQ, CTA, accessibility, and internal-link sections are present. |
| CTA contract                  | Pass   | The page uses the sanctioned `Start with QUE` primary CTA. Repeated placements of the same CTA are permitted; competing primary labels are not.                                        |
| Evidence-language contract    | Pass   | The page distinguishes approved evidence records, conceptual illustrations, and `review-required` captures.                                                                            |
| Narrative safety contract     | Pass   | The Home page has the required public-message terms and hero loss anchor and introduces no forbidden unsupported marketing claims.                                                     |
| Internal-link contract        | Pass   | Features, Solutions, Pricing, Documentation, Security, Resources, Blog, and Contact routes are named.                                                                                  |
| Focused unit suite            | Pass   | 3/3 tests passed in `tests/unit/home-content-contract.test.ts`.                                                                                                                        |
| TypeScript                    | Pass   | `pnpm exec tsc --noEmit` completed successfully.                                                                                                                                       |
| ESLint                        | Pass   | New Phase 4 source and test files are lint-clean.                                                                                                                                      |
| Prettier                      | Pass   | Phase 4 source, test, and Markdown are formatted.                                                                                                                                      |
| Git diff whitespace           | Pass   | `git diff --check` completed successfully.                                                                                                                                             |

## Content integrity decisions

The previous Home draft contained high-risk or unverified claims such as guaranteed operational metrics, fixed reminder counts, fabricated reference-business proof, and future communication functionality. The Phase 4 artifact replaces those assertions with mechanism-led explanations, explicit evidence requirements, deployment boundaries, and a visible distinction between current product proof and conceptual art.

The page is deliberately long-form but not padded with keyword repetitions. It explains the operating model, product relationships, adoption path, audience contexts, architectural responsibility, failure-state expectations, evidence policy, and next-step routes. It does not claim that software guarantees attendance, revenue, ROI, or no-show reduction.

## Toolchain observations

The test runner continues to report existing Vite/TanStack route-generation warnings for non-route files and generated SVG/XML parameter names. These warnings were not introduced by Phase 4. The repository-wide unit baseline failures recorded in earlier phases remain unchanged and are outside this page-content checkpoint.

## Acceptance decision

The Home content artifact is ready for Phase 5 implementation and visual integration. Before the page is presented as live product proof, the Phase 3 seeded-demo captures must complete redaction, accessibility, product, and security review. Until then, the implementation should use approved conceptual visuals or clearly marked review-state placeholders in internal workflows.

## Phase 4 route-integration evidence — 2026-08-17

- [x] Wired the governed `docs/marketing-content/home.md` artifact into the public Home route below the flagship product interaction through `HomeContentPage`.
- [x] Added a safe raw-Markdown module declaration and reused the existing Markdown renderer rather than creating a second content parser.
- [x] Added a navigable section index, proof-status marker, contextual links to Features, Docs, Contact, Auth, and Pricing, responsive long-form layout, tables with horizontal containment, keyboard-visible links, forced-colors treatment, and reduced-motion fallback.
- [x] Existing Home content contract reports the approved body above the 4,000-word target; the route now exposes that governed content in the rendered page.
- [x] Home content and marketing SEO suites pass 8/8; TypeScript, Prettier, ESLint on changed implementation files, and `git diff --check` pass.
- [ ] Run browser visual QA at 360px, 768px, 1280px, and 1536px against the built route.
- [ ] Verify the deployed build serves the pushed commit and confirm the lead CTA success, error, retry, and rate-limit states in production-like infrastructure.
- [ ] Resolve or explicitly scope the pre-existing TanStack route-generator warnings for non-route files and dotted asset parameters.
