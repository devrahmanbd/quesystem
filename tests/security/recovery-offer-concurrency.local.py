"""Run against an already provisioned, disposable PostgreSQL server."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
from subprocess import PIPE, Popen, run
from pathlib import Path
import sys
from time import monotonic, sleep
from uuid import uuid4

if os.getenv("PGHOST") not in {"127.0.0.1", "localhost", "::1"}:
    raise SystemExit("Set PGHOST to the disposable loopback database.")
psql = ["psql", "-XqAt", "-v", "ON_ERROR_STOP=1"]
owner, company, staff, service, booking, sweep_entry, manual_entry, operation = [
    str(uuid4()) for _ in range(8)
]


# Candidate mode installs only a session-local copy for the manual connection.
# Default mode exercises the installed public function.
manual_function = "public.manual_waitlist_offer_core"
session_definition = ""
if sys.argv[1:] == ["--candidate"]:
    migration = Path(__file__).resolve().parents[2] / (
        "supabase/migrations/20261216110000_preserve_released_waitlist_location.sql"
    )
    source = migration.read_text()
    start = source.index("CREATE OR REPLACE FUNCTION public.manual_waitlist_offer_core(")
    session_definition = source[start:source.index("\n$$;", start) + 4]
    manual_function = "pg_temp.manual_waitlist_offer_core"
    session_definition = session_definition.replace(
        "public.manual_waitlist_offer_core(", manual_function + "(", 1
    )
elif sys.argv[1:]:
    raise SystemExit("Usage: recovery-offer-concurrency.local.py [--candidate]")


def sql(statement):
    result = run(psql, input=statement, text=True, capture_output=True, timeout=20)
    if result.returncode:
        raise RuntimeError(result.stderr)
    return result.stdout.strip()


def observe(predicate, until=None):
    deadline = monotonic() + 5
    while monotonic() < deadline:
        if sql(f"SELECT {predicate}") == "t":
            return True
        if until and sql(f"SELECT {until}") == "t":
            return False
        sleep(0.02)
    return False


sql(f"""
INSERT INTO auth.users(id,email) VALUES ('{owner}','{owner}@example.invalid');
INSERT INTO auth.sessions(id,user_id) VALUES ('{owner}','{owner}');
INSERT INTO public.companies(id,owner_id,slug,name,timezone,is_published)
VALUES ('{company}','{owner}','race-{company[:8]}','Recovery race','UTC',true);
INSERT INTO public.staff_members(id,company_id,display_name)
VALUES ('{staff}','{company}','Race staff');
INSERT INTO public.services(id,company_id,name,duration_minutes,min_notice_minutes)
VALUES ('{service}','{company}','Race service',30,0);
INSERT INTO public.staff_availability(staff_id,weekday,start_time,end_time)
SELECT '{staff}', day, '09:00','17:00' FROM generate_series(0,6) day;
INSERT INTO public.bookings(id,company_id,service_id,staff_id,scheduled_at,status,customer_name)
VALUES ('{booking}','{company}','{service}','{staff}',
  (date_trunc('day',now() AT TIME ZONE 'UTC') + interval '7 days 10 hours') AT TIME ZONE 'UTC',
  'confirmed','Released customer');
UPDATE public.bookings SET status='cancelled' WHERE id='{booking}';
INSERT INTO public.waitlist(id,company_id,service_id,customer_name,customer_email)
VALUES ('{sweep_entry}','{company}','{service}','Sweep','sweep@example.invalid'),
       ('{manual_entry}','{company}','{service}','Manual','manual@example.invalid');
""")

with Popen(psql, stdin=PIPE, stdout=PIPE, stderr=PIPE, text=True) as sweep:
    def send(statement):
        sweep.stdin.write(statement + "\n")
        sweep.stdin.flush()

    send("BEGIN; SET LOCAL statement_timeout='15s'; SET LOCAL deadlock_timeout='1500ms'; SELECT pg_backend_pid();")
    sweep_pid = int(sweep.stdout.readline())
    send(f"""
    SELECT pg_advisory_xact_lock(hashtextextended(
      'que:waitlist-slot:' || company_id || '|' || service_id || '|' || staff_id
      || '|' || extract(epoch FROM scheduled_at)::bigint, 0))
    FROM public.bookings WHERE id='{booking}';
    SELECT 'locked';
    """)
    assert sweep.stdout.readline().strip() == ""
    assert sweep.stdout.readline().strip() == "locked"

    with ThreadPoolExecutor() as pool:
        manual = pool.submit(sql, f"""
        BEGIN;
        SET LOCAL application_name='recovery-{operation}';
        SET LOCAL statement_timeout='15s';
        SET LOCAL deadlock_timeout='5s';
        SELECT set_config('request.jwt.claims', '{{"sub":"{owner}","session_id":"{owner}","role":"authenticated"}}', true);
        {session_definition}
        SELECT {manual_function}('{booking}','{manual_entry}','{operation}','{owner}');
        COMMIT;
        """)
        assert observe(f"""EXISTS (SELECT 1 FROM pg_stat_activity
          WHERE application_name='recovery-{operation}' AND wait_event='advisory'
          AND {sweep_pid}=ANY(pg_blocking_pids(pid)))"""), "manual never waited on the sweep's slot lock"
        send(f"""SELECT public.offer_waitlist_slot('{sweep_entry}','{booking}','{company}',
          'in_app',NULL,NULL,'que','recovery-{operation}','{{}}',now()+interval '15 minutes');
          COMMIT;""")
        sweep.stdin.close()
        cycle = observe(f"""EXISTS (SELECT 1 FROM pg_stat_activity
          WHERE application_name='recovery-{operation}' AND {sweep_pid}=ANY(pg_blocking_pids(pid))
          AND pid=ANY(pg_blocking_pids({sweep_pid})))""",
          until=f"NOT EXISTS (SELECT 1 FROM pg_stat_activity WHERE pid={sweep_pid})")
        output = sweep.stdout.read()
        error = sweep.stderr.read()
        sweep.wait(timeout=20)
        manual_result = json.loads(manual.result().splitlines()[-1])
        if sweep.returncode:
            raise AssertionError(f"Sweep failed (observed blocking cycle: {cycle}): {error}")
        assert json.loads(output)["offered"] is True
        assert manual_result == {"offered": False, "reason": "slot_not_open"}, manual_result

assert sql(f"""
SELECT (SELECT count(*) FROM public.waitlist WHERE company_id='{company}' AND status='notified')=1
AND (SELECT count(*) FROM public.reminders WHERE booking_id='{booking}' AND wave_key='waitlist_offer')=1
AND EXISTS (SELECT 1 FROM public.released_slots WHERE booking_id='{booking}'
  AND status='offered' AND offered_waitlist_entry_id='{sweep_entry}');
""") == "t"
sql(f"UPDATE public.companies SET is_published=false WHERE id='{company}';")
print("Sweep won; manual returned slot_not_open; one notified entry, reminder and release claim.")
