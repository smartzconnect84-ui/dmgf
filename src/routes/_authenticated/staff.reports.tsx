import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@/lib/use-server-fn";
import {
  REPORT_FORMATS,
  REPORT_FORMAT_LABELS,
  REPORT_STATUS_LABELS,
  REPORT_TYPES,
  REPORT_TYPE_LABELS,
  approveReport,
  deleteReport,
  fetchReportsContext,
  listReports,
  reopenReport,
  reviewReport,
  saveReport,
  submitReport,
  type ReportDraft,
  type ReportFormat,
  type ReportType,
  type StaffReport,
} from "@/lib/reports.functions";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  ShieldCheck,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/staff/reports")({
  component: ReportsPage,
});

const MAX_ATTACHMENT = 4 * 1024 * 1024;

const statusTone: Record<string, string> = {
  draft: "bg-muted text-muted-foreground border-border",
  submitted: "bg-amber-50 text-amber-800 border-amber-200",
  in_review: "bg-sky-50 text-sky-800 border-sky-200",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  changes_requested: "bg-orange-50 text-orange-800 border-orange-200",
  rejected: "bg-red-50 text-red-700 border-red-200",
};

const eventLabels: Record<string, string> = {
  created: "Draft created",
  submitted: "Submitted for review",
  recommended_for_approval: "Recommended for approval",
  changes_requested: "Changes requested",
  rejected: "Rejected",
  approved: "Approved",
  reopened: "Reopened for editing",
};

const emptyDraft: ReportDraft = {
  title: "",
  reportType: "activity",
  format: "write",
  summary: "",
  body: "",
  periodStart: null,
  periodEnd: null,
  tableColumns: ["Item", "Details", "Amount (USD)", "Status"],
  tableRows: [["", "", "", ""]],
  attachment: null,
  removeAttachment: false,
};

function fromReport(report: StaffReport): ReportDraft {
  return {
    id: report.id,
    title: report.title,
    reportType: report.report_type,
    format: report.format,
    summary: report.summary ?? "",
    body: report.body ?? "",
    periodStart: report.period_start,
    periodEnd: report.period_end,
    tableColumns: report.table_columns?.length
      ? report.table_columns
      : ["Item", "Details", "Amount (USD)", "Status"],
    tableRows: report.table_rows?.length ? report.table_rows : [["", "", "", ""]],
    attachment: null,
    removeAttachment: false,
    hasAttachment: Boolean(report.attachment_path),
    attachmentName: report.attachment_name,
  };
}

