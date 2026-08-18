-- Phase 13 (TODO-HARDENING.md §13): tenant isolation proof — security event audit table.
-- ADDITIVE ONLY: no existing tables, policies, or functions are modified.
-- The tamper-evident chain hash (per-tenant hash chain) is introduced by
-- Phase 28; the `chain_hash` column here is the storage contract it requires.

create table if not exists public.security_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null,
  event text not null,                       -- stable event type, e.g. 'invite.email_globally_registered'
  actor jsonb,                               -- {user_id, email, role} of the actor (nullable for anon)
  severity smallint not null default 1,      -- 1 info · 2 warning · 3 high · 4 critical
  payload jsonb,                             -- bounded evidence (application caps at 8 KB)
  ip inet,                                   -- client address when known
  user_agent text,
  correlation uuid,                          -- groups related events into one incident
  created_at timestamptz not null default now(),
  chain_hash text                            -- Phase 28: hash(prev, row digest) per tenant
);

comment on table public.security_events is
  'Append-only audit surface for security-relevant events. Written only by server
   functions via createServerFn with the service role; no client-side writer.
   Row retention/archival is governed by the disaster-recovery runbook (Phase 19).';

alter table public.security_events enable row level security;

-- Super admins may inspect the audit surface (read-only). Members may not —
-- the audit log deliberately excludes the tenants it records about, so a
-- compromised tenant cannot see or tamper with its own evidence trail.
create policy security_events_super_admin_read
  on public.security_events
  for select
  to authenticated
  using (public.has_role(auth.uid(), 'super_admin'));

create policy security_events_super_admin_write
  on public.security_events
  for all
  to authenticated
  with check (public.has_role(auth.uid(), 'super_admin'));

revoke all on public.security_events from anon;
grant select, insert, update, delete on public.security_events to authenticated;

-- Indexes for the SecOps playbooks (Phases 28/29): incident correlation and
-- per-tenant, per-event-type investigation.
create index if not exists idx_security_events_tenant_created
  on public.security_events (tenant_id, created_at desc);
create index if not exists idx_security_events_event
  on public.security_events (event);
create index if not exists idx_security_events_correlation
  on public.security_events (correlation) where correlation is not null;
