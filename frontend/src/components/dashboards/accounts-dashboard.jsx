import { useMemo } from "react";
import {
  DashGauge,
  DashIncentiveSummaryGrid,
  DashQueueCard,
  DashViewHead,
  computeRoleIncentiveSummary,
  formatDisplayDate,
  getFirstName,
  matchesDashboardQuery,
} from "@/components/dashboards/dashboard-shared";
import { APPROVAL_STAGES, getIncentivesForUser } from "@/lib/workflow";

/**
 * Dedicated disbursement and settlement dashboard rendered exclusively for the Accounts role.
 */
export function AccountsDashboardView({
  q,
  incentives,
  currentUser,
  onGo,
  onOpenIncentive,
}) {
  const accountsLedger = useMemo(
    () => getIncentivesForUser(incentives, currentUser),
    [incentives, currentUser]
  );

  const summary = useMemo(
    () => computeRoleIncentiveSummary(incentives, currentUser),
    [incentives, currentUser]
  );

  const metrics = useMemo(() => {
    const unpaid = accountsLedger.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.ACCOUNTS_PENDING
    );
    const paid = accountsLedger.filter(
      (item) =>
        item?.approval?.stage === APPROVAL_STAGES.ACCOUNTS_PAID ||
        item?.approval?.stage === APPROVAL_STAGES.MD_APPROVED
    );
    const declined = accountsLedger.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.ACCOUNTS_DECLINED
    );

    const settledPct =
      accountsLedger.length > 0 ? (paid.length / accountsLedger.length) * 100 : 0;

    return {
      unpaid,
      paid,
      declined,
      settledPct,
    };
  }, [accountsLedger]);

  const queueFiltered = useMemo(
    () => metrics.unpaid.filter((item) => matchesDashboardQuery(item, q)),
    [metrics.unpaid, q]
  );

  const firstName = getFirstName(currentUser);

  return (
    <>
      <DashViewHead
        title={`${firstName}'s Dashboard`}
        sub="Approved payouts ready for payment and settled records."
        headingId="fy-h-dashboard"
      />

      <DashIncentiveSummaryGrid summary={summary} onGo={onGo} />

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-5">
          <DashGauge
            title="Settlement Completion"
            subtitle="Accounts payout settlement progress across approved records."
            primaryPercent={metrics.settledPct}
            centerLabel="Paid"
            segments={[
              {
                key: "paid",
                label: "Paid",
                value: metrics.paid.length,
                stroke: "var(--fy-700)",
              },
              {
                key: "unpaid",
                label: "Unpaid",
                value: metrics.unpaid.length,
                stroke: "var(--fy-400)",
              },
              {
                key: "declined",
                label: "Rejected",
                value: metrics.declined.length,
                hatch: true,
              },
            ]}
          />
        </div>

        <div className="md:col-span-7">
          <DashQueueCard
            title="Unpaid Payout Queue"
            subtitle="Click any MD-approved record to open payout details and Mark as Paid."
            badgeText={`${queueFiltered.length} unpaid`}
            items={queueFiltered.slice(0, 6)}
            q={q}
            emptyTitle="No unpaid payouts waiting"
            emptyDesc="MD-approved incentives sent to Accounts will queue here for settlement."
            getBadge={() => ({
              text: "Unpaid",
              cls: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
            })}
            renderMeta={(item) =>
              `Recipient: ${item.recipient || "—"} · Partner: ${item.partner || "—"} · ${formatDisplayDate(item.disbursedDate)}`
            }
            onSelectItem={(item) => onOpenIncentive(item)}
            actionLabel="Settle payout"
          />
        </div>
      </div>
    </>
  );
}
