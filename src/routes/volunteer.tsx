import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  HandHeart,
  Briefcase,
  GraduationCap,
  Users,
  Camera,
  Loader2,
  X,
  MapPin,
  CalendarDays,
  CheckCircle2,
  ShieldCheck,
  Mail,
  ArrowRight,
} from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { fetchContentBlocks } from "@/lib/site-data.functions";
import {
  listVolunteerMembers,
  submitVolunteerApplication,
  type VolunteerMember,
} from "@/lib/volunteer.functions";

export const Route = createFileRoute("/volunteer")({
  loader: async () => {
    try {
      return await fetchContentBlocks({ data: { page: "volunteer" } });
    } catch {
      return {} as Record<string, string>;
    }
  },
  head: ({ loaderData }) => {
    const cb = (loaderData as Record<string, string>) || {};
    const title = cb.seo_title || "Volunteer & Membership · DMGF";
    const description =
      cb.seo_description ||
      "Join the DMGF volunteer community in Liberia. Apply for community service, internships, mentorship and outreach roles, and become a recognised member of the foundation.";
    const ogImage = cb.seo_og_image;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        ...(ogImage ? [{ property: "og:image", content: ogImage }] : []),
      ],
    };
  },
  component: Volunteer,
});

const INTERESTS = [
  "Community Outreach",
  "Tutoring & Mentorship",
  "Skilled Professionals",
  "Internship Program",
  "Healthcare Support",
  "Media & Communications",
  "Fundraising & Partnerships",
];

function initials(name: string) {
  return (name || "")
    .split(" ")
    .filter(Boolean)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("That photo could not be read. Please choose another one."));
    reader.readAsDataURL(file);
  });
}

