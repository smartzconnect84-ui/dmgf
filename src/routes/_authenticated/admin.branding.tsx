import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@/lib/use-server-fn";
import { fetchSiteSettings } from "@/lib/site-data.functions";
import { adminUpdateSettings } from "@/lib/cms.functions";
import { ImageUpload } from "@/components/admin/ImageUpload";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import logoAssetSrc from "@/assets/dmgf-logo.png";

export const Route = createFileRoute("/_authenticated/admin/branding")({
  component: BrandingPage,
});

type SettingsRow = Record<string, unknown> & { logo_url?: string | null };

/**
 * The logo has its own upload + save flow, separate from the general site
 * settings form, so changing it never risks saving unrelated fields.
 */
export function BrandingPage() {
  const qc = useQueryClient();
  const get = useServerFn(fetchSiteSettings);
  const upd = useServerFn(adminUpdateSettings);
  const { data } = useQuery({ queryKey: ["adm", "settings"], queryFn: () => get() });
  const settings = data as SettingsRow | undefined;

  const savedLogo = (settings?.logo_url as string | null | undefined) ?? "";
  const [logo, setLogo] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (settings && !touched) setLogo(savedLogo);
  }, [settings, savedLogo, touched]);

  const save = useMutation({
    mutationFn: (value: string) =>
      upd({ data: { ...(settings ?? {}), logo_url: value || null } }),
    onSuccess: (_r, value) => {
      setLogo(value);
      setTouched(false);
      toast.success(
        value
          ? "Logo saved — header, footer and sign-in page updated"
          : "Reverted to the bundled DMGF seal",
      );
      void qc.invalidateQueries({ queryKey: ["adm", "settings"] });
      void qc.invalidateQueries({ queryKey: ["pub", "settings"] });
      void qc.invalidateQueries({ queryKey: ["public", "settings"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (!settings) {
    return <div className="text-sm text-muted-foreground">Loading branding…</div>;
  }

  const preview = logo || logoAssetSrc;
  const dirty = logo !== savedLogo;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-3xl">Logo &amp; Branding</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Upload the logo on its own — it saves immediately and updates the website header, footer
          and the staff sign-in page.
        </p>
      </div>

      <section className="bg-white border border-border rounded-2xl overflow-hidden">
        <header className="px-5 py-3 bg-ink text-white text-xs uppercase tracking-[0.25em] text-gold">
          Logo upload
        </header>
        <div className="p-5 space-y-4">
          <ImageUpload
            label="Site logo"
            value={logo}
            onChange={(url) => {
              setLogo(url);
              setTouched(true);
            }}
            folder="branding"
            hint="Transparent PNG recommended, roughly square (600×600 or larger)."
          />

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => save.mutate(logo)}
              disabled={save.isPending || !dirty}
              className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink disabled:opacity-50"
            >
              {save.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Save logo
            </button>
            <button
              type="button"
              onClick={() => save.mutate("")}
              disabled={save.isPending || !savedLogo}
              className="inline-flex items-center gap-2 border border-border text-sm px-4 py-2 rounded-lg hover:border-gold hover:text-gold disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" /> Use bundled seal
            </button>
            <span className="text-xs text-muted-foreground">
              {dirty ? "Unsaved logo change" : "Logo is saved"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            {savedLogo
              ? "A custom logo is currently live."
              : "The bundled transparent DMGF seal is live."}
          </p>
        </div>
      </section>

      <section className="bg-white border border-border rounded-2xl overflow-hidden">
        <header className="px-5 py-3 bg-ink text-white text-xs uppercase tracking-[0.25em] text-gold">
          Live preview
        </header>
        <div className="p-5 space-y-5">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">
              Website header
            </div>
            <div className="rounded-xl bg-ink px-5 py-4 flex items-center gap-3">
              <img src={preview} alt="Logo preview" className="h-14 w-14 object-contain" />
              <div className="leading-tight">
                <div className="font-display text-base text-white">
                  Deesire Moore Grace Foundation
                </div>
                <div className="text-[10px] uppercase tracking-[0.25em] text-gold/80 mt-0.5">
                  Foundation · Liberia
                </div>
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">
                Footer seal
              </div>
              <div className="rounded-xl bg-ink grid place-items-center py-5">
                <img src={preview} alt="Logo preview" className="h-14 w-14 object-contain" />
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2">
                Sign-in page
              </div>
              <div className="rounded-xl bg-stone-100 grid place-items-center py-5">
                <img src={preview} alt="Logo preview" className="h-24 w-24 object-contain" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
