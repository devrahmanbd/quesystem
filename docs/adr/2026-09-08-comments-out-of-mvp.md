# ADR 2026-09-08 — Post Comments Out of MVP Scope

**Status:** Accepted · **Decides:** TODO.md step 158 · **Applies to:** Phase H (steps 143–162)

## Context

In traditional content management systems (such as WordPress), post commenting is historically bundled into the core blog publishing surface (`comments.php`, `wp_comments`, comment moderation queues, Akismet spam filtering).

However, in QUE's service-business and booking-operator context (clinics, studios, salons, professional service providers), native public blog commenting introduces severe operational friction and security vulnerabilities:
1. **Spam & Abuse Vector:** Public commenting is a notorious target for automated SEO link spam, phishing, card testing, and scraping bots. Supporting it securely requires CAPTCHA verification, Akismet/AI sentiment analysis, domain blocklisting, and continuous moderation tools.
2. **Operator Cognitive Burden:** Small businesses and appointment-based operators lack dedicated moderation teams. Unmoderated comment sections risk damaging brand credibility or displaying scam links to real customers.
3. **Privacy & Regulatory Overhead:** Collecting user names, emails, IP addresses, and user-generated text triggers GDPR/CCPA storage, consent, and erasure workflows (`compliance-erasure`), plus right-to-be-forgotten deletion cascades.
4. **Product Intent Focus:** Tenant blog posts in QUE are primarily designed for client education, SEO acquisition, seasonal service announcements, and authority building leading to direct bookings, rather than open forum discussions.

## Decision

**Explicitly declare native commenting out-of-MVP scope. No comment UI, submission forms, or comment moderation dashboards will ship in MVP.**

### Schema Retention for Future Compatibility
- The database schema retains the `comment_status` column on the `posts` table (`'open' | 'closed' | 'registered_only'`).
- In MVP, `comment_status` defaults to `'closed'`.
- This ensures zero database migrations or breaking schema alterations will be needed when third-party comment integrations or native commenting are revisited in post-MVP phases.

## Trade-offs & Consequences

| Dimension | Decision Impact |
|---|---|
| **Security & Abuse** | Completely eliminates comment injection, stored XSS in comments, and spam flooding on tenant blog posts. |
| **System Surface** | Prevents shipping 4+ new tables, moderation queues, notification triggers, and spam webhooks. |
| **Operator Experience** | Zero moderation workload for operators; appointments remain the primary conversion action on all blog posts. |
| **Future Extensibility** | Operators needing discussions can embed lightweight third-party widgets (e.g. Disqus, Giscus, ReplyBox) or link to social platforms; schema retains `comment_status`. |

## Re-evaluation Triggers

1. Substantial customer feedback requesting public discussion threads for editorial or educational content.
2. Availability of a turnkey, privacy-preserving moderation adapter (e.g. federated OAuth with automatic toxic content classification).
