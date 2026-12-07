import { useMemo } from "react";
import { Banknote } from "lucide-react";
import {
  COMPANY_CODES,
  DashBarChart,
  DashCard,
  DashGauge,
  DashQueueCard,
  DashStatCard,
  DashViewHead,
  formatDisplayDate,
  formatINR,
  getFirstName,
  matchesDashboardQuery,
  sumPrincipal,
  sumReward,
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

    const unpaidReward = sumReward(unpaid);
    const paidReward = sumReward(paid);
    const totalPrincipal = sumPrincipal(accountsLedger);
    const settledPct =
      accountsLedger.length > 0 ? (paid.length / accountsLedger.length) * 100 : 0;

    return {
      unpaid,
      paid,
      declined,
      unpaidReward,
      paidReward,
      totalPrincipal,
      settledPct,
    };
  }, [accountsLedger]);

  const queueFiltered = useMemo(
    () => metrics.unpaid.filter((item) => matchesDashboardQuery(item, q)),
    [metrics.unpaid, q]
  );

  const companyPayoutBars = useMemo(
    () =>
      COMPANY_CODES.map((code, idx) => {
        const companyReward = accountsLedger.reduce((acc, item) => {
          const rewardSum = (item.allocations ?? [])
            .filter((a) => a.company === code)
            .reduce((s, a) => s + Number(a.reward || 0), 0);
          return acc + rewardSum;
        }, 0);
        return {
          key: code,
          label: code,
          shortLabel: code,
          value: Math.round(companyReward * 100) / 100,
          tone: idx % 2 === 0 ? "dark" : "light",
        };
      }),
    [accountsLedger]
  );

  const firstName = getFirstName(currentUser);

  return (
    <>
      <DashViewHead
        title={`${firstName}'s Dashboard`}
        sub="Approved payouts ready for payment and settled records."
        headingId="fy-h-dashboard"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
        <DashStatCard
          hero
          title="Unpaid Payouts"
          value={metrics.unpaid.length}
          pill={formatINR(metrics.unpaidReward)}
          note="Ready for Mark as Paid"
          actionLabel="Open unpaid incentives"
          onOpen={() => onGo("incentive")}
        />
        <DashStatCard
          title="Settled"
          value={metrics.paidReward}
          currency
          pill={`${metrics.paid.length} paid`}
          note="Completed payout disbursements"
          actionLabel="View paid incentives"
          onOpen={() => onGo("incentive")}
        />
        <DashStatCard
          title="Declined Payouts"
          value={metrics.declined.length}
          pill={formatINR(sumReward(metrics.declined))}
          note="Rejected at payout check"
          actionLabel="Inspect declined records"
          onOpen={() => onGo("incentive")}
        />
        <DashStatCard
          title="Approved Disbursal Pool"
          value={metrics.totalPrincipal}
          currency
          pill={`${accountsLedger.length} total`}
          note="Principal covered in Accounts ledger"
          actionLabel="Open Accounts ledger"
          onOpen={() => onGo("incentive")}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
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
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-7">
          <DashBarChart
            title="Reward Disbursals by Company"
            subtitle="Commission payout allocation distributed across lender entities."
            items={companyPayoutBars}
            valueFormatter={formatINR}
            emptyHint="Approved Accounts ledger shares appear across company entities."
          />
        </div>

        <DashCard
          label="Accounts settlement liability"
          className="fy-swirl flex flex-col justify-between md:col-span-5"
        >
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#dff5e7]">
              <Banknote className="size-3.5" />
              Settlement Liability
            </span>
            <h2 className="mt-3 text-[22px] font-semibold tracking-[-0.025em] text-white">
              {formatINR(metrics.unpaidReward)}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#cbead6]">
              Pending payout obligation across {metrics.unpaid.length} unpaid{" "}
              {metrics.unpaid.length === 1 ? "record" : "records"}
            </p>
          </div>

          <div className="my-4 grid gap-2 rounded-2xl bg-black/20 p-3.5 text-[13px]">
            <div className="flex items-center justify-between text-[#e6f6ec]">
              <span>Confirmed Paid</span>
              <span className="font-semibold tabular-nums">{formatINR(metrics.paidReward)}</span>
            </div>
            <div className="flex items-center justify-between text-[#e6f6ec]">
              <span>Declined Volume</span>
              <span className="font-semibold tabular-nums">
                {formatINR(sumReward(metrics.declined))}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onGo("incentive")}
            className="fy-focus inline-flex h-11 w-full items-center justify-center rounded-full bg-[#f1f8f3] text-[13.5px] font-semibold text-[var(--fy-950)] transition-colors hover:bg-white"
          >
            Settle Unpaid in Incentive Table
          </button>
        </DashCard>
      </div>
    </>
  );
}
