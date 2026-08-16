# QUE Brand Source of Truth

**Contract:** `2.1.0`  
**Status:** Locked for public product surfaces and subscriber workspace surfaces  
**Implementation:** [`src/lib/brand.ts`](../src/lib/brand.ts) and [`src/styles.css`](../src/styles.css)

> QUE uses one semantic visual language: mineral surfaces, one commit color, and operational signals whose meanings remain stable across routes.

## Canonical semantic layers

| Semantic token | Value | Meaning and permitted use |
|---|---:|---|
| `--que-action` | `#2F6BFF` | Primary commit, creation, navigation selection, and visible keyboard focus. |
| `--que-energy` | `#7C4DFF` | Restrained aurora and selected high-level emphasis only; never a second CTA. |
| `--que-attention` | `#FF4F78` | Required human review, follow-up, or attention. |
| `--que-live` | `#00BFC6` | Synchronization, available capacity, and live Workline state; never a primary button. |
| `--que-risk` | `#F5A524` | Due soon, scheduling risk, or capacity conflict. |
| `--que-completion` | `#16A36A` | Confirmed successful completion only; not a brand color. |
| `--que-failure` | `#E5484D` | Error, destructive condition, or irreversible-action failure only. |

The base surface contract is `#07111F` deep mineral ink, `#F7F9FC` quiet working canvas, and `#FFFFFF` opaque content panel. Warm editorial paper, generic slate, and workspace mineral neutrals must not be mixed as competing identities on one product surface.

## State contract

Every semantic axis has `rest`, `hover`, `pressed`, `disabled`, and `soft` tiers. Disabled controls use the canonical disabled tier instead of inventing a new low-opacity hue. Light, dark, high-contrast, forced-color, reduced-transparency, and first-paint fallback paths are represented in CSS and audited by `tests/unit/brand.test.ts`.

`color-mix()` and translucent materials are progressive enhancements. An opaque or rgba fallback must appear before the enhancement and must remain usable when the feature is unavailable. Reduced-transparency states remove aurora and use opaque surfaces.

## Aurora boundary

Aurora is reserved for the workspace shell atmosphere, onboarding moments, and selected high-level public focus areas. It is not permitted inside tables, forms, destructive dialogs, or generic panels. The closed selector policy is enforced by [`src/lib/aurora-policy.ts`](../src/lib/aurora-policy.ts) and `tests/unit/aurora-policy.test.ts`.

## Scope and inheritance

`/root` remains a visually separate platform-owner control plane. It does not merge subscriber records or route components. Public product pages and `/dashboard` subscriber surfaces consume the canonical semantic names. Existing `--ws-*` variables are compatibility aliases that inherit from `--que-*`; they are not a second palette. Customer `/account` remains a distinct authority shell and may consume shared assets only through approved wrappers.

## Change control

A palette or meaning change requires a version bump in `BRAND_CONTRACT_VERSION`, an update to this document, contract-test coverage, full test/build verification, and a dedicated commit. Literal hue names must not be introduced as public component API. New material, gradient, or state behavior requires an explicit policy entry and an opaque fallback.
