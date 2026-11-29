import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";

/**
 * Volunteer applications, membership directory and approval email.
 *
 * Kept separate from `dmgf-api` because it needs the service-role key: the
 * public application form must write without a signed-in user, and the public
 * membership page must only ever see approved, published rows.
 *
 * Public actions (`submitApplication`, `listMembers`) are open to anonymous
 * callers. Every other action re-checks that the caller is an administrator
 * from the caller's own session before using service privileges.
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
//  Auth
/* ------------------------------------------------------------------ */

async function requireAdmin(request: Request) {
  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!token) throw new ApiError("Unauthorized.", 401);
  const caller = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await caller.auth.getUser(token);
  if (error || !data.user) throw new ApiError("Unauthorized.", 401);
  const { data: roleRows, error: roleError } = await caller
    .from("user_roles")
    .select("role")
    .eq("user_id", data.user.id);
  throwIfError(roleError);
  const roles = (roleRows ?? []).map((row) => row.role as string);
  if (!roles.includes("admin")) throw new ApiError("Forbidden: administrators only.", 403);
  return data.user;
}

/* ------------------------------------------------------------------ */
//  Validation
/* ------------------------------------------------------------------ */

const applicationSchema = z.object({
  fullName: z.string().trim().min(2, "Please enter your full name.").max(120),
  email: z.string().trim().email("Please enter a valid email address.").max(200),
  phone: z.string().trim().max(40).optional().default(""),
  location: z.string().trim().max(160).optional().default(""),
  areaOfInterest: z.string().trim().max(120).optional().default(""),
  skills: z.string().trim().max(3000).optional().default(""),
  availability: z.string().trim().max(400).optional().default(""),
  motivation: z.string().trim().max(4000).optional().default(""),
  dateOfBirth: z.string().trim().max(40).optional().default(""),
  emergencyContactName: z.string().trim().max(120).optional().default(""),
  emergencyContactPhone: z.string().trim().max(40).optional().default(""),
  healthNotes: z.string().trim().max(2000).optional().default(""),
  consent: z.literal(true, { errorMap: () => ({ message: "Please accept the volunteer agreement." }) }),
  photo: z.string().max(6_000_000).optional().nullable(),
});

const reviewSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["approved", "rejected", "pending"]),
  notes: z.string().trim().max(2000).optional().default(""),
  resendEmail: z.boolean().optional().default(false),
});

const memberColumns = "id, full_name, area_of_interest, location, photo_url, member_since";

/* ------------------------------------------------------------------ */
//  Photo upload
/* ------------------------------------------------------------------ */

const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

