
-- Media assets registry (Phase 8). Files live in 'media' bucket under {company_id}/...
CREATE TABLE public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  mime_type text,
  size_bytes integer,
  width integer,
  height integer,
  alt text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (company_id, storage_path)
);

CREATE INDEX media_assets_company_idx ON public.media_assets(company_id, created_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.media_assets TO authenticated;
GRANT ALL ON public.media_assets TO service_role;

ALTER TABLE public.media_assets ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members read media"
  ON public.media_assets FOR SELECT TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "members insert media"
  ON public.media_assets FOR INSERT TO authenticated
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "members update media"
  ON public.media_assets FOR UPDATE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()))
  WITH CHECK (public.is_company_member(company_id, auth.uid()));

CREATE POLICY "members delete media"
  ON public.media_assets FOR DELETE TO authenticated
  USING (public.is_company_member(company_id, auth.uid()));

CREATE TRIGGER touch_media_assets_updated_at
  BEFORE UPDATE ON public.media_assets
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Storage policies on 'media' bucket: first path segment is the company_id.
-- Members can read/write files only under their company's prefix.
CREATE POLICY "company members read media bucket"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'media'
    AND public.is_company_member((storage.foldername(name))[1]::uuid, auth.uid())
  );

CREATE POLICY "company members upload media bucket"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'media'
    AND public.is_company_member((storage.foldername(name))[1]::uuid, auth.uid())
  );

CREATE POLICY "company members update media bucket"
  ON storage.objects FOR UPDATE TO authenticated
  USING (
    bucket_id = 'media'
    AND public.is_company_member((storage.foldername(name))[1]::uuid, auth.uid())
  );

CREATE POLICY "company members delete media bucket"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'media'
    AND public.is_company_member((storage.foldername(name))[1]::uuid, auth.uid())
  );

-- Anyone can READ images embedded in public CMS pages (bucket is private; we serve via signed URLs,
-- but allow anon read of arbitrary media path so /u/$slug pages can use plain public URLs too).
-- We DO NOT grant anon insert/update/delete.
CREATE POLICY "public read media bucket"
  ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'media');
