import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@/lib/use-server-fn";
import { useQuery } from "@tanstack/react-query";
import { getMyStaffProfile, memberName, type StaffRole } from "@/lib/staff.functions";
import { STAFF_MODULES, roleLabel } from "@/lib/staff-access";
import { KeyRound, ShieldCheck, ArrowRight } from "lucide-react";

export const Route = createFileRoute("/_authenticated/staff/")({
  component: StaffIndex,
});

function StaffIndex() {
  const fn = useServerFn(getMyStaffProfile);
  const { data } = useQuery({
    queryKey: ["staff-profile"],
    queryFn: () => fn(),
    staleTime: 60_000,
  });
  const roles = (data?.roles ?? []) as StaffRole[];
  const cards = STAFF_MODULES.filter(
    (module) => module.dashboard && (data?.isAdmin || module.roles.some((role) => roles.includes(role))),
  );

  return (
    <div className="space-y-8">
      <div>
        <div className="text-[10px] uppercase tracking-[0.28em] text-gold/80 mb-2">Welcome</div>
        <h1 className="font-display text-3xl mb-1">
          {data ? memberName(data) : "Your staff dashboard"}
        </h1>
        <div className="text-[11px] uppercase tracking-[0.2em] text-gold-deep mb-2">
          {roles.map(roleLabel).join(" · ") || "Staff portal"}
        </div>
        <p className="text-sm text-muted-foreground">
          Modules below are scoped to your assigned role(s).
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {roles.map((r) => (
          <span
            key={r}
            className="inline-flex items-center gap-1.5 text-xs bg-ink text-gold border border-gold/30 px-3 py-1.5 rounded-full"
          >
            <ShieldCheck className="h-3 w-3" />
            {roleLabel(r)}
          </span>
        ))}
      </div>

      {cards.length === 0 ? (
        <div className="rounded-2xl border border-border bg-white p-8 text-center text-sm text-muted-foreground">
          You don't have any modules assigned yet. Contact an administrator.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cards.map((c) => (
            <Link
              key={c.to}
              to={c.to}
              className="group bg-white rounded-2xl border border-border p-5 hover:border-gold hover:shadow-md transition"
            >
              <c.icon className="h-5 w-5 text-gold mb-3" />
              <div className="font-display text-lg">{c.label}</div>
              <div className="text-sm text-muted-foreground mt-1 flex items-center gap-1">
                {c.description}{" "}
                <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition" />
              </div>
            </Link>
          ))}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-border p-6">
        <h2 className="font-display text-lg mb-3 flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-gold" />
          Security
        </h2>
        <p className="text-sm text-muted-foreground mb-4">
          Change your sign-in password from the Account page.
        </p>
        <Link
          to="/staff/profile"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-ink text-white text-sm hover:bg-gold hover:text-ink transition"
        >
          Manage account <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
