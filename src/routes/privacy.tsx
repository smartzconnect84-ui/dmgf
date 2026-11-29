import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { fetchContentBlocks } from "@/lib/site-data.functions";

export const Route = createFileRoute("/privacy")({
  loader: async () => {
    try {
      return await fetchContentBlocks({ data: { page: "privacy" } });
    } catch {
      return {} as Record<string, string>;
    }
  },
  head: ({ loaderData }) => {
    const cb = (loaderData as Record<string, string>) || {};
    const title = cb.seo_title || "Privacy Policy · DMGF";
    const description =
      cb.seo_description ||
      "How Deesire Moore Grace Foundation collects, uses and protects your information.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
      ],
    };
  },
  component: PrivacyPage,
});

function PrivacyPage() {
  const { data: cb } = useQuery({
    queryKey: ["pub", "content", "privacy"],
    queryFn: () => fetchContentBlocks({ data: { page: "privacy" } }),
    staleTime: 0,
    refetchInterval: 15_000,
    refetchOnWindowFocus: true,
  });
  const t = (k: string, fb: string) => (cb && cb[k]) || fb;
  const email = t("contact_email", "info24dmgf@gmail.com");

  return (
    <section className="mx-auto max-w-3xl px-4 py-12 text-ink">
      <h1 className="font-display text-3xl font-bold">{t("heading", "Privacy Policy")}</h1>
      <p className="mt-4 text-sm text-ink/70">{t("intro", "")}</p>

      <h2 className="mt-6 font-display text-xl">{t("info_heading", "Information we collect")}</h2>
      <p className="mt-2 text-sm text-ink/70">{t("info_body", "")}</p>

      <h2 className="mt-6 font-display text-xl">{t("use_heading", "How we use information")}</h2>
      <p className="mt-2 text-sm text-ink/70">{t("use_body", "")}</p>

      <h2 className="mt-6 font-display text-xl">{t("cookies_heading", "Cookies")}</h2>
      <p className="mt-2 text-sm text-ink/70">{t("cookies_body", "")}</p>

      <h2 className="mt-6 font-display text-xl">{t("contact_heading", "Contact")}</h2>
      <p className="mt-2 text-sm text-ink/70">
        {t("contact_body", "")}{" "}
        <a className="text-gold" href={`mailto:${email}`}>
          {email}
        </a>
      </p>

      <div className="mt-8">
        <Link
          to="/"
          className="btn-fx inline-flex items-center justify-center rounded-full bg-gradient-gold px-6 py-2.5 text-sm font-medium text-ink"
        >
          {t("back_home", "Back home")}
        </Link>
      </div>
    </section>
  );
}
