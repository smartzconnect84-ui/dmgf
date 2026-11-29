import { createEdgeActionFor } from "@/lib/edge-api";

/**
 * Client wrappers for the `dmgf-reports` Edge Function. Rank and permissions
 * are computed on the server from the caller's own roles, so the UI only ever
 * mirrors the `permissions` flags it is given.
 */

export const REPORT_TYPES = [
  "activity",
  "program",
  "financial",
  "communication",
  "incident",
  "periodic",
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_TYPE_LABELS: Record<ReportType, string> = {
  activity: "Activity / field",
  program: "Program",
  financial: "Financial",
  communication: "Communication",
  incident: "Incident",
  periodic: "Periodic (weekly / monthly / annual)",
};

export const REPORT_FORMATS = ["write", "document", "table"] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const REPORT_FORMAT_LABELS: Record<ReportFormat, string> = {
  write: "Write online",
  document: "Upload document",
  table: "Build a table",
};

export type ReportStatus =
  | "draft"
  | "submitted"
  | "in_review"
  | "approved"
  | "rejected"
  | "changes_requested";

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  draft: "Draft",
  submitted: "Awaiting review",
  in_review: "Awaiting approval",
  approved: "Approved",
  changes_requested: "Changes requested",
  rejected: "Rejected",
};

export type ReportEvent = {
  id: string;
  report_id: string;
  actor_id: string | null;
  actor_name: string | null;
  action: string;
  note: string | null;
  created_at: string;
};

export type ReportPermissions = {
  canEdit: boolean;
  canDelete: boolean;
  canSubmit: boolean;
  canReview: boolean;
  canApprove: boolean;
  canReopen: boolean;
};

export type StaffReport = {
  id: string;
  title: string;
  report_type: ReportType;
  format: ReportFormat;
  summary: string | null;
  body: string | null;
  table_columns: string[] | null;
  table_rows: string[][] | null;
  period_start: string | null;
  period_end: string | null;
  attachment_path: string | null;
  attachment_name: string | null;
  attachment_type: string | null;
  attachment_size: number | null;
  attachment_url: string | null;
  status: ReportStatus;
  stage: "draft" | "review" | "approval" | "done";
  author_id: string;
  author_name: string | null;
  author_roles: string[];
  author_rank: number;
  reviewer_name: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  approver_name: string | null;
  approved_at: string | null;
  approval_note: string | null;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
  events: ReportEvent[];
  permissions: ReportPermissions;
};

export type ReportsContext = {
  viewer: {
    id: string;
    name: string;
    roles: string[];
    rank: number;
    isAdmin: boolean;
    topRole: string;
  };
  roleRanks: Record<
    string,
    { rank: number; label: string; reviews: ReportType[] }
  >;
  counts: Record<string, number>;
};

export type ReportDraft = {
  id?: string;
  title: string;
  reportType: ReportType;
  format: ReportFormat;
  summary: string;
  body: string;
  periodStart: string | null;
  periodEnd: string | null;
  tableColumns: string[];
  tableRows: string[][];
  attachment?: { name: string; data: string } | null;
  removeAttachment?: boolean;
  /** True when an uploaded file is already stored for this report. */
  hasAttachment?: boolean;
  attachmentName?: string | null;
};

export const listReports = createEdgeActionFor<StaffReport[]>("dmgf-reports", "listReports");
export const fetchReportsContext = createEdgeActionFor<ReportsContext>(
  "dmgf-reports",
  "staffContext",
);
export const saveReport = createEdgeActionFor<{ ok: boolean; id: string }>(
  "dmgf-reports",
  "saveReport",
);
export const submitReport = createEdgeActionFor("dmgf-reports", "submitReport");
export const reviewReport = createEdgeActionFor("dmgf-reports", "reviewReport");
export const approveReport = createEdgeActionFor("dmgf-reports", "approveReport");
export const reopenReport = createEdgeActionFor("dmgf-reports", "reopenReport");
export const deleteReport = createEdgeActionFor("dmgf-reports", "deleteReport");
