import { useMemo } from "react";
import {
  DashGauge,
  DashIncentiveSummaryGrid,
  DashQueueCard,
  DashViewHead,
  computeRoleIncentiveSummary,
  getFirstName,
  matchesDashboardQuery,
} from "@/components/dashboards/dashboard-shared";
import { APPROVAL_STAGES, getRequestsForUser } from "@/lib/workflow";

/**
 * Dedicated verification queue dashboard rendered exclusively for the Verifier role.
 */
export function VerifierDashboardView({
  q,
  incentives,
  currentUser,
  onGo,
  onOpenRequest,
}) {
  const verifierQueue = useMemo(
    () => getRequestsForUser(incentives, currentUser),
    [incentives, currentUser]
  );

  const summary = useMemo(
    () => computeRoleIncentiveSummary(incentives, currentUser),
    [incentives, currentUser]
  );

  const metrics = useMemo(() => {
    const pendingVerification = verifierQueue.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.VERIFIER_PENDING
    );
    const declinedAtCheck = verifierQueue.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.VERIFIER_DECLINED
    );
    const verifiedAndSent = verifierQueue.filter((item) => {
      const s = item?.approval?.stage;
      return (
        s !== APPROVAL_STAGES.VERIFIER_PENDING &&
        s !== APPROVAL_STAGES.VERIFIER_DECLINED
      );
    });
    const clearancePct =
      verifierQueue.length > 0
        ? (verifiedAndSent.length / verifierQueue.length) * 100
        : 0;

    return {
      pendingVerification,
      declinedAtCheck,
      verifiedAndSent,
      clearancePct,
    };
  }, [verifierQueue]);

  const queueFiltered = useMemo(
    () =>
      metrics.pendingVerification.filter((item) =>
        matchesDashboardQuery(item, q)
      ),
    [metrics.pendingVerification, q]
  );

  const firstName = getFirstName(currentUser);

  return (
    <>
      <DashViewHead
        title={`${firstName}'s Dashboard`}
        sub="Review submitted incentive requests and track verified claims."
        headingId="fy-h-dashboard"
      />

      <DashIncentiveSummaryGrid summary={summary} onGo={onGo} />

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="flex md:col-span-5 [&>section]:flex-1">
          <DashGauge
            title="Verification Clearance Rate"
            subtitle="Verified submissions vs awaiting review and declined."
            primaryPercent={metrics.clearancePct}
            centerLabel="Verified"
            segments={[
              {
                key: "verified",
                label: "Verified",
                value: metrics.verifiedAndSent.length,
                stroke: "var(--fy-700)",
              },
              {
                key: "pending",
                label: "Pending",
                value: metrics.pendingVerification.length,
                stroke: "var(--fy-400)",
              },
              {
                key: "declined",
                label: "Declined",
                value: metrics.declinedAtCheck.length,
                hatch: true,
              },
            ]}
          />
        </div>

        <div className="flex md:col-span-7 [&>section]:flex-1">
          <DashQueueCard
            title="Incoming Verification Queue"
            subtitle="Open any pending submission in My Requests to verify allocations and forward to Partner."
            badgeText={`${queueFiltered.length} pending`}
            items={queueFiltered.slice(0, 6)}
            q={q}
            emptyTitle="Verification queue is clear"
            emptyDesc="New incentive submissions created by Admin will appear here first."
            getBadge={() => ({
              text: "Pending",
              cls: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
            })}
            renderMeta={(item) =>
              `Recipient: ${item.recipient || "—"} · Partner: ${item.partner || "—"} · Submitted by ${item.approval?.createdBy?.name || "Admin"}`
            }
            onSelectItem={(item) => onOpenRequest(item)}
            actionLabel="Verify request"
          />
        </div>
      </div>
    </>
  );
}
