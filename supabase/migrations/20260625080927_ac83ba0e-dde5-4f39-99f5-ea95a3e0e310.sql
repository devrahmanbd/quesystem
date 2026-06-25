
-- 1. RBAC helper
CREATE OR REPLACE FUNCTION public.can_edit_cms(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT public.has_role(_user_id, 'super_admin'::app_role)
      OR public.has_role(_user_id, 'owner'::app_role);
$$;

-- 2. Broaden cms_posts policies to cms editors
DROP POLICY IF EXISTS "cms super admin read all" ON public.cms_posts;
DROP POLICY IF EXISTS "cms super admin write" ON public.cms_posts;
CREATE POLICY "cms editors read all" ON public.cms_posts FOR SELECT TO authenticated
  USING (public.can_edit_cms(auth.uid()));
CREATE POLICY "cms editors write" ON public.cms_posts TO authenticated
  USING (public.can_edit_cms(auth.uid()))
  WITH CHECK (public.can_edit_cms(auth.uid()));

-- 3. Version history table
CREATE TABLE IF NOT EXISTS public.cms_post_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.cms_posts(id) ON DELETE CASCADE,
  version_number int NOT NULL,
  snapshot jsonb NOT NULL,
  change_note text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (post_id, version_number)
);
CREATE INDEX IF NOT EXISTS cms_post_versions_post_idx
  ON public.cms_post_versions(post_id, version_number DESC);

GRANT SELECT, INSERT ON public.cms_post_versions TO authenticated;
GRANT ALL ON public.cms_post_versions TO service_role;
ALTER TABLE public.cms_post_versions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "cms versions read" ON public.cms_post_versions FOR SELECT TO authenticated
  USING (public.can_edit_cms(auth.uid()));
CREATE POLICY "cms versions write" ON public.cms_post_versions FOR INSERT TO authenticated
  WITH CHECK (public.can_edit_cms(auth.uid()));

-- 4. Auto snapshot + audit trigger
CREATE OR REPLACE FUNCTION public.cms_post_audit_trigger() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  next_v int;
  action_label text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    INSERT INTO public.audit_log(actor_id, action, target_type, target_id, metadata)
    VALUES (auth.uid(), 'cms.delete', 'cms_post', OLD.id,
            jsonb_build_object('slug', OLD.slug, 'kind', OLD.kind, 'title', OLD.title));
    RETURN OLD;
  END IF;

  SELECT COALESCE(MAX(version_number),0)+1 INTO next_v
  FROM public.cms_post_versions WHERE post_id = NEW.id;

  INSERT INTO public.cms_post_versions(post_id, version_number, snapshot, created_by)
  VALUES (NEW.id, next_v, to_jsonb(NEW), COALESCE(auth.uid(), NEW.author_id));

  IF TG_OP = 'INSERT' THEN
    action_label := 'cms.create';
  ELSIF TG_OP = 'UPDATE' AND OLD.published IS DISTINCT FROM NEW.published THEN
    action_label := CASE WHEN NEW.published THEN 'cms.publish' ELSE 'cms.unpublish' END;
  ELSE
    action_label := 'cms.update';
  END IF;

  INSERT INTO public.audit_log(actor_id, action, target_type, target_id, metadata)
  VALUES (auth.uid(), action_label, 'cms_post', NEW.id,
          jsonb_build_object('slug', NEW.slug, 'kind', NEW.kind,
                             'title', NEW.title, 'version', next_v,
                             'published', NEW.published));
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS cms_posts_audit ON public.cms_posts;
CREATE TRIGGER cms_posts_audit AFTER INSERT OR UPDATE OR DELETE ON public.cms_posts
FOR EACH ROW EXECUTE FUNCTION public.cms_post_audit_trigger();

-- 5. Storage: allow cms editors to manage objects under cms/* in media bucket
DROP POLICY IF EXISTS "cms editors upload to cms prefix" ON storage.objects;
DROP POLICY IF EXISTS "cms editors update cms prefix" ON storage.objects;
DROP POLICY IF EXISTS "cms editors delete cms prefix" ON storage.objects;

CREATE POLICY "cms editors upload to cms prefix" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'media'
            AND (storage.foldername(name))[1] = 'cms'
            AND public.can_edit_cms(auth.uid()));

CREATE POLICY "cms editors update cms prefix" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'media'
       AND (storage.foldername(name))[1] = 'cms'
       AND public.can_edit_cms(auth.uid()));

CREATE POLICY "cms editors delete cms prefix" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'media'
       AND (storage.foldername(name))[1] = 'cms'
       AND public.can_edit_cms(auth.uid()));
