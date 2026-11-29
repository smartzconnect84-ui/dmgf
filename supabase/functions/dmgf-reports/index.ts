import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";

/**
 * Staff reports: creation (written, uploaded document or table), ranked
 * review and final approval.
 *
 * Access model
 *   * Every action requires a signed-in user with at least one staff role.
 *   * A report belongs to its author and starts as a draft.
 *   * Submitting moves it to `submitted` / stage `review`. It can then be
 *     reviewed by a colleague with a genuinely higher rank who is responsible
 *     for that report type (see REVIEW_ROLES). A review either recommends the
 *     report for approval, requests changes, or rejects it.
 *   * Recommended reports move to `in_review` / stage `approval`. Only a
 *     senior role (rank >= 90: CEO or admin) can give final approval.
 *   * Admins can do everything; nobody can approve their own report.
 *
 * The tables have no RLS policies, so all reads/writes use the service role
 * after the caller's identity and rank have been checked here.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

const env = (name: string) => Deno.env.get(name) ?? "";
const supabaseUrl = env("SUPABASE_URL");
const anonKey = env("SUPABASE_ANON_KEY") || env("SUPABASE_PUBLISHABLE_KEY");
const serviceKey = env("SUPABASE_SERVICE_ROLE_KEY");
if (!supabaseUrl || !anonKey || !serviceKey)
  throw new Error("Supabase Edge Function secrets are not configured.");

const admin = createClient(supabaseUrl, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

class ApiError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

const json = (value: unknown, status = 200) =>
  new Response(JSON.stringify(value), { status, headers: corsHeaders });
const throwIfError = (error: { message: string } | null) => {
  if (error) throw new ApiError(error.message);
};

/* ------------------------------------------------------------------ */
//  Roles and rank
/* ------------------------------------------------------------------ */

const STAFF_ROLES = [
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

/** Higher number = more senior. Kept small and explicit so it is auditable. */
const ROLE_RANK: Record<string, number> = {
  admin: 100,
  ceo: 90,
  global_director: 80,
  financial_director: 70,
  communication_director: 70,
  program_director: 70,
  brand_ambassador: 60,
  editor: 50,
  volunteer: 40,
};

const ROLE_LABEL: Record<string, string> = {
  admin: "Administrator",
  editor: "Editor",
  ceo: "Founder & CEO",
  global_director: "Global Director",
  communication_director: "Communication Director",
  program_director: "Program Director",
  financial_director: "Financial Director",
  brand_ambassador: "Brand Ambassador",
  volunteer: "Volunteer",
};

const REPORT_TYPES = [
  "activity",
  "program",
  "financial",
  "communication",
  "incident",
  "periodic",
] as const;
type ReportType = (typeof REPORT_TYPES)[number];

/** Who is responsible for reviewing each type of report. */
const REVIEW_ROLES: Record<ReportType, readonly string[]> = {
  activity: [
    "admin",
    "ceo",
    "global_director",
    "communication_director",
    "program_director",
    "financial_director",
  ],
  program: ["admin", "ceo", "global_director", "program_director"],
  financial: ["admin", "ceo", "financial_director"],
  communication: ["admin", "ceo", "communication_director"],
  incident: ["admin", "ceo", "global_director"],
  periodic: [
    "admin",
    "ceo",
    "global_director",
    "communication_director",
    "program_director",
    "financial_director",
  ],
};

const APPROVAL_RANK = 90;
const ADMIN_RANK = 100;

type Viewer = {
  id: string;
  name: string;
  roles: string[];
  rank: number;
  isAdmin: boolean;
};

async function requireStaff(request: Request): Promise<Viewer> {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) throw new ApiError("Unauthorized.", 401);
  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await caller.auth.getUser(token);
  if (error || !data.user) throw new ApiError("Unauthorized.", 401);

  const [{ data: roleRows, error: roleError }, { data: profile }] = await Promise.all([
    caller.from("user_roles").select("role").eq("user_id", data.user.id),
    caller.from("profiles").select("display_name").eq("id", data.user.id).maybeSingle(),
  ]);
  throwIfError(roleError);
  const roles = (roleRows ?? [])
    .map((row) => row.role as string)
    .filter((role) => (STAFF_ROLES as readonly string[]).includes(role));
  if (roles.length === 0) throw new ApiError("Forbidden: staff only.", 403);
  const rank = Math.max(...roles.map((role) => ROLE_RANK[role] ?? 0));
  return {
    id: data.user.id,
    name: profile?.display_name?.trim() || data.user.email?.split("@")[0] || "Staff member",
    roles,
    rank,
    isAdmin: roles.includes("admin"),
  };
}

