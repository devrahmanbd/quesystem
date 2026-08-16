# QUE Icon Source of Truth

**Recovery Plan:** Phase 2.4 — Replace icon fonts and mixed icon families  
**Policy modules:** `src/lib/icon-policy.ts`, `src/lib/icon-policy.v2.ts`  
**Product adapter:** `src/components/icon.tsx`  
**Compatibility seam:** `src/components/icons.tsx`  
**Contract version:** `2.4.0`

## One product icon family

QUE product surfaces use **Hugeicons Stroke Rounded** SVG icons through the typed `QueIcon` adapter. Product code names a semantic role such as `calendar`, `check-circle`, or `panel-left-open`; it does not name a raw glyph or import a third-party icon component. The role-to-glyph mapping is closed in `GLYPH_MAP` and the approved role set is closed in `QUE_ICON_POLICY_NAMES`.

The policy is self-hosted at build time. It does not use icon-font glyphs, runtime icon CDNs, remote SVGs, or arbitrary user-provided icon references. The compatibility shim exists only to avoid a risky all-at-once rewrite of mature product consumers: its legacy Lucide-shaped exports immediately render `QueIcon` and do not preserve a second icon family.

## Geometry and sizing

| Contract | Value | Enforcement |
|---|---:|---|
| Product stroke band | 1.8–2.0 | `strokeForPolicySize()` and adapter tests. |
| Product size band | 12–48px | Adapter clamps and reports out-of-band values. |
| Preferred UI sizes | 16 / 20 / 24px | Component call-site convention and policy documentation. |
| Marketing bento slot | 96–160px | `BENTO_COMPOSITION` and `BentoIcon`. |
| Marketing composition | 2–3 semantic layers | `BentoIcon` clamps and warns on drift. |

Stroke is derived from rendered size. Call sites cannot introduce a second arbitrary `strokeWidth` authority. The compatibility shim accepts historical props for migration compatibility but routes rendering to the canonical scale.

## Adapter and accessibility rules

`QueIcon` is decorative by default and emits `aria-hidden="true"`. An icon-only control must provide a meaningful `label`; the adapter then emits a labelled image role and does not mark the icon decorative. Navigation and destructive controls still require visible text or an accessible control label at the parent level. The adapter reserves the layout slot while a dynamically imported glyph resolves, preventing content reflow, and clamps invalid sizes with a diagnostic rather than silently diverging.

Unknown semantic names are a type-level failure and a policy-level failure. A new role requires a product rationale, a registered Hugeicons glyph, and an updated contract test. Broken glyph modules fail loudly instead of silently producing an empty control.

## Marketing exception is still governed

The marketing `BentoIcon` is a composition primitive, not a second icon family. Its layers now accept `QueIconName` roles and render through `QueIcon`; bespoke raw `<svg><path>` layer rendering is prohibited. The component retains the marketing slot size, layered-depth, backlight, and stroke diagnostics without creating a second SVG path authority.

The three sanctioned Lottie moments remain a separate motion asset tier governed by the closed `LOTTIE_REGISTRY`. They are self-hosted, lazy-loaded, one-shot, reduced-motion-aware, and never used as a replacement for a product control icon.

## Migration and failure handling

The compatibility seam is intentionally explicit. Existing consumers may continue importing names such as `CalendarDays` or `ChevronRight` from `components/icons.tsx` while they are migrated, but those names map to a closed semantic role and ultimately render through `QueIcon`. Direct `lucide-react` imports, MingCute references, icon fonts, and remote icon origins are CI failures outside the adapter/shim files.

The loading state preserves width and height and is aria-hidden. A glyph import that fails its default export throws a descriptive error during preload. Invalid size values are clamped into the policy band and logged. Unknown Lottie slots, files, and remote references throw before rendering.

## Enforcement evidence

`tests/unit/icon-adapter.test.ts` verifies the closed role set, module existence for every mapped Hugeicons glyph, stroke monotonicity, size bounds, decorative/labelled accessibility paths, and migration coverage across product sources. `tests/unit/icon-policy-v2.test.ts` verifies the marketing composition, Lottie registry, self-host gate, reduced-motion behavior, and the rule that BentoIcon routes every layered glyph through `QueIcon` without raw SVG path rendering.

The focused Phase 2.4 suite passes with **31 tests**. Full repository verification and production builds remain required before the phase is committed and pushed.
