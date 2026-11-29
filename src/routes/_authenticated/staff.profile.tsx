import { createFileRoute } from "@tanstack/react-router";
import { AccountPanel } from "@/components/account/AccountPanel";

export const Route = createFileRoute("/_authenticated/staff/profile")({
  component: () => <AccountPanel />,
});
