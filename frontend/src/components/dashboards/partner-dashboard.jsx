import { useMemo } from "react";
import { Briefcase } from "lucide-react";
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
  isDeclinedStage,
  isPaidStage,
  matchesDashboardQuery,
  sumPrincipal,
  sumReward,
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
    const paid = partnerRecords.filter(isPaidStage);
    const declined = partnerRecords.filter(isDeclinedStage);
    const settledPct =
      partnerRecords.length > 0
        ? (clearedByPartner.length / partnerRecords.length) * 100
        : 0;

    return {
      pendingMe,
      awaitingVerifier,
      clearedByPartner,
      paid,
      declined,
      settledPct,
      totalPrincipal: sumPrincipal(partnerRecords),
      totalReward: sumReward(partnerRecords),
      paidReward: sumReward(paid),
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

  const lenderMixBars = useMemo(
    () =>
      COMPANY_CODES.map((code, idx) => {
        const companyPrincipal = partnerRecords.reduce((acc, item) => {
          const shareSum = (item.allocations ?? [])
            .filter((a) => a.company === code)
            .reduce((s, a) => s + Number(a.principal || 0), 0);
          return acc + shareSum;
        }, 0);
        return {
          key: code,
          label: code,
          shortLabel: code,
          value: Math.round(companyPrincipal),
          tone: idx % 2 === 0 ? "dark" : "light",
        };
      }),
    [partnerRecords]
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

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4 xl:gap-4">
        <DashStatCard
          hero
          title="Awaiting My Sign-off"
          value={metrics.pendingMe.length}
          pill={formatINR(sumReward(metrics.pendingMe))}
          note="Ready for Partner approval"
          actionLabel="Open My Requests"
          onOpen={() => onGo("request")}
        />
        <DashStatCard
          title="Partner Portfolio"
          value={metrics.totalPrincipal}
          currency
          pill={`${partnerRecords.length} deals`}
          note="Total assigned loan principal"
          actionLabel="Open Incentive ledger"
          onOpen={() => onGo("incentive")}
        />
        <DashStatCard
          title="Approved Deals"
          value={metrics.clearedByPartner.length}
          pill={`${metrics.awaitingVerifier.length} with Verifier`}
          note="Forwarded to MD / Accounts"
          actionLabel="Inspect My Requests"
          onOpen={() => onGo("request")}
        />
        <DashStatCard
          title="Settled Payouts"
          value={metrics.paidReward}
          currency
          pill={`${metrics.paid.length} paid`}
          note={`Of ${formatINR(metrics.totalReward)} total reward`}
          actionLabel="View paid incentives"
          onOpen={() => onGo("incentive")}
        />
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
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
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-7">
          <DashBarChart
            title={`${firstName}'s Lender Mix`}
            subtitle="Principal disbursed across lender companies on your partner deals."
            items={lenderMixBars}
            valueFormatter={formatINR}
            emptyHint="Assigned deal lender shares appear here."
          />
        </div>

        <DashCard
          label="Partner workflow breakdown"
          className="fy-swirl flex flex-col justify-between md:col-span-5"
        >
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#dff5e7]">
              <Briefcase className="size-3.5" />
              Partner Desk Snapshot
            </span>
            <h2 className="mt-3 text-[20px] font-semibold tracking-[-0.025em] text-white">
              {formatINR(metrics.totalReward)}
            </h2>
            <p className="mt-0.5 text-[13px] text-[#cbead6]">
              Cumulative commission pool across your assigned deals
            </p>
          </div>

          <dl className="my-4 grid grid-cols-2 gap-2.5 text-[12.5px]">
            <div className="rounded-xl bg-black/20 px-3 py-2.5">
              <dt className="text-[#b9e6cb]">With Verifier</dt>
              <dd className="mt-0.5 text-[16px] font-semibold tabular-nums text-white">
                {metrics.awaitingVerifier.length}
              </dd>
            </div>
            <div className="rounded-xl bg-black/20 px-3 py-2.5">
              <dt className="text-[#b9e6cb]">With You</dt>
              <dd className="mt-0.5 text-[16px] font-semibold tabular-nums text-white">
                {metrics.pendingMe.length}
              </dd>
            </div>
            <div className="rounded-xl bg-black/20 px-3 py-2.5">
              <dt className="text-[#b9e6cb]">With MD / Accts</dt>
              <dd className="mt-0.5 text-[16px] font-semibold tabular-nums text-white">
                {Math.max(0, metrics.clearedByPartner.length - metrics.paid.length)}
              </dd>
            </div>
            <div className="rounded-xl bg-black/20 px-3 py-2.5">
              <dt className="text-[#b9e6cb]">Settled Paid</dt>
              <dd className="mt-0.5 text-[16px] font-semibold tabular-nums text-white">
                {metrics.paid.length}
              </dd>
            </div>
          </dl>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onGo("request")}
              className="fy-focus inline-flex h-10 items-center justify-center rounded-full bg-[#f1f8f3] text-[13px] font-semibold text-[var(--fy-950)] transition-colors hover:bg-white"
            >
              Review Queue
            </button>
            <button
              type="button"
              onClick={() => onGo("incentive")}
              className="fy-focus inline-flex h-10 items-center justify-center rounded-full bg-white/15 text-[13px] font-semibold text-white transition-colors hover:bg-white/25"
            >
              All Incentives
            </button>
          </div>
        </DashCard>
      </div>
    </>
  );
}
