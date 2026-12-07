import { ArrowLeft, Compass, ShieldAlert } from "lucide-react";
import { RoleBadge } from "@/components/role-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  ROUTE_SECTION_META,
  evaluateRouteAccess,
  getDashboardRouteForUser,
  getRolePermissions,
} from "@/lib/rbac";

/**
 * Fallback panel shown when a signed-in user attempts to visit a route outside their permissions.
 */
export function AccessRestrictedView({
  user,
  attemptedPath,
  reason = "forbidden-section",
  routeLabel,
  onNavigate,
}) {
  const role = user?.role || "User";
  const permissions = getRolePermissions(role);
  const dashboardPath = getDashboardRouteForUser(user);
  const firstName = String(user?.name || role).trim().split(/\s+/)[0] || role;
  const isNotFound = reason === "not-found";
  const isWrongRoleDashboard = reason === "wrong-role-dashboard";
  const isWrongUserDashboard = reason === "wrong-user-dashboard";

  const title = isNotFound
    ? "Page not found"
    : isWrongUserDashboard
      ? "Personal dashboard restricted"
      : isWrongRoleDashboard
        ? "Separate role dashboard required"
        : "Access restricted";

  const description = isNotFound
    ? `The route "${attemptedPath}" does not exist in CredFlow.`
    : isWrongUserDashboard
      ? `Each login user has their own separate personal dashboard. Signed in as ${user?.name || role}${user?.empCode ? ` (${user.empCode})` : ""}, you cannot open another user's dashboard (${attemptedPath}).`
      : isWrongRoleDashboard
        ? `Each login opens its own dedicated dashboard. Signed in as ${role}, you cannot open ${routeLabel || "another role's dashboard"} (${attemptedPath}).`
        : `Your ${role} role does not have permission to access ${routeLabel || attemptedPath}.`;

  return (
    <div className="flex flex-1 items-center justify-center py-8 sm:py-12">
      <Card
        label={title}
        className="w-full max-w-[540px] border border-border/80 p-6 sm:p-8"
      >
        <div className="flex items-start gap-4">
          <span
            className={`grid size-12 flex-none place-items-center rounded-2xl ${
              isNotFound
                ? "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                : "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
            }`}
          >
            {isNotFound ? (
              <Compass className="size-6" strokeWidth={1.85} />
            ) : (
              <ShieldAlert className="size-6" strokeWidth={1.85} />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-foreground">
                {title}
              </h1>
              <RoleBadge role={role} />
            </div>
            <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-border/80 bg-muted/50 p-4">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
            Accessible Sections for {user?.name || role}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {permissions.sections.map((sectionId) => {
              const meta = ROUTE_SECTION_META[sectionId];
              if (!meta) return null;
              const targetPath =
                sectionId === "dashboard" ? dashboardPath : meta.path;
              return (
                <button
                  key={sectionId}
                  type="button"
                  onClick={() => onNavigate(sectionId)}
                  className="fy-focus inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--fy-600)_26%,transparent)] bg-card px-3 py-1 text-[12.5px] font-medium text-[var(--fy-text)] shadow-xs transition-colors hover:bg-[var(--fy-soft)]"
                >
                  <span>{meta.label}</span>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {targetPath}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
          <Button
            type="button"
            onClick={() => onNavigate("dashboard")}
            className="fy-primary fy-focus h-10 rounded-full px-5 text-[13.5px] font-medium text-[#f2f8f4]"
          >
            <ArrowLeft className="mr-1.5 size-4" strokeWidth={2} />
            Open {firstName}&apos;s Dashboard
          </Button>
        </div>
      </Card>
    </div>
  );
}

/**
 * Route guard component enforcing per-role and per-user RBAC permissions before rendering views.
 */
export function ProtectedRoute({
  user,
  pathname,
  onGoSection,
  children,
}) {
  if (!user) return null;

  const access = evaluateRouteAccess(user, pathname);
  if (!access.allowed) {
    return (
      <AccessRestrictedView
        user={user}
        attemptedPath={pathname}
        reason={access.reason}
        routeLabel={access.route?.label}
        onNavigate={onGoSection}
      />
    );
  }

  return children;
}
