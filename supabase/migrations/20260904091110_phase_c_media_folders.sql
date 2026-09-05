-- Phase C (TODO.md step 34) — media organization.
--
-- media_assets already covers the storage registry (company_id, storage_path,
-- mime, size, dimensions, alt, created_by — schema dictionary). This adds:
--   - media_folders (per-company, nested)
--   - folder assignment, focal point, caption, and updated_by on media_assets

CREATE TABLE IF NOT EXISTS public.media_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  name text NOT NULL,
  parent_id uuid REFERENCES public.media_folders(id) ON DELETE SET NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, name, parent_id)
);
CREATE INDEX IF NOT EXISTS media_folders_company_idx
  ON public.media_folders (company_id, parent_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_folders TO authenticated;
GRANT ALL ON public.media_folders TO service_role;
ALTER TABLE public.media_folders ENABLE ROW LEVEL SECURITY;
CREATE POLICY "media folders members write" ON public.media_folders FOR ALL TO authenticated
  USING (public.has_permission(auth.uid(), 'media.read', company_id))
  WITH CHECK (public.has_permission(auth.uid(), 'media.upload', company_id));

ALTER TABLE public.media_assets
  ADD COLUMN IF NOT EXISTS folder_id uuid REFERENCES public.media_folders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS focal_point jsonb,
  ADD COLUMN IF NOT EXISTS caption text,
  ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Focal point, when present, is a normalized {x,y} pair in [0,1].
ALTER TABLE public.media_assets DROP CONSTRAINT IF EXISTS media_assets_focal_point_check;
ALTER TABLE public.media_assets ADD CONSTRAINT media_assets_focal_point_check
  CHECK (focal_point IS NULL OR (
    focal_point ? 'x' AND focal_point ? 'y'
    AND (focal_point->>'x')::numeric BETWEEN 0 AND 1
    AND (focal_point->>'y')::numeric BETWEEN 0 AND 1
  ));

-- Folder moves and metadata edits update the row: allow members with edit
-- rights to update organization columns (storage path stays immutable).
CREATE POLICY "media assets members update" ON public.media_assets FOR UPDATE TO authenticated
  USING (public.has_permission(auth.uid(), 'media.edit', company_id))
  WITH CHECK (public.has_permission(auth.uid(), 'media.edit', company_id));
