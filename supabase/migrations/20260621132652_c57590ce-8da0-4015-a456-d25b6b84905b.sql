-- Public read of every object in `media` (bucket is private, so this exposes
-- objects only through the storage API; signed URLs are still required for
-- direct browser fetches, which the app uses).
CREATE POLICY "media public read"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'media');

-- A company owner may upload/update/delete objects under
-- `companies/<their company id>/...`. The second path segment is the company id.
CREATE POLICY "media company owner insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = 'companies'
    AND EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id::text = (storage.foldername(name))[2]
        AND c.owner_id = auth.uid()
    )
  );

CREATE POLICY "media company owner update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = 'companies'
    AND EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id::text = (storage.foldername(name))[2]
        AND c.owner_id = auth.uid()
    )
  );

CREATE POLICY "media company owner delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'media'
    AND (storage.foldername(name))[1] = 'companies'
    AND EXISTS (
      SELECT 1 FROM public.companies c
      WHERE c.id::text = (storage.foldername(name))[2]
        AND c.owner_id = auth.uid()
    )
  );