async function uploadPhoto(dataUrl: string): Promise<string> {
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!match) throw new ApiError("Please upload a JPG, PNG or WebP photo.");
  const mime = match[1];
  const bytes = Uint8Array.from(atob(match[2].replace(/\s/g, "")), (c) => c.charCodeAt(0));
  if (bytes.byteLength > MAX_PHOTO_BYTES) throw new ApiError("The photo must be 4 MB or smaller.");
  const path = `volunteers/${crypto.randomUUID()}.${PHOTO_TYPES[mime] ?? "jpg"}`;
  const { error } = await admin.storage.from("site-media").upload(path, bytes, {
    contentType: mime,
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw new ApiError(`Photo upload failed: ${error.message}`, 500);
  return admin.storage.from("site-media").getPublicUrl(path).data.publicUrl;
}

/* ------------------------------------------------------------------ */
//  Email
/* ------------------------------------------------------------------ */

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

function welcomeEmailHtml(input: {
  name: string;
  area: string;
  siteUrl: string;
  logoUrl: string;
  contactEmail: string;
}) {
  const name = escapeHtml(input.name);
  const area = escapeHtml(input.area || "Community Outreach");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background:#f6f2ea;font-family:Georgia,'Times New Roman',serif;color:#1b1b1b;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f2ea;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e8dfcc;">
        <tr><td style="background:#121212;padding:28px 32px;text-align:center;">
          <img src="${input.logoUrl}" alt="Deesire Moore Grace Foundation" width="64" height="64" style="display:block;margin:0 auto 10px;object-fit:contain;" />
          <div style="color:#c9a227;letter-spacing:3px;font-size:11px;text-transform:uppercase;font-family:Arial,sans-serif;">Deesire Moore Grace Foundation</div>
        </td></tr>
        <tr><td style="padding:36px 32px 8px;">
          <h1 style="margin:0 0 16px;font-size:26px;line-height:1.25;color:#121212;">Congratulations, ${name} — you are now part of the team.</h1>
          <p style="margin:0 0 14px;font-size:15px;line-height:1.7;color:#3d3d3d;font-family:Arial,sans-serif;">
            Your volunteer application has been <strong>reviewed and approved</strong>, and we are delighted to welcome you as an official
            member of the Deesire Moore Grace Foundation volunteer family.
          </p>
          <p style="margin:0 0 14px;font-size:15px;line-height:1.7;color:#3d3d3d;font-family:Arial,sans-serif;">
            You have been registered under <strong>${area}</strong>. Your profile now appears on our public Volunteer &amp; Membership page,
            so our community can see the people carrying this mission forward.
          </p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0;background:#fbf7ee;border-left:3px solid #c9a227;border-radius:8px;">
            <tr><td style="padding:16px 20px;font-family:Arial,sans-serif;font-size:14px;line-height:1.7;color:#3d3d3d;">
              <strong>What happens next</strong><br />
              1. Our team will contact you with your first assignment or orientation details.<br />
              2. Keep your contact details current — reply to this email if anything changes.<br />
              3. Bring your passion. That is the only requirement we truly need.
            </td></tr>
          </table>
          <p style="margin:0 0 26px;font-size:15px;line-height:1.7;color:#3d3d3d;font-family:Arial,sans-serif;">
            Thank you for choosing to give your time and heart to communities across Liberia. We are honoured to serve alongside you.
          </p>
          <a href="${input.siteUrl}/volunteer#members" style="display:inline-block;background:#c9a227;color:#121212;text-decoration:none;font-family:Arial,sans-serif;font-weight:bold;font-size:14px;padding:13px 24px;border-radius:999px;">See the volunteer community</a>
          <p style="margin:26px 0 0;font-size:14px;line-height:1.7;color:#3d3d3d;font-family:Arial,sans-serif;">With gratitude,<br /><strong>The DMGF Volunteer Team</strong></p>
        </td></tr>
        <tr><td style="padding:22px 32px 30px;border-top:1px solid #eee6d6;font-family:Arial,sans-serif;font-size:12px;line-height:1.6;color:#777;">
          Deesire Moore Grace Foundation · Congo Town, Opposite EJS Ministerial Complex, Monrovia, Liberia<br />
          <a href="mailto:${input.contactEmail}" style="color:#a9851b;text-decoration:none;">${input.contactEmail}</a>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

function welcomeEmailText(input: { name: string; area: string; siteUrl: string; contactEmail: string }) {
  return `Congratulations, ${input.name}!

Your volunteer application to the Deesire Moore Grace Foundation has been reviewed and approved. You are now an official member of our volunteer team, registered under ${input.area || "Community Outreach"}.

Your profile now appears on our Volunteer & Membership page: ${input.siteUrl}/volunteer#members

What happens next:
1. Our team will contact you with your first assignment or orientation details.
2. Keep your contact details current — reply to this email if anything changes.
3. Bring your passion. That is the only requirement we truly need.

Thank you for giving your time and heart to communities across Liberia.

With gratitude,
The DMGF Volunteer Team
${input.contactEmail}`;
}

type EmailResult = { sent: boolean; error: string | null };

async function sendWelcomeEmail(input: {
  name: string;
  email: string;
  area: string;
  siteUrl: string;
  logoUrl: string;
}): Promise<EmailResult> {
  const apiKey = env("RESEND_API_KEY");
  if (!apiKey) {
    return {
      sent: false,
      error:
        "Email service is not configured yet. Add RESEND_API_KEY to the Supabase Edge Function secrets to send welcome emails automatically.",
    };
  }
  const from = env("VOLUNTEER_FROM_EMAIL") || "DMGF Volunteers <onboarding@resend.dev>";
  const contactEmail = env("VOLUNTEER_CONTACT_EMAIL") || "info24dmgf@gmail.com";
  const payload = {
    from,
    to: [input.email],
    reply_to: contactEmail,
    subject: "Welcome to the DMGF volunteer team — your application is approved",
    html: welcomeEmailHtml({
      name: input.name,
      area: input.area,
      siteUrl: input.siteUrl,
      logoUrl: input.logoUrl,
      contactEmail,
    }),
    text: welcomeEmailText({
      name: input.name,
      area: input.area,
      siteUrl: input.siteUrl,
      contactEmail,
    }),
  };
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 400);
      return { sent: false, error: `Email provider rejected the message (${response.status}): ${detail}` };
    }
    return { sent: true, error: null };
  } catch (error) {
    return { sent: false, error: error instanceof Error ? error.message : "Email could not be sent." };
  }
}

/* ------------------------------------------------------------------ */
//  Actions
/* ------------------------------------------------------------------ */

async function listMembers() {
  const { data, error } = await admin
    .from("volunteer_applications")
    .select(memberColumns)
    .eq("status", "approved")
    .eq("is_public", true)
    .order("member_since", { ascending: false, nullsFirst: false })
    .limit(200);
  throwIfError(error);
  return data ?? [];
}

async function submitApplication(data: Record<string, unknown>) {
  const parsed = applicationSchema.safeParse(data);
  if (!parsed.success) {
    throw new ApiError(parsed.error.issues[0]?.message || "Please check the form and try again.");
  }
  const payload = parsed.data;
  const email = payload.email.toLowerCase();

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: recent, error: recentError } = await admin
    .from("volunteer_applications")
    .select("id, status")
    .ilike("email", email)
    .gte("created_at", since)
    .limit(1);
  throwIfError(recentError);
  if (recent && recent.length > 0) {
    throw new ApiError(
      "We already have an application from this email in the last 24 hours. Please wait for our team to review it.",
    );
  }

  const photoUrl = payload.photo ? await uploadPhoto(payload.photo) : null;

  const { data: inserted, error } = await admin
    .from("volunteer_applications")
    .insert({
      full_name: payload.fullName,
      email,
      phone: payload.phone,
      location: payload.location,
      area_of_interest: payload.areaOfInterest,
      skills: payload.skills,
      availability: payload.availability,
      motivation: payload.motivation,
      photo_url: photoUrl,
      date_of_birth: payload.dateOfBirth,
      emergency_contact_name: payload.emergencyContactName,
      emergency_contact_phone: payload.emergencyContactPhone,
      health_notes: payload.healthNotes,
      consent: payload.consent,
      status: "pending",
    })
    .select("id")
    .single();
  throwIfError(error);
  return { ok: true, id: inserted?.id ?? null };
}

