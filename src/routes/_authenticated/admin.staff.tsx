import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@/lib/use-server-fn";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  adminAssignRole,
  adminCreateStaffUser,
  adminDeleteStaffUser,
  adminListStaffUsers,
  adminListUserStatus,
  adminRemoveRole,
  adminSendPasswordReset,
  adminSetUserActive,
  adminUpdateMember,
  inviteStaff,
  type StaffMember,
} from "@/lib/admin.functions";
import { STAFF_ROLES, initialsOf, type StaffRole } from "@/lib/staff.functions";
import { roleLabel } from "@/lib/staff-access";
import { ROLE_DIRECTORY } from "@/lib/roles";
import { setPublished } from "@/lib/records";
import { PublishToggle } from "@/components/admin/PublishToggle";
import { ImageUpload } from "@/components/admin/ImageUpload";
import {
  Ban,
  KeyRound,
  Loader2,
  MailCheck,
  Pencil,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { toast } from "sonner";

// Same list the edge function validates against, so the picker cannot offer a
// role the server would reject.
const ROLES = STAFF_ROLES;

/** A Supabase suspension is stored as a future `banned_until` timestamp. */
function isSuspended(bannedUntil?: string | null) {
  return Boolean(bannedUntil && new Date(bannedUntil) > new Date());
}

export const Route = createFileRoute("/_authenticated/admin/staff")({
  component: StaffMgmtPage,
});

type Tab = "members" | "roles";

function StaffMgmtPage() {
  const qc = useQueryClient();
  const list = useServerFn(adminListStaffUsers);
  const assign = useServerFn(adminAssignRole);
  const remove = useServerFn(adminRemoveRole);
  const invite = useServerFn(inviteStaff);
  const createUser = useServerFn(adminCreateStaffUser);
  const resetPassword = useServerFn(adminSendPasswordReset);
  const setActive = useServerFn(adminSetUserActive);
  const deleteUser = useServerFn(adminDeleteStaffUser);
  const statusFn = useServerFn(adminListUserStatus);
  const { data } = useQuery({ queryKey: ["adm", "staff-users"], queryFn: () => list() });
  const statusQ = useQuery({ queryKey: ["adm", "user-status"], queryFn: () => statusFn() });
  const statusById = useMemo<Record<string, { bannedUntil: string | null }>>(
    () => Object.fromEntries((statusQ.data ?? []).map((s) => [s.id, s])),
    [statusQ.data],
  );

  const [tab, setTab] = useState<Tab>("members");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<StaffRole | "all">("all");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<StaffRole>("editor");
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [mode, setMode] = useState<"invite" | "password">("invite");
  const [password, setPassword] = useState("");

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["adm", "staff-users"] });
    void qc.invalidateQueries({ queryKey: ["adm", "user-status"] });
    void qc.invalidateQueries({ queryKey: ["staff-directory"] });
  };

  const inviteM = useMutation({
    mutationFn: () => invite({ data: { email, role } }),
    onSuccess: () => {
      toast.success("Invited");
      refresh();
      setEmail("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createM = useMutation({
    mutationFn: (v: { email: string; password: string; role: StaffRole }) =>
      createUser({ data: v }),
    onSuccess: () => {
      toast.success("Account created");
      refresh();
      setEmail("");
      setPassword("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resetM = useMutation({
    mutationFn: (memberEmail: string) => resetPassword({ data: { email: memberEmail } }),
    onSuccess: () => toast.success("Password reset email sent"),
    onError: (e: Error) => toast.error(e.message),
  });

  const activeM = useMutation({
    mutationFn: (v: { userId: string; active: boolean }) => setActive({ data: v }),
    onSuccess: (_r, v) => {
      toast.success(v.active ? "Sign-in restored" : "Account suspended");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteM = useMutation({
    mutationFn: (userId: string) => deleteUser({ data: { userId } }),
    onSuccess: () => {
      toast.success("Account deleted");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const assignM = useMutation({
    mutationFn: (v: { userId: string; role: StaffRole }) => assign({ data: v }),
    onSuccess: () => {
      toast.success("Role assigned");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeM = useMutation({
    mutationFn: (v: { userId: string; role: StaffRole }) => remove({ data: v }),
    onSuccess: () => {
      toast.success("Role removed");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const publishM = useMutation({
    mutationFn: (v: { id: string; published: boolean }) =>
      setPublished("profiles", v.id, v.published),
    onSuccess: (_d, v) => {
      toast.success(v.published ? "Listed in the directory" : "Hidden from the directory");
      refresh();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveMember = useMutation({
    mutationFn: (v: Record<string, unknown>) => adminUpdateMember({ data: v }),
    onSuccess: () => {
      toast.success("Profile saved");
      refresh();
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const members = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data ?? []).filter((member) => {
      if (roleFilter !== "all" && !member.roles.includes(roleFilter)) return false;
      if (!term) return true;
      return [member.display_name, member.email, member.department, member.location, member.job_title]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [data, roleFilter, search]);

  const roleCounts = useMemo(() => {
    const counts: Partial<Record<StaffRole, number>> = {};
    for (const member of data ?? []) {
      for (const r of member.roles as StaffRole[]) counts[r] = (counts[r] ?? 0) + 1;
    }
    return counts;
  }, [data]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Staff, Roles & Directory</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Who has access, what each role can do, and the profile shown in the staff directory.
          </p>
        </div>
        <div className="inline-flex rounded-lg border border-border overflow-hidden">
          {(
            [
              ["members", "Members & directory"],
              ["roles", "Roles & permissions"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-3.5 py-2 text-sm transition ${
                tab === key ? "bg-ink text-white" : "bg-white text-muted-foreground hover:bg-muted"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === "members" ? (
        <>
          <div className="bg-white border border-border rounded-2xl p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                {mode === "invite" ? "Invite new staff" : "Create staff account"}
              </div>
              <div className="inline-flex rounded-lg border border-border overflow-hidden text-xs">
                {(
                  [
                    ["invite", "Email invite"],
                    ["password", "Set password"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setMode(key)}
                    className={`px-3 py-1.5 transition ${
                      mode === key
                        ? "bg-ink text-white"
                        : "bg-white text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@example.com"
                type="email"
                className="flex-1 min-w-[200px] rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
              />
              {mode === "password" && (
                <input
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Temporary password (8+ characters)"
                  type="password"
                  autoComplete="new-password"
                  className="flex-1 min-w-[200px] rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
                />
              )}
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="rounded-lg border border-border px-3 py-2 text-sm bg-white"
              >
                {ROLES.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </select>
              <button
                onClick={() => {
                  if (!email) return;
                  if (mode === "invite") {
                    inviteM.mutate();
                    return;
                  }
                  if (password.length < 8) {
                    toast.error("Use at least 8 characters for the temporary password");
                    return;
                  }
                  createM.mutate({ email, password, role });
                }}
                disabled={
                  !email ||
                  inviteM.isPending ||
                  createM.isPending ||
                  (mode === "password" && password.length < 8)
                }
                className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink disabled:opacity-40"
              >
                {inviteM.isPending || createM.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : mode === "invite" ? (
                  <UserPlus className="h-4 w-4" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}{" "}
                {mode === "invite" ? "Invite" : "Create account"}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              {mode === "invite"
                ? "Sends a Supabase invitation email so the member sets their own password."
                : "Creates a confirmed account right away with a temporary password — share it with the member and ask them to change it from My Account."}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search members"
                className="w-full rounded-lg border border-border pl-9 pr-3 py-2 text-sm bg-white outline-none focus:border-gold"
              />
            </div>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as StaffRole | "all")}
              className="rounded-lg border border-border px-3 py-2 text-sm bg-white"
            >
              <option value="all">All roles ({data?.length ?? 0})</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)} ({roleCounts[r] ?? 0})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {members.map((member) => (
              <div key={member.id} className="bg-white border border-border rounded-xl p-4">
                <div className="flex flex-wrap items-start gap-4">
                  {member.avatar_url ? (
                    <img
                      src={member.avatar_url}
                      alt=""
                      className="h-11 w-11 rounded-full object-cover border border-gold/30"
                    />
                  ) : (
                    <span className="h-11 w-11 rounded-full grid place-items-center bg-ink text-gold text-xs">
                      {initialsOf(member.display_name || member.email)}
                    </span>
                  )}
                  <div className="flex-1 min-w-[200px]">
                    <div className="font-medium text-sm">
                      {member.display_name || member.email}
                      {!member.is_active && (
                        <span className="ml-2 text-[10px] uppercase tracking-wider text-muted-foreground">
                          Unlisted
                        </span>
                      )}
                      {isSuspended(statusById[member.id]?.bannedUntil) && (
                        <span className="ml-2 text-[10px] uppercase tracking-wider text-red-700 bg-red-50 border border-red-200 px-1.5 py-0.5 rounded">
                          Suspended
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">{member.email}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {[member.job_title, member.department, member.location]
                        .filter(Boolean)
                        .join(" · ") || "No profile details yet"}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <PublishToggle
                      compact
                      published={member.is_active}
                      busy={publishM.isPending && publishM.variables?.id === member.id}
                      onToggle={() =>
                        publishM.mutate({ id: member.id, published: !member.is_active })
                      }
                    />
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <button
                        onClick={() => setEditing(member)}
                        className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-border hover:border-gold hover:text-gold"
                      >
                        <Pencil className="h-3 w-3" /> Edit profile
                      </button>
                      <button
                        onClick={() => resetM.mutate(member.email)}
                        disabled={resetM.isPending}
                        title={`Send a password reset email to ${member.email}`}
                        className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-border hover:border-gold hover:text-gold disabled:opacity-50"
                      >
                        <MailCheck className="h-3 w-3" /> Reset password
                      </button>
                      <button
                        onClick={() =>
                          activeM.mutate({
                            userId: member.id,
                            active: isSuspended(statusById[member.id]?.bannedUntil),
                          })
                        }
                        disabled={activeM.isPending}
                        className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-border hover:border-gold hover:text-gold disabled:opacity-50"
                      >
                        {isSuspended(statusById[member.id]?.bannedUntil) ? (
                          <>
                            <RotateCcw className="h-3 w-3" /> Restore access
                          </>
                        ) : (
                          <>
                            <Ban className="h-3 w-3" /> Suspend
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => {
                          if (
                            window.confirm(
                              `Delete ${member.email}? Their sign-in and roles are removed permanently.`,
                            )
                          ) {
                            deleteM.mutate(member.id);
                          }
                        }}
                        disabled={deleteM.isPending}
                        className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-border text-red-700 hover:border-red-300 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" /> Delete
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 mt-3">
                  {(member.roles as StaffRole[]).map((r) => (
                    <span
                      key={r}
                      className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider bg-ink text-gold border border-gold/30 px-2 py-1 rounded-full"
                    >
                      <ShieldCheck className="h-2.5 w-2.5" />
                      {roleLabel(r)}
                      <button
                        onClick={() => removeM.mutate({ userId: member.id, role: r })}
                        className="hover:text-red-300"
                        aria-label={`Remove ${roleLabel(r)}`}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                  {(member.roles ?? []).length === 0 && (
                    <span className="text-xs text-muted-foreground">No roles</span>
                  )}
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      assignM.mutate({ userId: member.id, role: e.target.value as StaffRole });
                      e.target.value = "";
                    }}
                    className="text-xs rounded-full border border-dashed border-border px-2 py-1 bg-white text-muted-foreground"
                    aria-label="Add role"
                  >
                    <option value="">+ Add role</option>
                    {ROLES.filter((r) => !member.roles.includes(r)).map((r) => (
                      <option key={r} value={r}>
                        {roleLabel(r)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
            {members.length === 0 && (
              <p className="text-sm text-muted-foreground">No members match that filter.</p>
            )}
          </div>
        </>
      ) : (
        <div className="grid md:grid-cols-2 gap-4">
          {ROLE_DIRECTORY.map((definition) => (
            <section
              key={definition.role}
              className="bg-white border border-border rounded-2xl overflow-hidden flex flex-col"
            >
              <header className="px-5 py-4 bg-ink text-white">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-display text-lg text-gold">{definition.label}</div>
                  <span className="text-[10px] uppercase tracking-wider bg-white/10 px-2 py-1 rounded-full">
                    {roleCounts[definition.role] ?? 0} member
                    {(roleCounts[definition.role] ?? 0) === 1 ? "" : "s"}
                  </span>
                </div>
                <div className="text-[11px] text-white/60 mt-1">{definition.role}</div>
              </header>
              <div className="p-5 space-y-3 flex-1">
                <p className="text-sm text-muted-foreground">{definition.summary}</p>
                {definition.adminConsole && (
                  <div className="inline-flex items-center gap-1.5 text-xs bg-gold/15 text-gold-deep border border-gold/40 px-2.5 py-1 rounded-full">
                    <ShieldCheck className="h-3 w-3" /> Admin console access
                  </div>
                )}
                <div>
                  <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-1.5">
                    Permissions
                  </div>
                  <ul className="space-y-1.5">
                    {definition.permissions.map((permission) => (
                      <li key={`${definition.role}-${permission.to}`} className="text-xs">
                        <span className="font-medium">{permission.module}:</span>{" "}
                        <span className="text-muted-foreground">{permission.ability}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>
          ))}
        </div>
      )}

      {editing && (
        <MemberEditor
          member={editing}
          busy={saveMember.isPending}
          onClose={() => setEditing(null)}
          onSave={(values) => saveMember.mutate({ userId: editing.id, ...values })}
        />
      )}
    </div>
  );
}

function MemberEditor({
  member,
  busy,
  onClose,
  onSave,
}: {
  member: StaffMember;
  busy: boolean;
  onClose: () => void;
  onSave: (values: Record<string, unknown>) => void;
}) {
  const [form, setForm] = useState({
    display_name: member.display_name ?? "",
    job_title: member.job_title ?? "",
    department: member.department ?? "",
    location: member.location ?? "",
    phone: member.phone ?? "",
    bio: member.bio ?? "",
    avatar_url: member.avatar_url ?? "",
    is_active: member.is_active,
  });
  const set = (key: keyof typeof form, value: string | boolean) =>
    setForm((current) => ({ ...current, [key]: value }));

  const field = (key: keyof typeof form, label: string, textarea = false) => (
    <div className={textarea ? "sm:col-span-2" : ""}>
      <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1">
        {label}
      </label>
      {textarea ? (
        <textarea
          rows={4}
          value={String(form[key])}
          onChange={(e) => set(key, e.target.value)}
          className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
        />
      ) : (
        <input
          value={String(form[key])}
          onChange={(e) => set(key, e.target.value)}
          className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
        />
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-ink/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-xl max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl">
        <div className="sticky top-0 bg-white border-b border-border p-4 flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl">Edit member profile</h2>
            <div className="text-xs text-muted-foreground">{member.email}</div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-muted rounded-lg" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <ImageUpload
            label="Avatar"
            value={form.avatar_url}
            onChange={(url) => set("avatar_url", url)}
            folder="profiles"
            hint="Square crop recommended (400×400+)."
          />
          <div className="grid sm:grid-cols-2 gap-3">
            {field("display_name", "Display name")}
            {field("job_title", "Job title")}
            {field("department", "Department")}
            {field("location", "Location")}
            {field("phone", "Phone")}
          </div>
          {field("bio", "Bio", true)}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => set("is_active", e.target.checked)}
            />
            Listed in the staff directory
          </label>
        </div>
        <div className="sticky bottom-0 bg-white border-t border-border p-4 flex gap-2 justify-end">
          <button onClick={onClose} className="px-4 py-2 text-sm border border-border rounded-lg">
            Cancel
          </button>
          <button
            onClick={() => onSave(form)}
            disabled={busy || !form.display_name.trim()}
            className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save
          </button>
        </div>
      </div>
    </div>
  );
}
