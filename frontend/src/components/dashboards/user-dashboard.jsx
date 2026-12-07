import { useMemo } from "react";
import { CheckCircle2, Clock3, Wallet } from "lucide-react";
import {
  DashBarChart,
  DashCard,
  DashGauge,
  DashQueueCard,
  DashStatCard,
  DashViewHead,
  INCENTIVE_TYPE_LIST,
  formatDisplayDate,
  formatINR,
  getFirstName,
  isDeclinedStage,
  isPaidStage,
  matchesDashboardQuery,
  sumPrincipal,
  sumReward,
} from "@/components/dashboards/dashboard-shared";
import { APPROVAL_STAGES, getIncentivesForUser, getStageMeta } from "@/lib/workflow";

/**
 * Dedicated personal incentive dashboard rendered exclusively for the User role.
 */
export function UserDashboardView({
  q,
  incentives,
  currentUser,
  onGo,
  onOpenIncentive,
}) {
  const personalIncentives = useMemo(
    () => getIncentivesForUser(incentives, currentUser),
    [incentives, currentUser]
  );

  const filtered = useMemo(
    () => personalIncentives.filter((item) => matchesDashboardQuery(item, q)),
    [personalIncentives, q]
  );

  const stats = useMemo(() => {
    const paidItems = personalIncentives.filter(isPaidStage);
    const declinedItems = personalIncentives.filter(isDeclinedStage);
    const activeItems = personalIncentives.filter(
      (item) => !isPaidStage(item) && !isDeclinedStage(item)
    );
    const accountsReady = activeItems.filter(
      (item) => item?.approval?.stage === APPROVAL_STAGES.ACCOUNTS_PENDING
    );
    const inApproval = activeItems.filter(
      (item) => item?.approval?.stage !== APPROVAL_STAGES.ACCOUNTS_PENDING
    );

    const paidTotal = sumReward(paidItems);
    const activeTotal = sumReward(activeItems);
    const principalTotal = sumPrincipal(personalIncentives);
    const settlementPct =
      personalIncentives.length > 0
        ? (paidItems.length / personalIncentives.length) * 100
        : 0;

    return {
      paidItems,
      declinedItems,
      activeItems,
      accountsReady,
      inApproval,
      paidTotal,
      activeTotal,
      principalTotal,
      settlementPct,
    };
  }, [personalIncentives]);

  const byTypeBars = useMemo(
    () =>
      INCENTIVE_TYPE_LIST.map((typeName, index) => {
        const subset = personalIncentives.filter(
          (item) => item.incentiveType === typeName
        );
        return {
          key: typeName,
          label: typeName,
          shortLabel: typeName.replace("Fresh - ", "F·"),
          value: Math.round(sumReward(subset) * 100) / 100,
          tone: index % 2 === 0 ? "dark" : "light",
        };
      }),
    [personalIncentives]
  );

  const getUserStatusPill = (item) => {
    const meta = getStageMeta(item);
    if (meta.state === "paid") {
      return {
        text: "Paid",
        cls: "bg-[var(--fy-soft)] text-[var(--fy-text)]",
      };
    }
    if (meta.state === "declined") {
      return {
        text: "Declined",
        cls: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
      };
    }
    return {
      text:
        item?.approval?.stage === APPROVAL_STAGES.ACCOUNTS_PENDING
          ? "Ready for Payout"
          : "Pending",
      cls: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
    };
  };

  const firstName = getFirstName(currentUser);

  return (
    <>
      <DashViewHead
        title={`${firstName}'s Dashboard`}
        sub="Track your earned incentives and upcoming payouts."
        headingId="fy-h-dashboard"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
        <DashStatCard
          hero
          title="Total Earned"
          value={stats.paidTotal}
          currency
          pill={`${stats.paidItems.length} paid`}
          note="Credited to your account"
          actionLabel="Open my incentives"
          onOpen={() => onGo("incentive")}
        />
        <DashStatCard
          title="In Pipeline"
          value={stats.activeTotal}
          currency
          pill={`${stats.activeItems.length} active`}
          note="Awaiting verification or payout"
          actionLabel="Open pending incentives"
          onOpen={() => onGo("incentive")}
        />
        <DashStatCard
          title="Total Principal"
          value={stats.principalTotal}
          currency
          note="Across your disbursed loans"
          actionLabel="View loan allocations"
          onOpen={() => onGo("incentive")}
        />
        <DashStatCard
          title="My Claims"
          value={personalIncentives.length}
          pill={`${stats.accountsReady.length} at Accounts`}
          note={
            stats.declinedItems.length > 0
              ? `${stats.declinedItems.length} declined`
              : "All active or settled"
          }
          actionLabel="Inspect all claims"
          onOpen={() => onGo("incentive")}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-7">
          <DashBarChart
            title="Earnings by Incentive Type"
            subtitle="Reward distribution across commission tiers credited to you."
            items={byTypeBars}
            valueFormatter={formatINR}
            emptyHint="Incentives assigned to your account will appear here."
          />
        </div>
        <div className="md:col-span-5">
          <DashGauge
            title="Payout Completion"
            subtitle="Share of your incentive claims settled."
            primaryPercent={stats.settlementPct}
            centerLabel="Settled"
            segments={[
              {
                key: "paid",
                label: "Paid",
                value: stats.paidItems.length,
                stroke: "var(--fy-700)",
              },
              {
                key: "active",
                label: "In Progress",
                value: stats.activeItems.length,
                stroke: "var(--fy-400)",
              },
              {
                key: "declined",
                label: "Declined",
                value: stats.declinedItems.length,
                hatch: true,
              },
            ]}
          />
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-7 xl:col-span-8">
          <DashQueueCard
            title={`${firstName}'s Recent Incentives`}
            subtitle="Click any record to view lender share allocations and payout progress."
            badgeText={`${filtered.length} records`}
            items={filtered.slice(0, 6)}
            q={q}
            emptyTitle="No incentives assigned yet"
            emptyDesc="When an Admin submits an incentive with your name as Recipient, it appears here."
            getBadge={getUserStatusPill}
            renderMeta={(item) =>
              `Partner: ${item.partner || "—"} · Disbursed ${formatDisplayDate(item.disbursedDate)}`
            }
            onSelectItem={(item) => onOpenIncentive(item)}
            actionLabel="View details"
          />
        </div>

        <DashCard
          label="Payout milestone summary"
          className="fy-swirl flex flex-col justify-between md:col-span-5 xl:col-span-4"
        >
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#dff5e7]">
              <Wallet className="size-3.5" />
              Personal Payout Summary
            </span>
            <h2 className="mt-3 text-[20px] font-semibold tracking-[-0.025em] text-white">
              {formatINR(sumReward(stats.accountsReady))}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#cbead6]">
              Ready for Accounts disbursement ({stats.accountsReady.length} records)
            </p>
          </div>

          <div className="my-5 grid gap-2.5 rounded-2xl bg-black/20 p-3.5 text-[13px]">
            <div className="flex items-center justify-between gap-2 text-[#e6f6ec]">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="size-4 text-[#8be0b0]" />
                Settled to date
              </span>
              <span className="font-semibold tabular-nums">{formatINR(stats.paidTotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-2 text-[#e6f6ec]">
              <span className="inline-flex items-center gap-2">
                <Clock3 className="size-4 text-[#f5ca7b]" />
                Under review
              </span>
              <span className="font-semibold tabular-nums">
                {stats.inApproval.length} ({formatINR(sumReward(stats.inApproval))})
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onGo("incentive")}
            className="fy-focus inline-flex h-11 w-full items-center justify-center rounded-full bg-[#f1f8f3] text-[13.5px] font-semibold text-[var(--fy-950)] transition-colors hover:bg-white"
          >
            Open My Incentive Ledger
          </button>
        </DashCard>
      </div>
    </>
  );
}
