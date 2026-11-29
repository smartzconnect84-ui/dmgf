import { createEdgeAction, createEdgeActionFor } from "@/lib/edge-api";
import { STAFF_ROLES, type StaffRole } from "@/lib/staff.functions";

export const OWNER_EMAIL = "info24dmgf@gmail.com";
export const removeDemoAccounts = createEdgeAction("removeDemoAccounts");
export const ensureOwnerAdmin = createEdgeAction("ensureOwnerAdmin");
export const ensureProductionSettings = createEdgeAction("ensureProductionSettings");
export const grantSelfFullAccess = createEdgeAction("grantSelfFullAccess");

/** A member as returned by `adminListStaffUsers` (auth user + profile + roles). */
export type StaffMember = {
  id: string;
  email: string;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed_at: string | null;
  roles: string[];
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  phone: string | null;
  department: string | null;
  location: string | null;
  job_title: string | null;
  is_active: boolean;
};

export const adminListStaffUsers = createEdgeAction<StaffMember[]>("adminListStaffUsers");
export const adminAssignRole = createEdgeAction("adminAssignRole");
export const adminRemoveRole = createEdgeAction("adminRemoveRole");
export const adminUpdateMember = createEdgeAction("adminUpdateMember");

export type AdminStatus = {
  isAdmin: boolean;
  roles: string[];
  userId: string;
  email: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  jobTitle: string | null;
};

export const getMyAdminStatus = createEdgeAction<AdminStatus>("getMyAdminStatus");
export const inviteStaff = createEdgeAction("inviteStaff");
/** Live account status (suspension + last sign-in) from the account service. */
export type UserStatus = {
  id: string;
  email: string;
  bannedUntil: string | null;
  lastSignInAt: string | null;
};

const accountAction = <T = unknown>(action: string) => createEdgeActionFor<T>("dmgf-account", action);

export const adminListUserStatus = accountAction<UserStatus[]>("listUserStatus");
export const adminCreateStaffUser = accountAction<{ ok: boolean; userId: string }>("createStaffUser");
export const adminSendPasswordReset = accountAction("sendPasswordReset");
export const adminSetUserActive = accountAction("setUserActive");
export const adminDeleteStaffUser = accountAction("deleteStaffUser");
export { STAFF_ROLES };
export type { StaffRole };
