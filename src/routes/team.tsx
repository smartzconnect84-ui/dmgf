import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHero } from "@/components/PageHero";
import { imgCeo, imgSannah, imgShedrick, imgProgramDir, imgCommsDir } from "@/assets/images";
import { ArrowRight, Mail } from "lucide-react";
import { fetchContentBlocks, fetchTeam } from "@/lib/site-data.functions";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/team")({
  loader: async () => {
    try {
      return await fetchContentBlocks({ data: { page: "team" } });
    } catch {
      return {} as Record<string, string>;
    }
  },
  head: ({ loaderData }) => {
    const cb = (loaderData as Record<string, string>) || {};
    const title = cb.seo_title || "Our Team · Deesire Moore Grace Foundation";
    const description =
      cb.seo_description ||
      "Meet the leadership of DMGF — Founder & CEO Ms. Deesire Moore, Global Director Mr. Shedrick K. Nungehn, Communication Director, Program Director, Financial Director, Brand Ambassador Ms. Sannah K. Ballah.";
    const ogImage = cb.seo_og_image || imgCeo;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:image", content: ogImage },
        { name: "twitter:image", content: ogImage },
      ],
    };
  },
  component: Team,
});

/* ------------------------------------------------------------------ */
//  Team data — swap in real names / headshots as they become available
/* ------------------------------------------------------------------ */

type Member = {
  id?: string;
  name: string;
  role: string;
  img?: string;
  bio?: string;
  email?: string;
  crop?: "center" | "top" | "left" | "right";
  placeholderInitial: string;
};

