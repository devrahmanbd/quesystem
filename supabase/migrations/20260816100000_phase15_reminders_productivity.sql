-- Phase 15: reminders & productivity data surface (R15)
-- Additive only. Every table is RLS-locked, service_role-gated, exactly like the
-- Phase 12 booking pipeline. The phone number registry and voice_call_schedules
-- table are forward-compatible foundations for the separate qbx.qubickle.com
-- voice integration (future, not now); they carry no telephony runtime today.

--------------------------------------------------------------------------------
-- 1. Canonical phone number registry
--------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.phone_numbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  -- owner: customer profile, staff member, appointee record, or generic contact
  owner_type text NOT NULL CHECK (owner_type IN ('customer', 'staff', 'appointee', 'contact')),
  owner_id uuid NOT NULL,
  e164 text NOT NULL, -- canonical +[1-9]{6,14} format, stored normalized
  verified boolean NOT NULL DEFAULT false,
  consent_sms boolean NOT NULL DEFAULT false, -- explicit opt-in for SMS (A2P 10DLC)
  consent_voice boolean NOT NULL DEFAULT false, -- forward-compat for qbx voice
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, owner_type, owner_id, e164)
);
CREATE INDEX IF NOT EXISTS phone_numbers_company_idx ON public.phone_numbers (company_id);
CREATE INDEX IF NOT EXISTS phone_numbers_e164_idx ON public.phone_numbers (e164);

GRANT ALL ON public.phone_numbers TO service_role;
ALTER TABLE public.phone_numbers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members manage their company phone numbers"
  ON public.phone_numbers FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::app_role));

--------------------------------------------------------------------------------
-- 2. Appointees — the person accompanying or being brought to a booking
--------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone_number_id uuid REFERENCES public.phone_numbers(id) ON DELETE SET NULL,
  email text,
  relation text, -- e.g. 'spouse', 'client', 'colleague'
  confirmed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (booking_id, name)
);
CREATE INDEX IF NOT EXISTS appointees_booking_idx ON public.appointees (booking_id);

GRANT ALL ON public.appointees TO service_role;
ALTER TABLE public.appointees ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members manage their company appointees"
  ON public.appointees FOR ALL TO authenticated
  USING (
    (EXISTS (
      SELECT 1 FROM public.bookings b
      WHERE b.id = public.appointees.booking_id
        AND public.is_company_member(b.company_id, auth.uid())
    )) OR public.has_role(auth.uid(), 'super_admin'::app_role)
  );

--------------------------------------------------------------------------------
-- 3. Reminder schedule & delivery log (extends notification_log semantics)
--------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  -- who receives this reminder
  recipient_role text NOT NULL CHECK (recipient_role IN ('customer', 'appointee', 'employee')),
  recipient_phone_e164 text,
  recipient_email text,
  recipient_staff_id uuid REFERENCES public.staff_members(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('sms', 'whatsapp', 'email', 'voice', 'in_app')),
  -- wave: T-24h ('day_before') or T-2h ('two_hours')
  wave_key text NOT NULL CHECK (wave_key IN ('day_before', 'two_hours', 'booking_created')),
  scheduled_at timestamptz NOT NULL,
  sent_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'suppressed', 'cancelled')),
  error text,
  provider text NOT NULL DEFAULT 'none',
  idempotency_key text NOT NULL UNIQUE -- booking||role||channel||wave
);
CREATE INDEX IF NOT EXISTS reminders_due_idx ON public.reminders (scheduled_at) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS reminders_booking_idx ON public.reminders (booking_id);
CREATE INDEX IF NOT EXISTS reminders_company_idx ON public.reminders (company_id);

GRANT ALL ON public.reminders TO service_role;
GRANT SELECT ON public.reminders TO authenticated;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view their company reminders"
  ON public.reminders FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::app_role));

--------------------------------------------------------------------------------
-- 4. Follow-up task queue (productivity)
--------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.followup_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN (
    'noshow_recovery', 'rebook_declined', 'first_visit_welcome',
    'confirm_pending', 'review_request', 'general'
  )),
  ref_booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  ref_staff_id uuid REFERENCES public.staff_members(id) ON DELETE SET NULL, -- customer reference, for rebook
  title text NOT NULL,
  description text,
  assignee_staff_id uuid REFERENCES public.staff_members(id) ON DELETE SET NULL,
  priority integer NOT NULL DEFAULT 1 CHECK (priority BETWEEN 0 AND 3), -- 0 urgent .. 3 low
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'closed', 'cancelled')),
  due_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS followup_tasks_company_status_idx ON public.followup_tasks (company_id, status);
CREATE INDEX IF NOT EXISTS followup_tasks_due_idx ON public.followup_tasks (due_at) WHERE status = 'open';
-- Idempotent generation: one open task per (company, kind, booking). A
-- double no-show event must not duplicate the recovery task.
CREATE UNIQUE INDEX IF NOT EXISTS followup_task_uniq_key ON public.followup_tasks (company_id, kind, ref_booking_id);

GRANT ALL ON public.followup_tasks TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.followup_tasks TO authenticated;
ALTER TABLE public.followup_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members manage their company follow-ups"
  ON public.followup_tasks FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::app_role));

--------------------------------------------------------------------------------
-- 5. Voice call schedule hook (forward-compat for qbx.qubickle.com, future)
--    No telephony runtime exists today. This table lets the future qbx
--    integration consume a canonical, idempotent call schedule without
--    schema migration. Until qbx is wired, no code reads or writes it.
--------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.voice_call_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  booking_id uuid NOT NULL REFERENCES public.bookings(id) ON DELETE CASCADE,
  call_role text NOT NULL CHECK (call_role IN ('customer', 'appointee')),
  e164 text NOT NULL,
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN ('scheduled', 'dispatched', 'answered', 'no_answer', 'failed', 'cancelled')),
  provider text NOT NULL DEFAULT 'qbx',
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 3,
  next_attempt_at timestamptz,
  last_error text,
  booking_reference text, -- appointment context passed to the voice agent
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS voice_call_schedules_due_idx ON public.voice_call_schedules (next_attempt_at) WHERE status = 'scheduled';

GRANT ALL ON public.voice_call_schedules TO service_role;
GRANT SELECT ON public.voice_call_schedules TO authenticated;
ALTER TABLE public.voice_call_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members view their company call schedules"
  ON public.voice_call_schedules FOR ALL TO authenticated
  USING (public.is_company_member(company_id, auth.uid()) OR public.has_role(auth.uid(), 'super_admin'::app_role));

--------------------------------------------------------------------------------
-- 6. Company telephony & reminder settings
--------------------------------------------------------------------------------
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS reminder_sms_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS reminder_employee_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS reminder_appointee_enabled boolean NOT NULL DEFAULT true;
ALTER TABLE public.companies ADD COLUMN IF NOT EXISTS telephony_enabled boolean NOT NULL DEFAULT false; -- future qbx flag
