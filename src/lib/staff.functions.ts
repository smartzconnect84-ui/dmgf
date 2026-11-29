import { createEdgeAction } from "@/lib/edge-api";

export const STAFF_ROLES = [
  "admin",
  "editor",
  "ceo",
  "global_director",
  "communication_director",
  "program_director",
  "financial_director",
  "brand_ambassador",
  "volunteer",
] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
export const ALL_STAFF_ROLES: StaffRole[] = [...STAFF_ROLES];
export const STAFF_MESSAGING_ROLES: StaffRole[] = STAFF_ROLES.filter(
  (role) => role !== "volunteer",
);

export type StaffProfile = {
  userId: string;
  email: string | null;
  roles: StaffRole[];
  isStaff: boolean;
  isAdmin: boolean;
  displayName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  phone: string | null;
  department: string | null;
  location: string | null;
  jobTitle: string | null;
  isActive: boolean;
};

/** One row of the internal staff directory. */
export type StaffDirectoryEntry = {
  id: string;
  email: string;
  name: string;
  roles: StaffRole[];
  avatarUrl: string | null;
  jobTitle: string | null;
  department: string | null;
  location: string | null;
  phone: string | null;
  isActive: boolean;
  lastSignInAt: string | null;
};

/** Display name with sensible fallbacks so the UI can greet a member by name. */
export function memberName(profile: { displayName?: string | null; email?: string | null }) {
  return profile.displayName?.trim() || profile.email?.split("@")[0] || "Staff member";
}

export function initialsOf(name: string | null | undefined) {
  return (name || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export const getMyStaffProfile = createEdgeAction<StaffProfile>("getMyStaffProfile");
export const updateMyStaffProfile = createEdgeAction("updateMyStaffProfile");
export const ensureDemoStaff = createEdgeAction("ensureDemoStaff");
export const listDemoStaff = createEdgeAction("listDemoStaff");
export const staffListDonations = createEdgeAction("staffListDonations");
export const staffUpsertDonation = createEdgeAction("staffUpsertDonation");
export const staffDeleteDonation = createEdgeAction("staffDeleteDonation");
export const staffListSubmissions = createEdgeAction("staffListSubmissions");
export const listStaffRecipients = createEdgeAction("listStaffRecipients");
export const listStaffMessages = createEdgeAction("listStaffMessages");
export const sendStaffMessage = createEdgeAction("sendStaffMessage");
export const markStaffMessageRead = createEdgeAction("markStaffMessageRead");
export const staffExportPrograms = createEdgeAction("staffExportPrograms");
export const staffImportPrograms = createEdgeAction("staffImportPrograms");
export const staffUpdatePassword = createEdgeAction("staffUpdatePassword");
export const listStaffDirectory = createEdgeAction<StaffDirectoryEntry[]>("listStaffDirectory");
