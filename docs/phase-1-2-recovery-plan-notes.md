# QUE Recovery Plan — Phase 1.2 extraction notes

## Source

- File: `/home/ubuntu/upload/QUE_—_Product_Experience_Recovery_Plan.pdf`
- Reviewed pages: 1-5 on 2026-08-16

## Key findings preserved from pages 1-5

### Product truth and non-negotiable constraints

The plan frames QUE as a **high-velocity operating system** for service teams rather than a generic booking site. It explicitly says the product must feel **oriented, capable, and ahead of the day** within seconds. The migration rationale is not aesthetic alone; the product must reduce mental work, move operators faster, and feel coherent without configuration burden.

The non-negotiable constraints preserved from the PDF are:

| Constraint | Required behavior |
|---|---|
| Authority isolation | `/root` renders no subscriber workspace components; `/dashboard` does not merge customer records or privileges into management screens; `/account` remains customer-facing |
| Role clarity | Owner and staff may share trusted data primitives but must have visibly different task hierarchy |
| Backend truth | No action metric, status, customer, or revenue figure may be represented as live unless it comes from an authorized backend contract |
| Closed-source product | Product source, server-only configuration, and infrastructure credentials must not be exposed in client bundles, screenshots, demos, or public marketing |
| Self-hostable deployment | Supabase, Redis, Prometheus, Grafana, Sentry, and OpenResty/TLS edge remain supported as production infrastructure; no visual work may depend on managed-cloud-only primitives |
| Accessible performance | Fast loading, keyboard behavior, touch targets, visible focus, contrast, reduced motion, and no-JavaScript failure paths are product requirements |
| No fake product proof | No fixture, concept screenshot, or generated UI may be presented as live product evidence |

### Existing product-state problems the plan wants corrected

The PDF says the repository already has important foundations worth preserving: separate platform/root, subscriber/dashboard, and customer/account authority boundaries; owner/staff role-aware data; booking/inbox/services/staff/availability workspaces; security remediation; self-host deployment work; and authenticated-route metadata.

The current visual-system problems called out by the plan are:

| Strength to preserve | Problem to correct |
|---|---|
| Authorized operational data and mutation paths | Equal-card KPI layouts make real work feel generic and low-priority |
| Three-shell authority isolation | Public landing, app shell, and subscriber workspace do not share one brand grammar |
| Customer and management contexts remain distinct | The switch between contexts needs a premium, instantly understandable identity model |
| Scoped workspace styles, recovery states, mobile nav, motion fallbacks | The dashboard is too cautious and visually anonymous for a high-performance startup |
| Canonical public/que-logo.svg and public/favicon.svg | Logos, wordmarks, favicon, marketing surfaces, and app navigation are not governed by one asset policy |
| Security and self-hosting remediation | Product quality cannot yet be demonstrated truthfully because there is no production-like Supabase tenant/user data for authentic QA |

### Section 1 direction captured from the PDF

#### 1.1 The chosen direction: Prism Control

The dashboard should feel like **velocity with control**. It should be expressive but not playful, and serious without becoming gray, green, or bureaucratic. Its signature is the **Workline**, a persistent operational thread that answers three questions at a glance:

1. What is happening right now?
2. What is the next time-bound commitment?
3. What is at risk and requires a human decision before the day slips?

The dashboard is explicitly described as a **decision surface**, not a neutral reporting wall. The public site should read as **product proof**, not generic SaaS marketing.

#### 1.2 Evidence-led use of color and attention

This section appears to be the exact next phase the user is asking for. The preserved principles are:

| Attention principle | QUE decision | Anti-pattern rejected |
|---|---|---|
| Salience is scarce | Only the current decision, deadline risk, or selected action earns saturated color | Rainbow dashboards where every card asks for attention |
| Stable color semantics | A color means the same operational thing on every route; labels, icons, and text always accompany color | One-off component colors or green meaning everything important |
| Spatial grouping reduces re-scanning | Workline, navigation, action stack, calendar/time rail, and state feedback keep predictable positions | Route-by-route card mosaics that require relearning the interface |
| Emotion supports cognition, not manipulation | Tactile acknowledgment and calm progress feedback follow meaningful action | Fake urgency, confetti, endless animations, dopamine bait |
| Speed builds trust | Fast first paint, immediate input feedback, accurate loading states, and clear degraded states | Decorative 3D or glass effects that delay the actual work |

#### 1.3 Brand emotion map

The PDF maps product moments to intended feelings and interface expression:

| Product moment | Intended feeling | Interface expression |
|---|---|---|
| Opening `/dashboard` | “I know what matters.” | Workline, one dominant action cluster, quiet secondary information |
| Completing a booking action | “That is handled.” | Immediate settled state, brief tactile feedback, updated timeline; no celebration animation |
| Seeing an exception | “I know what to fix.” | Coral/amber signal, direct label, affected object, one clear resolution path |
| Moving between manager and customer context | “I am in the right role.” | Named destination, identity cue, clean transition, no blended authorities |
| Visiting the public site | “This will remove friction from my day.” | Product evidence, real workflows, direct copy, content-rich but not aggressive CTA |

### Brand contract reference on page 5

Page 5 begins Section 2 and confirms the same semantic color system already aligned with recent work:

