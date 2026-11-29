-- Staff reports, ranked review/approval, and complete editable page content.
--
-- WHAT THIS DOES
--   * `staff_reports`: one row per report a staff member writes, uploads or
--     builds as a table. `status`/`stage` drive the workflow:
--       draft -> submitted (review) -> in_review (approval) -> approved
--       with `changes_requested` / `rejected` branches.
--   * `staff_report_events`: immutable audit trail of every submission,
--     review and approval, including notes.
--   * A private `staff-reports` storage bucket for uploaded documents
--     (PDF, Word, Excel, CSV, PowerPoint, text, images). Files are only served
--     through short-lived signed URLs created by the `dmgf-reports` function.
--   * Content blocks for the header navigation, footer navigation, homepage
--     statistics, about values, program pillars, donation tiers and page SEO,
--     so every one of them is editable in Admin -> Pages & Content.
--   * Repairs the imported rows whose `value` was the block `kind`
--     ("text" / "image_url") instead of real copy.
--
-- Both tables are RLS-enabled with no policies: only the service role
-- (`dmgf-reports`) can read or write them, and that function re-checks the
-- caller's own roles and rank on every request.
--
-- Safe to re-run: every statement is idempotent.

/* ------------------------------------------------------------------ */
--  Tables
/* ------------------------------------------------------------------ */

CREATE TABLE IF NOT EXISTS public.staff_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  report_type text NOT NULL DEFAULT 'activity'
    CHECK (report_type IN ('activity', 'program', 'financial', 'communication', 'incident', 'periodic')),
  format text NOT NULL DEFAULT 'write'
    CHECK (format IN ('write', 'document', 'table')),
  summary text,
  body text,
  table_columns jsonb,
  table_rows jsonb,
  period_start date,
  period_end date,
  attachment_path text,
  attachment_name text,
  attachment_type text,
  attachment_size bigint,
  status text NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'submitted', 'in_review', 'approved', 'rejected', 'changes_requested')),
  stage text NOT NULL DEFAULT 'draft'
    CHECK (stage IN ('draft', 'review', 'approval', 'done')),
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name text,
  author_roles text[] NOT NULL DEFAULT '{}',
  author_rank integer NOT NULL DEFAULT 0,
  reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewer_name text,
  reviewed_at timestamptz,
  review_note text,
  approver_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  approver_name text,
  approved_at timestamptz,
  approval_note text,
  submitted_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.staff_report_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES public.staff_reports(id) ON DELETE CASCADE,
  actor_id uuid,
  actor_name text,
  action text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.staff_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_report_events ENABLE ROW LEVEL SECURITY;

-- No policies on purpose: staff access goes through `dmgf-reports`, which uses
-- the service role only after verifying the caller's session and rank.
DROP POLICY IF EXISTS "Staff can read reports" ON public.staff_reports;
DROP POLICY IF EXISTS "Staff can manage reports" ON public.staff_reports;
DROP POLICY IF EXISTS "Staff can read report events" ON public.staff_report_events;

CREATE INDEX IF NOT EXISTS staff_reports_status_idx
  ON public.staff_reports (status, created_at DESC);
