# Third-Party Attributions

## QUE (Apache-2.0)

- Upstream: https://github.com/devrahmanbd/que
- License: Apache License 2.0 (see `LICENSE`, `NOTICE`)
- Relationship: feature-parity port. No upstream source files are copied
  verbatim; behavior is reimplemented on this stack.

### Subsystems ported (see `.lovable/plan.md` for status)

| Phase | Subsystem                          | Status      |
| ----- | ---------------------------------- | ----------- |
| 0     | License & attribution              | done        |
| 1     | Booking engine (buffers, capacity, recurring, cancel windows, slot gen) | in progress |
| 2     | Embeddable booking widget          | pending     |
| 3     | White-labeling & tenant routing    | pending     |
| 4     | Notifications (email/SMS/WhatsApp) | pending     |
| 5     | Payments, deposits, coupons, wallet| pending     |
| 6     | Google Calendar two-way sync       | pending     |
| 7     | Reviews & ratings                  | pending     |
| 8     | Multi-location, holidays, QR cards | pending     |
| 9     | Tenant subscriptions, REST API, i18n, analytics | pending |
| 10    | Bug pass against upstream BUG.md   | pending     |
