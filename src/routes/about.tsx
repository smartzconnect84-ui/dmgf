import { createFileRoute, Link } from "@tanstack/react-router";
import { PageHero } from "@/components/PageHero";
import { ShieldCheck, Eye, Scale, HeartHandshake, ArrowRight } from "lucide-react";
import { fetchContentBlocks } from "@/lib/site-data.functions";
import { useQuery } from "@tanstack/react-query";

export const Route = createFileRoute("/about")({
  loader: async () => {
    try {
      return await fetchContentBlocks({ data: { page: "about" } });
    } catch {
      return {} as Record<string, string>;
    }
  },
  head: ({ loaderData }) => {
    const cb = (loaderData as Record<string, string>) || {};
    const title = cb.seo_title || "About · Deesire Moore Grace Foundation";
    const description =
      cb.seo_description ||
      "Who we are: a legally registered Liberian nonprofit dedicated to empowering women, youth and children through compassion, integrity and accountability.";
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
  component: About,
});

function About() {
  const { data: cb } = useQuery({
    queryKey: ["pub", "content", "about"],
    queryFn: () => fetchContentBlocks({ data: { page: "about" } }),
    staleTime: 0,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
  const t = (k: string, fb: string) => (cb && cb[k]) || fb;
  const valueIcons = [ShieldCheck, Scale, Eye, HeartHandshake];
  const valueDefaults = [
    ["Integrity", "We act with honesty in every interaction and every decision."],
    ["Accountability", "We are responsible for our promises, our funds and our impact."],
    ["Transparency", "Our work, our finances and our outcomes are open to all."],
    ["Respect", "We honor the dignity of every person we serve and walk beside."],
  ];
  const values = valueDefaults.map(([title, desc], index) => ({
    icon: valueIcons[index],
    t: t(`value_${index + 1}_title`, title),
    d: t(`value_${index + 1}_desc`, desc),
  }));
  const leadershipRoles = [
    t("lead_1_role", "Founder & Executive Director"),
    t("lead_2_role", "Programs Director"),
    t("lead_3_role", "Finance & Operations"),
    t("lead_4_role", "Community Partnerships"),
  ];
  return (
    <>
      <PageHero
        eyebrow={t("hero_eyebrow", "About the Foundation")}
        title={
          <>
            {t("hero_title_prefix", "We exist to ")}
            <span className="text-gradient-gold">{t("hero_title_highlight", "restore hope.")}</span>
          </>
        }
        subtitle={t(
          "hero_subtitle",
          "A legally registered, self-supported nonprofit headquartered in Monrovia, Liberia — dedicated to empowering women, youth and children.",
        )}
      />

      <section className="py-24 lg:py-32">
        <div className="mx-auto max-w-7xl px-5 lg:px-10 grid lg:grid-cols-2 gap-16 items-start">
          <div>
            <div className="text-[11px] uppercase tracking-[0.3em] text-gold-deep mb-3">
              {t("story_eyebrow", "Our Story")}
            </div>
            <h2 className="font-display text-4xl lg:text-5xl mb-6">
              {t("story_heading", "Born from love. Built for impact.")}
            </h2>
            <div className="space-y-5 text-muted-foreground leading-relaxed">
              <p>
                {t(
                  "story_p1",
                  "Deesire Moore Grace Foundation (DMGF) is a legally registered self-supported nonprofit organization dedicated to giving hope and empowering women, youth and children through impactful community initiatives and sustainable development programs.",
                )}
              </p>
              <p>
                {t(
                  "story_p2",
                  "From our headquarters in Congo Town — opposite the EJS Ministerial Complex in Monrovia — our team reaches across Liberia with charity, rehabilitation, healthcare, psychosocial support, educational aid and advocacy.",
                )}
              </p>
              <p>
                {t(
                  "story_p3",
                  "We believe transformation is built one life, one family, one community at a time — with integrity, accountability and grace.",
                )}
              </p>
            </div>
          </div>

          <div className="grid gap-6">
            <div className="rounded-3xl bg-ink text-white p-10 shadow-elegant">
              <div className="text-[11px] uppercase tracking-[0.3em] text-gold mb-3">
                {t("mission_eyebrow", "Our Mission")}
              </div>
              <p className="font-display text-2xl leading-snug">
                {t(
                  "mission",
                  "To empower and impact vulnerable and less-fortunate individuals and communities through comprehensive charity, rehabilitation, healthcare, psychosocial support, educational aid, and advocacy.",
                )}
              </p>
            </div>
            <div className="rounded-3xl bg-gradient-gold text-ink p-10 shadow-gold">
              <div className="text-[11px] uppercase tracking-[0.3em] mb-3">
                {t("vision_eyebrow", "Our Vision")}
              </div>
              <p className="font-display text-2xl leading-snug">
                {t(
                  "vision_text",
                  "Thriving communities where every woman, youth and child has access to opportunities, dignity, support, education, healthcare and hope for a brighter future.",
                )}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="py-24 bg-ink text-white">
        <div className="mx-auto max-w-7xl px-5 lg:px-10">
          <div className="text-center mb-16">
            <div className="text-[11px] uppercase tracking-[0.3em] text-gold mb-3">
              {t("values_eyebrow", "Core Values")}
            </div>
            <h2 className="font-display text-4xl lg:text-5xl">
              {t("values_heading", "The principles that guide every step.")}
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {values.map((v) => (
              <div key={v.t} className="glass rounded-2xl p-8 hover-lift">
                <span className="h-12 w-12 grid place-items-center rounded-full bg-gradient-gold text-ink">
                  <v.icon className="h-6 w-6" />
                </span>
                <h3 className="font-display text-xl mt-5">{v.t}</h3>
                <p className="text-sm text-white/65 mt-2">{v.d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-24">
        <div className="mx-auto max-w-7xl px-5 lg:px-10">
          <div className="text-center mb-14">
            <div className="text-[11px] uppercase tracking-[0.3em] text-gold-deep mb-3">
              {t("leadership_eyebrow", "Leadership")}
            </div>
            <h2 className="font-display text-4xl lg:text-5xl">
              {t("leadership_heading", "Guided by experienced, compassionate leaders.")}
            </h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {leadershipRoles.map((role) => (
              <div key={role} className="rounded-2xl border bg-card hover-lift overflow-hidden">
                <div className="aspect-[4/5] bg-gradient-to-br from-gold-soft/60 to-ink/80 relative">
                  <div className="absolute inset-0 grid place-items-center text-white/40 font-display text-6xl">
                    DMGF
                  </div>
                </div>
                <div className="p-5">
                  <div className="text-[10px] uppercase tracking-[0.2em] text-gold-deep">
                    {t("team_label", "DMGF Team")}
                  </div>
                  <div className="font-display text-lg mt-1">{role}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="pb-24">
        <div className="mx-auto max-w-5xl px-5 lg:px-10">
          <div className="rounded-3xl border bg-cream p-10 lg:p-14 text-center">
            <div className="text-[11px] uppercase tracking-[0.3em] text-gold-deep mb-3">
              {t("transparency_eyebrow", "Transparency & Accountability")}
            </div>
            <h2 className="font-display text-3xl lg:text-4xl">
              {t("transparency_heading", "Open books. Open hearts.")}
            </h2>
            <p className="mt-4 text-muted-foreground max-w-2xl mx-auto">
              {t(
                "transparency_body",
                "We publish annual impact reports, audited financials and program updates so every supporter sees exactly how their generosity becomes change.",
              )}
            </p>
            <Link
              to="/programs"
              className="btn-fx inline-flex mt-7 items-center gap-2 bg-ink text-white px-6 py-3 rounded-full hover:bg-gold hover:text-ink transition"
            >
              {t("transparency_cta", "Explore Our Programs")} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
