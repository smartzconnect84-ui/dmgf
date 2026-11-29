import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@/lib/use-server-fn";
import {
  getMyStaffProfile,
  staffUpdatePassword,
  updateMyStaffProfile,
} from "@/lib/staff.functions";
import { roleLabel } from "@/lib/staff-access";
import { ImageUpload } from "@/components/admin/ImageUpload";
import { KeyRound, Loader2, Mail, Save, ShieldCheck, User } from "lucide-react";

type Msg = { kind: "ok" | "err"; text: string } | null;

const emptyForm = {
  display_name: "",
  job_title: "",
  avatar_url: "",
  bio: "",
  phone: "",
  department: "",
  location: "",
};

/**
 * One account module for every signed-in member (staff portal and admin console).
 * Profile details go through `updateMyStaffProfile`; the password is changed with
 * the member's own session via `staffUpdatePassword`.
 */
export function AccountPanel({ subtitle }: { subtitle?: string }) {
  const qc = useQueryClient();
  const fetchProfile = useServerFn(getMyStaffProfile);
  const updateProfile = useServerFn(updateMyStaffProfile);
  const updatePassword = useServerFn(staffUpdatePassword);

  const { data } = useQuery({
    queryKey: ["staff-profile"],
    queryFn: () => fetchProfile(),
    staleTime: 60_000,
  });

  const [form, setForm] = useState(emptyForm);
  const [loaded, setLoaded] = useState(false);
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data && !loaded) {
      setForm({
        display_name: data.displayName ?? "",
        job_title: data.jobTitle ?? "",
        avatar_url: data.avatarUrl ?? "",
        bio: data.bio ?? "",
        phone: data.phone ?? "",
        department: data.department ?? "",
        location: data.location ?? "",
      });
      setLoaded(true);
    }
  }, [data, loaded]);

  const saveProfile = useMutation({
    mutationFn: () =>
      updateProfile({
        data: {
          display_name: form.display_name.trim(),
          job_title: form.job_title.trim() || null,
          avatar_url: form.avatar_url || null,
          bio: form.bio.trim() || null,
          phone: form.phone.trim() || null,
          department: form.department.trim() || null,
          location: form.location.trim() || null,
        },
      }),
    onSuccess: () => {
      setMsg({ kind: "ok", text: "Profile updated." });
      void qc.invalidateQueries({ queryKey: ["staff-profile"] });
      void qc.invalidateQueries({ queryKey: ["staff-directory"] });
    },
    onError: (e: Error) => setMsg({ kind: "err", text: e.message }),
  });

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (pw.length < 8) {
      setMsg({ kind: "err", text: "Password must be at least 8 characters." });
      return;
    }
    if (pw !== confirm) {
      setMsg({ kind: "err", text: "Passwords do not match." });
      return;
    }
    setBusy(true);
    try {
      await updatePassword({ data: { newPassword: pw } });
      setMsg({ kind: "ok", text: "Password updated." });
      setPw("");
      setConfirm("");
    } catch (e) {
      setMsg({ kind: "err", text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const field = (key: keyof typeof emptyForm, label: string, textarea = false) => (
    <div className={textarea ? "sm:col-span-2" : ""}>
      <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1">
        {label}
      </label>
      {textarea ? (
        <textarea
          rows={4}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
        />
      ) : (
        <input
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
          className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
        />
      )}
    </div>
  );

  const roles = (data?.roles ?? []) as Parameters<typeof roleLabel>[0][];

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="font-display text-3xl flex items-center gap-2">
          <User className="h-5 w-5 text-gold" /> My Account
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {subtitle ?? "Your profile in the staff directory and your sign-in security."}
        </p>
      </div>

      <section className="bg-white border border-border rounded-2xl overflow-hidden">
        <header className="px-5 py-3 bg-ink text-white text-xs uppercase tracking-[0.25em] text-gold">
          Account
        </header>
        <div className="p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm">
            <Mail className="h-4 w-4 text-gold" />
            <span className="text-ink">{data?.email ?? "—"}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {roles.length === 0 && (
              <span className="text-xs text-muted-foreground">No roles assigned</span>
            )}
            {roles.map((r) => (
              <span
                key={r}
                className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider bg-ink text-gold border border-gold/30 px-2 py-1 rounded-full"
              >
                <ShieldCheck className="h-2.5 w-2.5" />
                {roleLabel(r)}
              </span>
            ))}
          </div>
        </div>
      </section>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setMsg(null);
          saveProfile.mutate();
        }}
        className="bg-white border border-border rounded-2xl overflow-hidden"
      >
        <header className="px-5 py-3 bg-ink text-white text-xs uppercase tracking-[0.25em] text-gold">
          Profile
        </header>
        <div className="p-5 space-y-4">
          <ImageUpload
            label="Avatar / photo"
            value={form.avatar_url}
            onChange={(url) => setForm({ ...form, avatar_url: url })}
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
          <button
            disabled={saveProfile.isPending || !form.display_name.trim()}
            className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink disabled:opacity-60"
          >
            {saveProfile.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save profile
          </button>
        </div>
      </form>

      <form onSubmit={submitPassword} className="bg-white border border-border rounded-2xl overflow-hidden">
        <header className="px-5 py-3 bg-ink text-white text-xs uppercase tracking-[0.25em] text-gold flex items-center gap-2">
          <KeyRound className="h-3.5 w-3.5" /> Password
        </header>
        <div className="p-5 space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1">
                New password
              </label>
              <input
                type="password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                autoComplete="new-password"
                required
                className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
              />
            </div>
            <div>
              <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1">
                Confirm password
              </label>
              <input
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                autoComplete="new-password"
                required
                className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
              />
            </div>
          </div>
          {msg && (
            <div
              role="status"
              className={`rounded-lg px-3 py-2 text-sm ${
                msg.kind === "ok"
                  ? "bg-green-50 text-green-700 border border-green-200"
                  : "bg-red-50 text-red-700 border border-red-200"
              }`}
            >
              {msg.text}
            </div>
          )}
          <button
            disabled={busy}
            className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
            Update password
          </button>
        </div>
      </form>
    </div>
  );
}