const highestRole = (roles: string[]) =>
  roles.reduce((best, role) => ((ROLE_RANK[role] ?? 0) > (ROLE_RANK[best] ?? 0) ? role : best), roles[0] ?? "");

function isResponsible(viewer: Viewer, type: ReportType) {
  return viewer.isAdmin || viewer.roles.some((role) => REVIEW_ROLES[type].includes(role));
}

/* ------------------------------------------------------------------ */
//  Validation
/* ------------------------------------------------------------------ */

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const FILE_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "application/vnd.ms-powerpoint": "ppt",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": "pptx",
  "text/csv": "csv",
  "text/plain": "txt",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a valid date.")
  .nullable()
  .optional();

const reportInput = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(3, "Give the report a title.").max(200),
  reportType: z.enum(REPORT_TYPES),
  format: z.enum(["write", "document", "table"]),
  summary: z.string().trim().max(2000).optional().default(""),
  body: z.string().max(40000).optional().default(""),
  periodStart: dateOnly,
  periodEnd: dateOnly,
  tableColumns: z.array(z.string().trim().min(1).max(80)).max(8).optional(),
  tableRows: z.array(z.array(z.string().max(600)).max(8)).max(200).optional(),
  attachment: z
    .object({
      name: z.string().trim().min(1).max(200),
      data: z.string().max(8_000_000),
    })
    .optional()
    .nullable(),
  removeAttachment: z.boolean().optional().default(false),
});

const reviewInput = z.object({
  id: z.string().uuid(),
  decision: z.enum(["recommend", "changes", "reject"]),
  note: z.string().trim().max(3000).optional().default(""),
});

const approvalInput = z.object({
  id: z.string().uuid(),
  note: z.string().trim().max(3000).optional().default(""),
});

/* ------------------------------------------------------------------ */
//  Helpers
/* ------------------------------------------------------------------ */

function decodeFile(dataUrl: string) {
  const match = /^data:([\w.+/-]+);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!match) throw new ApiError("The attachment could not be read. Choose the file again.");
  const mime = match[1].toLowerCase();
  const ext = FILE_TYPES[mime];
  if (!ext) throw new ApiError("Upload a PDF, Word, Excel, PowerPoint, CSV, text or image file.");
  const bytes = Uint8Array.from(atob(match[2].replace(/\s/g, "")), (c) => c.charCodeAt(0));
  if (bytes.byteLength === 0) throw new ApiError("The attachment is empty.");
  if (bytes.byteLength > MAX_FILE_BYTES) throw new ApiError("The attachment must be 4 MB or smaller.");
  return { mime, ext, bytes };
}

async function logEvent(
  reportId: string,
  actor: Viewer,
  action: string,
  note?: string | null,
) {
  const { error } = await admin.from("staff_report_events").insert({
    report_id: reportId,
    actor_id: actor.id,
    actor_name: actor.name,
    action,
    note: note?.trim() || null,
  });
  throwIfError(error);
}

function permissions(report: Record<string, unknown>, viewer: Viewer) {
  const type = report.report_type as ReportType;
  const authorId = report.author_id as string;
  const authorRank = Number(report.author_rank ?? 0);
  const status = report.status as string;
  const isAuthor = authorId === viewer.id;
  const senior = viewer.rank > authorRank;
  return {
    canEdit: isAuthor && ["draft", "changes_requested"].includes(status),
    canDelete: viewer.isAdmin || (isAuthor && status === "draft"),
    canSubmit: isAuthor && ["draft", "changes_requested"].includes(status),
    canReview:
      status === "submitted" && senior && isResponsible(viewer, type) && !isAuthor,
    canApprove:
      status === "in_review" &&
      !isAuthor &&
      senior &&
      (viewer.isAdmin || viewer.rank >= APPROVAL_RANK),
    canReopen:
      isAuthor && ["rejected", "changes_requested"].includes(status),
  };
}

function canSee(report: Record<string, unknown>, viewer: Viewer) {
  if (viewer.isAdmin) return true;
  if (report.author_id === viewer.id) return true;
  const type = report.report_type as ReportType;
  if (!REVIEW_ROLES[type]) return false;
  return isResponsible(viewer, type) && viewer.rank > Number(report.author_rank ?? 0);
}

