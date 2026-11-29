import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@/lib/use-server-fn";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  adminListContent,
  adminListMedia,
  adminUpdateContentValue,
  adminUpsertContentBlock,
  adminDeleteContentBlock,
  adminExportContent,
  adminImportContent,
} from "@/lib/cms.functions";
import { Loader2, Save, Plus, Trash2, X, Pencil } from "lucide-react";
import { ImageUpload, uploadSiteImage } from "@/components/admin/ImageUpload";
import { PublishToggle } from "@/components/admin/PublishToggle";
import { setPublished } from "@/lib/records";
import { toast } from "sonner";

type Block = {
  id?: string;
  page: string;
  block_key: string;
  label: string;
  kind: string;
  value: string;
  sort_order: number;
  is_active: boolean;
};

const empty: Block = {
  page: "home",
  block_key: "",
  label: "",
  kind: "text",
  value: "",
  sort_order: 0,
  is_active: true,
};

export const Route = createFileRoute("/_authenticated/admin/content")({
  component: ContentPage,
});

export function ContentPage() {
  const qc = useQueryClient();
  const list = useServerFn(adminListContent);
  const listMedia = useServerFn(adminListMedia);
  const exportFn = useServerFn(adminExportContent);
  const importFn = useServerFn(adminImportContent);
  const update = useServerFn(adminUpdateContentValue);
  const upsert = useServerFn(adminUpsertContentBlock);
  const del = useServerFn(adminDeleteContentBlock);
  const [dirty, setDirty] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<Block | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importFormat, setImportFormat] = useState<"json" | "csv">("json");
  const [importText, setImportText] = useState("");
  const [pageFilter, setPageFilter] = useState("all");
  const [query, setQuery] = useState("");
  const { data: mediaList } = useQuery({ queryKey: ["adm", "media"], queryFn: () => listMedia() });

  const { data } = useQuery({ queryKey: ["adm", "content"], queryFn: () => list() });

  const publish = useMutation({
    mutationFn: (v: { id: string; published: boolean }) =>
      setPublished("content_blocks", v.id, v.published),
    onSuccess: (_d, v) => {
      toast.success(v.published ? "Published — live on the site" : "Unpublished — hidden");
      qc.invalidateQueries({ queryKey: ["adm", "content"] });
      // Prefix key refreshes every page's content.
      qc.invalidateQueries({ queryKey: ["pub", "content"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const save = useMutation({
    mutationFn: ({ id, value }: { id: string; value: string }) => update({ data: { id, value } }),
    onSuccess: (_d, vars) => {
      toast.success("Saved");
      setDirty((d) => {
        const c = { ...d };
        delete c[vars.id];
        return c;
      });
      qc.invalidateQueries({ queryKey: ["adm", "content"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveBlock = useMutation({
    mutationFn: (b: Block) => upsert({ data: b }),
    onSuccess: () => {
      toast.success("Block saved");
      qc.invalidateQueries({ queryKey: ["adm", "content"] });
      setEditing(null);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["adm", "content"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const grouped = (data ?? []).reduce<Record<string, NonNullable<typeof data>>>((acc, row) => {
    const list = acc[row.page] ?? [];
    list.push(row);
    acc[row.page] = list;
    return acc;
  }, {});
  const pageNames = Object.keys(grouped).sort();
  const filteredGroups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return Object.fromEntries(
      Object.entries(grouped)
        .filter(([page]) => pageFilter === "all" || page === pageFilter)
        .map(([page, rows]) => [
          page,
          rows.filter(
            (row) =>
              !needle ||
              `${row.label} ${row.block_key} ${row.value ?? ""}`.toLowerCase().includes(needle),
          ),
        ])
        .filter(([, rows]) => (rows as unknown[]).length > 0),
    ) as Record<string, NonNullable<typeof data>>;
  }, [grouped, pageFilter, query]);

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Pages & Content</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Edit the headings, body text and labels across every page.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={async () => {
              try {
                const r = await exportFn({ data: { format: "json" } });
                const blob = new Blob([r.content], { type: "application/json" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "content-blocks.json";
                a.click();
                URL.revokeObjectURL(url);
                toast.success("Exported JSON");
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Export failed");
              }
            }}
            className="inline-flex items-center gap-2 border border-border text-sm px-3 py-2 rounded-lg hover:bg-muted"
          >
            Export JSON
          </button>
          <button
            onClick={async () => {
              try {
                const r = await exportFn({ data: { format: "csv" } });
                const blob = new Blob([r.content], { type: "text/csv" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = "content-blocks.csv";
                a.click();
                URL.revokeObjectURL(url);
                toast.success("Exported CSV");
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "Export failed");
              }
            }}
            className="inline-flex items-center gap-2 border border-border text-sm px-3 py-2 rounded-lg hover:bg-muted"
          >
            Export CSV
          </button>
          <button
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-2 border border-border text-sm px-3 py-2 rounded-lg hover:bg-muted"
          >
            Import
          </button>
          <button
            onClick={() => setEditing({ ...empty, sort_order: (data?.length ?? 0) + 1 })}
            className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink"
          >
            <Plus className="h-4 w-4" /> Add block
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={pageFilter}
          onChange={(e) => setPageFilter(e.target.value)}
          className="rounded-lg border border-border px-3 py-2 text-sm bg-white"
          aria-label="Filter by page"
        >
          <option value="all">All pages ({pageNames.length})</option>
          {pageNames.map((page) => (
            <option key={page} value={page}>
              {page.replaceAll("_", "-")} ({grouped[page]?.length ?? 0})
            </option>
          ))}
        </select>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search text, key or label…"
          className="w-full sm:w-72 rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
        />
        <span className="text-xs text-muted-foreground">
          {(data ?? []).length} editable blocks · every page header, stat, CTA and label is here
        </span>
      </div>

      {Object.entries(filteredGroups).map(([page, rows]) => (
        <section key={page} className="bg-white border border-border rounded-2xl overflow-hidden">
          <header className="px-5 py-3 bg-ink text-white">
            <div className="text-xs uppercase tracking-[0.25em] text-gold">{page}</div>
            <div className="font-display text-lg">
              /{page.replaceAll("_", "-")}
            </div>
          </header>
          <div className="divide-y divide-border">
            {rows?.map((r) => {
              const val = dirty[r.id] ?? r.value ?? "";
              const changed = val !== (r.value ?? "");
              return (
                <div
                  key={r.id}
                  className={`p-5 grid md:grid-cols-[200px_1fr_auto_auto_auto_auto] gap-3 items-start ${
                    r.is_active === false ? "bg-muted/30" : ""
                  }`}
                >
                  <div>
                    <div className="text-sm font-medium">{r.label}</div>
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground mt-1">
                      {r.kind}
                      {r.is_active === false && " · draft"}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">{r.block_key}</div>
                  </div>
                  {r.kind === "richtext" || (r.value?.length ?? 0) > 80 ? (
                    <textarea
                      rows={3}
                      value={val}
                      onChange={(e) => setDirty({ ...dirty, [r.id]: e.target.value })}
                      className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
                    />
                  ) : (
                    <div className="flex gap-2 items-start">
                      {r.kind === "image_url" && (
                        <div className="h-14 w-14 shrink-0 rounded-lg overflow-hidden border border-border bg-muted">
                          {val ? (
                            <img src={val} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <div className="h-full w-full grid place-items-center text-[9px] uppercase text-muted-foreground">
                              none
                            </div>
                          )}
                        </div>
                      )}
                      <input
                        value={val}
                        onChange={(e) => setDirty({ ...dirty, [r.id]: e.target.value })}
                        className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
                      />
                      {r.kind === "image_url" && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPickerFor(r.id)}
                            className="shrink-0 text-xs px-3 py-2 rounded-lg border border-border hover:bg-muted"
                          >
                            Pick
                          </button>
                          <label className="shrink-0 text-xs px-3 py-2 rounded-lg border border-border hover:bg-muted cursor-pointer">
                            {uploading === r.id ? "Uploading…" : "Upload"}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = "";
                                if (!file) return;
                                setUploading(r.id);
                                try {
                                  const url = await uploadSiteImage(file, "content");
                                  setDirty((d) => ({ ...d, [r.id]: url }));
                                  toast.success("Uploaded — press Save to publish");
                                } catch (err) {
                                  toast.error(err instanceof Error ? err.message : "Upload failed");
                                } finally {
                                  setUploading(null);
                                }
                              }}
                            />
                          </label>
                        </>
                      )}
                    </div>
                  )}
                  <PublishToggle
                    compact
                    published={r.is_active !== false}
                    busy={publish.isPending && publish.variables?.id === r.id}
                    onToggle={() =>
                      publish.mutate({ id: r.id, published: r.is_active === false })
                    }
                  />
                  <button
                    disabled={!changed || save.isPending}
                    onClick={() => save.mutate({ id: r.id, value: val })}
                    className="inline-flex items-center gap-1.5 bg-ink text-white text-xs px-3 py-2 rounded-lg disabled:opacity-40 hover:bg-gold hover:text-ink"
                  >
                    {save.isPending ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Save className="h-3 w-3" />
                    )}
                    Save
                  </button>
                  <button
                    onClick={() =>
                      setEditing({
                        id: r.id,
                        page: r.page,
                        block_key: r.block_key,
                        label: r.label,
                        kind: r.kind,
                        value: r.value ?? "",
                        sort_order: r.sort_order,
                        is_active: r.is_active !== false,
                      })
                    }
                    className="p-2 text-muted-foreground hover:bg-muted rounded-lg"
                    aria-label="Edit block fields"
                    title="Edit key, label, kind and order"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => confirm("Delete this block?") && remove.mutate(r.id)}
                    className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                    aria-label="Delete"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      {pickerFor && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-3xl rounded-2xl max-h-[80vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-border p-4 flex items-center justify-between">
              <h2 className="font-display text-xl">Choose an image</h2>
              <button onClick={() => setPickerFor(null)} className="p-2 hover:bg-muted rounded-lg">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-3 sm:grid-cols-4 gap-3">
              {(mediaList ?? []).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setDirty((d) => ({ ...d, [pickerFor]: m.public_url }));
                    setPickerFor(null);
                  }}
                  className="group rounded-lg border border-border overflow-hidden hover:border-gold"
                >
                  <div className="aspect-square bg-muted">
                    <img
                      src={m.public_url}
                      alt={m.alt_text || m.filename}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  </div>
                  <div className="p-1.5 text-[10px] truncate text-muted-foreground">
                    {m.filename}
                  </div>
                </button>
              ))}
              {(!mediaList || mediaList.length === 0) && (
                <div className="col-span-full text-sm text-muted-foreground p-6 text-center">
                  No media uploaded yet. Upload in Media Library first.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full max-w-xl rounded-t-2xl sm:rounded-2xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-border p-4 flex items-center justify-between">
              <h2 className="font-display text-xl">{editing.id ? "Edit block" : "New block"}</h2>
              <button onClick={() => setEditing(null)} className="p-2 hover:bg-muted rounded-lg">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <Field
                label="Page"
                v={editing.page}
                onChange={(v) => setEditing({ ...editing, page: v })}
              />
              <Field
                label="Block key"
                v={editing.block_key}
                onChange={(v) => setEditing({ ...editing, block_key: v })}
              />
              <Field
                label="Label"
                v={editing.label}
                onChange={(v) => setEditing({ ...editing, label: v })}
              />
              <div>
                <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1">
                  Kind
                </label>
                <select
                  value={editing.kind}
                  onChange={(e) => setEditing({ ...editing, kind: e.target.value })}
                  className="w-full rounded-lg border border-border px-3 py-2 text-sm bg-white"
                >
                  <option value="text">text</option>
                  <option value="richtext">richtext</option>
                  <option value="heading">heading</option>
                  <option value="cta">cta</option>
                  <option value="image_url">image_url</option>
                </select>
              </div>
              {editing.kind === "image_url" ? (
                <ImageUpload
                  label="Image"
                  value={editing.value}
                  onChange={(v) => setEditing({ ...editing, value: v })}
                />
              ) : (
                <Field
                  label="Value"
                  v={editing.value}
                  onChange={(v) => setEditing({ ...editing, value: v })}
                  textarea
                />
              )}
              <Field
                label="Sort order"
                v={String(editing.sort_order)}
                onChange={(v) => setEditing({ ...editing, sort_order: parseInt(v) || 0 })}
              />
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={editing.is_active}
                  onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                />
                Published (visible on the public site)
              </label>
            </div>
            <div className="sticky bottom-0 bg-white border-t border-border p-4 flex gap-2 justify-end">
              <button
                onClick={() => setEditing(null)}
                className="px-4 py-2 text-sm border border-border rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={() => saveBlock.mutate(editing)}
                disabled={saveBlock.isPending}
                className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink disabled:opacity-60"
              >
                {saveBlock.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}{" "}
                Save
              </button>
            </div>
          </div>
        </div>
      )}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-border p-4 flex items-center justify-between">
              <h2 className="font-display text-xl">Import content blocks</h2>
              <button onClick={() => setImportOpen(false)} className="p-2 hover:bg-muted rounded-lg">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex gap-2">
                <button
                  onClick={() => setImportFormat("json")}
                  className={`px-3 py-1.5 text-sm rounded-lg border ${importFormat === "json" ? "bg-ink text-white" : "border-border"}`}
                >
                  JSON
                </button>
                <button
                  onClick={() => setImportFormat("csv")}
                  className={`px-3 py-1.5 text-sm rounded-lg border ${importFormat === "csv" ? "bg-ink text-white" : "border-border"}`}
                >
                  CSV
                </button>
              </div>
              <textarea
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                rows={12}
                placeholder={importFormat === "json" ? '[{"page":"home","block_key":"hero_title","label":"Hero title","kind":"heading","value":"...","sort_order":0}]' : "page,block_key,label,kind,value,sort_order"}
                className="w-full rounded-lg border border-border px-3 py-2 text-sm font-mono outline-none focus:border-gold"
              />
            </div>
            <div className="sticky bottom-0 bg-white border-t border-border p-4 flex gap-2 justify-end">
              <button onClick={() => setImportOpen(false)} className="px-4 py-2 text-sm border border-border rounded-lg">Cancel</button>
              <button
                onClick={async () => {
                  try {
                    const r = await importFn({ data: { format: importFormat, payload: importText } });
                    toast.success(`Imported ${r.count} blocks`);
                    qc.invalidateQueries({ queryKey: ["adm", "content"] });
                    setImportOpen(false);
                    setImportText("");
                  } catch (e) {
                    toast.error(e instanceof Error ? e.message : "Import failed");
                  }
                }}
                className="inline-flex items-center gap-2 bg-ink text-white text-sm px-4 py-2 rounded-lg hover:bg-gold hover:text-ink"
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({
  label,
  v,
  onChange,
  textarea,
}: {
  label: string;
  v: string;
  onChange: (v: string) => void;
  textarea?: boolean;
}) {
  return (
    <div>
      <label className="block text-xs uppercase tracking-wider text-muted-foreground mb-1">
        {label}
      </label>
      {textarea ? (
        <textarea
          value={v}
          onChange={(e) => onChange(e.target.value)}
          rows={4}
          className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
        />
      ) : (
        <input
          value={v}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-gold"
        />
      )}
    </div>
  );
}
