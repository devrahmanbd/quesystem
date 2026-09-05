-- Phase C (TODO.md steps 29–30) — canonical pages ALTER.
--
-- The pages table already exists (governed, RPC-write-only). This migration
-- completes the canonical shape the §U4 builder and page management need:
--
--   29. hierarchy (parent_id, menu_order), closed template registry column,
--       trash lifecycle (trashed status + trashed_at), slug history for
--       redirect synthesis, authorship columns.
--   30. slug uniqueness moves to a PARTIAL unique index: active statuses
--       (draft/in_review/scheduled/published) keep per-company uniqueness,
--       while trashed pages release their slug for reuse.
--
-- Write authority is unchanged: direct writes stay revoked; the governed RPCs
-- inherit the widened constraint in the same deploy.

ALTER TABLE public.pages
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.pages(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS menu_order integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS template text NOT NULL DEFAULT 'blank',
  ADD COLUMN IF NOT EXISTS trashed_at timestamptz,
  ADD COLUMN IF NOT EXISTS slug_history text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Trash lifecycle: widen the status check (the governed statuses stay).
ALTER TABLE public.pages DROP CONSTRAINT IF EXISTS pages_status_check;
ALTER TABLE public.pages ADD CONSTRAINT pages_status_check
  CHECK (status IN ('draft', 'in_review', 'published', 'scheduled', 'trashed'));

-- Template registry is closed at the DB layer too (TODO.md step 61 registers values).
ALTER TABLE public.pages DROP CONSTRAINT IF EXISTS pages_template_check;
ALTER TABLE public.pages ADD CONSTRAINT pages_template_check
  CHECK (template IN ('blank', 'landing', 'about', 'contact', 'blog_index'));

-- Step 30: per-company slug uniqueness for ACTIVE pages only; trashed pages
-- release their slug. Replaces the table-level UNIQUE (company_id, slug).
ALTER TABLE public.pages DROP CONSTRAINT IF EXISTS pages_company_id_slug_key;
CREATE UNIQUE INDEX IF NOT EXISTS pages_company_slug_active_uidx
  ON public.pages (company_id, slug)
  WHERE status <> 'trashed';

-- Trash timestamping invariant: trashed ⟺ trashed_at set. The lifecycle RPCs
-- maintain it; the constraint guarantees it for every writer.
ALTER TABLE public.pages DROP CONSTRAINT IF EXISTS pages_trashed_at_check;
ALTER TABLE public.pages ADD CONSTRAINT pages_trashed_at_check
  CHECK ((status = 'trashed') = (trashed_at IS NOT NULL));

CREATE INDEX IF NOT EXISTS pages_company_hierarchy_idx
  ON public.pages (company_id, parent_id, menu_order);
