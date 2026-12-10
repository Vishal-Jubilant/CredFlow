import { useMemo } from "react";
import {
  DashGauge,
  DashIncentiveSummaryGrid,
  DashQueueCard,
  DashViewHead,
  computeRoleIncentiveSummary,
  formatDisplayDate,
  getFirstName,
  isDeclinedStage,
  isPaidStage,
  matchesDashboardQuery,
} from "@/components/dashboards/dashboard-shared";
import { APPROVAL_STAGES } from "@/lib/workflow";

/**
 * Dedicated executive dashboard rendered exclusively for the MD role.
 */
export function MdDashboardView({
  q,
  incentives,
  currentUser,
  onGo,
  onOpenRequest,
}) {
  const summary = useMemo(
    () => computeRoleIncentiveSummary(incentives, currentUser),
    [incentives, currentUser]
  );

  const metrics = useMemo(() => {
    const mdPending = incentives.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.MD_PENDING
    );
    const accountsQueue = incentives.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.ACCOUNTS_PENDING
    );
    const paid = incentives.filter(isPaidStage);
    const declined = incentives.filter(isDeclinedStage);
    const mdApprovedOrBeyond = [...accountsQueue, ...paid];
    const mdActioned = mdApprovedOrBeyond.length + mdPending.length;
    const clearancePct = mdActioned > 0 ? (mdApprovedOrBeyond.length / mdActioned) * 100 : 0;

    return {
      mdPending,
      mdApprovedOrBeyond,
      declined,
      clearancePct,
    };
  }, [incentives]);

  const queueFiltered = useMemo(
    () => metrics.mdPending.filter((item) => matchesDashboardQuery(item, q)),
    [metrics.mdPending, q]
  );

  const firstName = getFirstName(currentUser);

  return (
    <>
      <DashViewHead
        title={`${firstName}'s Dashboard`}
        sub="Pending requests, approved incentives, and payout summary."
        headingId="fy-h-dashboard"
      />

      <DashIncentiveSummaryGrid summary={summary} onGo={onGo} />

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-5">
          <DashGauge
            title="MD Approval Rate"
            subtitle="Approved to Accounts vs waiting for MD approval."
            primaryPercent={metrics.clearancePct}
            centerLabel="Authorized"
            segments={[
              {
                key: "cleared",
                label: "MD Cleared",
                value: metrics.mdApprovedOrBeyond.length,
                stroke: "var(--fy-700)",
              },
              {
                key: "pending",
                label: "Awaiting MD",
                value: metrics.mdPending.length,
                stroke: "var(--fy-400)",
              },
              {
                key: "declined",
                label: "Declined",
                value: metrics.declined.length,
                hatch: true,
              },
            ]}
          />
        </div>

        <div className="md:col-span-7">
          <DashQueueCard
            title="Pending MD Approvals"
            subtitle="Partner-approved requests waiting for your review."
            badgeText={`${queueFiltered.length} pending`}
            items={queueFiltered.slice(0, 6)}
            q={q}
            emptyTitle="No pending MD approvals"
            emptyDesc="Partner-approved requests awaiting MD approval will appear here."
            getBadge={() => ({
              text: "Partner Approved",
              cls: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
            })}
            renderMeta={(item) =>
              `Recipient: ${item.recipient || "—"} · Partner: ${item.partner || "—"} · ${formatDisplayDate(item.disbursedDate)}`
            }
            onSelectItem={(item) => onOpenRequest(item)}
            actionLabel="Review in My Requests"
          />
        </div>
      </div>
    </>
  );
}