const reportColumns =
  "id,title,report_type,format,summary,body,table_columns,table_rows,period_start,period_end," +
  "attachment_path,attachment_name,attachment_type,attachment_size,status,stage,author_id," +
  "author_name,author_roles,author_rank,reviewer_id,reviewer_name,reviewed_at,review_note," +
  "approver_id,approver_name,approved_at,approval_note,submitted_at,created_at,updated_at";

/* ------------------------------------------------------------------ */
//  Actions
/* ------------------------------------------------------------------ */

async function listReports(viewer: Viewer) {
  const { data: rows, error } = await admin
    .from("staff_reports")
    .select(reportColumns)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(500);
  throwIfError(error);

  const visible = (rows ?? []).filter((row) => canSee(row as Record<string, unknown>, viewer));
  const ids = visible.map((row) => row.id as string);

  const eventsByReport: Record<string, unknown[]> = {};
  if (ids.length) {
    const { data: events, error: eventError } = await admin
      .from("staff_report_events")
      .select("id,report_id,actor_id,actor_name,action,note,created_at")
      .in("report_id", ids)
      .order("created_at", { ascending: true });
    throwIfError(eventError);
    for (const event of events ?? []) {
      const key = event.report_id as string;
      (eventsByReport[key] ||= []).push(event);
    }
  }

  const withLinks = [];
  for (const row of visible) {
    let attachmentUrl: string | null = null;
    if (row.attachment_path) {
      const { data: signed } = await admin.storage
        .from("staff-reports")
        .createSignedUrl(row.attachment_path as string, 60 * 60);
      attachmentUrl = signed?.signedUrl ?? null;
    }
    withLinks.push({
      ...row,
      attachment_url: attachmentUrl,
      events: eventsByReport[row.id as string] ?? [],
      permissions: permissions(row as Record<string, unknown>, viewer),
    });
  }
  return withLinks;
}

async function saveReport(data: Record<string, unknown>, viewer: Viewer) {
  const payload = reportInput.parse(data);
  const now = new Date().toISOString();
  let reportId = payload.id ?? null;
  let previousPath: string | null = null;

  if (reportId) {
    const { data: existing, error } = await admin
      .from("staff_reports")
      .select("id,author_id,status,attachment_path")
      .eq("id", reportId)
      .maybeSingle();
    throwIfError(error);
    if (!existing) throw new ApiError("That report no longer exists.", 404);
    if (existing.author_id !== viewer.id) throw new ApiError("Only the author can edit this report.", 403);
    if (!["draft", "changes_requested"].includes(existing.status))
      throw new ApiError("This report has been submitted and is no longer editable.", 409);
    previousPath = existing.attachment_path ?? null;
  }

  if ((payload.format === "table" && !payload.tableColumns?.length) || (payload.format === "write" && !payload.body.trim())) {
    throw new ApiError(
      payload.format === "table"
        ? "Add at least one column to the table."
        : "Write the report body before saving.",
    );
  }

  let attachmentPath = previousPath;
  let attachmentName: string | null = null;
  let attachmentType: string | null = null;
  let attachmentSize: number | null = null;

  if (payload.format === "document" && !payload.attachment && !previousPath) {
    throw new ApiError("Choose a document to upload.");
  }

  const base = {
    title: payload.title,
    report_type: payload.reportType,
    format: payload.format,
    summary: payload.summary || null,
    body: payload.format === "write" ? payload.body : null,
    table_columns: payload.format === "table" ? payload.tableColumns ?? [] : null,
    table_rows: payload.format === "table" ? payload.tableRows ?? [] : null,
    period_start: payload.periodStart || null,
    period_end: payload.periodEnd || null,
    updated_at: now,
  };

  if (!reportId) {
    const { data: inserted, error } = await admin
      .from("staff_reports")
      .insert({
        ...base,
        author_id: viewer.id,
        author_name: viewer.name,
        author_roles: viewer.roles,
        author_rank: viewer.rank,
        status: "draft",
        stage: "draft",
        is_active: true,
      })
      .select("id")
      .single();
    throwIfError(error);
    reportId = inserted!.id as string;
  } else {
    const { error } = await admin.from("staff_reports").update(base).eq("id", reportId);
    throwIfError(error);
  }

  if (payload.attachment) {
    const { mime, ext, bytes } = decodeFile(payload.attachment.data);
    const path = `reports/${reportId}/${crypto.randomUUID()}.${ext}`;
    const { error: uploadError } = await admin.storage
      .from("staff-reports")
      .upload(path, bytes, { contentType: mime, cacheControl: "3600", upsert: false });
    if (uploadError) throw new ApiError(`Upload failed: ${uploadError.message}`, 500);
    attachmentPath = path;
    attachmentName = payload.attachment.name;
    attachmentType = mime;
    attachmentSize = bytes.byteLength;
    const { error } = await admin
      .from("staff_reports")
      .update({
        attachment_path: attachmentPath,
        attachment_name: attachmentName,
        attachment_type: attachmentType,
        attachment_size: attachmentSize,
      })
      .eq("id", reportId);
    throwIfError(error);
    if (previousPath && previousPath !== attachmentPath) {
      await admin.storage.from("staff-reports").remove([previousPath]);
    }
  } else if (payload.removeAttachment && previousPath) {
    await admin.storage.from("staff-reports").remove([previousPath]);
    const { error } = await admin
      .from("staff_reports")
      .update({
        attachment_path: null,
        attachment_name: null,
        attachment_type: null,
        attachment_size: null,
      })
      .eq("id", reportId);
    throwIfError(error);
  }

  if (!payload.id) await logEvent(reportId!, viewer, "created");
  return { ok: true, id: reportId };
}

