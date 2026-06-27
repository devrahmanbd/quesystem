INSERT INTO public.platform_settings (key, value, is_secret, category, description) VALUES
  ('SOCIAL_TWITTER_URL', '', false, 'marketing', 'Public Twitter/X profile URL'),
  ('SOCIAL_LINKEDIN_URL', '', false, 'marketing', 'Public LinkedIn page URL'),
  ('SOCIAL_GITHUB_URL', '', false, 'marketing', 'Public GitHub org URL'),
  ('SOCIAL_INSTAGRAM_URL', '', false, 'marketing', 'Public Instagram profile URL'),
  ('SOCIAL_YOUTUBE_URL', '', false, 'marketing', 'Public YouTube channel URL'),
  ('MARKETING_CONTACT_EMAIL', '', false, 'marketing', 'Footer mailto contact address'),
  ('MARKETING_TRUST_LOGOS', '', false, 'marketing', 'Optional JSON array of {name,url} customer logos for landing TrustCues. Leave empty to hide.')
ON CONFLICT (key) DO NOTHING;