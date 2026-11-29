import { STAFF_MODULES, roleLabel } from "@/lib/staff-access";
import { STAFF_ROLES, type StaffRole } from "@/lib/staff.functions";

/**
 * Role & permission directory.
 *
 * Built from `STAFF_MODULES` so the documented permissions cannot drift from
 * the modules the staff portal actually gates on. `admin` is a full-access
 * role and is therefore described against every module.
 */
export type RolePermission = { module: string; to: string; ability: string };

export type RoleDefinition = {
  role: StaffRole;
  label: string;
  summary: string;
  adminConsole: boolean;
  permissions: RolePermission[];
};

const SUMMARIES: Record<StaffRole, string> = {
  admin: "Full control of the site, staff accounts, roles and every content module.",
  editor: "Publishing support role with access to their own account and staff directory.",
  ceo: "Founder oversight: reads donations and submissions, manages team, events and news.",
  global_director: "Global programmes oversight and site-wide visibility.",
  communication_director: "Owns the public voice: banners, pages, media, gallery, events, news and settings.",
  program_director: "Owns programmes, gallery assets and events delivery.",
  financial_director: "Owns donation records and financial reporting.",
  brand_ambassador: "Reads volunteer sign-ups and represents the foundation externally.",
  volunteer: "Access to their own account and the staff directory.",
};

export const ROLE_DIRECTORY: RoleDefinition[] = STAFF_ROLES.map((role) => ({
  role,
  label: roleLabel(role),
  summary: SUMMARIES[role],
  adminConsole: role === "admin",
  permissions: STAFF_MODULES.filter(
    (module) => role === "admin" || module.roles.includes(role),
  ).map((module) => ({
    module: module.label,
    to: module.to,
    ability:
      role === "admin"
        ? `Full access — ${module.description.toLowerCase()}`
        : (module.responsibility[role] ?? module.description),
  })),
}));

export function roleDefinition(role: StaffRole) {
  return ROLE_DIRECTORY.find((entry) => entry.role === role);
}

/** Modules a role can open in the staff portal (admin: everything). */
export function modulesFor(role: StaffRole) {
  return STAFF_MODULES.filter((module) => role === "admin" || module.roles.includes(role));
}
