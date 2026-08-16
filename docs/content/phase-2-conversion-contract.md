# QUE Phase 2 Conversion Contract

**Phase:** 2 — Messaging, ethical neuroscience copy system, and conversion architecture
**Status:** Baseline implementation contract

## Conversion model

QUE uses one primary public action: **Start with QUE**. That label means begin the appropriate product-entry path for the visitor’s context. It must not be replaced with “Get started,” “Try free,” “Book a demo,” or another label that changes the implied next step without an approved product decision.

Secondary actions are allowed when they answer a different intent. `Explore Features` supports evaluation. `Read Documentation` supports technical diligence. `Review Pricing` supports commercial diligence. `Contact QUE` supports a qualified conversation. `Sign in` supports an existing account. A page may expose a secondary action, but it must not visually compete with the primary CTA.

## CTA state contract

| State | User-visible copy | Required behavior | Failure handling |
|---|---|---|---|
| Ready | Start with QUE | Navigate to the approved product-entry path. | Route errors must show a recoverable message and a support/contact path. |
| Loading | Opening QUE… | Prevent duplicate activation and preserve keyboard focus. | Timeout or navigation error returns focus and offers retry. |
| Success | QUE is ready for your next step. | Confirm the destination or completed action. | Do not claim account creation or setup completion unless verified. |
| Blocked | This path needs a little more setup. | Explain the missing configuration or approval. | Link to Documentation or Contact, never a dead end. |
| Unavailable | QUE is temporarily unavailable. | Keep the page readable and preserve the user’s context. | Provide retry, status/support route, and non-duplicating logging. |
| Reduced motion | Start with QUE | Use the same semantic action with static visual treatment. | No information may be hidden behind animation. |

## Lead-form contract

The current Contact route exposes direct Sales, Support, and Security email paths. A future form may be added only when its server action, abuse controls, consent text, retention policy, delivery log, redaction policy, and failure-state UI are implemented together. The marketing page must not display a form that only appears complete while dropping requests or exposing personal information in logs.

If a form is implemented, the minimum fields are a route selector, name or preferred identifier, reply address, organization context when necessary, and a free-text question. Each field needs a purpose statement. Optional fields must be visibly optional. Phone numbers are not required for the current product conversation and must not be collected merely to increase sales follow-up.

| Form state | Required user-facing message | Telemetry rule |
|---|---|---|
| Empty | Tell the visitor what kind of question belongs here. | Do not emit field values. |
| Validation error | Identify the field, explain the correction, and preserve valid values. | Record field category, not raw content. |
| Rate limited | Too many attempts were received. Try again later or use the listed email route. | Record route, policy bucket, and request ID; never raw payload. |
| Delivery pending | Your message is being delivered. Keep the request ID for support. | Record request ID and delivery state. |
| Delivered | Your message was accepted for review. | Record event type and timestamp, redacted. |
| Delivery failed | We could not deliver this message. Use the direct contact route instead. | Log classified provider error, not message body. |
| Consent missing | Choose whether you agree to the stated follow-up purpose. | Do not submit until required consent is present. |

## Consent and privacy language

Consent copy must distinguish responding to a request from optional marketing communication. A visitor who asks a product question should not be forced into a newsletter. If an optional subscription exists, it requires a separate unchecked control, a clear frequency or content description, an unsubscribe path, and a privacy-policy link. Do not use preselected boxes, bundled consent, or guilt-inducing labels.

A minimal point-of-capture pattern is: “Use the details above to respond to this request. Optional updates from QUE are separate and can be declined.” The exact legal wording must be supplied by the privacy owner. This document does not approve a policy statement; it defines the interaction boundary.

## Objection handling

Objection sections should answer the question behind the objection without forcing certainty. Each answer contains **recognition**, **boundary**, **evidence**, and **next step**.

| Objection | Honest response shape | Evidence destination |
|---|---|---|
| “We already use calendars and messaging.” | Acknowledge existing tools; explain where QUE organizes the booking-led operating flow; state integration assumptions. | Features and Documentation. |
| “We need control over our data.” | Explain tenant boundaries and self-hosting responsibilities as implemented; avoid absolute privacy language. | Security and Documentation. |
| “Our team has different roles.” | Show role-aware behavior and clarify which permissions and surfaces are configured. | Features and role documentation. |
| “Migration will be disruptive.” | State what is documented, what requires implementation work, and what has not been promised. | Documentation and Contact. |
| “We need to know the price first.” | Provide approved commercial terms or say clearly that terms require contact. | Pricing and Legal. |
| “Will you call or message our users for us?” | Explain that future phone calling, internal calling, chat, and conference features are not current-product claims. | Contact or roadmap-approved documentation only. |
| “Can you guarantee more bookings?” | Decline the guarantee; explain which workflow the product supports and what business outcomes depend on the team. | Features and Resources. |

## Lifecycle message contract

Lifecycle copy must match the actual state transition. A confirmation is not a success if a downstream provider has not accepted the event. A reminder is not a guarantee that a recipient saw or acted on a message. An integration is not connected if authorization is pending or expired. Each message should state the current state, next action, and recovery path.

Use these state verbs consistently: **received**, **queued**, **sent**, **accepted**, **confirmed**, **changed**, **cancelled**, **failed**, **expired**, and **needs attention**. Do not collapse failure into “something went wrong” when the system can provide a safe classified reason.

## Measurement contract

Conversion measurement is event-based and privacy-conscious. The canonical event names are `marketing_primary_cta_viewed`, `marketing_primary_cta_activated`, `marketing_secondary_action_activated`, `marketing_contact_route_selected`, `marketing_form_validation_failed`, `marketing_form_submitted`, and `marketing_form_delivery_failed`. Events carry page ID, CTA ID, route, and a generated request/session identifier where needed. They must not carry message bodies, email addresses, names, phone numbers, tenant data, or raw query strings.

A conversion event records an interaction, not a business outcome. The system must not label a CTA click as a customer, revenue, qualified lead, or successful booking unless a separate authorized product event proves that state and the data boundary permits its use. Analytics retention, self-hosted storage, access, and deletion behavior follow the project’s observability and privacy runbooks.

## Phase 2 release gate

The conversion contract is ready for implementation when the primary destination for `Start with QUE` is confirmed, direct email routes are monitored, form ownership and privacy text are assigned, event names are accepted by the analytics owner, and every public CTA maps to one of the sanctioned actions. Unapproved pricing, policy language, testimonials, or future communications features remain blocked.
