-- Publish/unpublish across every CMS collection, a staff directory, and a
-- CMS-driven privacy page.
--
-- `is_active` is the publication flag used everywhere: the public API only
-- returns rows where it is true (and RLS enforces the same for anonymous
-- readers), while the editors still see drafts.

-- ---- Publication flags ---------------------------------------------------
ALTER TABLE public.content_blocks ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.media_assets   ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- Staff directory: profiles gain a publication flag, a job title and have
-- their own public-facing fields editable by administrators.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS job_title text;

CREATE INDEX IF NOT EXISTS content_blocks_page_active_idx ON public.content_blocks (page, is_active);
CREATE INDEX IF NOT EXISTS media_assets_active_idx ON public.media_assets (is_active);
CREATE INDEX IF NOT EXISTS profiles_active_idx ON public.profiles (is_active);

-- ---- Read policies: drafts stay private ----------------------------------
-- The previous blanket read policies exposed unpublished rows over PostgREST.
-- Staff write policies (admin / communication_director) still let editors read
-- drafts, so the public policies are narrowed to published rows only.
DROP POLICY IF EXISTS "Anyone can read content" ON public.content_blocks;
DROP POLICY IF EXISTS "Anyone can read content blocks" ON public.content_blocks;
DROP POLICY IF EXISTS "Published content is public" ON public.content_blocks;
CREATE POLICY "Published content is public" ON public.content_blocks
  FOR SELECT TO anon, authenticated USING (is_active = true);

DROP POLICY IF EXISTS "Anyone can read media registry" ON public.media_assets;
DROP POLICY IF EXISTS "Anyone can view media" ON public.media_assets;
DROP POLICY IF EXISTS "Published media is public" ON public.media_assets;
CREATE POLICY "Published media is public" ON public.media_assets
  FOR SELECT TO anon, authenticated USING (is_active = true);

-- The old registry INSERT policy was granted to PUBLIC with no check. Only
-- signed-in staff register assets.
DROP POLICY IF EXISTS "Authenticated users can upload media" ON public.media_assets;
DROP POLICY IF EXISTS "Staff can register media" ON public.media_assets;
CREATE POLICY "Staff can register media" ON public.media_assets
  FOR INSERT TO authenticated WITH CHECK (auth.uid() IS NOT NULL);

-- ---- Privacy page content ------------------------------------------------
INSERT INTO public.content_blocks (page, block_key, label, kind, value, sort_order)
SELECT v.page, v.block_key, v.label, v.kind, v.value, v.sort_order
FROM (VALUES
  ('privacy', 'seo_title', 'SEO title', 'text', 'Privacy Policy · DMGF', 0),
  ('privacy', 'seo_description', 'SEO description', 'text', 'How Deesire Moore Grace Foundation collects, uses and protects your information.', 1),
  ('privacy', 'heading', 'Page heading', 'heading', 'Privacy Policy', 2),
  ('privacy', 'intro', 'Intro paragraph', 'richtext', 'Deesire Moore Grace Foundation ("DMGF") respects your privacy. This policy explains what information we collect, how we use it, and your choices.', 3),
  ('privacy', 'info_heading', 'Collect heading', 'heading', 'Information we collect', 4),
  ('privacy', 'info_body', 'Collect body', 'richtext', 'We collect information you provide directly, such as contact and volunteer form submissions, donation records, and account details for staff members. We also collect basic usage data through cookies and similar technologies to operate and improve the site.', 5),
  ('privacy', 'use_heading', 'Use heading', 'heading', 'How we use information', 6),
  ('privacy', 'use_body', 'Use body', 'richtext', 'We use your information to respond to inquiries, manage programs and events, process donations, and communicate with you. We do not sell your personal information.', 7),
  ('privacy', 'cookies_heading', 'Cookies heading', 'heading', 'Cookies', 8),
  ('privacy', 'cookies_body', 'Cookies body', 'richtext', 'We use essential cookies to keep the site working and, with your consent, analytics cookies to understand site usage. You can accept or decline non-essential cookies via the banner.', 9),
  ('privacy', 'contact_heading', 'Contact heading', 'heading', 'Contact', 10),
  ('privacy', 'contact_body', 'Contact body', 'richtext', 'Questions about this policy or your data? Write to us and we will respond.', 11),
  ('privacy', 'contact_email', 'Contact email', 'text', 'info24dmgf@gmail.com', 12),
  ('privacy', 'back_home', 'Back home label', 'cta', 'Back home', 13)
) AS v(page, block_key, label, kind, value, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.content_blocks b
  WHERE b.page = v.page AND b.block_key = v.block_key
);
