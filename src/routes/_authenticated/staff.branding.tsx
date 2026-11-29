import { createFileRoute } from "@tanstack/react-router";
import { BrandingPage } from "./admin.branding";

export const Route = createFileRoute("/_authenticated/staff/branding")({
  component: BrandingPage,
});