| Layer | Decision | Rule |
|---|---|---|
| Base | `#07111F` deep mineral ink, `#F7F9FC` quiet working canvas, `#FFFFFF` content panel | Never mix warm editorial paper, generic slate, and workspace mineral neutrals on the same product surface |
| Primary action | `#2F6BFF` electric signal blue | Only primary commit, creation, navigation selection, and visible keyboard focus use it |
| Brand energy | `#7C4DFF` restrained violet | Aurora halo and selected-state emphasis only; never a second CTA system |
| Human attention | `#FF4F78` coral | Required human review, follow-up, or attention |
| Live state | `#00BFC6` aqua | Sync, available capacity, or live Workline signal; never a primary button |
| Time risk | `#F5A524` amber | Due soon, scheduling risk, or capacity conflict |
| Completion | `#16A36A` green | Confirmation and successful completion only |
| Destructive/failure | `#E5484D` red | Errors, irreversible actions, and failure only |

## Working interpretation for implementation

The likely Phase 1.2 scope is **not** a new color palette. It is the product-behavior layer that enforces evidence-led attention usage: scarce salience, stable color semantics, predictable grouping, calm feedback, and speed-honest UI behavior. Before changing code further, pages 6-12 should be reviewed to confirm whether Phase 1.2 asks for a contract module, shell behavior, layout primitives, feedback components, or a broader audit runner.


## Additional findings preserved from pages 6-10

### Section 2 continuation relevant to foundation work

The PDF continues the brand-contract implementation checklist immediately after the semantic color table.

#### 2.1 Lock one visual system — implementation checklist

| Requirement | Meaning for code |
|---|---|
| Replace competing global/editorial/landing/workspace tokens with semantic aliases and a clearly scoped inheritance model | Components should consume semantic aliases rather than route-specific raw values |
| Token names describe meaning (`--que-action`, `--que-attention`, `--que-live`) rather than hue | Contract modules and CSS must preserve meaning-based names |
| Audit light, dark, high-contrast, low-transparency, and disabled states before a token is approved | New token foundation must include audit helpers or tests for these variants |
| Use `color-mix` and materials only where browser support and opaque fallbacks are verified | Transparency/glass behaviors need reduced-transparency fallbacks |
| Reserve aurora for shell atmosphere, onboarding, and selected high-level focus areas | Gradients must not spread into ordinary forms, tables, destructive dialogs, or every panel |

#### 2.2 Typography and data rhythm

This section specifies the already-established subscriber typography contract: Sora for display hierarchy, Manrope for interface reading, and JetBrains Mono only for time, IDs, counters, timestamps, currency, and compact status metadata. It also requires removing unneeded global font families and public Google Fonts loading, enabling tabular numerals for data, defining one operational scale, and auditing visible copy for direct action-based language.

#### 2.3 Logo, favicon, and wordmark repair

Not the current target phase, but acceptance language matters for later work: canonical sources are `public/que-logo.svg` and `public/favicon.svg`; reusable brand components/wrappers are required; alt text and accessible brand labels must be preserved; the coral dots must not be recolored to arbitrary palette colors; and automated/static checks should flag hard-coded logo paths or text-only replacements.

#### 2.4 Replace icon fonts and mixed icon families

Also not the current target phase, but the acceptance summary matters: one QUE identity should span logo, favicon, public header, subscriber shell, typography, action color, and icon language.

### Section 3 and 4 findings preserved for phase boundaries

Pages 8-10 move into later phases so they clarify what **Phase 1.2 is not**.

#### Phase 3 public-site recovery

The public site later focuses on product-proof copy, evidence-backed screenshots, landing architecture, and SEO/performance. That indicates the current Phase 1.2 should stay inside the **foundation and workspace semantics layer**, not jump ahead to public-route implementation.

#### Phase 4 subscriber shell and Workline

The PDF explicitly labels later shell work as:

- **4.1 Build the Prism Control shell**: dedicated `TeamShell`, compact SVG rail, purposeful header cluster, material rail/top bar, role-filtered navigation, mobile focus trapping, scroll-lock, standardized spacing.
- **4.2 Make the Workline the signature**: compact Workline directly under the shell header, driven only by authorized real data, rendering exactly **Now, Next, and At risk** and omitting unknown data instead of inventing placeholders.

This confirms that the current **Phase 1.2** should remain a **contract/foundation phase** rather than building the shell or Workline itself.

## Working conclusion for implementation

The most defensible interpretation of **Phase 1.2** is: build the **evidence-led use of color and attention** rules as an enforceable subscriber-workspace contract that extends Phase 1.1. The acceptance criteria implied by the PDF are:

1. Saturated color is scarce and tied to the current decision, deadline risk, or selected action.
2. Color semantics stay stable across routes and always ship with text/icon labeling.
3. Spatial grouping is predictable enough to reduce rescanning.
4. Feedback is calm and action-linked rather than manipulative.
5. Speed and degraded states are part of the contract, not optional polish.
6. Aurora/material effects remain reserved and do not contaminate routine operational surfaces.

That suggests implementing a new pure contract module plus stylesheet hooks and tests for salience budgets, semantic signal placement, grouping zones, acknowledgment behavior, reduced-motion/degraded behavior, and aura restrictions inside `.que-workspace`.
