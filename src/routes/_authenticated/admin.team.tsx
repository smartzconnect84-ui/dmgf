import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@/lib/use-server-fn";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  PUBLIC_QUERY_KEYS,
  adminDeleteTeam,
  adminListTeam,
  adminUpsertTeam,
} from "@/lib/cms.functions";
import { setPublished as setPublishedRecord } from "@/lib/records";
import { PublishToggle } from "@/components/admin/PublishToggle";
import { Plus, Trash2, Save, Loader2, X, User, Search, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { ImageUpload } from "@/components/admin/ImageUpload";
import { initialsOf, listStaffDirectory, type StaffDirectoryEntry } from "@/lib/staff.functions";
import { roleLabel } from "@/lib/staff-access";

export const Route = createFileRoute("/_authenticated/admin/team")({
  component: TeamPage,
});

type Member = {
  id?: string;
  name: string;
  role_title: string;
  photo_url?: string | null;
  bio?: string | null;
  email?: string | null;
  sort_order: number;
  is_active: boolean;
};

// Roster rows that predate Supabase storage point at the retired Lovable asset
// host, which 404s. Treat them as "no photo" so the editor shows the placeholder
// instead of a broken image.
function usablePhoto(url?: string | null) {
  if (!url) return undefined;
  if (url.startsWith("/__l5e/")) return undefined;
  return url;
}

const empty: Member = {
  name: "",
  role_title: "",
  photo_url: "",
  bio: "",
  email: "",
  sort_order: 0,
  is_active: true,
};

export function TeamPage() {
  const qc = useQueryClient();
  const list = useServerFn(adminListTeam);
  const upsert = useServerFn(adminUpsertTeam);
  const del = useServerFn(adminDeleteTeam);
  const [edit, setEdit] = useState<Member | null>(null);
  const [staffSearch, setStaffSearch] = useState("");
  const publicKey = PUBLIC_QUERY_KEYS.team_members;

  const { data } = useQuery({ queryKey: ["adm", "team"], queryFn: () => list() });
  const directoryFn = useServerFn(listStaffDirectory);
  const { data: staff } = useQuery({
    queryKey: ["staff-directory"],
    queryFn: () => directoryFn(),
    staleTime: 60_000,
  });

  // A staff member already on the public page is matched by e-mail, the only
  // field both the profile and the Team row share.
  const teamByEmail = new Map(
    (data ?? [])
      .filter((member) => member.email?.trim())
      .map((member) => [member.email!.trim().toLowerCase(), member]),
  );
  const staffTerm = staffSearch.trim().toLowerCase();
  const staffProfiles = (staff ?? []).filter((member) => {
    if (!staffTerm) return true;
    return [member.name, member.email, member.jobTitle, member.department, member.location]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(staffTerm));
  });

  /** Open the editor with the profile's photo, name and title already filled in. */
  function addFromProfile(member: StaffDirectoryEntry) {
    const existing = teamByEmail.get(member.email.trim().toLowerCase());
    const fallbackRole = member.roles[0] ? roleLabel(member.roles[0]) : "Staff";
    setEdit({
      id: existing?.id,
      name: member.name,
      role_title: member.jobTitle?.trim() || existing?.role_title || fallbackRole,
      photo_url: member.avatarUrl ?? existing?.photo_url ?? "",
      bio: existing?.bio ?? "",
      email: member.email,
      sort_order: existing?.sort_order ?? (data?.length ?? 0) + 1,
      is_active: existing?.is_active ?? true,
    });
  }

  const save = useMutation({
    mutationFn: (m: Member) => upsert({ data: m }),
    onSuccess: () => {
      toast.success("Saved");
      qc.invalidateQueries({ queryKey: ["adm", "team"] });
      qc.invalidateQueries({ queryKey: publicKey });
      setEdit(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["adm", "team"] });
      qc.invalidateQueries({ queryKey: publicKey });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const publish = useMutation({
    mutationFn: (v: { id: string; published: boolean }) =>
      setPublishedRecord("team_members", v.id, v.published),
    onSuccess: (_d, v) => {
      toast.success(v.published ? "Published — live on the Team page" : "Unpublished — hidden");
      qc.invalidateQueries({ queryKey: ["adm", "team"] });
      qc.invalidateQueries({ queryKey: publicKey });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="font-display text-3xl">Team</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Leadership and ambassadors shown on the Team page.
          </p>
        </div>
        <button
          onClick={() => setEdit({ ...empty, sort_order: (data?.length ?? 0) + 1 })}
          className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink"
        >
          <Plus className="h-4 w-4" /> Add member
        </button>
      </div>

      {(staff?.length ?? 0) > 0 && (
        <section className="bg-white border border-border rounded-2xl overflow-hidden">
          <header className="px-5 py-3 bg-ink text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs uppercase tracking-[0.25em] text-gold">
                Publish staff profiles
              </div>
              <div className="text-[11px] text-white/60 mt-1">
                Each member uploads their photo in My Account; pick them here to add or refresh
                their public Team profile.
              </div>
            </div>
            <Link
              to="/staff/profile"
              className="inline-flex items-center gap-1.5 text-[11px] border border-gold/40 text-gold px-3 py-1.5 rounded-full hover:bg-gold/10"
            >
              <User className="h-3 w-3" /> My Account
            </Link>
          </header>
          <div className="p-5 space-y-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                value={staffSearch}
                onChange={(e) => setStaffSearch(e.target.value)}
                placeholder="Search staff by name, title or department"
                className="w-full rounded-lg border border-border pl-9 pr-3 py-2 text-sm bg-white outline-none focus:border-gold"
              />
            </div>
            <div className="grid sm:grid-cols-2 gap-2">
              {staffProfiles.map((member) => {
                const existing = teamByEmail.get(member.email.trim().toLowerCase());
                return (
                  <div
                    key={member.id}
                    className="flex items-center gap-3 border border-border rounded-xl p-3"
                  >
                    {member.avatarUrl ? (
                      <img
                        src={member.avatarUrl}
                        alt=""
                        className="h-11 w-11 rounded-full object-cover border border-gold/30 shrink-0"
                      />
                    ) : (
                      <span className="h-11 w-11 rounded-full grid place-items-center bg-ink text-gold text-xs shrink-0">
                        {initialsOf(member.name)}
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{member.name}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {member.jobTitle || member.roles.map(roleLabel).join(" · ") || "Staff"}
                      </div>
                      {existing && (
                        <div className="text-[10px] uppercase tracking-wider text-gold-deep mt-0.5">
                          {existing.is_active ? "On Team page" : "Unpublished"}
                        </div>
                      )}
                      {!existing && !member.avatarUrl && (
                        <div className="text-[10px] text-muted-foreground mt-0.5">
                          No photo yet — add one in My Account
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => addFromProfile(member)}
                      className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-border hover:border-gold hover:text-gold shrink-0"
                    >
                      <UserPlus className="h-3 w-3" />
                      {existing ? (existing.is_active ? "Update" : "Republish") : "Add"}
                    </button>
                  </div>
                );
              })}
            </div>
            {staffProfiles.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {staff && staff.length === 0
                  ? "No staff profiles yet."
                  : "No staff match that search."}
              </p>
            )}
          </div>
        </section>
      )}

      <div className="grid sm:grid-cols-2 gap-3">
        {data?.map((m) => (
          <div
            key={m.id}
            className="bg-white border border-border rounded-xl p-4 flex gap-3 items-center"
          >
            {usablePhoto(m.photo_url) ? (
              <img
                src={usablePhoto(m.photo_url)}
                alt=""
                className="h-14 w-14 object-cover rounded-full bg-muted"
              />
            ) : (
              <div className="h-14 w-14 rounded-full bg-muted grid place-items-center text-muted-foreground">
                <User className="h-5 w-5" />
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="font-medium truncate">{m.name}</div>
              <div className="text-xs text-muted-foreground">{m.role_title}</div>
              <div className="text-[10px] text-muted-foreground">
                #{m.sort_order} · {m.is_active ? "Live on Team page" : "Draft"}
              </div>
              <div className="mt-2">
                <PublishToggle
                  published={m.is_active}
                  compact
                  busy={publish.isPending && publish.variables?.id === m.id}
                  onToggle={() => m.id && publish.mutate({ id: m.id, published: !m.is_active })}
                />
              </div>
            </div>
            <button
              onClick={() => setEdit(m)}
              className="px-3 py-1.5 text-xs border border-border rounded-lg hover:border-gold"
            >
              Edit
            </button>
            <button
              onClick={() => confirm("Delete?") && remove.mutate(m.id)}
              className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>

      {edit && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white w-full max-w-xl rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-border p-4 flex items-center justify-between">
              <h2 className="font-display text-xl">{edit.id ? "Edit member" : "New member"}</h2>
              <button onClick={() => setEdit(null)} className="p-2 hover:bg-muted rounded-lg">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <F l="Name" v={edit.name} on={(v) => setEdit({ ...edit, name: v })} />
              <F
                l="Role title"
                v={edit.role_title}
                on={(v) => setEdit({ ...edit, role_title: v })}
              />
              <ImageUpload
                label="Headshot"
                value={edit.photo_url ?? ""}
                onChange={(v) => setEdit({ ...edit, photo_url: v })}
                folder="team"
                hint="Upload a square or portrait photo (800×800+). Clear it to show initials instead."
              />
              <F l="Email" v={edit.email ?? ""} on={(v) => setEdit({ ...edit, email: v })} />
              <F l="Bio" v={edit.bio ?? ""} on={(v) => setEdit({ ...edit, bio: v })} textarea />
              <F
                l="Sort order"
                v={String(edit.sort_order)}
                on={(v) => setEdit({ ...edit, sort_order: parseInt(v) || 0 })}
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={edit.is_active}
                  onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })}
                />
                Published on the Team page
              </label>
            </div>
            <div className="sticky bottom-0 bg-white border-t border-border p-4 flex gap-2 justify-end">
              <button
                onClick={() => setEdit(null)}
                className="px-4 py-2 text-sm border border-border rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => save.mutate(edit)}
                disabled={save.isPending}
                className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink disabled:opacity-60"
              >
                {save.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}{" "}
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function F({
  l,
  v,
  on,
  textarea,
}: {
  l: string;
  v: string;
  on: (v: string) => void;
  textarea?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1">
        {l}
      </label>
      {textarea ? (
        <textarea
          value={v}
          onChange={(e) => on(e.target.value)}
          rows={4}
          className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
        />
      ) : (
        <input
          value={v}
          onChange={(e) => on(e.target.value)}
          className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
        />
      )}
    </div>
  );
}