function MemberCard({ member }: { member: VolunteerMember }) {
  const since = member.member_since
    ? new Date(member.member_since).toLocaleDateString(undefined, { month: "long", year: "numeric" })
    : null;
  return (
    <figure className="group rounded-3xl overflow-hidden bg-white border border-border hover-lift">
      <div className="relative aspect-[4/3] bg-ink">
        {member.photo_url ? (
          <img
            src={member.photo_url}
            alt={member.full_name}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          />
        ) : (
          <div className="h-full w-full grid place-items-center bg-gradient-to-br from-ink to-black">
            <span className="font-display text-5xl text-gradient-gold">
              {initials(member.full_name) || "DM"}
            </span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-ink/90 to-transparent" />
        <span className="absolute bottom-4 left-4 text-[10px] uppercase tracking-[0.22em] text-gold">
          {member.area_of_interest || "Volunteer"}
        </span>
      </div>
      <figcaption className="p-5">
        <div className="font-display text-lg leading-tight">{member.full_name}</div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {member.location && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3 w-3 text-gold-deep" /> {member.location}
            </span>
          )}
          {since && (
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="h-3 w-3 text-gold-deep" /> Member since {since}
            </span>
          )}
        </div>
      </figcaption>
    </figure>
  );
}

function Field({
  label,
  name,
  type = "text",
  required,
  placeholder,
  maxLength,
  autoComplete,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  placeholder?: string;
  maxLength?: number;
  autoComplete?: string;
}) {
  return (
    <div>
      <label htmlFor={name} className="text-sm text-muted-foreground">
        {label}
        {required && <span className="text-gold-deep"> *</span>}
      </label>
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete={autoComplete}
        className="btn-fx mt-1.5 w-full rounded-xl border border-input bg-white px-4 py-3 outline-none focus:border-gold"
      />
    </div>
  );
}

function Volunteer() {
  const { data: cb } = useQuery({
    queryKey: ["pub", "content", "volunteer"],
    queryFn: () => fetchContentBlocks({ data: { page: "volunteer" } }),
    staleTime: 0,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
  const t = (k: string, fb: string) => (cb && cb[k]) || fb;
  const opportunities = [
    {
      icon: HandHeart,
      t: t("opp_1_title", "Community Outreach"),
      d: t(
        "opp_1_desc",
        "Join field teams during medical drives, food distributions and home visits.",
      ),
    },
    {
      icon: GraduationCap,
      t: t("opp_2_title", "Tutoring & Mentorship"),
      d: t("opp_2_desc", "Support learners through tutoring, mentorship and life-skills coaching."),
    },
    {
      icon: Briefcase,
      t: t("opp_3_title", "Skilled Professionals"),
      d: t("opp_3_desc", "Lend medical, legal, financial, design or technology skills pro bono."),
    },
    {
      icon: Users,
      t: t("opp_4_title", "Internship Program"),
      d: t("opp_4_desc", "University and college internships across operations and programs."),
    },
  ];

  const members = useQuery({
    queryKey: ["pub", "volunteer-members"],
    queryFn: () => listVolunteerMembers(),
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  const formRef = useRef<HTMLFormElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<string>("");
  const [photoName, setPhotoName] = useState<string>("");
  const [photoError, setPhotoError] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string>("");
  const [submitted, setSubmitted] = useState(false);

  async function choosePhoto(file: File | undefined) {
    setPhotoError("");
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Please choose a JPG, PNG or WebP photo.");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setPhotoError("The photo must be 3 MB or smaller.");
      return;
    }
    try {
      setPhoto(await readPhoto(file));
      setPhotoName(file.name);
    } catch (err) {
      setPhotoError((err as Error).message);
    }
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = event.currentTarget;
    const fd = new FormData(form);
    if (fd.get("consent") !== "on") {
      setError("Please confirm the volunteer agreement before submitting.");
      return;
    }
    setSubmitting(true);
    try {
      await submitVolunteerApplication({
        data: {
          fullName: String(fd.get("name") || ""),
          email: String(fd.get("email") || ""),
          phone: String(fd.get("phone") || ""),
          location: String(fd.get("location") || ""),
          areaOfInterest: String(fd.get("interest") || ""),
          availability: String(fd.get("availability") || ""),
          skills: String(fd.get("skills") || ""),
          motivation: String(fd.get("motivation") || ""),
          dateOfBirth: String(fd.get("dob") || ""),
          emergencyContactName: String(fd.get("emergency_name") || ""),
          emergencyContactPhone: String(fd.get("emergency_phone") || ""),
          healthNotes: String(fd.get("health_notes") || ""),
          consent: true,
          photo: photo || null,
        },
      });
      setSubmitted(true);
      setPhoto("");
      setPhotoName("");
      form.reset();
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <PageHero
        eyebrow={t("hero_eyebrow", "Volunteer · Intern · Serve")}
        title={
          <>
            {t("hero_title_prefix", "Give time. ")}
            <span className="text-gradient-gold">{t("hero_title_highlight", "Give heart.")}</span>
          </>
        }
        subtitle={t("intro_body", "Lend your time and talent to communities across Liberia.")}
      />

      {/* ── OPPORTUNITIES ── */}
      <section className="py-20">
        <div className="mx-auto max-w-7xl px-5 lg:px-10">
          <div className="flex flex-wrap items-end justify-between gap-6 mb-12">
            <div className="max-w-2xl">
              <div className="text-[11px] uppercase tracking-[0.3em] text-gold-deep mb-3">
                {t("opps_eyebrow", "Ways to serve")}
              </div>
              <h2 className="font-display text-4xl lg:text-5xl">
                {t("opps_heading", "Find where your gift fits.")}
              </h2>
            </div>
            <a
              href="#apply"
              className="btn-fx inline-flex items-center gap-2 bg-ink text-white px-6 py-3 rounded-full hover:bg-gold hover:text-ink transition text-sm"
            >
              {t("apply_cta", "Apply to join")} <ArrowRight className="h-4 w-4" />
            </a>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {opportunities.map((o) => (
              <div key={o.t} className="rounded-2xl border bg-card p-6 hover-lift">
                <span className="h-11 w-11 grid place-items-center rounded-full bg-gradient-gold text-ink">
                  <o.icon className="h-5 w-5" />
                </span>
                <h3 className="font-display text-xl mt-5">{o.t}</h3>
                <p className="text-sm text-muted-foreground mt-2">{o.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── MEMBERS ── */}
      <section id="members" className="py-20 bg-cream">
        <div className="mx-auto max-w-7xl px-5 lg:px-10">
          <div className="text-center max-w-2xl mx-auto mb-14">
            <div className="text-[11px] uppercase tracking-[0.3em] text-gold-deep mb-3">
              {t("members_eyebrow", "Volunteer & Membership")}
            </div>
            <h2 className="font-display text-4xl lg:text-5xl">
              {t("members_heading", "The people who show up.")}
            </h2>
            <p className="mt-4 text-muted-foreground leading-relaxed">
              {t(
                "members_body",
                "Every volunteer below applied, was reviewed and approved by our team, and is now an official member of the DMGF family.",
              )}
            </p>
          </div>

          {members.isLoading ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[0, 1, 2].map((i) => (
                <div key={i} className="h-72 rounded-3xl bg-white/70 border border-border animate-pulse" />
              ))}
            </div>
          ) : (members.data ?? []).length === 0 ? (
            <div className="rounded-3xl border border-dashed border-gold/40 bg-white/60 p-12 text-center max-w-xl mx-auto">
              <ShieldCheck className="h-8 w-8 mx-auto text-gold-deep mb-4" />
              <div className="font-display text-2xl">
                {t("members_empty_heading", "Our member wall is just beginning.")}
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                {t(
                  "members_empty_body",
                  "Approved volunteers appear here automatically. Be one of the first names on this page.",
                )}
              </p>
              <a
                href="#apply"
                className="mt-6 inline-flex items-center gap-2 bg-ink text-white px-6 py-3 rounded-full text-sm hover:bg-gold hover:text-ink transition"
              >
                {t("members_empty_cta", "Become a volunteer")} <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {(members.data ?? []).map((member) => (
                <MemberCard key={member.id} member={member} />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── APPLICATION ── */}
      <section id="apply" className="py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-10 grid lg:grid-cols-[0.85fr_1.15fr] gap-12 items-start [&>*]:min-w-0">
          <div className="lg:sticky lg:top-28">
            <div className="text-[11px] uppercase tracking-[0.3em] text-gold-deep mb-3">
              {t("form_eyebrow", "Register as a volunteer")}
            </div>
            <h2 className="font-display text-4xl lg:text-5xl">
              {t("apply_heading", "Tell us about you.")}
            </h2>
            <p className="mt-5 text-muted-foreground leading-relaxed">
              {t(
                "apply_body",
                "Complete the application and upload a clear photo of yourself. Our team reviews every application personally.",
              )}
            </p>

            <ol className="mt-8 space-y-5">
              {[
                {
                  title: "Apply online",
                  body: "Share your details, the way you want to serve, and a photo for your member profile.",
                },
                {
                  title: "We review it",
                  body: "An administrator reviews your application. You will be contacted if anything is unclear.",
                },
                {
                  title: "Welcome aboard",
                  body: "Once approved you receive a welcome email and your profile appears on this page automatically.",
                },
              ].map((step, index) => (
                <li key={step.title} className="flex gap-4">
                  <span className="h-8 w-8 shrink-0 grid place-items-center rounded-full bg-ink text-gold text-xs font-medium">
                    {index + 1}
                  </span>
                  <div>
                    <div className="font-medium text-sm">{step.title}</div>
                    <p className="text-sm text-muted-foreground mt-0.5">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-8 rounded-2xl border border-gold/30 bg-cream p-5">
              <div className="flex items-start gap-3">
                <Mail className="h-4 w-4 text-gold-deep mt-0.5 shrink-0" />
                <p className="text-sm text-muted-foreground">
                  {t(
                    "apply_note",
                    "Have a question before applying? Write to info24dmgf@gmail.com and our volunteer team will help.",
                  )}
                </p>
              </div>
            </div>
          </div>

          <div>
            {submitted ? (
              <div className="rounded-3xl border border-gold/40 bg-white p-10 text-center shadow-elegant">
                <CheckCircle2 className="h-12 w-12 mx-auto text-gold-deep" />
                <h3 className="font-display text-3xl mt-5">
                  {t("success_heading", "Application received.")}
                </h3>
                <p className="mt-4 text-muted-foreground leading-relaxed">
                  {t(
                    "success_msg",
                    "Thank you! Our team will review your application and contact you within 48 hours. If approved, you will receive a welcome email and your profile will appear on this page.",
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="mt-6 inline-flex items-center gap-2 border border-input px-5 py-2.5 rounded-full text-sm hover:border-gold transition"
                >
                  Submit another application
                </button>
              </div>
            ) : (
              <form
                ref={formRef}
                onSubmit={onSubmit}
                className="rounded-3xl border bg-card p-7 sm:p-9 shadow-elegant"
              >
                <div className="text-[11px] uppercase tracking-[0.3em] text-gold-deep mb-2">
                  Volunteer application
                </div>
                <h3 className="font-display text-2xl mb-6">Personal details</h3>

                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label={t("label_name", "Full name")} name="name" required autoComplete="name" maxLength={120} />
                  <Field
                    label={t("label_email", "Email")}
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    maxLength={200}
                  />
                  <Field label={t("label_phone", "Phone")} name="phone" type="tel" autoComplete="tel" maxLength={40} />
                  <Field
                    label={t("label_location", "Location")}
                    name="location"
                    placeholder={t("placeholder_location", "City, County")}
                    autoComplete="address-level2"
                    maxLength={160}
                  />
                </div>

                <div className="mt-4 grid sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="interest" className="text-sm text-muted-foreground">
                      {t("label_interest", "Area of interest")}
                    </label>
                    <select
                      id="interest"
                      name="interest"
                      defaultValue={INTERESTS[0]}
                      className="btn-fx mt-1.5 w-full min-w-0 max-w-full rounded-xl border border-input bg-white px-4 py-3 outline-none focus:border-gold"
                    >
                      {INTERESTS.map((interest) => (
                        <option key={interest}>{interest}</option>
                      ))}
                    </select>
                  </div>
                  <Field
                    label={t("label_availability", "Weekly availability")}
                    name="availability"
                    placeholder="e.g. Saturdays, 4 hours a week"
                    maxLength={400}
                  />
                </div>

                <div className="mt-4">
                  <label htmlFor="skills" className="text-sm text-muted-foreground">
                    {t("label_skills", "Skills & experience")}
                  </label>
                  <textarea
                    id="skills"
                    name="skills"
                    rows={3}
                    maxLength={3000}
                    className="btn-fx mt-1.5 w-full rounded-xl border border-input bg-white px-4 py-3 outline-none focus:border-gold"
                    placeholder={t("placeholder_skills", "Tell us what you can offer and when you're available.")}
                  />
                </div>

                <div className="mt-4">
                  <label htmlFor="motivation" className="text-sm text-muted-foreground">
                    {t("label_motivation", "Why do you want to volunteer with DMGF?")}
                  </label>
                  <textarea
                    id="motivation"
                    name="motivation"
                    rows={4}
                    maxLength={4000}
                    className="btn-fx mt-1.5 w-full rounded-xl border border-input bg-white px-4 py-3 outline-none focus:border-gold"
                    placeholder="A short paragraph is enough."
                  />
                </div>

                {/* Photo — uploaded as media, separate from the text fields. */}
                <div className="mt-7 rounded-2xl border border-dashed border-border p-5">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium">Profile photo (media upload)</div>
                      <p className="text-xs text-muted-foreground mt-1">
                        JPG, PNG or WebP, up to 3 MB. Shown on your member card once approved.
                      </p>
                    </div>
                    <Camera className="h-5 w-5 text-gold-deep shrink-0" />
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    <div className="h-20 w-20 rounded-full overflow-hidden bg-muted border border-border shrink-0 grid place-items-center">
                      {photo ? (
                        <img src={photo} alt="Selected profile" className="h-full w-full object-cover" />
                      ) : (
                        <Camera className="h-5 w-5 text-muted-foreground" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        ref={fileRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          void choosePhoto(e.target.files?.[0]);
                          if (fileRef.current) fileRef.current.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileRef.current?.click()}
                        className="inline-flex items-center gap-2 border border-input px-4 py-2 rounded-lg text-sm hover:border-gold transition"
                      >
                        <Camera className="h-4 w-4" /> {photo ? "Change photo" : "Upload photo"}
                      </button>
                      {photo && (
                        <button
                          type="button"
                          onClick={() => {
                            setPhoto("");
                            setPhotoName("");
                          }}
                          className="ml-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-red-500"
                        >
                          <X className="h-3 w-3" /> Remove
                        </button>
                      )}
                      {photoName && !photoError && (
                        <p className="text-xs text-muted-foreground truncate max-w-full">{photoName}</p>
                      )}
                      {photoError && <p className="text-xs text-red-500">{photoError}</p>}
                    </div>
                  </div>
                </div>

                {/* Important information */}
                <div className="mt-7">
                  <h4 className="font-display text-lg">Important information</h4>
                  <p className="text-xs text-muted-foreground mt-1">
                    Kept private. Used only for your safety and emergency contact during activities.
                  </p>
                  <div className="mt-4 grid sm:grid-cols-2 gap-4">
                    <Field label="Date of birth" name="dob" type="date" />
                    <Field label="Emergency contact name" name="emergency_name" maxLength={120} />
                    <Field label="Emergency contact phone" name="emergency_phone" type="tel" maxLength={40} />
                    <Field label="Allergies / medical or access needs" name="health_notes" maxLength={2000} />
                  </div>
                </div>

                <label className="mt-6 flex items-start gap-3 text-sm text-muted-foreground">
                  <input
                    type="checkbox"
                    name="consent"
                    required
                    className="mt-1 h-4 w-4 accent-[#c9a227]"
                  />
                  <span>
                    I confirm this information is accurate, consent to DMGF storing it for volunteer
                    coordination, and agree that my name, photo, area of interest and location may appear
                    on the public Volunteer &amp; Membership page if approved.
                  </span>
                </label>

                {error && <p className="mt-4 text-sm text-red-500">{error}</p>}

                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-fx mt-6 w-full inline-flex items-center justify-center gap-2 bg-ink text-white py-3.5 rounded-full hover:bg-gold hover:text-ink transition font-medium disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Submitting…
                    </>
                  ) : (
                    t("submit_cta", "Submit application")
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
