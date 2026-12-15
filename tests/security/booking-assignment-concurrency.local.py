"""Run with disposable PG* connection settings. Seeds and removes one test tenant."""
from concurrent.futures import ThreadPoolExecutor
from os import environ
from subprocess import Popen, PIPE, run
from uuid import uuid4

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


def book(name):
    return f"""
SELECT public.create_public_booking_serialized(
  '{company}', '{service}', NULL, NULL, {slot}, '{name}',
  NULL, NULL, NULL, 1
);
"""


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
    with Popen(psql, stdin=PIPE, stdout=PIPE, stderr=PIPE, text=True) as first:
        first.stdin.write("BEGIN;\nSET LOCAL statement_timeout = '15s';\n" + book("Winner"))
        first.stdin.flush()
        receipt = first.stdout.readline()
        if '"id"' not in receipt:
            raise RuntimeError("The first admission did not return a booking: " + first.stderr.read())

        with ThreadPoolExecutor(max_workers=1) as pool:
            contender = pool.submit(
                run, psql, input="SET application_name = 'que-assignment-contender';\n"
                "SET statement_timeout = '15s';\n" + book("Contender"),
                capture_output=True, text=True,
            )
            # Confirm the second booking actually reaches the lock while
            # the first transaction is open. Both fixtures have a strict timeout.
            waiting = False
            for _ in range(60):
                if query("SELECT EXISTS (SELECT FROM pg_stat_activity WHERE "
                         "application_name = 'que-assignment-contender' AND wait_event_type = 'Lock');") == "t":
                    waiting = True
                    break
            first.stdin.write("COMMIT;\n")
            first.stdin.close()
            first.wait(timeout=15)
            rejected = contender.result(timeout=16)
            if not waiting or first.returncode != 0 or rejected.returncode == 0:
                raise RuntimeError(f"Concurrent admission did not serialize: {rejected.stderr}")
            if "That time is no longer available." not in rejected.stderr:
                raise RuntimeError(rejected.stderr)

    actual = query(f"""
SELECT count(*) = 1 AND bool_and(staff_id = '{professional_a}'
  AND assigned_staff_ids = ARRAY['{professional_a}']::uuid[])
FROM public.bookings WHERE company_id = '{company}' AND service_id = '{service}';
""")
    if actual != "t":
        raise RuntimeError("The race persisted an invalid assignment or booking count.")
    print("Concurrent public round-robin left one booking with the available professional.")
finally:
    # The booking owns immutable communication records. Retire the
    # synthetic tenant and let disposal remove its entire database.
    query(f"UPDATE public.companies SET is_published = false WHERE id = '{company}';")
