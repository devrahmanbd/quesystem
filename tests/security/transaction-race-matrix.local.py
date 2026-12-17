"""Transaction race matrix for QUE Phase 01 closeout.

Run with disposable loopback PG* settings against a fully migrated database
(including 20261216110000 and 20261216120000). Every race uses two
connections: the winner's transaction is held open and the contender is
observed blocked on it via pg_blocking_pids before the winner commits.
No timing sleeps decide outcomes; sleeps only poll the blocking observation.
Each case reads back rows, versions, events and work after the race.
"""
import json
from concurrent.futures import ThreadPoolExecutor
from os import environ
from subprocess import Popen, PIPE, run
from uuid import uuid4
from time import monotonic, sleep

host = environ.get("PGHOST", "")
if host not in {"127.0.0.1", "localhost", "::1"} and not host.startswith("/"):
    raise SystemExit("Set PGHOST to the disposable loopback listener or Unix socket.")

(company, owner, manager, staff, service, loc_a, loc_b,
 company_b, owner_b, staff_b, service_b) = (str(uuid4()) for _ in range(11))
day = "current_date + 14"
slot = f"(({day} + time '10:00') AT TIME ZONE 'UTC')"
psql = ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1"]


def query(sql):
    result = run(psql, input=sql, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()


def claims(actor):
    return (f"SET LOCAL request.jwt.claims="
            f"'{{\"sub\":\"{actor}\",\"session_id\":\"{actor}\",\"role\":\"authenticated\"}}';")


def race(first_sql, second_sql, expect_block=True):
    label = f"matrix-{uuid4()}"
    with Popen(psql, stdin=PIPE, stdout=PIPE, stderr=PIPE, text=True) as first:
        first.stdin.write("BEGIN; SET LOCAL statement_timeout='15s'; SELECT pg_backend_pid();\n" + first_sql + "\n")
        first.stdin.flush()
        pid = int(first.stdout.readline())
        receipt = ""
        while not receipt:
            line = first.stdout.readline()
            if not line:
                raise RuntimeError(first.stderr.read())
            receipt = line.strip()
        with ThreadPoolExecutor(max_workers=1) as pool:
            contender = pool.submit(
                run, psql,
                input=f"SET application_name='{label}'; SET statement_timeout='15s';\n" + second_sql,
                capture_output=True, text=True, timeout=18,
            )
            deadline = monotonic() + 5
            waiting = False
            while monotonic() < deadline and not contender.done():
                waiting = query(f"""SELECT EXISTS (SELECT FROM pg_stat_activity
                    WHERE application_name='{label}' AND {pid}=ANY(pg_blocking_pids(pid)))""") == "t"
                if waiting:
                    break
                sleep(0.02)
            if not expect_block:
                # Contender must finish while the winner is still held open.
                result = contender.result(timeout=18)
                first.stdin.write("COMMIT;\n")
                first.stdin.close()
                assert first.wait(timeout=15) == 0, first.stderr.read()
                return receipt, result
            first.stdin.write("COMMIT;\n")
            first.stdin.close()
            assert first.wait(timeout=15) == 0, first.stderr.read()
            result = contender.result(timeout=18)
            assert waiting, result.stderr or "Contender never blocked on the first transaction"
            return receipt, result


def fresh(status="pending", location=None, when=None):
    target = str(uuid4())
    loc = f"'{location}'" if location else "NULL"
    query(f"""INSERT INTO public.bookings(id,company_id,service_id,staff_id,location_id,
      scheduled_at,status,customer_name)
      VALUES ('{target}','{company}','{service}','{staff}',{loc},
      {when or (slot + " + interval '1 day'")},'{status}','Matrix fixture');""")
    return target, query(f"SELECT operation_version FROM public.bookings WHERE id='{target}'")


def transition(actor, target, expected, status, op=None):
    return (f"{claims(actor)} SELECT row_to_json(t) FROM public.transition_booking_for_operator("
            f"'{target}',{expected},'{status}','{op or uuid4()}') t;")


def cancel(actor, target, expected, op=None):
    return (f"{claims(actor)} SELECT row_to_json(t) FROM public.cancel_booking_for_authorized_operator("
            f"'{target}',{expected},'{op or uuid4()}','Matrix cancellation') t;")


def book(name, when, key=None, comp=None, svc=None, prof=None):
    key_sql = f"'{key}'" if key else "NULL"
    return f"""SELECT public.create_public_booking_serialized(
      '{comp or company}', '{svc or service}', '{prof or staff}', NULL, {when}, '{name}',
      NULL, NULL, NULL, 1, _idempotency_key => {key_sql});"""


def txn(statement):
    return f"BEGIN; {statement} COMMIT;"


def state(target):
    return query(f"SELECT status || '|' || operation_version FROM public.bookings WHERE id='{target}'")


def count(sql):
    return query(sql)


try:
    query(f"""
BEGIN;
INSERT INTO auth.users(id,email) VALUES
  ('{owner}','{owner}@example.invalid'), ('{manager}','{manager}@example.invalid'),
  ('{owner_b}','{owner_b}@example.invalid');
INSERT INTO auth.sessions(id,user_id) VALUES
  ('{owner}','{owner}'), ('{manager}','{manager}'), ('{owner_b}','{owner_b}');
INSERT INTO public.companies(id,name,slug,owner_id,timezone,is_published) VALUES
  ('{company}','Matrix A','matrix-{company[:8]}','{owner}','UTC',true),
  ('{company_b}','Matrix B','matrix-{company_b[:8]}','{owner_b}','UTC',true);
INSERT INTO public.user_roles(user_id,role) VALUES
  ('{owner}','owner'), ('{owner_b}','owner') ON CONFLICT DO NOTHING;
INSERT INTO public.locations(id,company_id,name,is_active) VALUES
  ('{loc_a}','{company}','Branch A',true), ('{loc_b}','{company}','Branch B',true);
INSERT INTO public.company_members(company_id,user_id,role,manager_scope,manager_location_id)
VALUES ('{company}','{manager}','manager','location','{loc_a}');
INSERT INTO public.staff_members(id,company_id,display_name,location_id) VALUES
  ('{staff}','{company}','Matrix staff','{loc_a}'),
  ('{staff_b}','{company_b}','Matrix staff B',NULL);
INSERT INTO public.staff_availability(staff_id,weekday,start_time,end_time)
SELECT s, d, '00:00','23:59' FROM unnest(ARRAY['{staff}','{staff_b}']::uuid[]) s,
  generate_series(0,6) d;
INSERT INTO public.services(id,company_id,name,duration_minutes,assignment_mode,assigned_staff_ids) VALUES
  ('{service}','{company}','Matrix service',30,'single',ARRAY['{staff}']::uuid[]),
  ('{service_b}','{company_b}','Matrix service B',30,'single',ARRAY['{staff_b}']::uuid[]);
COMMIT;
""")

    # 1. Opposing lifecycle winner orders (reverse of the assignment harness).
    a, av = fresh()
    _, rejected = race(cancel(owner, a, av), txn(transition(owner, a, av, "confirmed")))
    assert rejected.returncode and "booking_transition_conflict" in rejected.stderr, rejected.stderr
    assert state(a) == f"cancelled|{int(av) + 1}"
    assert count(f"SELECT count(*) FROM public.booking_cancellation_work WHERE booking_id='{a}'") == "1"
    assert count(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id='{a}'") == "1"
    print("Cancel beat confirm; one event, one cancellation work row.")

    a, av = fresh("confirmed")
    _, rejected = race(transition(owner, a, av, "no_show"),
                       txn(transition(owner, a, av, "completed")))
    assert rejected.returncode and "booking_transition_conflict" in rejected.stderr, rejected.stderr
    assert state(a) == f"no_show|{int(av) + 1}"
    assert count(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id='{a}'") == "1"
    print("No-show beat complete; one event, one version increment.")

    a, av = fresh()
    reschedule = (f"{claims(owner)} SELECT row_to_json(t) FROM public.reschedule_booking_for_operator("
                  f"'{a}',{av},{slot} + interval '2 days 1 hour','{uuid4()}') t;")
    _, rejected = race(reschedule, txn(cancel(owner, a, av)))
    assert rejected.returncode and "booking_cancellation_version_conflict" in rejected.stderr, rejected.stderr
    assert state(a) == f"pending|{int(av) + 1}"
    assert count(f"SELECT count(*) FROM public.booking_cancellation_work WHERE booking_id='{a}'") == "0"
    print("Reschedule beat cancel; no cancellation work.")

    # 2. Buffer overlap crossing midnight. A pre-existing 23:15 booking on a
    # 90-minute-buffer service occupies until 01:15 next day; admissions at
    # 00:30 next day must be refused by that buffer, 01:30 must succeed.
    # The contender is observed blocked on the product slot lock for the
    # admission date while an in-flight holder keeps it.
    buffered = str(uuid4())
    query(f"""INSERT INTO public.services(id,company_id,name,duration_minutes,buffer_after_min,
        assignment_mode,assigned_staff_ids)
      VALUES ('{buffered}','{company}','Buffered',30,90,'single',ARRAY['{staff}']::uuid[]);
      INSERT INTO public.bookings(company_id,service_id,staff_id,scheduled_at,status,customer_name)
      VALUES ('{company}','{buffered}','{staff}',
        (({day} + time '23:15') AT TIME ZONE 'UTC'),'confirmed','Late fixture');""")
    after_midnight = f"((({day} + 1) + time '00:30') AT TIME ZONE 'UTC')"
    lock_key = (f"'que:slot:' || '{company}' || ':' || '{staff}' || ':' || "
                f"({day} + 1)::text")
    _, rejected = race(
        f"SELECT pg_advisory_xact_lock(hashtextextended({lock_key},0)); SELECT 'held';",
        txn(book("After midnight", after_midnight)),
    )
    assert rejected.returncode and "no longer available" in rejected.stderr, rejected.stderr
    assert count(f"""SELECT count(*) FROM public.bookings WHERE company_id='{company}'
      AND customer_name='After midnight'""") == "0"
    admitted = json.loads(query(book("After buffer", f"((({day} + 1) + time '01:30') AT TIME ZONE 'UTC')")))
    assert admitted["id"]
    print("Prior-day buffer crossing midnight refused 00:30 admission; 01:30 admitted.")

    # 3. Admission racing staff/service assignment edits.
    when = f"{slot} + interval '5 hours'"
    _, rejected = race(
        f"UPDATE public.staff_members SET is_active=false WHERE id='{staff}' RETURNING to_json(id);",
        txn(book("Deactivated staff", when)),
    )
    assert rejected.returncode and "available" in rejected.stderr, rejected.stderr
    assert count(f"SELECT count(*) FROM public.bookings WHERE company_id='{company}' AND customer_name='Deactivated staff'") == "0"
    query(f"UPDATE public.staff_members SET is_active=true WHERE id='{staff}';")
    print("Staff deactivation beat admission; no booking row.")

    # Availability rows are not locked by admission: an admission that
    # serializes before the removal commits legitimately uses the old
    # window. The invariant is one booking, then refusal after removal.
    when = f"{slot} + interval '6 hours'"
    _, removed = race(
        book("Before removal", when),
        f"""DELETE FROM public.staff_availability WHERE staff_id='{staff}'
            AND weekday=extract(dow FROM {day});""",
        expect_block=False,
    )
    assert removed.returncode == 0, removed.stderr
    assert count(f"SELECT count(*) FROM public.bookings WHERE company_id='{company}' AND customer_name='Before removal'") == "1"
    refused = run(psql, input=book("No availability", f"{slot} + interval '7 hours'"),
                  capture_output=True, text=True)
    assert refused.returncode and "available" in refused.stderr, refused.stderr
    assert count(f"SELECT count(*) FROM public.bookings WHERE company_id='{company}' AND customer_name='No availability'") == "0"
    query(f"""INSERT INTO public.staff_availability(staff_id,weekday,start_time,end_time)
      VALUES ('{staff}',extract(dow FROM {day}),'00:00','23:59');""")
    print("Admission serialized before availability removal; later admission refused.")

    # 4. Manager location-scope change racing a booking mutation, both orders.
    a, av = fresh(location=loc_a)
    _, rejected = race(
        f"""UPDATE public.company_members SET manager_location_id='{loc_b}'
            WHERE company_id='{company}' AND user_id='{manager}' RETURNING to_json(user_id);""",
        txn(transition(manager, a, av, "confirmed")),
    )
    assert rejected.returncode and "booking_transition_forbidden" in rejected.stderr, rejected.stderr
    assert state(a) == f"pending|{av}"
    assert count(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id='{a}'") == "0"
    print("Scope move to Branch B beat Manager mutation at Branch A; no event.")
    query(f"""UPDATE public.company_members SET manager_location_id='{loc_a}'
      WHERE company_id='{company}' AND user_id='{manager}';""")

    a, av = fresh(location=loc_a)
    _, moved = race(
        transition(manager, a, av, "confirmed"),
        f"""UPDATE public.company_members SET manager_location_id='{loc_b}'
            WHERE company_id='{company}' AND user_id='{manager}';""",
    )
    assert moved.returncode == 0, moved.stderr
    assert state(a) == f"confirmed|{int(av) + 1}"
    assert query(f"""SELECT manager_location_id FROM public.company_members
      WHERE company_id='{company}' AND user_id='{manager}'""") == loc_b
    print("Manager mutation beat scope move; both applied exactly once.")
    query(f"""UPDATE public.company_members SET manager_location_id='{loc_a}'
      WHERE company_id='{company}' AND user_id='{manager}';""")

    # 5. Cross-tenant concurrency: tenant B admission completes while tenant
    # A's slot lock for the same instant is held; then A admits too.
    when = f"{slot} + interval '2 days'"
    lock_key = f"'que:slot:' || '{company}' || ':' || '{staff}' || ':' || ({day} + 2)::text"
    _, admitted_b = race(
        f"SELECT pg_advisory_xact_lock(hashtextextended({lock_key},0)); SELECT 'held';",
        txn(book("Tenant B", when, comp=company_b, svc=service_b, prof=staff_b)),
        expect_block=False,
    )
    assert admitted_b.returncode == 0, admitted_b.stderr
    admitted_a = json.loads(query(book("Tenant A", when)))
    assert admitted_a["id"] != json.loads(admitted_b.stdout)["id"]
    print("Cross-tenant admissions at one instant both persisted, unblocked.")

    # 6/10. Recovery refill vs direct admission. The offer is advisory: a
    # direct admission can take the slot, and serialized admission decides.
    def offered_entry(when):
        cancelled, _ = fresh("confirmed", when=when)
        query(f"UPDATE public.bookings SET status='cancelled' WHERE id='{cancelled}';")
        entry = str(uuid4())
        query(f"""INSERT INTO public.waitlist(id,company_id,service_id,staff_id,customer_name,customer_email)
          VALUES ('{entry}','{company}','{service}','{staff}','Waiter','{entry}@example.invalid');""")
        result = json.loads(query(f"""SELECT public.offer_waitlist_slot('{entry}','{cancelled}',
          '{company}','in_app',NULL,'{entry}@example.invalid','que','matrix-{entry}','{{}}',
          now() + interval '15 minutes')"""))
        assert result["offered"] is True, result
        return cancelled, entry

    when = f"{slot} + interval '3 days'"
    cancelled, entry = offered_entry(when)
    refill = book("Refill", when, key=f"waitlist:{entry}")
    _, rejected = race(refill, txn(book("Direct public", when)))
    assert rejected.returncode and "no longer available" in rejected.stderr, rejected.stderr
    assert count(f"""SELECT count(*) FROM public.bookings WHERE company_id='{company}'
      AND scheduled_at={when} AND status NOT IN ('cancelled','no_show')""") == "1"
    print("Recovery refill beat direct public admission; one live booking.")

    when = f"{slot} + interval '3 days 1 hour'"
    cancelled, entry = offered_entry(when)
    operator = (f"{claims(owner)} SELECT public.admit_booking_for_operator("
                f"'{company}','{service}','{staff}',{when},'Direct operator',NULL,NULL,NULL,1,"
                f"'{{}}','{uuid4()}');")
    _, rejected = race(book("Refill", when, key=f"waitlist:{entry}"), txn(operator))
    assert rejected.returncode and "operator_booking_slot_conflict" in rejected.stderr, rejected.stderr
    assert count(f"""SELECT count(*) FROM public.bookings WHERE company_id='{company}'
      AND scheduled_at={when} AND status NOT IN ('cancelled','no_show')""") == "1"
    print("Recovery refill beat operator direct admission; one live booking.")

    when = f"{slot} + interval '3 days 2 hours'"
    cancelled, entry = offered_entry(when)
    _, rejected = race(book("Direct public", when),
                       txn(book("Refill", when, key=f"waitlist:{entry}")))
    assert rejected.returncode and "no longer available" in rejected.stderr, rejected.stderr
    assert count(f"""SELECT count(*) FROM public.bookings WHERE company_id='{company}'
      AND scheduled_at={when} AND status NOT IN ('cancelled','no_show')""") == "1"
    print("Direct admission beat refill: advisory offer did not reserve the slot.")

    # 7. Waitlist expiry/requeue racing acceptance (exact app statements).
    # Acceptance = serialized admission + entry flip to booked. Expiry =
    # unconditional requeue update. Either order leaves exactly one booking;
    # an expiry overwrite is repaired by the F7 reconciliation flip.
    for order in (0, 1):
        when = f"{slot} + interval '{4 + order} days'"
        cancelled, entry = offered_entry(when)
        accept = (book("Accepted", when, key=f"waitlist:{entry}") + f"""
          UPDATE public.waitlist SET status='booked', offer_expires_at=NULL,
            offered_booking_id=NULL WHERE id='{entry}' RETURNING to_json(id);""")
        expire = (f"""UPDATE public.waitlist SET status='waiting', offer_expires_at=NULL,
            offered_booking_id=NULL WHERE id='{entry}' RETURNING to_json(id);""")
        if order == 0:
            race(expire, txn(accept))
        else:
            race(accept, txn(expire))
        assert count(f"""SELECT count(*) FROM public.bookings WHERE company_id='{company}'
          AND idempotency_key='waitlist:{entry}' AND status NOT IN ('cancelled','no_show')""") == "1"
        # F7 repair flip (sweep reconciliation) converges the entry.
        query(f"""UPDATE public.waitlist SET status='booked', offer_expires_at=NULL,
            offered_booking_id=NULL WHERE id='{entry}'
            AND EXISTS (SELECT 1 FROM public.bookings WHERE company_id='{company}'
              AND idempotency_key='waitlist:{entry}' AND status NOT IN ('cancelled','no_show'));""")
        assert query(f"SELECT status FROM public.waitlist WHERE id='{entry}'") == "booked"
        print(f"Expiry vs acceptance (order {order}): one booking, entry converged to booked.")

    # 8. Cancellation capture racing sweep offer for the same instant.
    when = f"{slot} + interval '6 days'"
    prior, _ = fresh("confirmed", when=when)
    query(f"UPDATE public.bookings SET status='cancelled' WHERE id='{prior}';")
    live, live_v = fresh("confirmed", when=when)
    entry = str(uuid4())
    query(f"""INSERT INTO public.waitlist(id,company_id,service_id,staff_id,customer_name,customer_email)
      VALUES ('{entry}','{company}','{service}','{staff}','Capture waiter','{entry}@example.invalid');""")
    offer = (f"""SELECT public.offer_waitlist_slot('{entry}','{prior}','{company}','in_app',NULL,
      '{entry}@example.invalid','que','matrix-{entry}','{{}}',now() + interval '15 minutes');""")
    _, sweep = race(cancel(owner, live, live_v), txn(offer), expect_block=False)
    assert sweep.returncode == 0, sweep.stderr
    assert json.loads(sweep.stdout) == {"offered": False, "reason": "slot_taken"}, sweep.stdout
    assert count(f"SELECT count(*) FROM public.released_slots WHERE booking_id='{live}' AND status='open'") == "1"
    result = json.loads(query(offer))
    assert result["offered"] is True, result
    assert query(f"SELECT status FROM public.waitlist WHERE id='{entry}'") == "notified"
    print("Capture racing sweep: no offer while live, one released row, offer after commit.")

    # 9. Manual offer vs sweep, manual held first (sweep-first deadlock
    # regression lives in recovery-offer-concurrency.local.py).
    when = f"{slot} + interval '7 days'"
    cancelled, _ = fresh("confirmed", when=when)
    query(f"UPDATE public.bookings SET status='cancelled' WHERE id='{cancelled}';")
    manual_entry, sweep_entry = str(uuid4()), str(uuid4())
    query(f"""INSERT INTO public.waitlist(id,company_id,service_id,customer_name,customer_email) VALUES
      ('{manual_entry}','{company}','{service}','Manual','{manual_entry}@example.invalid'),
      ('{sweep_entry}','{company}','{service}','Sweep','{sweep_entry}@example.invalid');""")
    manual = (f"{claims(owner)} SELECT public.manual_waitlist_offer_core("
              f"'{cancelled}','{manual_entry}','{uuid4()}','{owner}');")
    sweep = (f"""SELECT public.offer_waitlist_slot('{sweep_entry}','{cancelled}','{company}',
      'in_app',NULL,'{sweep_entry}@example.invalid','que','matrix-{sweep_entry}','{{}}',
      now() + interval '15 minutes');""")
    receipt, sweep_result = race(manual, txn(sweep))
    assert json.loads(receipt)["offered"] is True, receipt
    assert sweep_result.returncode == 0, sweep_result.stderr
    assert json.loads(sweep_result.stdout)["offered"] is False, sweep_result.stdout
    assert count(f"""SELECT count(*) FROM public.waitlist WHERE company_id='{company}'
      AND status='notified' AND offered_booking_id='{cancelled}'""") == "1"
    assert count(f"""SELECT count(*) FROM public.reminders WHERE booking_id='{cancelled}'
      AND wave_key='waitlist_offer'""") == "1"
    assert count(f"""SELECT count(*) FROM public.released_slots WHERE booking_id='{cancelled}'
      AND status='offered' AND offered_waitlist_entry_id='{manual_entry}'""") == "1"
    print("Manual offer beat sweep; one notified entry, reminder and release claim.")

    print("TRANSACTION_RACE_MATRIX_OK")
finally:
    query(f"UPDATE public.companies SET is_published=false WHERE id IN ('{company}','{company_b}');")
