import { AccountsDashboardView } from "@/components/dashboards/accounts-dashboard";
import { AdminDashboardView } from "@/components/dashboards/admin-dashboard";
import { MdDashboardView } from "@/components/dashboards/md-dashboard";
import { PartnerDashboardView } from "@/components/dashboards/partner-dashboard";
import { UserDashboardView } from "@/components/dashboards/user-dashboard";
import { VerifierDashboardView } from "@/components/dashboards/verifier-dashboard";

const DASHBOARD_BY_ROLE = {
  User: UserDashboardView,
  Partner: PartnerDashboardView,
  MD: MdDashboardView,
  Accounts: AccountsDashboardView,
  Verifier: VerifierDashboardView,
  Admin: AdminDashboardView,
};

/**
 * Selects and renders the separate dedicated dashboard view belonging to the active user's role.
 */
export function RoleDashboardView(props) {
  const role = props.currentUser?.role || "User";
  const RoleComponent = DASHBOARD_BY_ROLE[role] ?? UserDashboardView;
  return <RoleComponent {...props} />;
}
