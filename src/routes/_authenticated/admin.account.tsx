import { createFileRoute } from "@tanstack/react-router";
import { AccountPanel } from "@/components/account/AccountPanel";

export const Route = createFileRoute("/_authenticated/admin/account")({
  component: () => (
    <AccountPanel subtitle="Your administrator profile, directory listing and sign-in security." />
  ),
});
