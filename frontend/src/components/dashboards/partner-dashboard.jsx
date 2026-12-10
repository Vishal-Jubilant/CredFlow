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
  matchesDashboardQuery,
} from "@/components/dashboards/dashboard-shared";
import { APPROVAL_STAGES, getIncentivesForUser, getStageMeta } from "@/lib/workflow";

/**
 * Dedicated workspace dashboard rendered exclusively for the Partner role.
 */
export function PartnerDashboardView({
  q,
  incentives,
  currentUser,
  onGo,
  onOpenIncentive,
  onOpenRequest,
}) {
  const partnerRecords = useMemo(
    () => getIncentivesForUser(incentives, currentUser),
    [incentives, currentUser]
  );

  const summary = useMemo(
    () => computeRoleIncentiveSummary(incentives, currentUser),
    [incentives, currentUser]
  );

  const metrics = useMemo(() => {
    const pendingMe = partnerRecords.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.PARTNER_PENDING
    );
    const awaitingVerifier = partnerRecords.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.VERIFIER_PENDING
    );
    const clearedByPartner = partnerRecords.filter((item) => {
      const s = item?.approval?.stage;
      return (
        s === APPROVAL_STAGES.MD_PENDING ||
        s === APPROVAL_STAGES.ACCOUNTS_PENDING ||
        s === APPROVAL_STAGES.ACCOUNTS_PAID ||
        s === APPROVAL_STAGES.MD_APPROVED
      );
    });
    const declined = partnerRecords.filter(isDeclinedStage);
    const settledPct =
      partnerRecords.length > 0
        ? (clearedByPartner.length / partnerRecords.length) * 100
        : 0;

    return {
      pendingMe,
      awaitingVerifier,
      clearedByPartner,
      declined,
      settledPct,
    };
  }, [partnerRecords]);

  const queueFiltered = useMemo(
    () => metrics.pendingMe.filter((item) => matchesDashboardQuery(item, q)),
    [metrics.pendingMe, q]
  );

  const portfolioFiltered = useMemo(
    () => partnerRecords.filter((item) => matchesDashboardQuery(item, q)),
    [partnerRecords, q]
  );

  const getQueueBadge = () => ({
    text: "Awaiting Approval",
    cls: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  });

  const getPortfolioBadge = (item) => {
    const meta = getStageMeta(item);
    if (meta.state === "paid") {
      return { text: "Paid", cls: "bg-[var(--fy-soft)] text-[var(--fy-text)]" };
    }
    if (meta.state === "declined") {
      return { text: "Declined", cls: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]" };
    }
    if (
      meta.stage === APPROVAL_STAGES.MD_PENDING ||
      meta.stage === APPROVAL_STAGES.ACCOUNTS_PENDING
    ) {
      return { text: "Approved", cls: "bg-[var(--fy-soft)] text-[var(--fy-text)]" };
    }
    return {
      text: meta.shortLabel,
      cls: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
    };
  };

  const activeQueue = queueFiltered.length > 0 ? queueFiltered : portfolioFiltered.slice(0, 6);
  const firstName = getFirstName(currentUser);

  return (
    <>
      <DashViewHead
        title={`${firstName}'s Dashboard`}
        sub="Review assigned partner deals and track your incentive payouts."
        headingId="fy-h-dashboard"
      />

      <DashIncentiveSummaryGrid summary={summary} onGo={onGo} />

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-5">
          <DashGauge
            title="Partner Clearance Rate"
            subtitle="Deals approved forward vs pending or declined."
            primaryPercent={metrics.settledPct}
            centerLabel="Cleared"
            segments={[
              {
                key: "cleared",
                label: "Approved",
                value: metrics.clearedByPartner.length,
                stroke: "var(--fy-700)",
              },
              {
                key: "pending",
                label: "Pending",
                value: metrics.pendingMe.length + metrics.awaitingVerifier.length,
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
            title={
              metrics.pendingMe.length > 0
                ? "Partner Approval Queue"
                : "Assigned Partner Deals"
            }
            subtitle={
              metrics.pendingMe.length > 0
                ? "Click a verified submission to approve or decline in My Requests."
                : "Recent incentive allocations assigned to you as Partner."
            }
            badgeText={
              metrics.pendingMe.length > 0
                ? `${queueFiltered.length} pending`
                : `${portfolioFiltered.length} deals`
            }
            items={activeQueue}
            q={q}
            emptyTitle="No partner deals assigned"
            emptyDesc="Incentives assigned to your Partner account will appear here for review."
            getBadge={metrics.pendingMe.length > 0 ? getQueueBadge : getPortfolioBadge}
            renderMeta={(item) =>
              `Recipient: ${item.recipient || "—"} · ${formatDisplayDate(item.disbursedDate)}`
            }
            onSelectItem={(item) =>
              metrics.pendingMe.length > 0
                ? onOpenRequest(item)
                : onOpenIncentive(item)
            }
            actionLabel="Open"
          />
        </div>
      </div>
    </>
  );
}
