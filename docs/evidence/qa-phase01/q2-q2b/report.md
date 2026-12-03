# Phase Q2 locations + permission sweep — run q2b

- Environment: staging (staging-supabase.qubickle.com / server-local Kong 8011 stack)
- Locations backend: QUALIFIED (server functions + RLS agree; CRUD/role/tenant contracts verified with real JWTs).
- Sweep findings recorded as owner decisions (no policy changed by this round): 4

| Area | Check | Result | Detail |
|---|---|---|---|
| locations | owner can create a location in their own tenant (RLS owner-insert) | QUALIFIED | HTTP 201 |
| locations | owner can update their location | QUALIFIED | HTTP 200; rows=1 |
| locations | staff cannot update locations (owner-only write model) | QUALIFIED | staff PATCH affected 0 rows |
| locations | staff cannot create locations | QUALIFIED | HTTP 403 new row violates row-level security policy for table "locations" |
| locations | staff (member) can read their own tenant's locations | QUALIFIED | rows=1 |
| locations | owner of tenant A cannot create a location in tenant B | QUALIFIED | HTTP 403 new row violates row-level security policy for table "locations" |
| locations | a customer (non-member) cannot create locations | QUALIFIED | HTTP 403 new row violates row-level security policy for table "locations" |
| locations | owner can delete their location (end state verified in DB) | QUALIFIED | HTTP 200; remaining=0 |
| locations | cross-tenant location reads follow the public/member policy exactly (no inactive or member-only leakage) | QUALIFIED | tenant B published=true; A reads 0 of 0 B locations (0 active) |
| locations | OWNER-DECISION: no location-scoped scheduling model exists (no location_id on bookings/services) | FINDING | locations carry their own timezone field but nothing in the booking/availability model references a location — recorded as owner decision OD-Q2-1, not implemented |
| sweep | GAP-OWNER-DECISION OD-Q2-2: staff JWT can read followup_tasks via the API although Recovery is owner-only in the product | FINDING | staff read returned the row (title visible) — member-manage policy is broader than the product model |
| sweep | GAP-OWNER-DECISION OD-Q2-3: staff JWT can read waitlist notify_token/contact fields the dashboard projection withholds | FINDING | staff read returned the row; notify_token EXPOSED |
| sweep | GAP-OWNER-DECISION OD-Q2-4: staff JWT can modify another staff member's time off via the API (product model is own-only + owner) | FINDING | staff PATCH affected 1 rows; reason now "Q2 q2b staff tampered" |
| sweep | contrast: staff cannot create services via the API (owner-manage model holds) | QUALIFIED | HTTP 403 new row violates row-level security policy for table "services" |
| sweep | contrast: staff CAN manage their own availability via the API (self-manage model holds) | QUALIFIED | staff PATCH on own row affected 1 rows |
| sweep | contrast: staff cannot modify another staff member's availability via the API | QUALIFIED | staff PATCH on other's row affected 0 rows |
