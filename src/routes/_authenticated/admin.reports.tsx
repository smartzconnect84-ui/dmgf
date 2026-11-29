import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "./staff.reports";

export const Route = createFileRoute("/_authenticated/admin/reports")({
  component: ReportsPage,
});
