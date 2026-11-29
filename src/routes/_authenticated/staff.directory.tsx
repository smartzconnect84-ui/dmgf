import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@/lib/use-server-fn";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  listStaffDirectory,
  initialsOf,
  type StaffDirectoryEntry,
  type StaffRole,
} from "@/lib/staff.functions";
import { STAFF_ROLES } from "@/lib/staff.functions";
import { roleLabel } from "@/lib/staff-access";
import { Mail, MapPin, Phone, Search, MessageSquare, ShieldCheck } from "lucide-react";

export const Route = createFileRoute("/_authenticated/staff/directory")({
  component: DirectoryPage,
});

function DirectoryPage() {
  const fn = useServerFn(listStaffDirectory);
  const { data, isLoading, error } = useQuery({
    queryKey: ["staff-directory"],
    queryFn: () => fn(),
    staleTime: 60_000,
  });
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<StaffRole | "all">("all");

  const members = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (data ?? []).filter((member: StaffDirectoryEntry) => {
      if (role !== "all" && !member.roles.includes(role)) return false;
      if (!term) return true;
      return [member.name, member.email, member.department, member.location, member.jobTitle]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(term));
    });
  }, [data, role, search]);

  const counts = useMemo(() => {
    const map: Partial<Record<StaffRole, number>> = {};
    for (const member of data ?? []) {
      for (const r of member.roles) map[r] = (map[r] ?? 0) + 1;
    }
    return map;
  }, [data]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl">Staff Directory</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Everyone with a staff role, what they do, and how to reach them.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, role, department or location"
            className="w-full rounded-lg border border-border pl-9 pr-3 py-2 text-sm bg-white outline-none focus:border-gold"
          />
        </div>
        <select
          value={role}
          onChange={(e) => setRole(e.target.value as StaffRole | "all")}
          className="rounded-lg border border-border px-3 py-2 text-sm bg-white"
        >
          <option value="all">All roles ({data?.length ?? 0})</option>
          {STAFF_ROLES.map((r) => (
            <option key={r} value={r}>
              {roleLabel(r)} ({counts[r] ?? 0})
            </option>
          ))}
        </select>
      </div>

      {isLoading && <p className="text-sm text-muted-foreground">Loading directory…</p>}
      {error && (
        <p className="text-sm text-destructive">
          Could not load the directory: {error instanceof Error ? error.message : "unknown error"}
        </p>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {members.map((member) => (
          <article
            key={member.id}
            className="bg-white border border-border rounded-2xl p-5 flex flex-col gap-3"
          >
            <div className="flex items-center gap-3">
              {member.avatarUrl ? (
                <img
                  src={member.avatarUrl}
                  alt=""
                  className="h-12 w-12 rounded-full object-cover border border-gold/30"
                />
              ) : (
                <span className="h-12 w-12 rounded-full grid place-items-center bg-ink text-gold text-sm">
                  {initialsOf(member.name)}
                </span>
              )}
              <div className="min-w-0">
                <div className="font-display text-lg truncate">{member.name}</div>
                <div className="text-xs text-muted-foreground truncate">
                  {member.jobTitle || roleLabel(member.roles[0]) || "Staff"}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {member.roles.map((r) => (
                <span
                  key={r}
                  className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider bg-ink text-gold border border-gold/30 px-2 py-1 rounded-full"
                >
                  <ShieldCheck className="h-2.5 w-2.5" />
                  {roleLabel(r)}
                </span>
              ))}
              {!member.isActive && (
                <span className="text-[10px] uppercase tracking-wider bg-muted text-muted-foreground px-2 py-1 rounded-full">
                  Unpublished
                </span>
              )}
            </div>

            <dl className="text-xs text-muted-foreground space-y-1">
              {member.department && (
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3 w-3 text-gold" /> {member.department}
                </div>
              )}
              {member.location && (
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3 w-3 text-gold" /> {member.location}
                </div>
              )}
              {member.phone && (
                <div className="flex items-center gap-1.5">
                  <Phone className="h-3 w-3 text-gold" />
                  <a href={`tel:${member.phone}`} className="hover:text-gold">
                    {member.phone}
                  </a>
                </div>
              )}
              <div className="flex items-center gap-1.5">
                <Mail className="h-3 w-3 text-gold" />
                <a href={`mailto:${member.email}`} className="hover:text-gold truncate">
                  {member.email}
                </a>
              </div>
            </dl>

            <Link
              to="/staff/messages"
              className="mt-auto inline-flex items-center justify-center gap-1.5 text-xs px-3 py-2 rounded-lg border border-border hover:border-gold hover:text-gold transition"
            >
              <MessageSquare className="h-3.5 w-3.5" /> Message
            </Link>
          </article>
        ))}
      </div>

      {!isLoading && members.length === 0 && (
        <p className="text-sm text-muted-foreground">No staff match that search.</p>
      )}
    </div>
  );
}
