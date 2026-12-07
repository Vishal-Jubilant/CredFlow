import { useMemo } from "react";
import { ShieldCheck } from "lucide-react";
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
  sumReward,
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
  onOpenIncentive,
  onOpenRequest,
}) {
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
    const totalPool = sumReward(incentives);
    const mdActioned = mdApprovedOrBeyond.length + mdPending.length;
    const clearancePct = mdActioned > 0 ? (mdApprovedOrBeyond.length / mdActioned) * 100 : 0;

    return {
      mdPending,
      accountsQueue,
      paid,
      declined,
      mdApprovedOrBeyond,
      totalPool,
      clearancePct,
    };
  }, [incentives]);

  const queueFiltered = useMemo(
    () => metrics.mdPending.filter((item) => matchesDashboardQuery(item, q)),
    [metrics.mdPending, q]
  );

  const tierExposureBars = useMemo(
    () =>
      INCENTIVE_TYPE_LIST.map((typeName, i) => {
        const subset = incentives.filter((item) => item.incentiveType === typeName);
        return {
          key: typeName,
          label: typeName,
          shortLabel: typeName.replace("Fresh - ", "F·"),
          value: Math.round(sumReward(subset) * 100) / 100,
          tone: i % 2 === 0 ? "dark" : "light",
        };
      }),
    [incentives]
  );

  const stageCounts = useMemo(
    () => [
      {
        label: "Verifier Check",
        count: incentives.filter(
          (x) => x?.approval?.stage === APPROVAL_STAGES.VERIFIER_PENDING
        ).length,
      },
      {
        label: "Partner Sign-off",
        count: incentives.filter(
          (x) => x?.approval?.stage === APPROVAL_STAGES.PARTNER_PENDING
        ).length,
      },
      {
        label: "Awaiting MD",
        count: metrics.mdPending.length,
      },
      {
        label: "With Accounts",
        count: metrics.accountsQueue.length,
      },
      {
        label: "Settled Paid",
        count: metrics.paid.length,
      },
    ],
    [incentives, metrics.mdPending.length, metrics.accountsQueue.length, metrics.paid.length]
  );

  const firstName = getFirstName(currentUser);

  return (
    <>
      <DashViewHead
        title={`${firstName}'s Dashboard`}
        sub="Pending requests, approved incentives, and payout summary."
        headingId="fy-h-dashboard"
      />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
        <DashStatCard
          hero
          title="Awaiting MD Sign-off"
          value={metrics.mdPending.length}
          pill={formatINR(sumReward(metrics.mdPending))}
          note="Partner-cleared approvals pending"
          actionLabel="Open MD Queue"
          onOpen={() => onGo("request")}
        />
        <DashStatCard
          title="MD Approved Pool"
          value={sumReward(metrics.mdApprovedOrBeyond)}
          currency
          pill={`${metrics.mdApprovedOrBeyond.length} cleared`}
          note="Authorized for Accounts settlement"
          actionLabel="View approved records"
          onOpen={() => onGo("incentive")}
        />
        <DashStatCard
          title="Sent to Accounts"
          value={metrics.accountsQueue.length}
          pill={`${metrics.paid.length} settled`}
          note="Unpaid disbursement balance"
          actionLabel="Inspect in My Requests"
          onOpen={() => onGo("request")}
        />
        <DashStatCard
          title="Total Reward Portfolio"
          value={metrics.totalPool}
          currency
          pill={`${incentives.length} records`}
          note={`${metrics.declined.length} declined across stages`}
          actionLabel="Open Incentive table"
          onOpen={() => onGo("incentive")}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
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
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-7">
          <DashBarChart
            title="Incentives by Tier"
            subtitle="Total reward breakdown across incentive categories."
            items={tierExposureBars}
            valueFormatter={formatINR}
            emptyHint="Create incentives to view reward breakdown across tiers."
          />
        </div>

        <DashCard
          label="Executive workflow funnel"
          className="fy-swirl flex flex-col justify-between md:col-span-5"
        >
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#dff5e7]">
              <ShieldCheck className="size-3.5" />
              Approval Pipeline Funnel
            </span>
            <p className="mt-2.5 text-[13px] text-[#cbead6]">
              End-to-end stage throughput across all submitted claims
            </p>
          </div>

          <ul className="my-4 grid gap-2">
            {stageCounts.map((row) => (
              <li
                key={row.label}
                className="flex items-center justify-between rounded-xl bg-black/20 px-3.5 py-2 text-[13px]"
              >
                <span className="text-[#e6f6ec]">{row.label}</span>
                <span className="font-semibold tabular-nums text-white">{row.count}</span>
              </li>
            ))}
          </ul>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onGo("request")}
              className="fy-focus inline-flex h-10 items-center justify-center rounded-full bg-[#f1f8f3] text-[13px] font-semibold text-[var(--fy-950)] transition-colors hover:bg-white"
            >
              Open Queue
            </button>
            <button
              type="button"
              onClick={() => {
                const top = incentives[0];
                if (top) onOpenIncentive(top);
                else onGo("incentive");
              }}
              className="fy-focus inline-flex h-10 items-center justify-center rounded-full bg-white/15 text-[13px] font-semibold text-white transition-colors hover:bg-white/25"
            >
              Inspect Ledger
            </button>
          </div>
        </DashCard>
      </div>
    </>
  );
}
