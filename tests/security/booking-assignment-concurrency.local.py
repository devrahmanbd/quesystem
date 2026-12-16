"""Run with disposable PG* connection settings. Seeds and removes one test tenant."""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from os import environ
from subprocess import Popen, PIPE, run
from uuid import uuid4
from time import monotonic, sleep

host = environ.get("PGHOST", "")
if host not in {"127.0.0.1", "localhost", "::1"} and not host.startswith("/"):
    raise SystemExit("Set PGHOST to the disposable loopback listener or Unix socket.")

company, owner, professional_a, professional_b, service = (str(uuid4()) for _ in range(5))
day = "current_date + 14"
slot = f"(({day} + time '10:00') AT TIME ZONE 'UTC')"
psql = ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1"]


def query(sql):
    result = run(psql, input=sql, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()


def book(name, staff=None, when=slot, key=None):
    staff_sql = f"'{staff}'::uuid" if staff else "NULL"
    key_sql = f"'{key}'" if key else "NULL"
    return f"""
SELECT public.create_public_booking_serialized(
  '{company}', '{service}', {staff_sql}, NULL, {when}, '{name}',
  NULL, NULL, NULL, 1, _idempotency_key => {key_sql}
);
"""


def race(first_sql, second_sql):
    label = f"admission-{uuid4()}"
    with Popen(psql, stdin=PIPE, stdout=PIPE, stderr=PIPE, text=True) as first:
        first.stdin.write("BEGIN; SET LOCAL statement_timeout='15s'; SELECT pg_backend_pid();\n" + first_sql + "\n")
        first.stdin.flush()
        pid = int(first.stdout.readline())
        receipt = first.stdout.readline().strip()
        if not receipt:
            raise RuntimeError(first.stderr.read())
        with ThreadPoolExecutor(max_workers=1) as pool:
            contender = pool.submit(
                run, psql, input=f"SET application_name='{label}'; SET statement_timeout='15s';\n" + second_sql,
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
            first.stdin.write("COMMIT;\n")
            first.stdin.close()
            assert first.wait(timeout=15) == 0, first.stderr.read()
            result = contender.result(timeout=18)
            assert waiting, result.stderr or "Contender never blocked on the first transaction"
            return json.loads(receipt), result


try:
    query(f"""
BEGIN;
INSERT INTO auth.users(id, email) VALUES ('{owner}', '{owner}@example.invalid');
INSERT INTO public.companies(id, name, slug, owner_id, timezone, is_published)
VALUES ('{company}', 'Round robin race', 'race-{company[:8]}', '{owner}', 'UTC', true);
INSERT INTO public.staff_members(id, company_id, display_name) VALUES
  ('{professional_a}', '{company}', 'Available'), ('{professional_b}', '{company}', 'Unavailable');
INSERT INTO public.staff_availability(staff_id, weekday, start_time, end_time) VALUES
  ('{professional_a}', extract(dow FROM {day}), '09:00', '12:00'),
  ('{professional_b}', extract(dow FROM {day}), '13:00', '15:00');
INSERT INTO public.services(id, company_id, name, duration_minutes, assignment_mode, assigned_staff_ids)
VALUES ('{service}', '{company}', 'Round robin', 30, 'round_robin',
        ARRAY['{professional_a}', '{professional_b}']::uuid[]);
COMMIT;
""")
    _, rejected = race(book("Winner"), book("Contender"))
    assert rejected.returncode and "That time is no longer available." in rejected.stderr, rejected.stderr

    actual = query(f"""
SELECT count(*) = 1 AND bool_and(staff_id = '{professional_a}'
  AND assigned_staff_ids = ARRAY['{professional_a}']::uuid[])
FROM public.bookings WHERE company_id = '{company}' AND service_id = '{service}';
""")
    if actual != "t":
        raise RuntimeError("The race persisted an invalid assignment or booking count.")
    print("Concurrent public round-robin left one booking with the available professional.")
    at_eleven = f"{slot} + interval '1 hour'"
    at_thirteen = f"{slot} + interval '3 hours'"
    key = str(uuid4())
    original, replay = race(
        book("Replay", professional_a, at_eleven, key),
        book("Replay", professional_a, at_eleven, key),
    )
    assert replay.returncode == 0 and json.loads(replay.stdout)["id"] == original["id"], replay.stderr
    assert query(f"SELECT count(*) FROM public.bookings WHERE company_id='{company}' AND idempotency_key='{key}'") == "1"
    print("Identical concurrent key replay returned the original booking and persisted one row.")

    key = str(uuid4())
    first, rejected = race(
        book("Original identity", professional_a, f"{slot} + interval '90 minutes'", key),
        book("Different identity", professional_b, at_thirteen, key),
    )
    assert rejected.returncode and "Idempotency key already used" in rejected.stderr, rejected.stderr
    assert query(f"SELECT count(*) FROM public.bookings WHERE company_id='{company}' AND idempotency_key='{key}'") == "1"
    print("Different staff and time with the same key returned a deterministic conflict and one row.")

    query(f"UPDATE public.services SET assignment_mode='single' WHERE id='{service}';")
    _, rejected = race(
        book("Single winner", professional_b, at_thirteen),
        book("Single contender", professional_b, at_thirteen),
    )
    assert rejected.returncode and "That time is no longer available." in rejected.stderr, rejected.stderr
    assert query(f"SELECT count(*) FROM public.bookings WHERE company_id='{company}' AND scheduled_at={at_thirteen}") == "1"
    print("Concurrent single-professional requests persisted one booking.")

    query(f"""INSERT INTO auth.sessions(id,user_id) VALUES ('{owner}','{owner}');
      INSERT INTO public.user_roles(user_id,role) VALUES ('{owner}','owner') ON CONFLICT DO NOTHING;""")
    claims = f"""SET LOCAL request.jwt.claims='{{"sub":"{owner}","session_id":"{owner}","role":"authenticated"}}';"""
    overlap = f"{slot} + interval '4 hours'"
    operator = f"""BEGIN; {claims} SELECT public.admit_booking_for_operator(
      '{company}','{service}','{professional_b}',{overlap},'Operator',NULL,NULL,NULL,1,
      '{{}}','{uuid4()}'); COMMIT;"""
    _, rejected = race(book("Public winner", professional_b, overlap), operator)
    assert rejected.returncode and "operator_booking_slot_conflict" in rejected.stderr, rejected.stderr
    assert query(f"SELECT count(*) FROM public.bookings WHERE company_id='{company}' AND scheduled_at={overlap}") == "1"
    print("Public admission beat operator admission and persisted one booking.")

    booking_id = first["id"]
    version = query(f"SELECT operation_version FROM public.bookings WHERE id='{booking_id}'")
    operation = str(uuid4())
    confirm = f"""{claims}
      SELECT row_to_json(t) FROM public.transition_booking_for_operator(
        '{booking_id}',{version},'confirmed','{operation}') t;"""
    cancel = f"""BEGIN; {claims}
      SELECT row_to_json(t) FROM public.cancel_booking_for_authorized_operator(
        '{booking_id}',{version},'{uuid4()}','Race cancellation') t; COMMIT;"""
    confirmed, rejected = race(confirm, cancel)
    assert rejected.returncode and "booking_cancellation_version_conflict" in rejected.stderr, rejected.stderr
    assert confirmed["operation_version"] == int(version) + 1
    assert query(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE operation_id='{operation}'") == "1"
    assert query(f"SELECT count(*) FROM public.booking_cancellation_work WHERE booking_id='{booking_id}'") == "0"
    print("Confirm beat cancel; one version increment, one event, no cancellation work.")

    def transaction(statement):
        return f"BEGIN; {claims} {statement} COMMIT;"

    def transition(target, expected, status, op):
        return f"""SELECT row_to_json(t) FROM public.transition_booking_for_operator(
          '{target}',{expected},'{status}','{op}') t;"""

    def fresh(status):
        target = str(uuid4())
        query(f"""INSERT INTO public.bookings(id,company_id,service_id,staff_id,
          scheduled_at,status,customer_name)
          VALUES ('{target}','{company}','{service}','{professional_a}',
          {slot} + interval '1 day','{status}','Lifecycle fixture');""")
        return target, query(f"SELECT operation_version FROM public.bookings WHERE id='{target}'")

    target, expected = fresh("pending")
    op = str(uuid4())
    command = transition(target, expected, "confirmed", op)
    won, repeated = race(claims + command, transaction(command))
    assert repeated.returncode == 0 and json.loads(repeated.stdout) == won, repeated.stderr
    assert query(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE operation_id='{op}'") == "1"
    print("Concurrent same-actor operation replay returned one transition and one event.")

    target, expected = fresh("confirmed")
    op = str(uuid4())
    won, rejected = race(
        claims + transition(target, expected, "completed", op),
        transaction(transition(target, expected, "no_show", str(uuid4()))),
    )
    assert rejected.returncode and "booking_transition_conflict" in rejected.stderr, rejected.stderr
    assert won["operation_version"] == int(expected) + 1 and won["status"] == "completed"
    assert query(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE operation_id='{op}'") == "1"
    print("Complete beat no-show with a stale-version conflict and one event.")

    for winner in ("confirm", "cancel"):
        target, expected = fresh("pending")
        op = str(uuid4())
        if winner == "confirm":
            command = transition(target, expected, "confirmed", op)
        else:
            command = f"""SELECT row_to_json(t) FROM public.cancel_booking_for_authorized_operator(
              '{target}',{expected},'{op}','Race cancellation') t;"""
        reschedule = f"""SELECT row_to_json(t) FROM public.reschedule_booking_for_operator(
          '{target}',{expected},{slot} + interval '15 minutes','{uuid4()}') t;"""
        won, rejected = race(claims + command, transaction(reschedule))
        assert rejected.returncode and "booking_reschedule_conflict" in rejected.stderr, rejected.stderr
        assert won["operation_version"] == int(expected) + 1
        assert query(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE operation_id='{op}'") == "1"
        work_count = query(f"""SELECT count(*) FROM public.booking_cancellation_work w
          JOIN public.booking_lifecycle_events e ON e.id=w.lifecycle_event_id
          WHERE w.booking_id='{target}' AND w.operation_id=e.operation_id AND e.operation_id='{op}'""")
        assert work_count == ("1" if winner == "cancel" else "0")
        print(f"{winner} beat reschedule; one event and {work_count} linked cancellation work row(s).")

    collective = str(uuid4())
    query(f"""UPDATE public.staff_availability SET end_time='17:00' WHERE staff_id='{professional_a}';
      INSERT INTO public.services(id,company_id,name,duration_minutes,assignment_mode,assigned_staff_ids)
      VALUES ('{collective}','{company}','Collective',30,'collective',
        ARRAY['{professional_a}','{professional_b}']::uuid[]);""")
    instant = f"{slot} + interval '4 hours 30 minutes'"
    collective_book = f"""SELECT public.create_public_booking_serialized(
      '{company}','{collective}',NULL,ARRAY['{professional_a}','{professional_b}']::uuid[],
      {instant},'Collective winner',NULL,NULL,NULL,1);"""
    won, rejected = race(collective_book, book("Parallel single", professional_b, instant))
    assert rejected.returncode and "That time is no longer available." in rejected.stderr, rejected.stderr
    assert query(f"""SELECT count(*)=1 AND bool_and(
      assigned_staff_ids @> ARRAY['{professional_a}','{professional_b}']::uuid[])
      FROM public.bookings WHERE company_id='{company}' AND scheduled_at={instant}""") == "t"
    print("Collective beat single-professional contention and persisted both assignments.")

    _, rejected = race(
        f"""UPDATE public.services SET assigned_staff_ids=ARRAY['{professional_b}']::uuid[]
          WHERE id='{service}' RETURNING to_json(id);""",
        book("Removed service assignment", professional_a, f"{slot} + interval '2 hours'"),
    )
    assert rejected.returncode and "available" in rejected.stderr, rejected.stderr
    assert query(f"SELECT count(*) FROM public.bookings WHERE company_id='{company}' AND customer_name='Removed service assignment'") == "0"
    print("Committed service assignment change denied admission with no booking.")

    manager = str(uuid4())
    target, expected = fresh("pending")
    query(f"""INSERT INTO auth.users(id,email) VALUES ('{manager}','{manager}@example.invalid');
      INSERT INTO auth.sessions(id,user_id) VALUES ('{manager}','{manager}');
      INSERT INTO public.company_members(company_id,user_id,role,manager_scope)
      VALUES ('{company}','{manager}','manager','company');""")
    _, rejected = race(
        f"""DELETE FROM public.company_members WHERE company_id='{company}'
          AND user_id='{manager}' RETURNING to_json(user_id);""",
        f"""BEGIN; {claims.replace(owner, manager)}
          {transition(target, expected, "confirmed", str(uuid4()))} COMMIT;""",
    )
    assert rejected.returncode and "booking_transition_forbidden" in rejected.stderr, rejected.stderr
    assert query(f"SELECT operation_version FROM public.bookings WHERE id='{target}'") == expected
    assert query(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id='{target}'") == "0"
    print("Manager membership removal beat authorization; no version change or event.")

    worker = str(uuid4())
    query(f"""INSERT INTO auth.users(id,email) VALUES ('{worker}','{worker}@example.invalid');
      INSERT INTO auth.sessions(id,user_id) VALUES ('{worker}','{worker}');
      INSERT INTO public.company_members(company_id,user_id,role) VALUES ('{company}','{worker}','staff');
      INSERT INTO public.user_roles(user_id,role) VALUES ('{worker}','staff') ON CONFLICT DO NOTHING;
      UPDATE public.staff_members SET user_id='{worker}' WHERE id='{professional_a}';""")
    for change in (
        f"""DELETE FROM public.company_members WHERE company_id='{company}'
          AND user_id='{worker}' RETURNING to_json(user_id);""",
        f"""UPDATE public.staff_members SET user_id=NULL WHERE id='{professional_a}' RETURNING to_json(id);""",
    ):
        target, expected = fresh("pending")
        _, rejected = race(change, f"""BEGIN; {claims.replace(owner, worker)}
          {transition(target, expected, "confirmed", str(uuid4()))} COMMIT;""")
        assert rejected.returncode and "booking_transition_forbidden" in rejected.stderr, rejected.stderr
        assert query(f"SELECT operation_version FROM public.bookings WHERE id='{target}'") == expected
        assert query(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id='{target}'") == "0"
        query(f"""INSERT INTO public.company_members(company_id,user_id,role)
          VALUES ('{company}','{worker}','staff') ON CONFLICT DO NOTHING;""")
    print("Staff membership removal and staff unlink each beat authorization with zero events.")

    delegated_role = str(uuid4())
    target, expected = fresh("pending")
    query(f"""INSERT INTO public.custom_roles(id,company_id,name)
      VALUES ('{delegated_role}','{company}','Race delegate');
      INSERT INTO public.custom_role_permissions(custom_role_id,permission_key)
      VALUES ('{delegated_role}','bookings.edit');
      INSERT INTO public.user_custom_roles(custom_role_id,user_id)
      VALUES ('{delegated_role}','{worker}');""")
    _, rejected = race(
        f"""DELETE FROM public.user_custom_roles WHERE custom_role_id='{delegated_role}'
          AND user_id='{worker}' RETURNING to_json(user_id);""",
        f"""BEGIN; {claims.replace(owner, worker)}
          {transition(target, expected, "confirmed", str(uuid4()))} COMMIT;""",
    )
    assert rejected.returncode and "booking_transition_forbidden" in rejected.stderr, rejected.stderr
    assert query(f"SELECT operation_version FROM public.bookings WHERE id='{target}'") == expected
    assert query(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE booking_id='{target}'") == "0"
    print("Delegated-grant revocation beat authorization; no version change or event.")


    plan = str(uuid4())
    cap = int(query(f"""SELECT count(*)+1 FROM public.bookings
      WHERE company_id='{company}' AND status NOT IN ('cancelled','no_show')
      AND created_at >= date_trunc('month',now())"""))
    query(f"""UPDATE public.staff_availability SET end_time='17:00' WHERE staff_id='{professional_b}';
      INSERT INTO public.plans(id,code,name,max_bookings_per_month)
      VALUES ('{plan}','race-{plan[:8]}','Race quota',{cap});
      INSERT INTO public.subscriptions(company_id,plan_id,status) VALUES ('{company}','{plan}','active');""")
    _, rejected = race(
        book("Last quota seat", professional_b, f"{slot} + interval '5 hours'"),
        book("Over quota", professional_b, f"{slot} + interval '6 hours'"),
    )
    assert rejected.returncode and "Plan limit reached for bookings this month." in rejected.stderr, rejected.stderr
    assert query(f"""SELECT count(*) FROM public.bookings
      WHERE company_id='{company}' AND status NOT IN ('cancelled','no_show')
      AND created_at >= date_trunc('month',now())""") == str(cap)
    print("Admissions at distinct times serialized at the current-month quota boundary.")

    if "--operation-collision" in sys.argv:
        first_target, first_version = fresh("pending")
        other_target, other_version = fresh("pending")
        op = str(uuid4())
        _, rejected = race(
            claims + transition(first_target, first_version, "confirmed", op),
            transaction(transition(other_target, other_version, "confirmed", op)),
        )
        assert query(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE operation_id='{op}'") == "1"
        assert query(f"SELECT operation_version FROM public.bookings WHERE id='{other_target}'") == other_version
        assert rejected.returncode and "booking_transition_operation_conflict" in rejected.stderr, rejected.stderr

finally:
    # The booking owns immutable communication records. Retire the
    # synthetic tenant and let disposal remove its entire database.
    query(f"UPDATE public.companies SET is_published = false WHERE id = '{company}';")
