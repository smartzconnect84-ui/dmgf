import { createEdgeActionFor } from "@/lib/edge-api";

/**
 * Volunteer applications + public membership directory.
 *
 * Public visitors may submit an application and read the approved member list;
 * every other action is administrator-only and enforced inside the function.
 */
const volunteerAction = <T = unknown>(action: string) =>
  createEdgeActionFor<T>("dmgf-volunteer", action);

export type VolunteerStatus = "pending" | "approved" | "rejected";

export type VolunteerMember = {
  id: string;
  full_name: string;
  area_of_interest: string | null;
  location: string | null;
  photo_url: string | null;
  member_since: string | null;
};

export type VolunteerApplication = {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  location: string;
  area_of_interest: string;
  skills: string;
  availability: string;
  motivation: string;
  photo_url: string | null;
  date_of_birth: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  health_notes: string;
  consent: boolean;
  status: VolunteerStatus;
  review_notes: string | null;
  reviewed_at: string | null;
  is_public: boolean;
  member_since: string | null;
  welcome_email_sent_at: string | null;
  welcome_email_error: string | null;
  created_at: string;
};

export type VolunteerApplicationInput = {
  fullName: string;
  email: string;
  phone?: string;
  location?: string;
  areaOfInterest?: string;
  skills?: string;
  availability?: string;
  motivation?: string;
  dateOfBirth?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  healthNotes?: string;
  consent: boolean;
  photo?: string | null;
};

export type ReviewResult = {
  ok: boolean;
  application: VolunteerApplication;
  email: { sent: boolean; error: string | null } | null;
};

export const listVolunteerMembers = volunteerAction<VolunteerMember[]>("listMembers");
export const submitVolunteerApplication = volunteerAction<{ ok: boolean; id: string | null }>(
  "submitApplication",
);
export const listVolunteerApplications = volunteerAction<VolunteerApplication[]>("listApplications");
export const reviewVolunteerApplication = volunteerAction<ReviewResult>("reviewApplication");
export const setVolunteerVisibility = volunteerAction("setVisibility");
export const deleteVolunteerApplication = volunteerAction("deleteApplication");
