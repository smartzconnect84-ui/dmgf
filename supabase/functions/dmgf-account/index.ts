import { createClient } from "npm:@supabase/supabase-js@2";
import { z } from "npm:zod@3";

/**
 * Account administration for DMGF staff/users.
 *
 * Kept separate from `dmgf-api` because it is the only surface that needs the
 * service-role key: creating confirmed accounts, sending reset mail, suspending
 * sign-in and deleting accounts. Every action re-checks that the caller is an
 * administrator from the caller's own session before using service privileges.
 */

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, x-client-info, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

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

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const body = await request.json();
    const action = typeof body?.action === "string" ? body.action : "";
    const data = (body?.data ?? {}) as Record<string, unknown>;
    const origin = request.headers.get("Origin") ?? "";

    const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "";
    const caller = createClient(supabaseUrl, anonKey, {
      global: { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData } = token ? await caller.auth.getUser(token) : { data: { user: null } };
    const user = userData?.user ?? null;
    if (!user) throw new ApiError("Unauthorized.", 401);

    const { data: roleRows, error: roleError } = await caller
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);
    throwIfError(roleError);
    const roles = (roleRows ?? []).map((row) => row.role as string);
    if (!roles.includes("admin")) throw new ApiError("Forbidden: administrators only.", 403);

    let result: unknown;

    switch (action) {
      case "listUserStatus": {
        const { data: list, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 500 });
        throwIfError(error);
        result = list.users.map((item) => ({
          id: item.id,
          email: item.email ?? "",
          bannedUntil: (item as { banned_until?: string | null }).banned_until ?? null,
          lastSignInAt: item.last_sign_in_at ?? null,
        }));
        break;
      }
      case "createStaffUser": {
        // Creates a ready-to-use account with a temporary password, so access
        // never depends on an invitation email being delivered.
        const payload = z
          .object({
            email: z.string().email(),
            password: z.string().min(8).max(72),
            role: z.enum(STAFF_ROLES).default("editor"),
          })
          .parse(data);
        const email = payload.email.toLowerCase().trim();
        const { data: created, error } = await admin.auth.admin.createUser({
          email,
          password: payload.password,
          email_confirm: true,
          user_metadata: { display_name: email.split("@")[0] },
        });
        throwIfError(error);
        if (!created.user) throw new ApiError("Unable to create the account.", 500);
        throwIfError(
          (
            await admin
              .from("user_roles")
              .upsert({ user_id: created.user.id, role: payload.role }, { onConflict: "user_id,role" })
          ).error,
        );
        result = { ok: true, userId: created.user.id };
        break;
      }
      case "sendPasswordReset": {
        const { email } = z.object({ email: z.string().email() }).parse(data);
        const redirectTo = origin ? `${origin}/reset-password` : undefined;
        const { error } = await admin.auth.resetPasswordForEmail(
          email,
          redirectTo ? { redirectTo } : undefined,
        );
        throwIfError(error);
        result = { ok: true };
        break;
      }
      case "setUserActive": {
        // A Supabase ban blocks sign-in while the account and roles stay intact.
        const payload = z.object({ userId: z.string().uuid(), active: z.boolean() }).parse(data);
        if (payload.userId === user.id)
          throw new ApiError("You cannot change your own account status.");
        const { error } = await admin.auth.admin.updateUserById(payload.userId, {
          ban_duration: payload.active ? "none" : "876000h",
        });
        throwIfError(error);
        result = { ok: true };
        break;
      }
      case "deleteStaffUser": {
        const { userId } = z.object({ userId: z.string().uuid() }).parse(data);
        if (userId === user.id) throw new ApiError("You cannot delete your own account.");
        throwIfError((await admin.from("user_roles").delete().eq("user_id", userId)).error);
        const { error } = await admin.auth.admin.deleteUser(userId);
        throwIfError(error);
        result = { ok: true };
        break;
      }
      default:
        throw new ApiError("Unknown account operation.", 404);
    }

    return json(result);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 500;
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    if (status === 500) console.error("dmgf-account error", error);
    return json({ error: status === 500 ? "The request could not be completed." : message }, status);
  }
});