async function listApplications() {
  const { data, error } = await admin
    .from("volunteer_applications")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);
  throwIfError(error);
  return data ?? [];
}

async function reviewApplication(data: Record<string, unknown>, origin: string, reviewerId: string) {
  const payload = reviewSchema.parse(data);
  const { data: existing, error: readError } = await admin
    .from("volunteer_applications")
    .select("*")
    .eq("id", payload.id)
    .maybeSingle();
  throwIfError(readError);
  if (!existing) throw new ApiError("That application no longer exists.", 404);

  const now = new Date().toISOString();
  const approving = payload.status === "approved";
  const wasApproved = existing.status === "approved";

  const update: Record<string, unknown> = {
    status: payload.status,
    review_notes: payload.notes || null,
    reviewed_by: reviewerId,
    reviewed_at: now,
  };
  if (approving) {
    update.member_since = existing.member_since || now;
  }
  if (payload.status === "pending") {
    update.review_notes = null;
    update.reviewed_at = null;
  }

  const { data: updated, error } = await admin
    .from("volunteer_applications")
    .update(update)
    .eq("id", payload.id)
    .select("*")
    .single();
  throwIfError(error);

  if (!approving) return { ok: true, application: updated, email: null };

  const siteUrl = origin.replace(/\/$/, "") || env("PUBLIC_SITE_URL") || "https://www.dmgflr.org";
  const logoUrl = env("VOLUNTEER_LOGO_URL") || `${siteUrl}/favicon.png`;
  const shouldSend = !wasApproved || payload.resendEmail || !existing.welcome_email_sent_at;
  if (!shouldSend) {
    return {
      ok: true,
      application: updated,
      email: { sent: Boolean(existing.welcome_email_sent_at), error: existing.welcome_email_error ?? null },
    };
  }

  const email = await sendWelcomeEmail({
    name: updated.full_name,
    email: updated.email,
    area: updated.area_of_interest,
    siteUrl,
    logoUrl,
  });

  const { data: final, error: emailError } = await admin
    .from("volunteer_applications")
    .update({
      welcome_email_sent_at: email.sent ? new Date().toISOString() : null,
      welcome_email_error: email.error,
    })
    .eq("id", payload.id)
    .select("*")
    .single();
  throwIfError(emailError);

  return { ok: true, application: final, email };
}

async function setVisibility(data: Record<string, unknown>) {
  const payload = z.object({ id: z.string().uuid(), isPublic: z.boolean() }).parse(data);
  const { data: updated, error } = await admin
    .from("volunteer_applications")
    .update({ is_public: payload.isPublic })
    .eq("id", payload.id)
    .select("id, is_public")
    .single();
  throwIfError(error);
  return { ok: true, application: updated };
}

async function deleteApplication(data: Record<string, unknown>) {
  const { id } = z.object({ id: z.string().uuid() }).parse(data);
  const { data: existing } = await admin
    .from("volunteer_applications")
    .select("photo_url")
    .eq("id", id)
    .maybeSingle();
  throwIfError(null);
  const { error } = await admin.from("volunteer_applications").delete().eq("id", id);
  throwIfError(error);
  const photoUrl: string | null = existing?.photo_url ?? null;
  const marker = "/object/public/site-media/";
  if (photoUrl && photoUrl.includes(marker)) {
    const path = photoUrl.split(marker)[1];
    if (path) await admin.storage.from("site-media").remove([path]);
  }
  return { ok: true };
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
    const origin = request.headers.get("Origin") ?? "";

    switch (action) {
      case "listMembers":
        return json(await listMembers());
      case "submitApplication":
        return json(await submitApplication(data));
      case "listApplications":
        await requireAdmin(request);
        return json(await listApplications());
      case "reviewApplication": {
        const reviewer = await requireAdmin(request);
        return json(await reviewApplication(data, origin, reviewer.id));
      }
      case "setVisibility":
        await requireAdmin(request);
        return json(await setVisibility(data));
      case "deleteApplication":
        await requireAdmin(request);
        return json(await deleteApplication(data));
      default:
        throw new ApiError("Unknown volunteer operation.", 404);
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return json({ error: error.issues[0]?.message || "Please check the form." }, 400);
    }
    const status = error instanceof ApiError ? error.status : 500;
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    if (status === 500) console.error("dmgf-volunteer error", error);
    return json({ error: status === 500 ? "The request could not be completed." : message }, status);
  }
});