async function readReport(id: string) {
  const { data, error } = await admin
    .from("staff_reports")
    .select(reportColumns)
    .eq("id", id)
    .maybeSingle();
  throwIfError(error);
  if (!data) throw new ApiError("That report no longer exists.", 404);
  return data;
}

async function submitReport(data: Record<string, unknown>, viewer: Viewer) {
  const { id } = z.object({ id: z.string().uuid() }).parse(data);
  const report = await readReport(id);
  if (report.author_id !== viewer.id) throw new ApiError("Only the author can submit this report.", 403);
  if (!["draft", "changes_requested"].includes(report.status))
    throw new ApiError("This report has already been submitted.", 409);
  if (report.format === "document" && !report.attachment_path)
    throw new ApiError("Upload the document before submitting.", 400);
  if (report.format === "write" && !String(report.body ?? "").trim())
    throw new ApiError("Write the report body before submitting.", 400);

  const now = new Date().toISOString();
  const { error } = await admin
    .from("staff_reports")
    .update({ status: "submitted", stage: "review", submitted_at: now, updated_at: now })
    .eq("id", id);
  throwIfError(error);
  await logEvent(id, viewer, "submitted");
  return { ok: true };
}

async function reviewReport(data: Record<string, unknown>, viewer: Viewer) {
  const payload = reviewInput.parse(data);
  const report = await readReport(payload.id);
  const type = report.report_type as ReportType;
  if (report.status !== "submitted")
    throw new ApiError("Only submitted reports can be reviewed.", 409);
  if (report.author_id === viewer.id) throw new ApiError("You cannot review your own report.", 403);
  if (!viewer.isAdmin && viewer.rank <= Number(report.author_rank ?? 0))
    throw new ApiError("Only a more senior staff member can review this report.", 403);
  if (!isResponsible(viewer, type))
    throw new ApiError("Your role is not responsible for this type of report.", 403);

  const now = new Date().toISOString();
  const status =
    payload.decision === "recommend"
      ? "in_review"
      : payload.decision === "changes"
        ? "changes_requested"
        : "rejected";
  const stage = payload.decision === "recommend" ? "approval" : "done";
  const { error } = await admin
    .from("staff_reports")
    .update({
      status,
      stage,
      reviewer_id: viewer.id,
      reviewer_name: viewer.name,
      reviewed_at: now,
      review_note: payload.note || null,
      updated_at: now,
    })
    .eq("id", payload.id);
  throwIfError(error);
  await logEvent(
    payload.id,
    viewer,
    payload.decision === "recommend"
      ? "recommended_for_approval"
      : payload.decision === "changes"
        ? "changes_requested"
        : "rejected",
    payload.note,
  );
  return { ok: true };
}

async function approveReport(data: Record<string, unknown>, viewer: Viewer) {
  const payload = approvalInput.parse(data);
  const report = await readReport(payload.id);
  if (report.status !== "in_review")
    throw new ApiError("This report is not awaiting final approval.", 409);
  if (report.author_id === viewer.id) throw new ApiError("You cannot approve your own report.", 403);
  if (!viewer.isAdmin && viewer.rank < APPROVAL_RANK)
    throw new ApiError("Only the CEO or an administrator can give final approval.", 403);
  if (!viewer.isAdmin && viewer.rank <= Number(report.author_rank ?? 0))
    throw new ApiError("Final approval must come from a more senior role.", 403);

  const now = new Date().toISOString();
  const { error } = await admin
    .from("staff_reports")
    .update({
      status: "approved",
      stage: "done",
      approver_id: viewer.id,
      approver_name: viewer.name,
      approved_at: now,
      approval_note: payload.note || null,
      updated_at: now,
    })
    .eq("id", payload.id);
  throwIfError(error);
  await logEvent(payload.id, viewer, "approved", payload.note);
  return { ok: true };
}

