import { createEdgeAction } from "@/lib/edge-api";
import type { TeamMemberRow } from "@/lib/site-data.functions";

export const adminListBanners = createEdgeAction("adminListBanners");
export const adminUpsertBanner = createEdgeAction("adminUpsertBanner");
export const adminDeleteBanner = createEdgeAction("adminDeleteBanner");
export const adminListContent = createEdgeAction<ContentBlockRow[]>("adminListContent");
export const adminUpdateContentValue = createEdgeAction("adminUpdateContentValue");
export const adminUpsertContentBlock = createEdgeAction("adminUpsertContentBlock");
export const adminDeleteContentBlock = createEdgeAction("adminDeleteContentBlock");
export const adminListTeam = createEdgeAction<TeamMemberRow[]>("adminListTeam");
export const adminUpsertTeam = createEdgeAction("adminUpsertTeam");
export const adminDeleteTeam = createEdgeAction("adminDeleteTeam");
export const adminListSubmissions = createEdgeAction("adminListSubmissions");
export const adminMarkSubmission = createEdgeAction("adminMarkSubmission");
export const adminDeleteSubmission = createEdgeAction("adminDeleteSubmission");
export const adminListMedia = createEdgeAction<MediaAssetRow[]>("adminListMedia");
export const adminRegisterMedia = createEdgeAction("adminRegisterMedia");
export const adminDeleteMedia = createEdgeAction("adminDeleteMedia");
export const adminUpdateSettings = createEdgeAction("adminUpdateSettings");
export type ContentExport = { format: "json" | "csv"; content: string };

export const adminExportContent = createEdgeAction<ContentExport>("adminExportContent");
export const adminImportContent = createEdgeAction<{ ok: boolean; count: number }>(
  "adminImportContent",
);
export const submitForm = createEdgeAction("submitForm");

/** Content collections managed by the shared RecordsEditor. */
export type RecordTable = "programs" | "gallery_items" | "events" | "news_posts";

export type PublishableTable =
  | RecordTable
  | "hero_banners"
  | "team_members"
  | "content_blocks"
  | "media_assets"
  | "profiles";

/** Query keys the public pages use for each collection. */
export const PUBLIC_QUERY_KEYS: Record<PublishableTable, string[]> = {
  hero_banners: ["public", "banners"],
  programs: ["pub", "programs"],
  gallery_items: ["pub", "gallery"],
  events: ["pub", "events"],
  news_posts: ["pub", "news"],
  team_members: ["pub", "team"],
  // Prefix key: invalidating it refreshes every page's content blocks.
  content_blocks: ["pub", "content"],
  media_assets: ["adm", "media"],
  profiles: ["staff-directory"],
};

export type ContentBlockRow = {
  id: string;
  page: string;
  block_key: string;
  label: string;
  kind: string;
  value: string | null;
  sort_order: number;
  is_active: boolean;
};

export type MediaAssetRow = {
  id: string;
  filename: string;
  storage_path: string;
  public_url: string;
  alt_text: string | null;
  content_type: string | null;
  size_bytes: number | null;
  is_active: boolean;
  created_at: string;
};

export const adminListRecords = createEdgeAction<Record<string, unknown>[]>("adminListRecords");
export const adminSaveRecord = createEdgeAction("adminSaveRecord");
export const adminDeleteRecord = createEdgeAction("adminDeleteRecord");
/** Publishes (`published: true`) or unpublishes a row by flipping `is_active`. */
export const adminSetPublished = createEdgeAction("adminSetPublished");
