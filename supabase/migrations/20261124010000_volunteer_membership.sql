-- Volunteer applications and the public member directory.
--
-- WHAT THIS DOES
--   * Creates `volunteer_applications`: one row per person who applies through
--     /volunteer. It holds the application, the optional profile photo, the
--     "important information" (date of birth, emergency contact, health /
--     accessibility notes), the consent flag, the review outcome and the
--     welcome-email delivery state.
--   * `status` drives the workflow: pending -> approved | rejected.
--   * `is_public` lets an approved member be hidden from the public page
--     without losing their record.
--   * The table is readable by nobody over the REST API: the public page and
--     the admin console both go through the `dmgf-volunteer` Edge Function,
--     which uses the service role and only ever exposes approved, public rows
--     to anonymous visitors. No anon/authenticated policy is created.
--
-- Safe to re-run: every statement is idempotent.

CREATE TABLE IF NOT EXISTS public.volunteer_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  area_of_interest text NOT NULL DEFAULT '',
  skills text NOT NULL DEFAULT '',
  availability text NOT NULL DEFAULT '',
  motivation text NOT NULL DEFAULT '',
  photo_url text,
  -- "Important information" collected with the application.
  date_of_birth text NOT NULL DEFAULT '',
  emergency_contact_name text NOT NULL DEFAULT '',
  emergency_contact_phone text NOT NULL DEFAULT '',
  health_notes text NOT NULL DEFAULT '',
  consent boolean NOT NULL DEFAULT false,
  -- review workflow
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'rejected')),
  review_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  -- membership / directory
  is_public boolean NOT NULL DEFAULT true,
  member_since timestamptz,
  -- automatic welcome email
  welcome_email_sent_at timestamptz,
  welcome_email_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.volunteer_applications ENABLE ROW LEVEL SECURITY;

-- No policies on purpose: only the service role (Edge Function) may read or
-- write this table. Drop any stale permissive policy from earlier attempts.
DROP POLICY IF EXISTS "Anyone can read volunteer applications" ON public.volunteer_applications;
DROP POLICY IF EXISTS "Staff can read volunteer applications" ON public.volunteer_applications;

CREATE INDEX IF NOT EXISTS volunteer_applications_status_idx
  ON public.volunteer_applications (status, created_at DESC);

CREATE INDEX IF NOT EXISTS volunteer_applications_created_idx
  ON public.volunteer_applications (created_at DESC);

-- One active membership per email address. Rejected or pending applications are
-- not affected, so someone may re-apply after a rejection.
CREATE UNIQUE INDEX IF NOT EXISTS volunteer_applications_approved_email_idx
  ON public.volunteer_applications (lower(email))
  WHERE status = 'approved';

DROP TRIGGER IF EXISTS touch_volunteer_applications_updated_at ON public.volunteer_applications;
CREATE TRIGGER touch_volunteer_applications_updated_at
  BEFORE UPDATE ON public.volunteer_applications
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- Photos live in the existing public `site-media` bucket under `volunteers/`.
-- Uploads are made by the Edge Function with the service role, so the bucket
-- does not need (and does not get) an anonymous insert policy.