async function reopenReport(data: Record<string, unknown>, viewer: Viewer) {
  const { id } = z.object({ id: z.string().uuid() }).parse(data);
  const report = await readReport(id);
  const isAuthor = report.author_id === viewer.id;
  const authorCanReopen = isAuthor && ["rejected", "changes_requested"].includes(report.status);
  if (!viewer.isAdmin && !authorCanReopen)
    throw new ApiError("Only the author can revise a returned report.", 403);
  const now = new Date().toISOString();
  const { error } = await admin
    .from("staff_reports")
    .update({ status: "draft", stage: "draft", updated_at: now })
    .eq("id", id);
  throwIfError(error);
  await logEvent(id, viewer, "reopened");
  return { ok: true };
}

async function deleteReport(data: Record<string, unknown>, viewer: Viewer) {
  const { id } = z.object({ id: z.string().uuid() }).parse(data);
  const report = await readReport(id);
  const ownDraft = report.author_id === viewer.id && report.status === "draft";
  if (!viewer.isAdmin && !ownDraft)
    throw new ApiError("Only the author can delete a draft report.", 403);
  if (report.attachment_path) {
    await admin.storage.from("staff-reports").remove([report.attachment_path as string]);
  }
  const { error } = await admin.from("staff_reports").delete().eq("id", id);
  throwIfError(error);
  return { ok: true };
}

async function staffDirectory(viewer: Viewer) {
  const { data: rows, error } = await admin
    .from("staff_reports")
    .select("author_roles")
    .eq("is_active", true);
  throwIfError(error);
  const counts: Record<string, number> = {};
  for (const row of rows ?? []) {
    for (const role of (row.author_roles ?? []) as string[]) {
      counts[role] = (counts[role] ?? 0) + 1;
    }
  }
  return {
    viewer: {
      id: viewer.id,
      name: viewer.name,
      roles: viewer.roles,
      rank: viewer.rank,
      isAdmin: viewer.isAdmin,
      topRole: ROLE_LABEL[highestRole(viewer.roles)] ?? "Staff",
    },
    roleRanks: Object.fromEntries(
      STAFF_ROLES.map((role) => [
        role,
        {
          rank: ROLE_RANK[role],
          label: ROLE_LABEL[role],
          reviews: REPORT_TYPES.filter((type) => REVIEW_ROLES[type].includes(role)),
        },
      ]),
    ),
    counts,
  };
}

/* ------------------------------------------------------------------ */
//  Router
/* ------------------------------------------------------------------ */

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const body = await request.json().catch(() => ({}));
    const action = typeof body?.action === "string" ? body.action : "";
    const data = (body?.data ?? {}) as Record<string, unknown>;

    switch (action) {
      case "listReports": {
        const viewer = await requireStaff(request);
        return json(await listReports(viewer));
      }
      case "staffContext": {
        const viewer = await requireStaff(request);
        return json(await staffDirectory(viewer));
      }
      case "saveReport": {
        const viewer = await requireStaff(request);
        return json(await saveReport(data, viewer));
      }
      case "submitReport": {
        const viewer = await requireStaff(request);
        return json(await submitReport(data, viewer));
      }
      case "reviewReport": {
        const viewer = await requireStaff(request);
        return json(await reviewReport(data, viewer));
      }
      case "approveReport": {
        const viewer = await requireStaff(request);
        return json(await approveReport(data, viewer));
      }
      case "reopenReport": {
        const viewer = await requireStaff(request);
        return json(await reopenReport(data, viewer));
      }
      case "deleteReport": {
        const viewer = await requireStaff(request);
        return json(await deleteReport(data, viewer));
      }
      default:
        throw new ApiError("Unknown reports operation.", 404);
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return json({ error: error.issues[0]?.message || "Please check the form." }, 400);
    }
    const status = error instanceof ApiError ? error.status : 500;
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    if (status === 500) console.error("dmgf-reports error", error);
    return json({ error: status === 500 ? "The request could not be completed." : message }, status);
  }
});
