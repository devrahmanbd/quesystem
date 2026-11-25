# Home reporting contract for Muse

Home currently reads the authorized company-day Decision Deck and separately reads tenant website analytics. Neither feed provides a booking-business reporting series. Keep those feeds independent of the requested period and role-scoped performance contract.

## Proposed definitions to confirm with Muse

| Metric | Reporting definition |
|---|---|
| Booking count | Count distinct appointments scheduled to start in the reporting window, using the agreed lifecycle inclusion set. Keep an explicit status breakdown. |
| Confirmed and pending | Count appointments in the selected reporting cohort using the canonical lifecycle statuses and the reported snapshot time. |
| Cancellation rate | Cancelled appointments divided by all appointments in the same scheduled cohort. Return numerator, denominator and null for a zero denominator. |
| No-show rate | No-show appointments divided by completed plus no-show appointments in the same scheduled cohort. Document the inclusion rules for other terminal outcomes. |
| Booked value | Sum authoritative appointment price snapshots by currency and report the included lifecycle states. Provide coverage for records with missing prices. |
| Collected revenue | Net settled booking payments after refunds by currency and settlement date. Keep separate from booked value and subscription charges. |
| Occupancy | Booked staff-resource minutes divided by authoritative bookable staff-resource minutes. Define buffers, breaks, overrides, time off, multi-resource bookings, overlaps and concurrent capacity. Return numerator and denominator. |
| New and returning clients | Count distinct canonical clients served in the selected period. Classify each as new if their first completed appointment is in the period and returning if they completed an appointment before the period. Report unmatched identities separately. |

Return company timezone, authorized scope, currency, current and previous equivalent windows, complete/incomplete status and per-bucket values. Use company-local boundaries and distinguish unavailable from zero. Confirm scope independently for owner and delegated location or team grants. Staff must not receive financial or cross-team aggregates without explicit authorization. Do not infer these values on the client from agenda rows.

The first frontend selects a period for website activity only and labels it accordingly. Booking-period comparisons, trends and additional performance sections await the scoped report and a fixture with known expected values.
The revised Home shows a selected-day booking-status breakdown using the existing pending and confirmed appointment counts. The Muse backend branch still needs to provide the historical buckets, settled payment totals, occupancy denominator and new/returning client cohorts for this workspace. Team and service details identify entries in the visible agenda. They do not describe the complete business or report staff productivity. Delegated manager reporting needs an authorized grant and a test account distinct from owner and staff.

Final content pass: please supply authorized 7- and 30-day current/prior booking buckets and daily net settled revenue by currency. Include completeness flags and enforce the financial grant on the server. Home has an independent reporting-period control and explicit unavailable states until those feeds exist. Agenda uses the day-scoped Decision Deck and only plots booking start times when the returned rows cover the authoritative total. The rail uses the existing owner scheduling authority for actual free intervals. A delegated-manager reporting contract and fixture are still needed.

Integration branch handoff for Muse: each of the four existing booking windows now includes `daily: { date, total }[]` in company-local date order, including genuine zero-count days for complete windows. Each bucket uses the same authorized booking rows and status inclusion rules as its window aggregate. Consumers continue to honor bookings.status and capped before plotting. All existing window fields and revenue behavior remain compatible.

Agenda integration for Muse: `bookingDemand` uses the last 28 completed company-local days and the team's configured recurring opening-to-closing envelope, split into four equal operating windows. Weekly counts include all booking statuses, including cancellations. The UI divides each count by the number of matching weekdays observed and discloses out-of-hours bookings separately. It requires exact source coverage and valid hours. The owner Decision Deck supplies independent exact counts for all five states on the viewed day. The agenda list cap does not constrain these counts.

Demand uses the scheduled start stored on each booking record. This response does not reconstruct a pre-reschedule time from event history.
