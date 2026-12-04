# Phase Q1 customer account actions — run q1b

- Verdict: **PASS** (30 passed, 0 failed)
- Environment: staging (staging-supabase.qubickle.com / server-local Kong 8011 stack)
- Backend under test: migration 20261203210000 session RPCs (staging only) + existing session read contracts

| Property | Check | Result | Detail |
|---|---|---|---|
| a | session confirm on another customer's booking is refused as not found | PASS | error=Booking not found.; foreign booking still pending v1 |
| a | email-matched but UNLINKED booking is not session-actionable (linked identity only) | PASS | error=Booking not found. |
| a | staff session (no customer identity) cannot session-confirm | PASS | error=Booking not found. |
| a | anonymous callers hold no EXECUTE on the session RPCs | PASS | HTTP 401; booking untouched |
| b | tenant A customer cannot act on a tenant B booking | PASS | error=Booking not found. |
| b | tenant B customer CAN act on their own tenant B booking (control) | PASS | HTTP 200; status=confirmed |
| a | session read resolves the customer's own linked bookings | PASS | 32 bookings visible to customer A |
| b | session read never exposes another customer's bookings | PASS | foreign + tenant-B bookings absent from customer A's read set |
| c | second customer's read set contains only their own bookings | PASS | 2 bookings visible to customer B |
| d | session confirm succeeds with the current version | PASS | HTTP 200; status=confirmed v2 |
| e | session confirm writes a customer_session event attributed to the user | PASS | ["customer_session/pending->confirmed"] |
| d | session confirm replay with the current version is idempotent (already_confirmed, no second event) | PASS | HTTP 200; events=1 |
| d | session confirm past the confirm deadline is rejected by policy | PASS | error=Confirmation deadline has passed. |
| d | session actions require an expected version (no legacy NULL skip) | PASS | error=expected_version_required |
| d | session offered-slots read returns genuine offered slots for an owned booking | PASS | 19 slots on 2026-12-11 |
| a | session offered-slots read on another customer's booking returns empty (no oracle) | PASS | HTTP 200; rows=0 |
| d | session reschedule lands exactly on an offered slot and demotes confirmed -> pending | PASS | HTTP 200; at=2026-12-11T10:30:00+00:00 status=pending v2 |
| e | session reschedule writes a customer_session event | PASS | ["customer_session/confirmed->pending"] |
| d | session reschedule to a non-offered instant is refused by strict admission | PASS | error=That time is no longer available.; booking unmoved |
| d | session cancel succeeds with the current version and records the reason | PASS | HTTP 200; status=cancelled v2 |
| e | session cancel writes a customer_session event | PASS | ["customer_session/confirmed->cancelled"] |
| f | session cancellation releases the slot (released_slots row, open) | PASS | released rows=1 status=open |
| f | the confirm-release sweep offers the session-released slot to the waitlist (same recovery path) | PASS | sweep HTTP 200; slot=offered waitlist=notified |
| g | operator transition lands first (control) | PASS | HTTP 200; v2 |
| g | stale session action (old version) is rejected PT409 and changes nothing | PASS | code=PT409 msg=booking_confirm_conflict; v2; events=1 |
| g | concurrent operator + session confirms: exactly one lands, the loser gets PT409, version advances once, one event | PASS | customer HTTP 200/null; operator HTTP 409/PT409; v2; events=1 (customer_session) |
| c | unlink steps execute (links cleared, account row deleted) | PASS | clear=ok delete=ok |
| c | after unlink, the account branch no longer resolves the booking (row retained, unlinked) | PASS | booking retained with account link = null |
| c | history reads never expose another customer's data (before or after unlink) | PASS | customer A's bookings absent from customer B's post-unlink read set |
| c | documented divergence: verified-email fallback still surfaces the customer's OWN unlinked bookings | PASS | email branch resolves own booking after unlink — recorded as owner-decision finding F-Q1-1 |
