"""Lifecycle operation-ID identity regression (20261216120000).

Run with disposable loopback PG* settings against a fully migrated database.
One client operation ID names exactly one (booking, actor, payload):
same identity replays the original result with no new event/version/work;
any conflicting reuse answers the deliberate booking_*_operation_conflict
(23505), never the raw booking_lifecycle_events_operation_id_key error, and
never reveals another actor's result. Races use two connections with the
winner held open and the contender observed blocked on it (pg_blocking_pids),
not timing sleeps.
"""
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

company, owner, manager, staff, service = (str(uuid4()) for _ in range(5))
slot = "((current_date + 14 + time '10:00') AT TIME ZONE 'UTC')"
psql = ["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1"]


def query(sql):
    result = run(psql, input=sql, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()


def claims(actor):
    return (f"SET LOCAL request.jwt.claims="
            f"'{{\"sub\":\"{actor}\",\"session_id\":\"{actor}\",\"role\":\"authenticated\"}}';")


def race(first_sql, second_sql):
    """Hold the winner's transaction open; contender must block on it."""
    label = f"opid-{uuid4()}"
    with Popen(psql, stdin=PIPE, stdout=PIPE, stderr=PIPE, text=True) as first:
        first.stdin.write("BEGIN; SET LOCAL statement_timeout='15s'; SELECT pg_backend_pid();\n" + first_sql + "\n")
        first.stdin.flush()
        pid = int(first.stdout.readline())
        receipt = first.stdout.readline().strip()
        if not receipt:
            raise RuntimeError(first.stderr.read())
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
            first.stdin.write("COMMIT;\n")
            first.stdin.close()
            assert first.wait(timeout=15) == 0, first.stderr.read()
            result = contender.result(timeout=18)
            assert waiting, result.stderr or "Contender never blocked on the first transaction"
            return json.loads(receipt), result


def fresh(status="pending"):
    target = str(uuid4())
    query(f"""INSERT INTO public.bookings(id,company_id,service_id,staff_id,
      scheduled_at,status,customer_name)
      VALUES ('{target}','{company}','{service}','{staff}',
      {slot} + interval '1 day','{status}','Identity fixture');""")
    return target, query(f"SELECT operation_version FROM public.bookings WHERE id='{target}'")


def transition(actor, target, expected, status, op):
    return (f"{claims(actor)} SELECT row_to_json(t) FROM public.transition_booking_for_operator("
            f"'{target}',{expected},'{status}','{op}') t;")


def cancel(actor, target, expected, op, reason="Identity cancellation"):
    return (f"{claims(actor)} SELECT row_to_json(t) FROM public.cancel_booking_for_authorized_operator("
            f"'{target}',{expected},'{op}','{reason}') t;")


def reschedule(actor, target, expected, when, op):
    return (f"{claims(actor)} SELECT row_to_json(t) FROM public.reschedule_booking_for_operator("
            f"'{target}',{expected},{when},'{op}') t;")


def txn(statement):
    return f"BEGIN; {statement} COMMIT;"


def state(target):
    return query(f"""SELECT status || '|' || operation_version FROM public.bookings
      WHERE id='{target}'""")


def events(op):
    return query(f"SELECT count(*) FROM public.booking_lifecycle_events WHERE operation_id='{op}'")


def work(target):
    return query(f"SELECT count(*) FROM public.booking_cancellation_work WHERE booking_id='{target}'")


def assert_conflict(result, message):
    assert result.returncode, "conflicting reuse unexpectedly succeeded"
    assert message in result.stderr, result.stderr
    assert "booking_lifecycle_events_operation_id_key" not in result.stderr, result.stderr
    assert "duplicate key" not in result.stderr, result.stderr


try:
    query(f"""
BEGIN;
INSERT INTO auth.users(id,email) VALUES
  ('{owner}','{owner}@example.invalid'), ('{manager}','{manager}@example.invalid');
INSERT INTO auth.sessions(id,user_id) VALUES ('{owner}','{owner}'), ('{manager}','{manager}');
INSERT INTO public.companies(id,name,slug,owner_id,timezone,is_published)
VALUES ('{company}','Operation identity','opid-{company[:8]}','{owner}','UTC',true);
INSERT INTO public.user_roles(user_id,role) VALUES ('{owner}','owner') ON CONFLICT DO NOTHING;
INSERT INTO public.company_members(company_id,user_id,role,manager_scope)
VALUES ('{company}','{manager}','manager','company');
INSERT INTO public.staff_members(id,company_id,display_name) VALUES ('{staff}','{company}','Identity staff');
INSERT INTO public.staff_availability(staff_id,weekday,start_time,end_time)
SELECT '{staff}', day, '09:00','17:00' FROM generate_series(0,6) day;
INSERT INTO public.services(id,company_id,name,duration_minutes,assignment_mode,assigned_staff_ids)
VALUES ('{service}','{company}','Identity service',30,'single',ARRAY['{staff}']::uuid[]);
COMMIT;
""")

    # Cross-booking reuse, both winner orders, same actor.
    for order in (0, 1):
        a, av = fresh()
        b, bv = fresh()
        op = str(uuid4())
        pair = [(a, av), (b, bv)]
        winner, loser = pair[order], pair[1 - order]
        _, rejected = race(
            transition(owner, winner[0], winner[1], "confirmed", op),
            txn(transition(owner, loser[0], loser[1], "confirmed", op)),
        )
        assert_conflict(rejected, "booking_transition_operation_conflict")
        assert events(op) == "1"
        assert state(winner[0]) == f"confirmed|{int(winner[1]) + 1}"
        assert state(loser[0]) == f"pending|{loser[1]}"
        print(f"Cross-booking operation reuse (winner {order}) conflicted deliberately; loser unchanged.")

    # Cross-function reuse racing: cancel wins, transition with same ID loses.
    a, av = fresh()
    b, bv = fresh()
    op = str(uuid4())
    _, rejected = race(
        cancel(owner, a, av, op),
        txn(transition(owner, b, bv, "confirmed", op)),
    )
    assert_conflict(rejected, "booking_transition_operation_conflict")
    assert events(op) == "1" and work(a) == "1" and work(b) == "0"
    assert state(b) == f"pending|{bv}"
    print("Cancel vs transition operation reuse conflicted; one event, one work row.")

    # Same booking/actor/payload replay, concurrent and sequential.
    a, av = fresh()
    op = str(uuid4())
    won, replay = race(
        transition(owner, a, av, "confirmed", op),
        txn(transition(owner, a, av, "confirmed", op)),
    )
    assert replay.returncode == 0 and json.loads(replay.stdout) == won, replay.stderr
    again = run(psql, input=txn(transition(owner, a, av, "confirmed", op)),
                capture_output=True, text=True)
    assert again.returncode == 0 and json.loads(again.stdout) == won, again.stderr
    assert events(op) == "1" and state(a) == f"confirmed|{int(av) + 1}"
    print("Same-actor identical replay returned the original result; one event, one version.")

    # Same booking/actor, different payload: deliberate conflict, no mutation.
    for label, statement, message in (
        ("transition status", transition(owner, a, av, "completed", op),
         "booking_transition_operation_conflict"),
        ("cancel command", cancel(owner, a, av, op),
         "booking_cancellation_operation_conflict"),
        ("reschedule command",
         reschedule(owner, a, av, f"{slot} + interval '2 days'", op),
         "booking_reschedule_operation_conflict"),
    ):
        result = run(psql, input=txn(statement), capture_output=True, text=True)
        assert_conflict(result, message)
        assert events(op) == "1" and state(a) == f"confirmed|{int(av) + 1}" and work(a) == "0"
        print(f"Same operation ID with different {label} conflicted; booking unchanged.")

    # Cancel replay identity includes the reason.
    a, av = fresh()
    op = str(uuid4())
    won, replay = race(
        cancel(owner, a, av, op, "First reason"),
        txn(cancel(owner, a, av, op, "First reason")),
    )
    assert replay.returncode == 0 and json.loads(replay.stdout) == won, replay.stderr
    result = run(psql, input=txn(cancel(owner, a, av, op, "Other reason")),
                 capture_output=True, text=True)
    assert_conflict(result, "booking_cancellation_operation_conflict")
    assert events(op) == "1" and work(a) == "1"
    print("Cancel replay returned original work; different reason conflicted; one work row.")

    # Reschedule replay identity includes the target instant.
    a, av = fresh("confirmed")
    op = str(uuid4())
    target_time = f"{slot} + interval '3 days'"
    won = json.loads(query(txn(reschedule(owner, a, av, target_time, op))))
    replay = run(psql, input=txn(reschedule(owner, a, av, target_time, op)),
                 capture_output=True, text=True)
    assert replay.returncode == 0 and json.loads(replay.stdout) == won, replay.stderr
    result = run(psql, input=txn(reschedule(owner, a, av, f"{slot} + interval '4 days'", op)),
                 capture_output=True, text=True)
    assert_conflict(result, "booking_reschedule_operation_conflict")
    assert events(op) == "1"
    print("Reschedule replay returned original result; different instant conflicted.")

    # Cross-actor reuse: distinct authorized actors, same booking and ID.
    a, av = fresh()
    op = str(uuid4())
    won, rejected = race(
        transition(owner, a, av, "confirmed", op),
        txn(transition(manager, a, av, "confirmed", op)),
    )
    assert_conflict(rejected, "booking_transition_operation_conflict")
    assert str(won["operation_version"]) not in rejected.stderr
    assert events(op) == "1" and state(a) == f"confirmed|{int(av) + 1}"
    print("Cross-actor reuse on one booking conflicted without revealing the result.")

    # Cross-actor reuse across bookings, both orders.
    for first_actor, second_actor in ((owner, manager), (manager, owner)):
        a, av = fresh()
        b, bv = fresh()
        op = str(uuid4())
        _, rejected = race(
            transition(first_actor, a, av, "confirmed", op),
            txn(transition(second_actor, b, bv, "confirmed", op)),
        )
        assert_conflict(rejected, "booking_transition_operation_conflict")
        assert events(op) == "1" and state(b) == f"pending|{bv}"
        print("Cross-actor cross-booking reuse conflicted; losing booking unchanged.")

    # Distinct authorized actors, opposing commands, distinct IDs.
    a, av = fresh()
    _, rejected = race(
        transition(owner, a, av, "confirmed", str(uuid4())),
        txn(cancel(manager, a, av, str(uuid4()))),
    )
    assert rejected.returncode and "booking_cancellation_version_conflict" in rejected.stderr, rejected.stderr
    assert state(a) == f"confirmed|{int(av) + 1}" and work(a) == "0"
    print("Owner confirm beat Manager cancel; one version, no cancellation work.")

    print("LIFECYCLE_OPERATION_IDENTITY_OK")
finally:
    query(f"UPDATE public.companies SET is_published=false WHERE id='{company}';")
