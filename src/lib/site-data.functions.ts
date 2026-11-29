import { createEdgeAction } from "@/lib/edge-api";

export type TeamMemberRow = {
  id: string;
  name: string;
  role_title: string;
  photo_url: string | null;
  bio: string | null;
  email: string | null;
  sort_order: number;
  is_active: boolean;
};

export type SiteSettings = {
  id: number;
  site_name: string;
  short_name: string;
  tagline: string;
  address: string | null;
  hours: string | null;
  email: string | null;
  phone_primary: string | null;
  phone_secondary: string | null;
  phone_whatsapp: string | null;
  payment_orange_money: string | null;
  payment_mtn_momo: string | null;
  social_facebook: string | null;
  social_instagram: string | null;
  social_twitter: string | null;
  social_youtube: string | null;
  logo_url: string | null;
  auth_background_url: string | null;
  updated_at: string;
};

export const fetchHeroBanners = createEdgeAction("fetchHeroBanners");
export const fetchContentBlocks = createEdgeAction<Record<string, string>>("fetchContentBlocks");
export const fetchGalleryItems = createEdgeAction("fetchGalleryItems");
export const fetchEvents = createEdgeAction("fetchEvents");
export const fetchNews = createEdgeAction("fetchNews");
export const fetchPrograms = createEdgeAction("fetchPrograms");
export const fetchTeam = createEdgeAction<TeamMemberRow[]>("fetchTeam");
export const fetchSiteSettings = createEdgeAction<SiteSettings | null>("fetchSiteSettings");