function initials(name: string) {
  return (name || "")
    .split(" ")
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// Older roster rows still point at the retired Lovable asset host; those URLs
// 404, so treat them as "no photo" and use the bundled fallback instead.
function usablePhoto(url?: string | null) {
  if (!url) return undefined;
  if (url.startsWith("/__l5e/")) return undefined;
  return url;
}

const leadership: Member[] = [
  {
    name: "Mr. Shedrick K. Nungehn",
    role: "Global Director",
    img: imgShedrick,
    crop: "top",
    placeholderInitial: "SK",
  },
  {
    name: "Communication Director",
    role: "Communication Director",
    img: imgCommsDir,
    crop: "top",
    placeholderInitial: "CD",
  },
  {
    name: "Program Director",
    role: "Program Director",
    img: imgProgramDir,
    crop: "top",
    placeholderInitial: "PD",
  },
  {
    name: "Financial Director",
    role: "Financial Director",
    placeholderInitial: "FD",
  },
  {
    name: "Ms. Sannah K. Ballah",
    role: "Brand Ambassador",
    img: imgSannah,
    crop: "top",
    placeholderInitial: "SB",
  },
];

/* ------------------------------------------------------------------ */
//  Sub-components
/* ------------------------------------------------------------------ */

function Headshot({ member }: { member: Member }) {
  const objectPos =
    member.crop === "left"
      ? "20% center"
      : member.crop === "right"
        ? "80% center"
        : member.crop === "top"
          ? "center 15%"
          : "center center";

  return (
    <div className="relative w-full aspect-square overflow-hidden rounded-2xl bg-ink">
      {member.img ? (
        <img
          src={member.img}
          alt={member.name}
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          style={{ objectPosition: objectPos }}
          loading="lazy"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[oklch(0.18_0_0)] to-[oklch(0.10_0_0)]">
          <span className="font-display text-5xl text-gradient-gold">
            {member.placeholderInitial}
          </span>
        </div>
      )}
      {/* subtle vignette */}
      <div className="pointer-events-none absolute inset-0 shadow-[inset_0_-40px_60px_-20px_rgba(0,0,0,0.5)]" />
    </div>
  );
}

function MemberCard({ member }: { member: Member }) {
  return (
    <div className="group text-center">
      <Headshot member={member} />
      <div className="mt-5">
        <div className="text-[10px] uppercase tracking-[0.25em] text-gold-deep">{member.role}</div>
        <div className="font-display text-xl mt-1.5 leading-tight">{member.name}</div>
        {member.bio && (
          <p className="mt-3 text-sm text-muted-foreground leading-relaxed line-clamp-4">
            {member.bio}
          </p>
        )}
        {member.email && (
          <a
            href={`mailto:${member.email}`}
            className="mt-3 inline-flex items-center gap-1.5 text-xs text-gold-deep hover:underline break-all"
          >
            <Mail className="h-3.5 w-3.5 shrink-0" /> {member.email}
          </a>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
//  Main page
/* ------------------------------------------------------------------ */

function Team() {
  const { data: cb } = useQuery({
    queryKey: ["pub", "content", "team"],
    queryFn: () => fetchContentBlocks({ data: { page: "team" } }),
  });
  const t = (k: string, fb: string) => (cb && cb[k]) || fb;
  const { data: dbTeam } = useQuery({
    queryKey: ["pub", "team"],
    queryFn: () => fetchTeam(),
    staleTime: 0,
    refetchInterval: 15_000,
  });
  const teamRows = dbTeam ?? [];
  const contentFounderName = t("founder_name", "Ms. Deesire Moore");
  // The founder has a dedicated section, driven by the Team editor's own row so
  // name / role / photo / bio edits reach the page. Matched by role as well as
  // name, because the row's name is editable.
  const founderRow =
    teamRows.find(
      (m) =>
        /founder/i.test(m.role_title) ||
        m.name.trim().toLowerCase() === contentFounderName.trim().toLowerCase(),
    ) ?? null;
  const founder = {
    name: founderRow?.name?.trim() || contentFounderName,
    role: founderRow?.role_title?.trim() || t("founder_role", "Founder & CEO"),
    img: usablePhoto(founderRow?.photo_url) || imgCeo,
    bio: founderRow?.bio?.trim() || "",
  };
  const otherRows = teamRows.filter((m) => m.id !== founderRow?.id);
  const teamLeadership: Member[] = otherRows.length
    ? otherRows.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role_title,
        img: usablePhoto(m.photo_url),
        bio: m.bio?.trim() || undefined,
        email: m.email?.trim() || undefined,
        placeholderInitial: initials(m.name),
      }))
    : leadership;
  return (
    <>
      <PageHero
        eyebrow={t("hero_eyebrow", "Our Team")}
        title={
          <>
            {t("hero_title_prefix", "The people behind ")}{" "}
            <span className="text-gradient-gold">{t("hero_title_highlight", "the mission.")}</span>
          </>
        }
        subtitle={t(
          "hero_subtitle",
          "Compassionate leaders and dedicated ambassadors carrying DMGF's work across Liberia.",
        )}
      />

      {/* ── FOUNDER & CEO ── */}
      <section className="py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-5 lg:px-10">
          <div className="grid gap-12 lg:grid-cols-2 lg:gap-16 items-center">
            {/* Headshot — square on mobile, portrait on large screens */}
            <div className="relative mx-auto w-full max-w-sm lg:max-w-none">
              <div className="relative aspect-square lg:aspect-[4/5] overflow-hidden rounded-3xl bg-ink shadow-elegant">
                <img
                  src={founder.img}
                  alt={`${founder.name}, ${founder.role} of DMGF`}
                  className="h-full w-full object-cover object-top"
                  loading="eager"
                />
                <div className="absolute inset-x-0 bottom-0 p-6 bg-gradient-to-t from-ink via-ink/60 to-transparent">
                  <div className="text-[11px] uppercase tracking-[0.3em] text-gold">
                    {founder.role}
                  </div>
                  <div className="font-display text-2xl text-white mt-1">{founder.name}</div>
                </div>
              </div>
              {/* decorative gold ring */}
              <div className="absolute -inset-3 -z-10 rounded-[2rem] border border-gold/20 hidden lg:block" />
            </div>

            {/* Bio */}
            <div>
              <div className="text-[11px] uppercase tracking-[0.3em] text-gold-deep mb-3">
                {founder.role}
              </div>
              <h2 className="font-display text-4xl lg:text-5xl">{founder.name}</h2>
              {founder.bio ? (
                founder.bio.split(/\n{2,}/).map((paragraph, index) => (
                  <p
                    key={index}
                    className="mt-4 first:mt-5 text-muted-foreground leading-relaxed whitespace-pre-line"
                  >
                    {paragraph}
                  </p>
                ))
              ) : (
                <>
                  <p className="mt-5 text-muted-foreground leading-relaxed">
                    {t(
                      "founder_bio1",
                      "A passionate humanitarian and visionary leader, Ms. Deesire Moore founded the Deesire Moore Grace Foundation to restore hope to vulnerable women, youth and children across Liberia. Her work blends compassion with accountability — building programs that empower communities, defend dignity and create real, measurable change.",
                    )}
                  </p>
                  <p className="mt-4 text-muted-foreground leading-relaxed">
                    {t(
                      "founder_bio2",
                      "Under her leadership, DMGF has grown into a trusted, self-supported nonprofit reaching thousands of beneficiaries through healthcare outreach, education, women empowerment and youth development.",
                    )}
                  </p>
                </>
              )}
              <div className="mt-8 flex flex-wrap gap-3">
                <Link
                  to="/ceo-message"
                  className="btn-fx inline-flex items-center gap-2 bg-ink text-white px-6 py-3 rounded-full hover:bg-gold hover:text-ink transition"
                >
                  {t("read_ceo_cta", "Read CEO Message")} <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="mailto:info24dmgf@gmail.com"
                  className="btn-fx inline-flex items-center gap-2 border border-input px-6 py-3 rounded-full hover:border-gold transition"
                >
                  <Mail className="h-4 w-4 text-gold-deep" /> {t("contact_cta", "Contact")}
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── LEADERSHIP GRID ── */}
      <section className="py-20 bg-cream">
        <div className="mx-auto max-w-7xl px-5 lg:px-10">
          <div className="text-center mb-14">
            <div className="text-[11px] uppercase tracking-[0.3em] text-gold-deep mb-3">
              {t("leadership_eyebrow", "Leadership & Ambassadors")}
            </div>
            <h2 className="font-display text-4xl lg:text-5xl">
              {t("leadership_heading", "Voices carrying the mission forward.")}
            </h2>
          </div>

          {/* 1 col mobile → 2 col tablet → 3 col desktop */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-10 lg:gap-12 max-w-5xl mx-auto">
            {teamLeadership.map((m) => (
              <MemberCard key={m.id ?? `${m.name}-${m.role}`} member={m} />
            ))}
          </div>

          <p className="mt-12 text-center text-sm text-muted-foreground max-w-2xl mx-auto">
            {t("pictured_text", "Pictured together at the ")}{" "}
            <span className="text-gold-deep font-medium">
              {t("pictured_event", "MTN Hero of Change 2026")}
            </span>{" "}
            {t("pictured_suffix", "— representing DMGF on the national stage.")}
          </p>
        </div>
      </section>

      {/* ── JOIN CTA ── */}
      <section className="py-20 lg:py-28">
        <div className="mx-auto max-w-4xl px-5 lg:px-10 text-center">
          <div className="text-[11px] uppercase tracking-[0.3em] text-gold-deep mb-3">
            {t("join_eyebrow", "Join Us")}
          </div>
          <h2 className="font-display text-3xl lg:text-5xl">
            {t("join_heading", "Want to be part of the team?")}
          </h2>
          <p className="mt-5 text-muted-foreground max-w-xl mx-auto leading-relaxed">
            {t(
              "join_body",
              "DMGF is always looking for passionate volunteers, interns and partners who share our vision of transforming lives across Liberia.",
            )}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link
              to="/volunteer"
              hash="apply"
              className="btn-fx inline-flex items-center gap-2 bg-ink text-white px-6 py-3 rounded-full hover:bg-gold hover:text-ink transition"
            >
              {t("volunteer_cta", "Become a Volunteer")} <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/contact"
              className="btn-fx inline-flex items-center gap-2 border border-input px-6 py-3 rounded-full hover:border-gold transition"
            >
              <Mail className="h-4 w-4 text-gold-deep" /> {t("contact_cta", "Get in Touch")}
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
