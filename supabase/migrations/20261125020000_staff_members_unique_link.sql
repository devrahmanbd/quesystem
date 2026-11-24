-- Backend workflows audit, finding F10 (2026-11-24):
-- the same auth login must not link to two staff rows in one company —
-- a double link breaks every `.maybeSingle()` staff lookup in the
-- portal. The server-side guard in linkStaffByEmail is the first layer;
-- this partial unique index is the DB backstop. It only constrains
-- linked rows (user_id IS NOT NULL); unlinked staff rows are unaffected.
-- NOTE: applying this migration fails if duplicate links already exist
-- in the target DB — clear them before applying.
CREATE UNIQUE INDEX IF NOT EXISTS staff_members_company_user_unique
  ON public.staff_members (company_id, user_id)
  WHERE user_id IS NOT NULL;
