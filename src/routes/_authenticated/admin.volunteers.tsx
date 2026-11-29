import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Trash2,
  Download,
  Search,
  Eye,
  EyeOff,
  Mail,
  RotateCcw,
  Users,
  Camera,
  ShieldAlert,
  Loader2,
  MapPin,
  CalendarDays,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteVolunteerApplication,
  listVolunteerApplications,
  reviewVolunteerApplication,
  setVolunteerVisibility,
  type VolunteerApplication,
  type VolunteerStatus,
} from "@/lib/volunteer.functions";

export const Route = createFileRoute("/_authenticated/admin/volunteers")({
  component: VolunteersPage,
});

type Filter = VolunteerStatus | "all";

const statusStyles: Record<VolunteerStatus, string> = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  approved: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rejected: "bg-red-50 text-red-600 border-red-200",
};

const statusLabels: Record<VolunteerStatus, string> = {
  pending: "Pending review",
  approved: "Approved member",
  rejected: "Not approved",
};

function initials(name: string) {
  return (name || "")
    .split(" ")
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function csvCell(value: unknown) {
  return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

function VolunteersPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>("pending");
  const [search, setSearch] = useState("");

  const { data, isLoading, error } = useQuery({
    queryKey: ["adm", "volunteer-applications"],
    queryFn: () => listVolunteerApplications(),
  });

  const items = useMemo(() => data ?? [], [data]);

  function refresh() {
    qc.invalidateQueries({ queryKey: ["adm", "volunteer-applications"] });
    qc.invalidateQueries({ queryKey: ["pub", "volunteer-members"] });
  }

  const review = useMutation({
    mutationFn: (input: {
      id: string;
      status: VolunteerStatus;
      notes?: string;
      resendEmail?: boolean;
    }) => reviewVolunteerApplication({ data: input }),
    onSuccess: (result, variables) => {
      refresh();
      if (variables.status !== "approved") {
        toast.success(variables.status === "rejected" ? "Application declined" : "Moved back to review");
        return;
      }
      if (result.email?.sent) {
        toast.success("Approved — welcome email sent to the volunteer.");
      } else {
        toast.warning(
          `Approved and published, but the welcome email was not sent: ${result.email?.error ?? "unknown error"}`,
          { duration: 9000 },
        );
      }
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const visibility = useMutation({
    mutationFn: (input: { id: string; isPublic: boolean }) => setVolunteerVisibility({ data: input }),
    onSuccess: () => {
      refresh();
      toast.success("Public visibility updated");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteVolunteerApplication({ data: { id } }),
    onSuccess: () => {
      refresh();
      toast.success("Application deleted");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const counts = useMemo(() => {
    return {
      all: items.length,
      pending: items.filter((i) => i.status === "pending").length,
      approved: items.filter((i) => i.status === "approved").length,
      rejected: items.filter((i) => i.status === "rejected").length,
    };
  }, [items]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filter !== "all" && item.status !== filter) return false;
      if (!q) return true;
      return [item.full_name, item.email, item.phone, item.location, item.area_of_interest]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [items, filter, search]);

  const emailIssue = items.find((i) => i.status === "approved" && i.welcome_email_error);

  function exportCsv() {
    // Export is a document attachment (CSV). Photos stay as media links.
    const rows = filter === "all" ? items : items.filter((i) => i.status === filter);
    const headers = [
      "full_name",
      "email",
      "phone",
      "location",
      "area_of_interest",
      "availability",
      "skills",
      "motivation",
      "date_of_birth",
      "emergency_contact_name",
      "emergency_contact_phone",
      "health_notes",
      "photo_url",
      "status",
      "is_public",
      "member_since",
      "review_notes",
      "welcome_email_sent_at",
      "welcome_email_error",
      "created_at",
    ];
    const csv = [
      headers.join(","),
      ...rows.map((row) =>
        headers
          .map((header) =>
            csvCell(
              header === "is_public"
                ? row.is_public
                  ? "yes"
                  : "no"
                : (row as unknown as Record<string, unknown>)[header],
            ),
          )
          .join(","),
      ),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `dmgf-volunteers-${filter}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl">Volunteers &amp; Members</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Review applications, approve members and manage the public volunteer directory.
          </p>
        </div>
        <button
          onClick={exportCsv}
          disabled={!items.length}
          className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink transition disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export CSV
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(
          [
            { key: "pending", label: "Pending", icon: Clock },
            { key: "approved", label: "Approved", icon: CheckCircle2 },
            { key: "rejected", label: "Not approved", icon: XCircle },
            { key: "all", label: "All applications", icon: Users },
          ] as const
        ).map((stat) => (
          <button
            key={stat.key}
            onClick={() => setFilter(stat.key)}
            className={`bg-white border rounded-xl p-4 text-left transition ${
              filter === stat.key ? "border-gold shadow-sm" : "border-border hover:border-gold/50"
            }`}
          >
            <stat.icon className="h-4 w-4 text-gold-deep" />
            <div className="font-display text-2xl mt-2">{counts[stat.key]}</div>
            <div className="text-xs text-muted-foreground">{stat.label}</div>
          </button>
        ))}
      </div>

      {emailIssue && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-sm text-amber-800">
            <strong>Welcome emails are not being delivered yet.</strong> Add{" "}
            <code className="bg-white/70 px-1 rounded">RESEND_API_KEY</code> in Supabase → Edge
            Functions → Secrets, then approve again with “Resend email”. Members are still approved and
            published.
            <div className="mt-1 text-xs text-amber-700 break-words">{emailIssue.welcome_email_error}</div>
          </div>
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, email, phone or location"
          className="w-full rounded-xl border border-border bg-white pl-9 pr-4 py-2.5 text-sm outline-none focus:border-gold"
        />
      </div>

      {isLoading && (
        <div className="bg-white border border-border rounded-xl p-10 text-center text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 mx-auto mb-2 animate-spin" /> Loading applications…
        </div>
      )}

      {error && (
        <div className="bg-white border border-red-200 rounded-xl p-6 text-sm text-red-600">
          {(error as Error).message}
        </div>
      )}

      {!isLoading && !error && visible.length === 0 && (
        <div className="bg-white border border-border rounded-xl p-10 text-center text-sm text-muted-foreground">
          <Users className="h-6 w-6 mx-auto mb-2 opacity-50" />
          {items.length === 0
            ? "No volunteer applications yet. Applications submitted on /volunteer appear here."
            : "Nothing matches this filter or search."}
        </div>
      )}

      <div className="space-y-3">
        {visible.map((application) => (
          <ApplicationCard
            key={application.id}
            application={application}
            busy={review.isPending || visibility.isPending || remove.isPending}
            onApprove={() =>
              review.mutate({ id: application.id, status: "approved", notes: application.review_notes ?? "" })
            }
            onResend={() =>
              review.mutate({
                id: application.id,
                status: "approved",
                notes: application.review_notes ?? "",
                resendEmail: true,
              })
            }
            onReject={() => {
              const notes = window.prompt("Reason for declining (optional, kept private):") ?? "";
              review.mutate({ id: application.id, status: "rejected", notes });
            }}
            onRestore={() => review.mutate({ id: application.id, status: "pending" })}
            onTogglePublic={() =>
              visibility.mutate({ id: application.id, isPublic: !application.is_public })
            }
            onDelete={() => {
              if (window.confirm(`Delete ${application.full_name}'s application and photo permanently?`))
                remove.mutate(application.id);
            }}
          />
        ))}
      </div>
    </div>
  );
}

function ApplicationCard({
  application,
  busy,
  onApprove,
  onReject,
  onRestore,
  onResend,
  onTogglePublic,
  onDelete,
}: {
  application: VolunteerApplication;
  busy: boolean;
  onApprove: () => void;
  onReject: () => void;
  onRestore: () => void;
  onResend: () => void;
  onTogglePublic: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className={`bg-white border rounded-xl ${
        application.status === "pending" ? "border-gold/40 shadow-sm" : "border-border"
      }`}
    >
      <div className="p-4 flex items-start gap-4">
        <div className="h-14 w-14 rounded-full overflow-hidden bg-muted border border-border shrink-0 grid place-items-center">
          {application.photo_url ? (
            <img src={application.photo_url} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-xs font-medium text-muted-foreground">
              {initials(application.full_name) || <Camera className="h-4 w-4" />}
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-sm truncate">{application.full_name}</span>
            <span
              className={`text-[10px] uppercase tracking-wider border px-2 py-0.5 rounded-full ${statusStyles[application.status]}`}
            >
              {statusLabels[application.status]}
            </span>
            {application.status === "approved" && (
              <span
                className={`inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full border ${
                  application.is_public
                    ? "bg-ink text-gold border-gold/30"
                    : "bg-muted text-muted-foreground border-border"
                }`}
              >
                {application.is_public ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                {application.is_public ? "Public" : "Hidden"}
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-muted-foreground truncate">
            {application.email}
            {application.phone ? ` · ${application.phone}` : ""}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
            <span>{application.area_of_interest || "No area selected"}</span>
            {application.location && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {application.location}
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3 w-3" /> Applied {formatDate(application.created_at)}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {application.status !== "approved" && (
            <button
              onClick={onApprove}
              disabled={busy}
              title="Approve and send welcome email"
              className="inline-flex items-center gap-1.5 bg-emerald-600 text-white text-xs px-3 py-2 rounded-lg hover:bg-emerald-700 transition disabled:opacity-50"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Approve
            </button>
          )}
          {application.status === "pending" && (
            <button
              onClick={onReject}
              disabled={busy}
              title="Decline this application"
              className="inline-flex items-center gap-1.5 border border-red-200 text-red-600 text-xs px-3 py-2 rounded-lg hover:bg-red-50 transition disabled:opacity-50"
            >
              <XCircle className="h-3.5 w-3.5" /> Decline
            </button>
          )}
          <button
            onClick={() => setOpen((v) => !v)}
            className="text-xs px-3 py-2 rounded-lg border border-border hover:border-gold transition"
          >
            {open ? "Hide details" : "Details"}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-border p-4 space-y-4">
          {application.photo_url && (
            <a href={application.photo_url} target="_blank" rel="noreferrer" className="block w-fit">
              <img
                src={application.photo_url}
                alt={application.full_name}
                className="h-32 w-32 rounded-lg object-cover border border-border"
              />
            </a>
          )}

          <div className="grid sm:grid-cols-2 gap-4 text-sm">
            <Detail label="Email" value={application.email} />
            <Detail label="Phone" value={application.phone || "—"} />
            <Detail label="Location" value={application.location || "—"} />
            <Detail label="Area of interest" value={application.area_of_interest || "—"} />
            <Detail label="Availability" value={application.availability || "—"} />
            <Detail label="Date of birth" value={application.date_of_birth || "—"} />
            <Detail
              label="Emergency contact"
              value={
                application.emergency_contact_name || application.emergency_contact_phone
                  ? `${application.emergency_contact_name || "—"}${
                      application.emergency_contact_phone
                        ? ` · ${application.emergency_contact_phone}`
                        : ""
                    }`
                  : "—"
              }
            />
            <Detail label="Health / access notes" value={application.health_notes || "—"} />
            <Detail label="Skills & experience" value={application.skills || "—"} wide />
            <Detail label="Motivation" value={application.motivation || "—"} wide />
            <Detail label="Consent given" value={application.consent ? "Yes" : "No"} />
            <Detail
              label="Member since"
              value={application.member_since ? formatDate(application.member_since) : "—"}
            />
            {application.review_notes && (
              <Detail label="Review note" value={application.review_notes} wide />
            )}
          </div>

          {application.status === "approved" && (
            <div
              className={`rounded-lg border p-3 text-xs ${
                application.welcome_email_sent_at
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              <div className="flex items-center gap-2 font-medium">
                <Mail className="h-3.5 w-3.5" />
                {application.welcome_email_sent_at
                  ? `Welcome email sent ${formatDate(application.welcome_email_sent_at)}`
                  : "Welcome email not delivered"}
              </div>
              {application.welcome_email_error && (
                <div className="mt-1 break-words">{application.welcome_email_error}</div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {application.status === "approved" && (
              <>
                <button
                  onClick={onResend}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 text-xs border border-border px-3 py-1.5 rounded-lg hover:border-gold transition disabled:opacity-50"
                >
                  <Mail className="h-3 w-3" /> Resend welcome email
                </button>
                <button
                  onClick={onTogglePublic}
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 text-xs border border-border px-3 py-1.5 rounded-lg hover:border-gold transition disabled:opacity-50"
                >
                  {application.is_public ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                  {application.is_public ? "Hide from public page" : "Show on public page"}
                </button>
              </>
            )}
            {application.status === "rejected" && (
              <button
                onClick={onRestore}
                disabled={busy}
                className="inline-flex items-center gap-1.5 text-xs border border-border px-3 py-1.5 rounded-lg hover:border-gold transition disabled:opacity-50"
              >
                <RotateCcw className="h-3 w-3" /> Move back to review
              </button>
            )}
            <button
              onClick={onDelete}
              disabled={busy}
              className="inline-flex items-center gap-1.5 text-xs text-red-500 border border-red-200 px-3 py-1.5 rounded-lg hover:bg-red-50 transition disabled:opacity-50 ml-auto"
            >
              <Trash2 className="h-3 w-3" /> Delete
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function Detail({
  label,
  value,
  wide,
}: {
  label: string;
  value: string;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "sm:col-span-2" : undefined}>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="mt-1 whitespace-pre-wrap text-foreground/90">{value}</div>
    </div>
  );
}
