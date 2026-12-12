import { useMemo } from "react";
import {
  DashBarChart,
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
import { APPROVAL_STAGES, getStageMeta } from "@/lib/workflow";

const STAGE_RANK_BY_KEY = {
  [APPROVAL_STAGES.VERIFIER_SCHEDULED]: 0,
  [APPROVAL_STAGES.VERIFIER_PENDING]: 1,
  [APPROVAL_STAGES.VERIFIER_DECLINED]: 1,
  [APPROVAL_STAGES.PARTNER_PENDING]: 2,
  [APPROVAL_STAGES.PARTNER_DECLINED]: 2,
  [APPROVAL_STAGES.MD_PENDING]: 3,
  [APPROVAL_STAGES.MD_DECLINED]: 3,
  [APPROVAL_STAGES.ACCOUNTS_PENDING]: 4,
  [APPROVAL_STAGES.ACCOUNTS_DECLINED]: 4,
  [APPROVAL_STAGES.ACCOUNTS_PAID]: 5,
  [APPROVAL_STAGES.MD_APPROVED]: 5,
};

const PIPELINE_STAGE_DEFS = [
  {
    key: "verifier",
    label: "Verifier",
    minApprovedRank: 2,
    declinedStage: APPROVAL_STAGES.VERIFIER_DECLINED,
    actionKey: "verifierAction",
  },
  {
    key: "partner",
    label: "Partner",
    minApprovedRank: 3,
    declinedStage: APPROVAL_STAGES.PARTNER_DECLINED,
    actionKey: "partnerAction",
  },
  {
    key: "md",
    label: "MD",
    minApprovedRank: 4,
    declinedStage: APPROVAL_STAGES.MD_DECLINED,
    actionKey: "mdAction",
  },
  {
    key: "accounts",
    label: "Accounts",
    minApprovedRank: 5,
    declinedStage: APPROVAL_STAGES.ACCOUNTS_DECLINED,
    actionKey: "accountsAction",
  },
];

/**
 * Computes per-stage Approved and Declined counts across Verifier, Partner, MD, and Accounts.
 */
function buildPipelineStageBars(incentives) {
  return PIPELINE_STAGE_DEFS.map((def) => {
    let approved = 0;
    let declined = 0;
    for (const item of incentives) {
      const stage = item?.approval?.stage;
      const rank = STAGE_RANK_BY_KEY[stage] ?? 0;
      const actionStatus =
        item?.approval?.[def.actionKey]?.decision ??
        item?.approval?.[def.actionKey]?.status;
      if (actionStatus === "approved" || rank >= def.minApprovedRank) {
        approved += 1;
      } else if (actionStatus === "declined" || stage === def.declinedStage) {
        declined += 1;
      }
    }
    return {
      key: def.key,
      label: def.label,
      segments: [
        {
          key: "approved",
          label: "Approved",
          value: approved,
          barClassName: "bg-[var(--fy-700)]",
          dotClassName: "bg-[var(--fy-700)]",
        },
        {
          key: "declined",
          label: "Declined",
          value: declined,
          barClassName: "fy-hatch",
          dotClassName: "fy-sw-hatch",
        },
      ],
    };
  });
}

/**
 * Dedicated full-governance workspace dashboard rendered exclusively for the Admin role.
 */
export function AdminDashboardView({
  q,
  incentives,
  currentUser,
  onGo,
  onOpenIncentive,
}) {
  const summary = useMemo(
    () => computeRoleIncentiveSummary(incentives, currentUser),
    [incentives, currentUser]
  );

  const filteredIncentives = useMemo(
    () => incentives.filter((item) => matchesDashboardQuery(item, q)),
    [incentives, q]
  );

  const metrics = useMemo(() => {
    const scheduled = incentives.filter(
      (i) => i?.approval?.stage === APPROVAL_STAGES.VERIFIER_SCHEDULED
    );
    const verifier = incentives.filter(
      (i) => i?.approval?.stage === APPROVAL_STAGES.VERIFIER_PENDING
    );
    const partner = incentives.filter(
      (i) => i?.approval?.stage === APPROVAL_STAGES.PARTNER_PENDING
    );
    const md = incentives.filter(
      (i) => i?.approval?.stage === APPROVAL_STAGES.MD_PENDING
    );
    const accounts = incentives.filter(
      (i) => i?.approval?.stage === APPROVAL_STAGES.ACCOUNTS_PENDING
    );
    const paid = incentives.filter(isPaidStage);
    const declined = incentives.filter(isDeclinedStage);
    const activePipelineCount =
      scheduled.length + verifier.length + partner.length + md.length + accounts.length;
    const settledPct =
      incentives.length > 0 ? (paid.length / incentives.length) * 100 : 0;

    return {
      scheduled,
      verifier,
      partner,
      md,
      accounts,
      paid,
      declined,
      activePipelineCount,
      settledPct,
    };
  }, [incentives]);

  const pipelineBars = useMemo(
    () => buildPipelineStageBars(incentives),
    [incentives]
  );

  const getAdminStagePill = (item) => {
    const meta = getStageMeta(item);
    if (meta.state === "paid") {
      return { text: "Paid", cls: "bg-[var(--fy-soft)] text-[var(--fy-text)]" };
    }
    if (meta.state === "scheduled") {
      return { text: meta.label, cls: "bg-[#e0f2fe] text-[#0369a1] dark:bg-[#102d40] dark:text-[#7dd3fc]" };
    }
    if (meta.state === "declined") {
      return { text: meta.shortLabel, cls: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]" };
    }
    return { text: meta.label, cls: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]" };
  };

  const firstName = getFirstName(currentUser);

  return (
    <>
      <DashViewHead
        title={`${firstName}'s Dashboard`}
        sub="Overview of incentives, approval requests, payouts, and users."
        headingId="fy-h-dashboard"
      />

      <DashIncentiveSummaryGrid summary={summary} onGo={onGo} />

      <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12 xl:mt-4 xl:gap-4">
        <div className="md:col-span-7">
          <DashBarChart
            title="Live Approval Pipeline"
            subtitle="Approved and declined counts across each approval stage."
            items={pipelineBars}
            valueFormatter={(v) => `${v} ${v === 1 ? "record" : "records"}`}
            barVariant="capsule"
            showSegmentLegend
            showTooltipItemLabel={false}
            clickToReveal
            emptyHint="Review incentive records to populate stage approval and decline metrics."
          />
        </div>

        <div className="md:col-span-5">
          <DashGauge
            title="End-to-End Payout Rate"
            subtitle="Completed Paid payouts vs active pipeline and declined."
            primaryPercent={metrics.settledPct}
            centerLabel="Settled"
            segments={[
              {
                key: "paid",
                label: "Paid",
                value: metrics.paid.length,
                stroke: "var(--fy-700)",
              },
              {
                key: "active",
                label: "In Review",
                value: metrics.activePipelineCount,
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

      <div className="mt-3 xl:mt-4">
        <DashQueueCard
          title="Recent Incentive Submissions"
          subtitle="Click any incentive to inspect share allocations and approval timestamps."
          badgeText={`${filteredIncentives.length} total`}
          items={filteredIncentives.slice(0, 6)}
          q={q}
          emptyTitle="No incentive records yet"
          emptyDesc="Click New Incentive in the Incentive section to create and submit an allocation for verification."
          getBadge={getAdminStagePill}
          renderMeta={(item) =>
            `Recipient: ${item.recipient || "—"} · Partner: ${item.partner || "—"} · ${formatDisplayDate(item.disbursedDate)}`
          }
          onSelectItem={(item) => onOpenIncentive(item)}
          actionLabel="Open detail"
        />
      </div>
    </>
  );
}