CREATE INDEX IF NOT EXISTS staff_reports_author_idx
  ON public.staff_reports (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS staff_report_events_report_idx
  ON public.staff_report_events (report_id, created_at ASC);

DROP TRIGGER IF EXISTS touch_staff_reports_updated_at ON public.staff_reports;
CREATE TRIGGER touch_staff_reports_updated_at
  BEFORE UPDATE ON public.staff_reports
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

/* ------------------------------------------------------------------ */
--  Private document bucket
/* ------------------------------------------------------------------ */

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'staff-reports',
  'staff-reports',
  false,
  8388608,
  ARRAY[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/csv',
    'text/plain',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
)
ON CONFLICT (id) DO NOTHING;

/* ------------------------------------------------------------------ */
--  Header navigation
/* ------------------------------------------------------------------ */

INSERT INTO public.content_blocks (page, block_key, label, kind, value, sort_order)
SELECT v.page, v.block_key, v.label, v.kind, v.value, v.sort_order
FROM (VALUES
  ('header', 'nav_home', 'Navigation — Home', 'text', 'Home', 20),
  ('header', 'nav_about', 'Navigation — About group', 'text', 'About', 21),
  ('header', 'nav_about_story', 'Navigation — About > Our Story', 'text', 'Our Story', 22),
  ('header', 'nav_about_story_desc', 'Navigation — About > Our Story description', 'text', 'Mission, vision & values', 23),
  ('header', 'nav_team', 'Navigation — About > Leadership', 'text', 'Leadership', 24),
  ('header', 'nav_team_desc', 'Navigation — About > Leadership description', 'text', 'Founder, directors & ambassador', 25),
  ('header', 'nav_ceo', 'Navigation — About > CEO Message', 'text', 'CEO Message', 26),
  ('header', 'nav_ceo_desc', 'Navigation — About > CEO Message description', 'text', 'A note from our founder', 27),
  ('header', 'nav_programs', 'Navigation — Programs', 'text', 'Programs', 28),
  ('header', 'nav_media', 'Navigation — Media group', 'text', 'Media', 29),
  ('header', 'nav_events', 'Navigation — Media > Events', 'text', 'Events', 30),
  ('header', 'nav_events_desc', 'Navigation — Media > Events description', 'text', 'Upcoming & past activities', 31),
  ('header', 'nav_gallery', 'Navigation — Media > Gallery', 'text', 'Gallery', 32),
  ('header', 'nav_gallery_desc', 'Navigation — Media > Gallery description', 'text', 'Photos from the field', 33),
  ('header', 'nav_news', 'Navigation — Media > News', 'text', 'News', 34),
  ('header', 'nav_news_desc', 'Navigation — Media > News description', 'text', 'Stories & announcements', 35)
) AS v(page, block_key, label, kind, value, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.content_blocks b
  WHERE b.page = v.page AND b.block_key = v.block_key
);

/* ------------------------------------------------------------------ */
--  Footer navigation
/* ------------------------------------------------------------------ */

INSERT INTO public.content_blocks (page, block_key, label, kind, value, sort_order)
SELECT v.page, v.block_key, v.label, v.kind, v.value, v.sort_order
FROM (VALUES
  ('footer', 'footer_nav_home', 'Footer nav — Home', 'text', 'Home', 20),
  ('footer', 'footer_nav_about', 'Footer nav — About', 'text', 'About', 21),
  ('footer', 'footer_nav_team', 'Footer nav — Team', 'text', 'Team', 22),
  ('footer', 'footer_nav_ceo', 'Footer nav — CEO Message', 'text', 'CEO Message', 23),
  ('footer', 'footer_nav_programs', 'Footer nav — Programs', 'text', 'Programs', 24),
  ('footer', 'footer_nav_events', 'Footer nav — Events', 'text', 'Events', 25),
  ('footer', 'footer_nav_gallery', 'Footer nav — Gallery', 'text', 'Gallery', 26),
  ('footer', 'footer_nav_news', 'Footer nav — News', 'text', 'News', 27),
  ('footer', 'footer_nav_contact', 'Footer nav — Contact', 'text', 'Contact', 28)
) AS v(page, block_key, label, kind, value, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.content_blocks b
  WHERE b.page = v.page AND b.block_key = v.block_key
);

/* ------------------------------------------------------------------ */
--  Homepage statistics (label already exists as stat_<name>)
/* ------------------------------------------------------------------ */

INSERT INTO public.content_blocks (page, block_key, label, kind, value, sort_order)
SELECT v.page, v.block_key, v.label, v.kind, v.value, v.sort_order
FROM (VALUES
  ('home', 'stat_lives_value', 'Stat — Lives Impacted value', 'text', '12500', 60),
  ('home', 'stat_lives_suffix', 'Stat — Lives Impacted suffix', 'text', '+', 61),
  ('home', 'stat_women_value', 'Stat — Women Empowered value', 'text', '2400', 62),
  ('home', 'stat_women_suffix', 'Stat — Women Empowered suffix', 'text', '+', 63),
  ('home', 'stat_youth_value', 'Stat — Youth Trained value', 'text', '1800', 64),
  ('home', 'stat_youth_suffix', 'Stat — Youth Trained suffix', 'text', '+', 65),
  ('home', 'stat_children_value', 'Stat — Children Supported value', 'text', '3600', 66),
  ('home', 'stat_children_suffix', 'Stat — Children Supported suffix', 'text', '+', 67),
  ('home', 'stat_communities_value', 'Stat — Communities Reached value', 'text', '48', 68),
  ('home', 'stat_communities_suffix', 'Stat — Communities Reached suffix', 'text', '', 69),
  ('home', 'stat_volunteers_value', 'Stat — Volunteers Engaged value', 'text', '320', 70),
  ('home', 'stat_volunteers_suffix', 'Stat — Volunteers Engaged suffix', 'text', '+', 71),
  ('home', 'program_label', 'Program card label', 'text', 'Program', 72),
  ('home', 'programs_cta', 'Program card link label', 'text', 'Learn more', 73),
  ('home', 'cta_amount_1', 'Donation CTA — amount 1', 'text', '$25', 74),
  ('home', 'cta_amount_1_desc', 'Donation CTA — amount 1 description', 'text', 'School supplies', 75),
  ('home', 'cta_amount_2', 'Donation CTA — amount 2', 'text', '$50', 76),
  ('home', 'cta_amount_2_desc', 'Donation CTA — amount 2 description', 'text', 'Healthcare support', 77),
  ('home', 'cta_amount_3', 'Donation CTA — amount 3', 'text', '$100', 78),
  ('home', 'cta_amount_3_desc', 'Donation CTA — amount 3 description', 'text', 'Youth development', 79),
  ('home', 'cta_amount_4', 'Donation CTA — amount 4', 'text', '$250', 80),
  ('home', 'cta_amount_4_desc', 'Donation CTA — amount 4 description', 'text', 'Community projects', 81)
) AS v(page, block_key, label, kind, value, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.content_blocks b
  WHERE b.page = v.page AND b.block_key = v.block_key
);

/* ------------------------------------------------------------------ */
--  About values and leadership role labels
/* ------------------------------------------------------------------ */

INSERT INTO public.content_blocks (page, block_key, label, kind, value, sort_order)
SELECT v.page, v.block_key, v.label, v.kind, v.value, v.sort_order
FROM (VALUES
  ('about', 'value_1_title', 'Core value 1 — title', 'text', 'Integrity', 40),
  ('about', 'value_1_desc', 'Core value 1 — description', 'richtext', 'We act with honesty in every interaction and every decision.', 41),
  ('about', 'value_2_title', 'Core value 2 — title', 'text', 'Accountability', 42),
  ('about', 'value_2_desc', 'Core value 2 — description', 'richtext', 'We are responsible for our promises, our funds and our impact.', 43),
  ('about', 'value_3_title', 'Core value 3 — title', 'text', 'Transparency', 44),
  ('about', 'value_3_desc', 'Core value 3 — description', 'richtext', 'Our work, our finances and our outcomes are open to all.', 45),
  ('about', 'value_4_title', 'Core value 4 — title', 'text', 'Respect', 46),
  ('about', 'value_4_desc', 'Core value 4 — description', 'richtext', 'We honor the dignity of every person we serve and walk beside.', 47),
  ('about', 'lead_1_role', 'Leadership card 1 role', 'text', 'Founder & Executive Director', 48),
  ('about', 'lead_2_role', 'Leadership card 2 role', 'text', 'Programs Director', 49),
  ('about', 'lead_3_role', 'Leadership card 3 role', 'text', 'Finance & Operations', 50),
  ('about', 'lead_4_role', 'Leadership card 4 role', 'text', 'Community Partnerships', 51)
) AS v(page, block_key, label, kind, value, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.content_blocks b
  WHERE b.page = v.page AND b.block_key = v.block_key
);

/* ------------------------------------------------------------------ */
--  Program pillars (titles + bullet lists as comma-separated values)
/* ------------------------------------------------------------------ */

INSERT INTO public.content_blocks (page, block_key, label, kind, value, sort_order)
SELECT v.page, v.block_key, v.label, v.kind, v.value, v.sort_order
FROM (VALUES
  ('programs', 'pillar_1_title', 'Pillar 1 — title', 'text', 'Women Empowerment', 40),
  ('programs', 'pillar_1_items', 'Pillar 1 — focus areas (comma separated)', 'text', 'Skills development, Entrepreneurship, Financial literacy, Leadership training', 41),
  ('programs', 'pillar_2_title', 'Pillar 2 — title', 'text', 'Youth Development', 42),
  ('programs', 'pillar_2_items', 'Pillar 2 — focus areas (comma separated)', 'text', 'Mentorship, Career guidance, Leadership development, Employment readiness', 43),
  ('programs', 'pillar_3_title', 'Pillar 3 — title', 'text', 'Child Welfare', 44),
  ('programs', 'pillar_3_items', 'Pillar 3 — focus areas (comma separated)', 'text', 'Educational aid, Child protection, School support, Scholarships', 45),
  ('programs', 'pillar_4_title', 'Pillar 4 — title', 'text', 'Healthcare Support', 46),
  ('programs', 'pillar_4_items', 'Pillar 4 — focus areas (comma separated)', 'text', 'Medical outreach, Health awareness, Mental health support, Community wellness', 47),
  ('programs', 'pillar_5_title', 'Pillar 5 — title', 'text', 'Educational Support', 48),
  ('programs', 'pillar_5_items', 'Pillar 5 — focus areas (comma separated)', 'text', 'Tuition assistance, Learning materials, Tutoring, Higher-education access', 49),
  ('programs', 'pillar_6_title', 'Pillar 6 — title', 'text', 'Community Rehabilitation', 50),
  ('programs', 'pillar_6_items', 'Pillar 6 — focus areas (comma separated)', 'text', 'Community development, Livelihood support, Social protection, Advocacy initiatives', 51)
) AS v(page, block_key, label, kind, value, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.content_blocks b
  WHERE b.page = v.page AND b.block_key = v.block_key
);

/* ------------------------------------------------------------------ */
--  Donation tiers, impact copy and sponsorship cards
/* ------------------------------------------------------------------ */

INSERT INTO public.content_blocks (page, block_key, label, kind, value, sort_order)
SELECT v.page, v.block_key, v.label, v.kind, v.value, v.sort_order
FROM (VALUES
  ('donate', 'tier_amounts', 'Donation amounts (comma separated USD)', 'text', '25,50,100,250,500,1000', 40),
  ('donate', 'impact_25', 'Impact copy — $25', 'richtext', 'Supports school supplies for a child for one term.', 41),
  ('donate', 'impact_50', 'Impact copy — $50', 'richtext', 'Provides healthcare and medication for a family.', 42),
  ('donate', 'impact_100', 'Impact copy — $100', 'richtext', 'Sponsors a youth in vocational training.', 43),
  ('donate', 'impact_250', 'Impact copy — $250', 'richtext', 'Funds a community development project.', 44),
  ('donate', 'impact_500', 'Impact copy — $500', 'richtext', 'Sponsors an educational initiative for a class.', 45),
  ('donate', 'impact_1000', 'Impact copy — $1000', 'richtext', 'Transforms an entire community with sustained support.', 46),
  ('donate', 'impact_fallback', 'Impact copy — any other amount', 'richtext', 'Funds critical work across our programs.', 47),
  ('donate', 'donate_button', 'Donation request button label', 'cta', 'Discuss a donation', 48),
  ('donate', 'sponsor_1_title', 'Sponsorship card 1 — title', 'text', 'Project Sponsorship', 49),
  ('donate', 'sponsor_1_desc', 'Sponsorship card 1 — description', 'richtext', 'Underwrite a specific initiative end-to-end.', 50),
  ('donate', 'sponsor_2_title', 'Sponsorship card 2 — title', 'text', 'Community Sponsorship', 51),
  ('donate', 'sponsor_2_desc', 'Sponsorship card 2 — description', 'richtext', 'Lift an entire community with integrated support.', 52),
  ('donate', 'sponsor_3_title', 'Sponsorship card 3 — title', 'text', 'Education Sponsorship', 53),
  ('donate', 'sponsor_3_desc', 'Sponsorship card 3 — description', 'richtext', 'Fund tuition, books and mentorship for learners.', 54),
  ('donate', 'sponsor_4_title', 'Sponsorship card 4 — title', 'text', 'Healthcare Sponsorship', 55),
  ('donate', 'sponsor_4_desc', 'Sponsorship card 4 — description', 'richtext', 'Support medical outreach and wellness programs.', 56),
  ('donate', 'sponsor_5_title', 'Sponsorship card 5 — title', 'text', 'Women Sponsorship', 57),
  ('donate', 'sponsor_5_desc', 'Sponsorship card 5 — description', 'richtext', 'Sponsor an entrepreneur or training cohort.', 58),
  ('donate', 'sponsor_6_title', 'Sponsorship card 6 — title', 'text', 'Youth Sponsorship', 59),
  ('donate', 'sponsor_6_desc', 'Sponsorship card 6 — description', 'richtext', 'Sponsor career and leadership development.', 60)
) AS v(page, block_key, label, kind, value, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.content_blocks b
  WHERE b.page = v.page AND b.block_key = v.block_key
);

/* ------------------------------------------------------------------ */
--  Contact labels and CEO photo
/* ------------------------------------------------------------------ */

INSERT INTO public.content_blocks (page, block_key, label, kind, value, sort_order)
SELECT v.page, v.block_key, v.label, v.kind, v.value, v.sort_order
FROM (VALUES
  ('contact', 'info_address_title', 'Contact card — address label', 'text', 'Headquarters', 40),
  ('contact', 'info_hours_title', 'Contact card — hours label', 'text', 'Office Hours', 41),
  ('contact', 'info_email_title', 'Contact card — email label', 'text', 'Email', 42),
  ('contact', 'info_phone_title', 'Contact card — phone label', 'text', 'Phone', 43),
  ('contact', 'map_title', 'Map frame title', 'text', 'DMGF location', 44),
  ('ceo_message', 'ceo_photo', 'CEO photo', 'image_url', '', 40)
) AS v(page, block_key, label, kind, value, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.content_blocks b
  WHERE b.page = v.page AND b.block_key = v.block_key
);

/* ------------------------------------------------------------------ */
--  Repair imported SEO rows ("text" / "image_url" stored as value)
/* ------------------------------------------------------------------ */

UPDATE public.content_blocks
SET value = 'Giving Hope. Empowering Communities. Transforming Lives. · DMGF'
WHERE page = 'home' AND block_key = 'seo_title' AND value IN ('text', '') ;

UPDATE public.content_blocks
SET value = 'Deesire Moore Grace Foundation — a Liberian nonprofit empowering women, youth and children through education, healthcare, livelihoods and advocacy.'
WHERE page = 'home' AND block_key = 'seo_description' AND value IN ('text', '');

UPDATE public.content_blocks SET value = 'About · Deesire Moore Grace Foundation'
WHERE page = 'about' AND block_key = 'seo_title' AND value IN ('text', '');
UPDATE public.content_blocks SET value = 'Who we are: a legally registered Liberian nonprofit dedicated to empowering women, youth and children through compassion, integrity and accountability.'
WHERE page = 'about' AND block_key = 'seo_description' AND value IN ('text', '');

UPDATE public.content_blocks SET value = 'Our Team · Deesire Moore Grace Foundation'
WHERE page = 'team' AND block_key = 'seo_title' AND value IN ('text', '');
UPDATE public.content_blocks SET value = 'Meet the leadership of DMGF — Founder & CEO Ms. Deesire Moore, Global Director Mr. Shedrick K. Nungehn, Communication Director, Program Director, Financial Director and Brand Ambassador Ms. Sannah K. Ballah.'
WHERE page = 'team' AND block_key = 'seo_description' AND value IN ('text', '');

UPDATE public.content_blocks SET value = 'CEO Message · Ms. Deesire Moore · DMGF'
WHERE page = 'ceo_message' AND block_key = 'seo_title' AND value IN ('text', '');
UPDATE public.content_blocks SET value = 'A personal message from Ms. Deesire Moore, Founder & CEO of the Deesire Moore Grace Foundation.'
WHERE page = 'ceo_message' AND block_key = 'seo_description' AND value IN ('text', '');

UPDATE public.content_blocks SET value = 'Programs · DMGF'
WHERE page = 'programs' AND block_key = 'seo_title' AND value IN ('text', '');
UPDATE public.content_blocks SET value = 'Women empowerment, youth development, child welfare, healthcare support, education and community rehabilitation programs across Liberia.'
WHERE page = 'programs' AND block_key = 'seo_description' AND value IN ('text', '');

UPDATE public.content_blocks SET value = 'Events · DMGF'
WHERE page = 'events' AND block_key = 'seo_title' AND value IN ('text', '');
UPDATE public.content_blocks SET value = 'Upcoming fundraisers, outreach programs, workshops and conferences from Deesire Moore Grace Foundation.'
WHERE page = 'events' AND block_key = 'seo_description' AND value IN ('text', '');

UPDATE public.content_blocks SET value = 'Gallery · DMGF'
WHERE page = 'gallery' AND block_key = 'seo_title' AND value IN ('text', '');
UPDATE public.content_blocks SET value = 'Photos and stories from the field — communities, programs and transformation.'
WHERE page = 'gallery' AND block_key = 'seo_description' AND value IN ('text', '');

UPDATE public.content_blocks SET value = 'News & Stories · DMGF'
WHERE page = 'news' AND block_key = 'seo_title' AND value IN ('text', '');
UPDATE public.content_blocks SET value = 'Stories, announcements and field updates from Deesire Moore Grace Foundation.'
WHERE page = 'news' AND block_key = 'seo_description' AND value IN ('text', '');

UPDATE public.content_blocks SET value = 'Contact · DMGF'
WHERE page = 'contact' AND block_key = 'seo_title' AND value IN ('text', '');
UPDATE public.content_blocks SET value = 'Reach the Deesire Moore Grace Foundation team in Monrovia, Liberia. Office hours, email, phone numbers and WhatsApp.'
WHERE page = 'contact' AND block_key = 'seo_description' AND value IN ('text', '');

UPDATE public.content_blocks SET value = 'Donate · DMGF'
WHERE page = 'donate' AND block_key = 'seo_title' AND value IN ('text', '');
UPDATE public.content_blocks SET value = 'Discuss a one-time, monthly, or sponsorship donation supporting women, youth and children in Liberia.'
WHERE page = 'donate' AND block_key = 'seo_description' AND value IN ('text', '');

UPDATE public.content_blocks SET value = 'Volunteer & Membership · DMGF'
WHERE page = 'volunteer' AND block_key = 'seo_title' AND value IN ('text', '');
UPDATE public.content_blocks SET value = 'Join the Deesire Moore Grace Foundation volunteer team and meet the members carrying our mission across Liberia.'
WHERE page = 'volunteer' AND block_key = 'seo_description' AND value IN ('text', '');

-- Open Graph images must be a URL or empty, never the block kind.
UPDATE public.content_blocks
SET value = NULL
WHERE block_key = 'seo_og_image' AND value IN ('image_url', 'text');