function formatDate(value: string | null) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatBytes(bytes: number | null) {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function downloadCsv(report: StaffReport) {
  const columns = report.table_columns ?? [];
  const rows = report.table_rows ?? [];
  const escape = (value: string) =>
    /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
  const csv = [columns, ...rows].map((row) => row.map(escape).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${report.title.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function ReportsPage() {
  const qc = useQueryClient();
  const list = useServerFn(listReports);
  const contextFn = useServerFn(fetchReportsContext);
  const saveFn = useServerFn(saveReport);
  const submitFn = useServerFn(submitReport);
  const reviewFn = useServerFn(reviewReport);
  const approveFn = useServerFn(approveReport);
  const reopenFn = useServerFn(reopenReport);
  const deleteFn = useServerFn(deleteReport);

  const { data, isLoading, error } = useQuery({
    queryKey: ["staff", "reports"],
    queryFn: () => list(),
  });
  const { data: context } = useQuery({
    queryKey: ["staff", "reports-context"],
    queryFn: () => contextFn(),
  });

  const reports = useMemo(() => data ?? [], [data]);
  const [filter, setFilter] = useState<"all" | "mine" | "review" | "approved">("all");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<ReportDraft | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [actionError, setActionError] = useState("");

  const selected = reports.find((report) => report.id === selectedId) ?? null;
  const viewerId = context?.viewer.id ?? "";

  useEffect(() => {
    if (selectedId && !reports.some((report) => report.id === selectedId)) setSelectedId(null);
  }, [reports, selectedId]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["staff", "reports"] });
    void qc.invalidateQueries({ queryKey: ["staff", "reports-context"] });
  };

  const visible = reports.filter((report) => {
    if (filter === "mine" && report.author_id !== viewerId) return false;
    if (filter === "review") {
      if (!report.permissions.canReview && !report.permissions.canApprove) return false;
    }
    if (filter === "approved" && report.status !== "approved") return false;
    if (search.trim()) {
      const haystack = `${report.title} ${report.author_name ?? ""} ${report.summary ?? ""} ${report.report_type}`.toLowerCase();
      if (!haystack.includes(search.trim().toLowerCase())) return false;
    }
    return true;
  });

  const counts = {
    mine: reports.filter((report) => report.author_id === viewerId).length,
    review: reports.filter(
      (report) => report.permissions.canReview || report.permissions.canApprove,
    ).length,
    approved: reports.filter((report) => report.status === "approved").length,
    drafts: reports.filter(
      (report) => report.author_id === viewerId && report.status === "draft",
    ).length,
  };

  async function run(key: string, action: () => Promise<unknown>, success: string) {
    setBusy(key);
    setActionError("");
    try {
      await action();
      toast.success(success);
      refresh();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : "The action could not be completed.";
      setActionError(message);
      toast.error(message);
      return false;
    } finally {
      setBusy("");
    }
  }

  async function persist(payload: ReportDraft) {
    return run(
      "save",
      () => saveFn({ data: payload }),
      payload.id ? "Draft updated" : "Draft saved",
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="font-display text-2xl">Reports, Review & Approval</h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl">
            Write a report online, upload a document, or build a table. Submissions climb the
            staff ranks: a more senior colleague in the responsible role reviews it, then the CEO
            or an administrator gives final approval.
          </p>
        </div>
        <button
          onClick={() => setDraft({ ...emptyDraft })}
          className="inline-flex items-center gap-2 bg-gradient-gold text-ink font-medium px-5 py-2.5 rounded-lg shadow-gold transition-transform active:scale-95"
        >
          <Plus className="h-4 w-4" /> New report
        </button>
      </div>

      {context && (
        <div className="rounded-2xl bg-ink text-white p-5 flex flex-wrap items-center gap-x-8 gap-y-4">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-gold/70">Your standing</div>
            <div className="font-display text-lg flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-gold" />
              {context.viewer.topRole}
              <span className="text-[10px] uppercase tracking-wider border border-gold/40 text-gold rounded-full px-2 py-0.5">
                Rank {context.viewer.rank}
              </span>
            </div>
          </div>
          <div className="text-[11px] text-white/60 max-w-md leading-relaxed">
            Your reports go to a higher-ranked reviewer responsible for the report type. Final
            approval needs rank {90}+ (Founder &amp; CEO or Administrator).
          </div>
          <div className="ml-auto flex gap-5 text-center">
            {[
              { label: "My drafts", value: counts.drafts },
              { label: "To review", value: counts.review },
              { label: "Approved", value: counts.approved },
            ].map((item) => (
              <div key={item.label}>
                <div className="font-display text-xl text-gold">{item.value}</div>
                <div className="text-[9px] uppercase tracking-[0.18em] text-white/50">
                  {item.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {actionError && (
        <div className="rounded-lg bg-red-50 text-red-700 px-3 py-2 text-sm">{actionError}</div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ["all", "All reports"],
            ["mine", `Mine (${counts.mine})`],
            ["review", `Needs my review (${counts.review})`],
            ["approved", `Approved (${counts.approved})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setFilter(key)}
            className={`px-3.5 py-1.5 rounded-full text-xs border transition ${
              filter === key
                ? "bg-ink text-white border-ink"
                : "bg-white border-border text-muted-foreground hover:border-gold"
            }`}
          >
            {label}
          </button>
        ))}
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search reports…"
          className="ml-auto w-full sm:w-64 rounded-lg border border-border px-3 py-2 text-sm bg-white outline-none focus:border-gold"
        />
      </div>

      {isLoading && (
        <div className="bg-white border border-border rounded-2xl p-8 text-sm text-muted-foreground">
          Loading reports…
        </div>
      )}
      {error && (
        <div className="bg-white border border-border rounded-2xl p-8 text-sm text-red-600">
          {(error as Error).message}
        </div>
      )}
      {!isLoading && !error && visible.length === 0 && (
        <div className="bg-white border border-border rounded-2xl p-8 text-sm text-muted-foreground">
          No reports in this view. Create one to start the flow.
        </div>
      )}

      <div className="grid gap-3">
        {visible.map((report) => {
          const FormatIcon =
            report.format === "document"
              ? FileUp
              : report.format === "table"
                ? FileSpreadsheet
                : FileText;
          return (
            <button
              key={report.id}
              onClick={() => {
                setSelectedId(report.id);
                setNote("");
                setActionError("");
              }}
              className="text-left bg-white border border-border rounded-2xl p-5 hover:border-gold transition group"
            >
              <div className="flex items-start gap-4">
                <span className="h-11 w-11 rounded-xl bg-cream grid place-items-center text-gold-deep shrink-0">
                  <FormatIcon className="h-5 w-5" />
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-lg leading-tight">{report.title}</span>
                    <span
                      className={`text-[10px] uppercase tracking-[0.16em] border rounded-full px-2 py-0.5 ${statusTone[report.status]}`}
                    >
                      {REPORT_STATUS_LABELS[report.status]}
                    </span>
                    {report.permissions.canReview && (
                      <span className="text-[10px] uppercase tracking-[0.16em] bg-gold/15 text-gold-deep border border-gold/40 rounded-full px-2 py-0.5">
                        Your review
                      </span>
                    )}
                    {report.permissions.canApprove && (
                      <span className="text-[10px] uppercase tracking-[0.16em] bg-ink text-gold border border-gold/40 rounded-full px-2 py-0.5">
                        Your approval
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
                    <span>{REPORT_TYPE_LABELS[report.report_type]}</span>
                    <span aria-hidden>·</span>
                    <span>{REPORT_FORMAT_LABELS[report.format]}</span>
                    <span aria-hidden>·</span>
                    <span>{report.author_name ?? "Staff"}</span>
                    <span aria-hidden>·</span>
                    <span>{formatDate(report.created_at)}</span>
                  </div>
                  {report.summary && (
                    <p className="text-sm text-muted-foreground mt-2 line-clamp-2">
                      {report.summary}
                    </p>
                  )}
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground group-hover:text-gold mt-3" />
              </div>
            </button>
          );
        })}
      </div>

      {selected && (
        <ReportDetail
          report={selected}
          note={note}
          setNote={setNote}
          busy={busy}
          onClose={() => setSelectedId(null)}
          onEdit={() => {
            setDraft(fromReport(selected));
            setSelectedId(null);
          }}
          onAction={run}
          actions={{ submitFn, reviewFn, approveFn, reopenFn, deleteFn }}
        />
      )}

      {draft && (
        <ReportEditor
          draft={draft}
          setDraft={setDraft}
          busy={busy === "save"}
          onClose={() => setDraft(null)}
          onSave={async () => {
            const ok = await persist(draft);
            if (ok) setDraft(null);
          }}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
//  Detail
/* ------------------------------------------------------------------ */

function ReportDetail({
  report,
  note,
  setNote,
  busy,
  onClose,
  onEdit,
  onAction,
  actions,
}: {
  report: StaffReport;
  note: string;
  setNote: (value: string) => void;
  busy: string;
  onClose: () => void;
  onEdit: () => void;
  onAction: (key: string, action: () => Promise<unknown>, success: string) => Promise<boolean>;
  actions: {
    submitFn: (input: { data: { id: string } }) => Promise<unknown>;
    reviewFn: (input: {
      data: { id: string; decision: "recommend" | "changes" | "reject"; note: string };
    }) => Promise<unknown>;
    approveFn: (input: { data: { id: string; note: string } }) => Promise<unknown>;
    reopenFn: (input: { data: { id: string } }) => Promise<unknown>;
    deleteFn: (input: { data: { id: string } }) => Promise<unknown>;
  };
}) {
  const perms = report.permissions;
  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full max-w-3xl max-h-[94vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl">
        <div className="sticky top-0 z-10 bg-white border-b border-border p-4 flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-gold-deep">
              {REPORT_TYPE_LABELS[report.report_type]} · {REPORT_FORMAT_LABELS[report.format]}
            </div>
            <h2 className="font-display text-2xl mt-1">{report.title}</h2>
            <div className="text-xs text-muted-foreground mt-1">
              {report.author_name ?? "Staff"} · rank {report.author_rank} · {formatDate(report.created_at)}
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-muted rounded-lg" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-[10px] uppercase tracking-[0.16em] border rounded-full px-2.5 py-1 ${statusTone[report.status]}`}
            >
              {REPORT_STATUS_LABELS[report.status]}
            </span>
            {(report.period_start || report.period_end) && (
              <span className="text-xs text-muted-foreground">
                Period: {formatDate(report.period_start)} → {formatDate(report.period_end)}
              </span>
            )}
          </div>

          {report.summary && (
            <p className="text-sm text-muted-foreground leading-relaxed">{report.summary}</p>
          )}

          {report.format === "write" && report.body && (
            <div className="rounded-xl border border-border bg-cream/40 p-4 text-sm whitespace-pre-wrap leading-relaxed">
              {report.body}
            </div>
          )}

          {report.format === "table" && report.table_columns && (
            <div className="space-y-2">
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-cream text-[11px] uppercase tracking-wider text-muted-foreground">
                    <tr>
                      {report.table_columns.map((column) => (
                        <th key={column} className="text-left p-2.5 font-medium">
                          {column}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(report.table_rows ?? []).map((row, rowIndex) => (
                      <tr key={rowIndex} className="border-t border-border">
                        {report.table_columns!.map((_, cellIndex) => (
                          <td key={cellIndex} className="p-2.5 align-top">
                            {row[cellIndex] ?? ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                onClick={() => downloadCsv(report)}
                className="inline-flex items-center gap-1.5 text-xs text-gold-deep hover:underline"
              >
                <Download className="h-3.5 w-3.5" /> Download table as CSV
              </button>
            </div>
          )}

          {report.format === "document" && (
            <div className="rounded-xl border border-border p-4 flex items-center gap-3">
              <FileText className="h-5 w-5 text-gold-deep" />
              <div className="min-w-0 flex-1">
                <div className="text-sm truncate">{report.attachment_name ?? "Document"}</div>
                <div className="text-[11px] text-muted-foreground">
                  {formatBytes(report.attachment_size)}
                </div>
              </div>
              {report.attachment_url ? (
                <a
                  href={report.attachment_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs bg-ink text-white px-3 py-2 rounded-lg hover:bg-gold hover:text-ink"
                >
                  <Download className="h-3.5 w-3.5" /> Open
                </a>
              ) : (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  <Lock className="h-3 w-3" /> Link expired
                </span>
              )}
            </div>
          )}

          {(report.review_note || report.approval_note) && (
            <div className="grid sm:grid-cols-2 gap-3">
              {report.review_note && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
                  <div className="text-[10px] uppercase tracking-wider text-amber-800 mb-1">
                    Review note · {report.reviewer_name}
                  </div>
                  {report.review_note}
                </div>
              )}
              {report.approval_note && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm">
                  <div className="text-[10px] uppercase tracking-wider text-emerald-800 mb-1">
                    Approval note · {report.approver_name}
                  </div>
                  {report.approval_note}
                </div>
              )}
            </div>
          )}

          <div>
            <h3 className="font-display text-lg mb-3">Workflow</h3>
            <ol className="space-y-3">
              {report.events.map((event) => (
                <li key={event.id} className="flex gap-3">
                  <span className="mt-1 h-2 w-2 rounded-full bg-gold shrink-0" />
                  <div>
                    <div className="text-sm">
                      <span className="font-medium">{eventLabels[event.action] ?? event.action}</span>
                      {event.actor_name && (
                        <span className="text-muted-foreground"> · {event.actor_name}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {new Date(event.created_at).toLocaleString()}
                    </div>
                    {event.note && (
                      <div className="text-xs text-muted-foreground mt-1 italic">“{event.note}”</div>
                    )}
                  </div>
                </li>
              ))}
              {report.events.length === 0 && (
                <li className="text-sm text-muted-foreground">No activity yet.</li>
              )}
            </ol>
          </div>

          {(perms.canReview || perms.canApprove || perms.canSubmit || perms.canReopen) && (
            <div className="rounded-xl border border-border p-4 space-y-3">
              <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">
                {perms.canApprove
                  ? "Final approval"
                  : perms.canReview
                    ? "Your review"
                    : "Resubmit"}
              </div>
              {(perms.canReview || perms.canApprove) && (
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  rows={2}
                  placeholder="Add a note (optional)…"
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
                />
              )}
              <div className="flex flex-wrap gap-2">
                {perms.canSubmit && (
                  <button
                    onClick={() =>
                      onAction("submit", () => actions.submitFn({ data: { id: report.id } }), "Submitted for review")
                    }
                    disabled={busy === "submit"}
                    className="inline-flex items-center gap-1.5 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink disabled:opacity-50"
                  >
                    {busy === "submit" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    Submit for review
                  </button>
                )}
                {perms.canReview && (
                  <>
                    <button
                      onClick={() =>
                        onAction(
                          "review",
                          () =>
                            actions.reviewFn({
                              data: { id: report.id, decision: "recommend", note },
                            }),
                          "Recommended for approval",
                        )
                      }
                      disabled={busy === "review"}
                      className="inline-flex items-center gap-1.5 bg-emerald-600 text-white text-sm px-4 py-2 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {busy === "review" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                      Recommend approval
                    </button>
                    <button
                      onClick={() =>
                        onAction(
                          "review",
                          () =>
                            actions.reviewFn({
                              data: { id: report.id, decision: "changes", note },
                            }),
                          "Changes requested",
                        )
                      }
                      disabled={busy === "review"}
                      className="inline-flex items-center gap-1.5 border border-orange-300 text-orange-700 text-sm px-4 py-2 rounded-lg hover:bg-orange-50 disabled:opacity-50"
                    >
                      <RotateCcw className="h-4 w-4" /> Request changes
                    </button>
                    <button
                      onClick={() =>
                        onAction(
                          "review",
                          () =>
                            actions.reviewFn({
                              data: { id: report.id, decision: "reject", note },
                            }),
                          "Report rejected",
                        )
                      }
                      disabled={busy === "review"}
                      className="inline-flex items-center gap-1.5 border border-red-200 text-red-600 text-sm px-4 py-2 rounded-lg hover:bg-red-50 disabled:opacity-50"
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </button>
                  </>
                )}
                {perms.canApprove && (
                  <button
                    onClick={() =>
                      onAction(
                        "approve",
                        () => actions.approveFn({ data: { id: report.id, note } }),
                        "Report approved",
                      )
                    }
                    disabled={busy === "approve"}
                    className="inline-flex items-center gap-1.5 bg-gradient-gold text-ink font-medium text-sm px-4 py-2 rounded-lg disabled:opacity-50"
                  >
                    {busy === "approve" ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    Give final approval
                  </button>
                )}
                {perms.canReopen && (
                  <button
                    onClick={() =>
                      onAction(
                        "reopen",
                        () => actions.reopenFn({ data: { id: report.id } }),
                        "Reopened as a draft",
                      )
                    }
                    disabled={busy === "reopen"}
                    className="inline-flex items-center gap-1.5 border border-border text-sm px-4 py-2 rounded-lg hover:border-gold disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" /> Reopen draft
                  </button>
                )}
              </div>
            </div>
          )}

          {(perms.canEdit || perms.canDelete) && (
            <div className="flex flex-wrap gap-2 pt-2 border-t border-border">
              {perms.canEdit && (
                <button
                  onClick={onEdit}
                  className="inline-flex items-center gap-1.5 text-sm border border-border px-4 py-2 rounded-lg hover:border-gold"
                >
                  <Pencil className="h-4 w-4" /> Edit draft
                </button>
              )}
              {perms.canDelete && (
                <button
                  onClick={() => {
                    if (!confirm("Delete this report? This cannot be undone.")) return;
                    void onAction(
                      "delete",
                      () => actions.deleteFn({ data: { id: report.id } }),
                      "Report deleted",
                    ).then((ok) => {
                      if (ok) onClose();
                    });
                  }}
                  disabled={busy === "delete"}
                  className="inline-flex items-center gap-1.5 text-sm text-red-600 border border-red-200 px-4 py-2 rounded-lg hover:bg-red-50 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" /> Delete
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
//  Editor
/* ------------------------------------------------------------------ */

function ReportEditor({
  draft,
  setDraft,
  busy,
  onClose,
  onSave,
}: {
  draft: ReportDraft;
  setDraft: (draft: ReportDraft) => void;
  busy: boolean;
  onClose: () => void;
  onSave: () => void;
}) {
  const [fileError, setFileError] = useState("");

  function patch(changes: Partial<ReportDraft>) {
    setDraft({ ...draft, ...changes });
  }

  function addColumn() {
    if (draft.tableColumns.length >= 8) return;
    patch({
      tableColumns: [...draft.tableColumns, `Column ${draft.tableColumns.length + 1}`],
      tableRows: draft.tableRows.map((row) => [...row, ""]),
    });
  }

  function removeColumn(index: number) {
    if (draft.tableColumns.length <= 1) return;
    patch({
      tableColumns: draft.tableColumns.filter((_, i) => i !== index),
      tableRows: draft.tableRows.map((row) => row.filter((_, i) => i !== index)),
    });
  }

  function addRow() {
    if (draft.tableRows.length >= 200) return;
    patch({ tableRows: [...draft.tableRows, draft.tableColumns.map(() => "")] });
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full max-w-3xl max-h-[94vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl">
        <div className="sticky top-0 z-10 bg-white border-b border-border p-4 flex items-center justify-between">
          <h2 className="font-display text-xl">{draft.id ? "Edit report" : "New report"}</h2>
          <button onClick={onClose} className="p-2 hover:bg-muted rounded-lg" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <Field label="Title">
            <input
              value={draft.title}
              onChange={(e) => patch({ title: e.target.value })}
              placeholder="e.g. October community outreach report"
              className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
            />
          </Field>

          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Report type (sets the responsible reviewer)">
              <select
                value={draft.reportType}
                onChange={(e) => patch({ reportType: e.target.value as ReportType })}
                className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-white"
              >
                {REPORT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {REPORT_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Period from">
                <input
                  type="date"
                  value={draft.periodStart ?? ""}
                  onChange={(e) => patch({ periodStart: e.target.value || null })}
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
                />
              </Field>
              <Field label="Period to">
                <input
                  type="date"
                  value={draft.periodEnd ?? ""}
                  onChange={(e) => patch({ periodEnd: e.target.value || null })}
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
                />
              </Field>
            </div>
          </div>

          <Field label="Summary (visible in the list)">
            <textarea
              value={draft.summary}
              onChange={(e) => patch({ summary: e.target.value })}
              rows={2}
              className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
            />
          </Field>

          <div>
            <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5">
              Format
            </div>
            <div className="grid grid-cols-3 gap-2">
              {REPORT_FORMATS.map((format) => {
                const Icon = format === "document" ? FileUp : format === "table" ? FileSpreadsheet : FileText;
                return (
                  <button
                    key={format}
                    type="button"
                    onClick={() => patch({ format: format as ReportFormat })}
                    className={`rounded-xl border p-3 text-left transition ${
                      draft.format === format
                        ? "border-gold bg-gold/10"
                        : "border-border hover:border-gold/60"
                    }`}
                  >
                    <Icon className="h-4 w-4 text-gold-deep mb-2" />
                    <div className="text-xs font-medium leading-tight">
                      {REPORT_FORMAT_LABELS[format]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {draft.format === "write" && (
            <Field label="Report body">
              <textarea
                value={draft.body}
                onChange={(e) => patch({ body: e.target.value })}
                rows={10}
                placeholder="Write the full report…"
                className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
              />
            </Field>
          )}

          {draft.format === "document" && (
            <Field label="Attachment (PDF, Word, Excel, PowerPoint, CSV, text or image — max 4 MB)">
              <div className="rounded-xl border border-dashed border-border p-4 space-y-2">
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv,.txt,.jpg,.jpeg,.png,.webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    setFileError("");
                    if (file.size > MAX_ATTACHMENT) {
                      setFileError("The file must be 4 MB or smaller.");
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () =>
                      patch({ attachment: { name: file.name, data: String(reader.result) } });
                    reader.readAsDataURL(file);
                  }}
                  className="block w-full text-sm"
                />
                {draft.attachment && (
                  <div className="text-xs text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" /> {draft.attachment.name} ready to upload
                  </div>
                )}
                {!draft.attachment && draft.hasAttachment && !draft.removeAttachment && (
                  <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <FileText className="h-3.5 w-3.5 text-gold-deep" />
                      Existing file kept: {draft.attachmentName ?? "document"}
                    </span>
                    <button
                      type="button"
                      onClick={() => patch({ removeAttachment: true })}
                      className="text-red-500 hover:underline shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                )}
                {draft.removeAttachment && (
                  <div className="text-xs text-amber-700 flex items-center justify-between gap-3">
                    <span>The existing attachment will be removed when you save.</span>
                    <button
                      type="button"
                      onClick={() => patch({ removeAttachment: false })}
                      className="text-gold-deep hover:underline shrink-0"
                    >
                      Undo
                    </button>
                  </div>
                )}
                {fileError && <div className="text-xs text-red-600">{fileError}</div>}
              </div>
            </Field>
          )}

          {draft.format === "table" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  Table ({draft.tableColumns.length} columns, {draft.tableRows.length} rows)
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={addColumn}
                    className="text-xs border border-border px-2.5 py-1.5 rounded-lg hover:border-gold"
                  >
                    + Column
                  </button>
                  <button
                    type="button"
                    onClick={addRow}
                    className="text-xs border border-border px-2.5 py-1.5 rounded-lg hover:border-gold"
                  >
                    + Row
                  </button>
                </div>
              </div>
              <div className="overflow-x-auto rounded-xl border border-border">
                <table className="w-full text-sm">
                  <thead className="bg-cream">
                    <tr>
                      {draft.tableColumns.map((column, index) => (
                        <th key={index} className="p-2 min-w-[140px]">
                          <div className="flex items-center gap-1">
                            <input
                              value={column}
                              onChange={(e) => {
                                const columns = [...draft.tableColumns];
                                columns[index] = e.target.value;
                                patch({ tableColumns: columns });
                              }}
                              className="w-full rounded border border-border px-2 py-1 text-xs font-medium"
                            />
                            <button
                              type="button"
                              onClick={() => removeColumn(index)}
                              className="text-red-400 hover:text-red-600"
                              aria-label="Remove column"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        </th>
                      ))}
                      <th className="w-8" />
                    </tr>
                  </thead>
                  <tbody>
                    {draft.tableRows.map((row, rowIndex) => (
                      <tr key={rowIndex} className="border-t border-border">
                        {draft.tableColumns.map((_, cellIndex) => (
                          <td key={cellIndex} className="p-1.5">
                            <input
                              value={row[cellIndex] ?? ""}
                              onChange={(e) => {
                                const rows = draft.tableRows.map((r) => [...r]);
                                rows[rowIndex][cellIndex] = e.target.value;
                                patch({ tableRows: rows });
                              }}
                              className="w-full rounded border border-border px-2 py-1.5 text-xs"
                            />
                          </td>
                        ))}
                        <td className="p-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              patch({ tableRows: draft.tableRows.filter((_, i) => i !== rowIndex) })
                            }
                            className="text-red-400 hover:text-red-600"
                            aria-label="Remove row"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 bg-white border-t border-border p-4 flex items-center justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm border border-border rounded-lg">
            Cancel
          </button>
          <button
            onClick={onSave}
            disabled={busy}
            className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            Save draft
          </button>
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-wider text-muted-foreground mb-1.5">{label}</div>
      {children}
    </div>
  );
}
