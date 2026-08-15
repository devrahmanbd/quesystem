# Dashboard Shell Screenshot Notes

The local preview was rendered from the implemented shell structure as a safe, non-authenticated visual review artifact. It does not bypass the application’s server-side role checks.

| State | Route/domain represented | Visual separation verified |
|---|---|---|
| Platform owner | `/root/*` | Dark isolated control-plane navigation for tenants, plans, billing, audit, backup, observability, and incidents. No subscriber/customer navigation is present. |
| Subscriber owner/staff team | `/dashboard/*` | Light operational workspace with calendar, bookings, customers, services, team, payments, reports, and settings. It deliberately does not expose platform operations. |

Next captures: customer account and dual-persona context switcher.
| Customer account | `/account/*` | Warm, personal account treatment with appointments and reviews only; business/team/platform controls are absent. |
| Dual persona | Subscriber management plus customer account context | A visible context switcher presents “Manage Acme Studio” and “View my appointments”; the personal appointment summary is informational and does not merge customer records into the management workspace. |

All four captures are deterministic local preview artifacts created for review. The authenticated production application remains protected by its normal route and role checks.
