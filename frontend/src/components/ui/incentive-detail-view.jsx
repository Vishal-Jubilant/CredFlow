import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Ban,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Layers,
  Pencil,
  Shield,
  ShieldCheck,
  UserRound,
  X,
  XCircle,
} from "lucide-react";
import {
  APPROVAL_STAGES,
  DAILY_INT_TYPE,
  PAYOUT_STATUS_ROLES,
  computeDailyIntShareReward,
  formatApprovalDateTime,
  formatNumericDate,
  formatRatePctValue,
  formatVerifierEditBadge,
  getApprovalTimeline,
  getDailyIntTierRate,
  getDefaultRatePctForType,
  getIncentiveTypeBadgeClass,
  getStageMeta,
  getVisibleApprovalTimeline,
  isApprovedForRole,
  isEditedByVerifier,
} from "@/lib/workflow";
import { E_OUT, RiseTitle, cardV, fileV, viewV } from "@/components/ui/view-motion";
import {
  WorkflowNodeHoverTrigger,
  computeWorkflowStepTimestamps,
} from "@/components/ui/workflow-step-tooltip";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const formatINR = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return "—";
  const d = new Date(`${dateStr}T12:00:00`);
  return Number.isNaN(d.getTime()) ? dateStr : formatNumericDate(d);
};

const STATUS_META = {
  paid: {
    label: "Paid",
    eyebrow: "Payout Settled",
    dot: "bg-[var(--fy-600)]",
    badgeCls:
      "border-[color-mix(in_srgb,var(--fy-600)_28%,transparent)] bg-[var(--fy-soft)] text-[var(--fy-text)]",
    bannerCls:
      "border-[color-mix(in_srgb,var(--fy-600)_28%,transparent)] bg-[color-mix(in_srgb,var(--fy-soft)_65%,var(--card))]",
    iconWrapCls: "bg-[var(--fy-700)] text-[#f2f8f4]",
    eyebrowCls: "text-[var(--fy-text)]",
    Icon: ShieldCheck,
  },
  eligible: {
    label: "Eligible",
    eyebrow: "Ready For Payout",
    dot: "bg-[var(--fy-amber)]",
    badgeCls:
      "border-[color-mix(in_srgb,var(--fy-amber)_30%,transparent)] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
    bannerCls:
      "border-[color-mix(in_srgb,var(--fy-amber)_30%,transparent)] bg-[color-mix(in_srgb,var(--fy-amber-bg)_75%,var(--card))]",
    iconWrapCls: "bg-[var(--fy-amber)] text-white",
    eyebrowCls: "text-[var(--fy-amber)]",
    Icon: Clock3,
  },
  pending: {
    label: "Pending",
    eyebrow: "Pending Verification",
    dot: "bg-[var(--fy-amber)]",
    badgeCls:
      "border-[color-mix(in_srgb,var(--fy-amber)_30%,transparent)] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
    bannerCls:
      "border-[color-mix(in_srgb,var(--fy-amber)_30%,transparent)] bg-[color-mix(in_srgb,var(--fy-amber-bg)_75%,var(--card))]",
    iconWrapCls: "bg-[var(--fy-amber)] text-white",
    eyebrowCls: "text-[var(--fy-amber)]",
    Icon: Clock3,
  },
  scheduled: {
    label: "Scheduled",
    eyebrow: "Scheduled Dispatch",
    dot: "bg-[#0284c7] dark:bg-[#7dd3fc]",
    badgeCls:
      "border-transparent bg-[#e0f2fe] text-[#0369a1] dark:bg-[#102d40] dark:text-[#7dd3fc]",
    bannerCls:
      "border-[color-mix(in_srgb,#0284c7_24%,transparent)] bg-[color-mix(in_srgb,#e0f2fe_55%,var(--card))] dark:bg-[color-mix(in_srgb,#102d40_65%,var(--card))]",
    iconWrapCls: "bg-[#0284c7] text-white",
    eyebrowCls: "text-[#0369a1] dark:text-[#7dd3fc]",
    Icon: Clock3,
  },
  declined: {
    label: "Declined",
    eyebrow: "Request Declined",
    dot: "bg-[var(--fy-rose)]",
    badgeCls:
      "border-[color-mix(in_srgb,var(--fy-rose)_30%,transparent)] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
    bannerCls:
      "border-[color-mix(in_srgb,var(--fy-rose)_30%,transparent)] bg-[color-mix(in_srgb,var(--fy-rose-bg)_75%,var(--card))]",
    iconWrapCls: "bg-[var(--fy-rose)] text-white",
    eyebrowCls: "text-[var(--fy-rose)]",
    Icon: XCircle,
  },
};

const ROLE_MAX_WORKFLOW_STEP = {
  Verifier: 2,
  Partner: 3,
  MD: 4,
};

function getWorkflowHeaderBadge(stageMeta, viewerRole = "Admin") {
  const maxStep = ROLE_MAX_WORKFLOW_STEP[viewerRole] ?? 5;
  if (stageMeta.stage === APPROVAL_STAGES.VERIFIER_SCHEDULED) {
    return {
      label: `Step 1 of ${maxStep}`,
      cls: "border-transparent bg-[#e0f2fe] text-[#0369a1] dark:bg-[#102d40] dark:text-[#7dd3fc]",
    };
  }
  const stages = {
    [APPROVAL_STAGES.VERIFIER_PENDING]: { step: 2, declined: false },
    [APPROVAL_STAGES.VERIFIER_DECLINED]: { step: 2, declined: true },
    [APPROVAL_STAGES.PARTNER_PENDING]: { step: 3, declined: false },
    [APPROVAL_STAGES.PARTNER_DECLINED]: { step: 3, declined: true },
    [APPROVAL_STAGES.MD_PENDING]: { step: 4, declined: false },
    [APPROVAL_STAGES.MD_DECLINED]: { step: 4, declined: true },
    [APPROVAL_STAGES.ACCOUNTS_PENDING]: { step: 5, declined: false },
    [APPROVAL_STAGES.ACCOUNTS_DECLINED]: { step: 5, declined: true },
  };
  const current = stages[stageMeta.stage];
  if (current && current.step <= maxStep) {
    return {
      label: `Step ${current.step} of ${maxStep}`,
      cls: current.declined
        ? "border-[color-mix(in_srgb,var(--fy-rose)_34%,transparent)] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
        : "border-[color-mix(in_srgb,var(--fy-amber)_34%,transparent)] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
    };
  }
  return {
    label: `Step ${maxStep} of ${maxStep}`,
    cls: "border-[color-mix(in_srgb,var(--fy-600)_32%,transparent)] bg-[var(--fy-soft)] text-[var(--fy-text)]",
  };
}

function getNodeVisual(step) {
  if (step.key === "admin") {
    return {
      circleCls:
        "border-[1.75px] border-[color-mix(in_srgb,var(--fy-600)_55%,transparent)] bg-[color-mix(in_srgb,var(--fy-soft)_55%,var(--card))] text-[var(--fy-text)]",
      roleCls: "text-[var(--fy-text)]",
      Icon: UserRound,
      strokeWidth: 1.8,
    };
  }
  if (step.state === "completed") {
    return {
      circleCls:
        "bg-[var(--fy-600)] text-white shadow-[0_0_0_5px_color-mix(in_srgb,var(--fy-soft)_88%,transparent)]",
      roleCls: "text-muted-foreground",
      Icon: Check,
      strokeWidth: 2.5,
    };
  }
  if (step.state === "active") {
    return {
      circleCls:
        "border-[1.75px] border-[var(--fy-amber)] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)] shadow-[0_0_0_5px_color-mix(in_srgb,var(--fy-amber-bg)_75%,transparent)]",
      roleCls: "text-muted-foreground",
      Icon: Clock3,
      strokeWidth: 2,
    };
  }
  if (step.state === "declined") {
    return {
      circleCls:
        "bg-[var(--fy-rose)] text-white shadow-[0_0_0_5px_var(--fy-rose-bg)]",
      roleCls: "text-muted-foreground",
      Icon: X,
      strokeWidth: 2.5,
    };
  }
  if (step.state === "halted") {
    return {
      circleCls: "border-[1.5px] border-border bg-muted text-muted-foreground",
      roleCls: "text-muted-foreground",
      Icon: Ban,
      strokeWidth: 1.9,
    };
  }
  return {
    circleCls: "border-[1.5px] border-dashed border-border bg-muted/35 text-muted-foreground",
    roleCls: "text-muted-foreground",
    Icon: UserRound,
    strokeWidth: 1.8,
  };
}

/**
 * Full-page Incentive detail workspace replacing the table view when a record row is clicked.
 */
const DETAIL_TAB_INITIAL_V = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.22 } },
  exit: viewV.exit,
};

export function IncentiveDetailView({
  record,
  workspaceUsers = [],
  currentUser,
  initialTab = "allocations",
  onBack,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [hasSwitchedTab, setHasSwitchedTab] = useState(false);
  const [prevRecordKey, setPrevRecordKey] = useState(`${record?.id ?? ""}:${initialTab}`);
  const currentRecordKey = `${record?.id ?? ""}:${initialTab}`;
  if (prevRecordKey !== currentRecordKey) {
    setPrevRecordKey(currentRecordKey);
    setActiveTab(initialTab);
    setHasSwitchedTab(false);
  }

  const allocs = Array.isArray(record?.allocations) ? record.allocations : [];
  const isDailyInt = record?.incentiveType === DAILY_INT_TYPE;
  const stageMeta = getStageMeta(record);
  const timeline = getApprovalTimeline(record, workspaceUsers);
  const workflowTimeline = getVisibleApprovalTimeline(record, workspaceUsers, currentUser?.role);
  const historyTimeline = workflowTimeline
    .map((step, index) => ({
      ...step,
      receivedAt:
        index === 0
          ? step.timestamp
          : [...workflowTimeline.slice(0, index)]
              .reverse()
              .find((previousStep) => previousStep.timestamp)?.timestamp ||
            workflowTimeline[0]?.timestamp,
    }))
    .filter((step) => step.state !== "waiting" && step.state !== "halted")
    .reverse();
  const viewerRole = currentUser?.role || "Admin";
  const isPayoutViewer = PAYOUT_STATUS_ROLES.has(viewerRole);
  const isApprovedViewer = isApprovedForRole(record, viewerRole);
  const isPendingStage = stageMeta.state === "pending" || stageMeta.state === "eligible";
  const isPendingWithAccounts = stageMeta.stage === APPROVAL_STAGES.ACCOUNTS_PENDING;
  const statusMeta = isApprovedViewer
    ? STATUS_META.paid
    : STATUS_META[record?.state ?? stageMeta.state] ?? STATUS_META.paid;
  const showPendingRole = viewerRole === "Admin" || viewerRole === "User";
  const displayStatusLabel = record?.approval
    ? isApprovedViewer
      ? "Approved"
      : isPayoutViewer && (isPendingWithAccounts || (isPendingStage && viewerRole === "Accounts"))
        ? "Unpaid"
        : isPayoutViewer && stageMeta.state === "paid"
          ? "Paid"
          : isPendingStage && !showPendingRole
            ? "Pending"
            : stageMeta.label
    : !isPayoutViewer && statusMeta.label === "Paid"
      ? "Approved"
      : statusMeta.label;
  const BannerIcon = statusMeta.Icon;

  const totalPrincipal = Number(record?.disbursedAmount || 0);
  const totalReward = Number(record?.rewardAmount || 0);
  const baseRatePct = Number(
    record?.ratePct ?? (isDailyInt ? 2.5 : getDefaultRatePctForType(record?.incentiveType))
  );
  const rateBadge = isDailyInt
    ? `${baseRatePct.toFixed(1)}% Int`
    : `${formatRatePctValue(baseRatePct)}%`;

  const computedAllocations = allocs.map((alloc, idx) => {
    const principal = Number(alloc.principal || 0);
    const dailyInterest = Number(alloc.dailyInterest || 0);
    const noOfDays = Number(alloc.noOfDays || 0);
    const interestTotal = dailyInterest * noOfDays;
    const tierRate = isDailyInt ? getDailyIntTierRate(dailyInterest) : baseRatePct;
    const shareReward = isDailyInt
      ? computeDailyIntShareReward(dailyInterest, noOfDays)
      : Math.round(principal * (baseRatePct / 100) * 100) / 100;
    const sharePct =
      totalPrincipal > 0 ? Math.round((principal / totalPrincipal) * 1000) / 10 : 0;

    return {
      ...alloc,
      rowNo: idx + 1,
      principal,
      dailyInterest,
      noOfDays,
      interestTotal,
      tierRate,
      shareReward,
      sharePct,
    };
  });

  const totalInterestAll = computedAllocations.reduce(
    (sum, a) => sum + (a.dailyInterest > 0 && a.noOfDays > 0 ? a.interestTotal : 0),
    0
  );
  const totalDaysAll = computedAllocations.reduce((sum, a) => sum + a.noOfDays, 0);

  const tabs = [
    {
      id: "allocations",
      label: "Incentive Details",
      icon: Layers,
    },
    {
      id: "status",
      label: "Approval Status",
      icon: ShieldCheck,
    },
  ];

  const headerTitle = record?.clientName || record?.recipient || "Incentive Record";

  const bannerSummary = (() => {
    const stage = stageMeta.stage;
    if (stage === APPROVAL_STAGES.VERIFIER_SCHEDULED) {
      return { title: "Scheduled", amountLabel: "Incentive amount" };
    }
    const declinedTitles = {
      [APPROVAL_STAGES.VERIFIER_DECLINED]: "Verifier Declined",
      [APPROVAL_STAGES.PARTNER_DECLINED]: "Partner Declined",
      [APPROVAL_STAGES.MD_DECLINED]: "MD Declined",
      [APPROVAL_STAGES.ACCOUNTS_DECLINED]: "Accounts Declined",
    };
    if (declinedTitles[stage]) {
      return { title: declinedTitles[stage], amountLabel: "Incentive amount" };
    }
    if (isApprovedViewer) {
      return { title: `${viewerRole} Confirmed`, amountLabel: "Settled amount" };
    }
    if (!record?.approval || stageMeta.state === "paid") {
      return { title: "Accounts Confirmed", amountLabel: "Settled amount" };
    }
    const pendingTitles = {
      [APPROVAL_STAGES.VERIFIER_PENDING]: { title: "Awaiting Verifier", amountLabel: "Incentive amount" },
      [APPROVAL_STAGES.PARTNER_PENDING]: { title: "Verifier Confirmed", amountLabel: "Settled amount" },
      [APPROVAL_STAGES.MD_PENDING]: { title: "Partner Confirmed", amountLabel: "Settled amount" },
      [APPROVAL_STAGES.ACCOUNTS_PENDING]: { title: "MD Confirmed", amountLabel: "Settled amount" },
    };
    return pendingTitles[stage] || { title: stageMeta.label, amountLabel: "Incentive amount" };
  })();

  return (
    <>
      {/* Breadcrumb Bar */}
      <motion.div
        variants={fileV}
        className="mb-2.5 flex min-w-0 flex-wrap items-center gap-2 px-1 sm:px-0"
      >
        <button
          type="button"
          onClick={onBack}
          className="fy-focus inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground"
        >
          <ChevronLeft className="size-4" strokeWidth={2} />
          <span>Incentive</span>
        </button>

        <ChevronRight
          aria-hidden="true"
          className="size-3.5 text-muted-foreground/60"
          strokeWidth={2}
        />

        <span className="truncate text-[13.5px] font-medium text-foreground">
          {headerTitle}
        </span>

        <span className="inline-flex items-center rounded-lg border border-border bg-card px-2.5 py-0.5 text-[12px] font-medium tabular-nums text-muted-foreground">
          {formatDisplayDate(record?.disbursedDate)}
        </span>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${statusMeta.badgeCls}`}
        >
          <span aria-hidden="true" className={`size-1.5 rounded-full ${statusMeta.dot}`} />
          {displayStatusLabel}
        </span>

        {isEditedByVerifier(record) ? (
          <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--fy-600)_32%,transparent)] bg-[var(--fy-soft)] px-2.5 py-0.5 text-[11.5px] font-semibold leading-snug text-[var(--fy-text)]">
            <Pencil className="size-3 shrink-0" strokeWidth={2} />
            <span>{formatVerifierEditBadge(record)}</span>
          </span>
        ) : null}
      </motion.div>

      {/* Sub-tabs Bar */}
      <motion.div
        variants={fileV}
        role="tablist"
        aria-label="Incentive detail sections"
        className="fy-scroll mb-4 flex items-center gap-5 overflow-x-auto border-b border-border px-1 sm:mb-5 sm:gap-7"
      >
        {tabs.map((tab) => {
          const TabIcon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setHasSwitchedTab(true);
                setActiveTab(tab.id);
              }}
              className={`fy-focus relative inline-flex shrink-0 items-center gap-2 border-b-2 pb-3 pt-1 text-[13.5px] transition-colors ${
                active
                  ? "border-[var(--fy-700)] font-semibold text-foreground"
                  : "border-transparent font-medium text-muted-foreground hover:text-foreground"
              }`}
            >
              <TabIcon className="size-4" strokeWidth={1.85} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </motion.div>

      <AnimatePresence mode="wait">
      {activeTab === "allocations" ? (
      <motion.div
        key="tab-allocations"
        variants={hasSwitchedTab ? viewV : DETAIL_TAB_INITIAL_V}
        initial="hidden"
        animate="show"
        exit="exit"
      >
      {/* Main ViewHead-style Header */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-x-6 gap-y-2.5 px-1 sm:mb-4 sm:px-0">
        <div>
          <RiseTitle
            text={headerTitle}
            id="fy-h-incentive"
            delay={hasSwitchedTab ? 0.05 : 0.2}
            className="text-[22px] font-semibold leading-[1.15] tracking-[-0.025em] sm:text-[24px] xl:text-[26px] 2xl:text-[27px]"
          />
          <motion.p variants={fileV} className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted-foreground sm:text-[13.5px]">
            <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11.5px] font-semibold ${getIncentiveTypeBadgeClass(record?.incentiveType || "Fresh - Own")}`}>
              {record?.incentiveType || "Fresh - Own"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-foreground">{record?.recipient || "—"}</span>
            <span aria-hidden="true">·</span>
            <span className="font-medium text-foreground">{record?.partner || "—"}</span>
          </motion.p>
        </div>
      </div>

      {/* Status Callout Banner */}
      <motion.section
        variants={cardV}
        className={`mb-4 flex items-center gap-3.5 rounded-[20px] border px-4 py-3.5 shadow-[var(--fy-shadow)] sm:mb-5 sm:px-5 sm:py-4 ${statusMeta.bannerCls}`}
      >
        <span
          className={`grid size-9 flex-none place-items-center rounded-xl shadow-xs ${statusMeta.iconWrapCls}`}
        >
          <BannerIcon className="size-4.5" strokeWidth={2} />
        </span>
        <p className="min-w-0 flex-1 text-[13.5px] font-semibold tracking-[-0.01em] text-foreground sm:text-[14.5px]">
          <span className={`font-bold ${statusMeta.eyebrowCls}`}>{bannerSummary.title}</span>{" "}
          <span className="tabular-nums text-foreground/85">
            ({bannerSummary.amountLabel} : {formatINR(totalReward)})
          </span>
        </p>
      </motion.section>

      {/* 4 KPI Summary Cards — clean StatCard typography */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:mb-5 sm:gap-[14px] xl:grid-cols-4 2xl:gap-4">
        {[
          {
            id: "principal",
            title: "Total Principal",
            value: formatINR(totalPrincipal),
            badge: "100%",
            note: `Disbursed across ${computedAllocations.length} ${computedAllocations.length === 1 ? "share" : "shares"}`,
          },
          {
            id: "rate",
            title: "Interest Rate%",
            value: rateBadge,
            badge: record?.dailyIntMonth || "Tier",
            note: record?.incentiveType || "Fresh - Own",
          },
          {
            id: "reward",
            title: "Net Reward",
            value: formatINR(totalReward),
            highlight: true,
            note: `Credited to ${record?.recipient || "—"}`,
          },
          {
            id: "shares",
            title: isDailyInt ? "Total Daily Interest" : "Company Shares",
            value: isDailyInt ? formatINR(totalInterestAll) : computedAllocations.length,
            badge: isDailyInt ? `${totalDaysAll}d` : "Partner",
            note: record?.partner || "—",
          },
        ].map((card) => (
          <motion.article
            key={card.id}
            variants={cardV}
            whileHover={{ y: -4, transition: { duration: 0.45, ease: E_OUT } }}
            className="relative flex min-h-[104px] min-w-0 flex-col rounded-[18px] bg-card p-3.5 shadow-[var(--fy-shadow)] sm:min-h-[112px] sm:rounded-[20px] sm:p-[18px] xl:min-h-[120px] 2xl:p-5"
          >
            <h2 className="text-[12px] font-medium tracking-[-0.01em] text-muted-foreground sm:text-[13.5px] 2xl:text-[14.5px]">
              {card.title}
            </h2>

            <p className="mb-1.5 mt-auto truncate pt-2 text-[clamp(15px,4.2vw,18px)] font-medium leading-tight tracking-[-0.025em] tabular-nums text-foreground sm:text-[22px] xl:text-[26px]">
              {card.value}
            </p>

            <p
              className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] sm:text-[12px] 2xl:text-[13px] ${
                card.highlight ? "text-[var(--fy-text)]" : "text-muted-foreground"
              }`}
            >
              {card.badge ? (
                <span className="inline-flex items-center rounded-[5px] px-1.5 text-[10.5px] leading-4 shadow-[inset_0_0_0_1px_currentColor]">
                  {card.badge}
                </span>
              ) : null}
              <span className="min-w-0 truncate">{card.note}</span>
            </p>
          </motion.article>
        ))}
      </div>

      {/* Share Allocations Card */}
      <motion.section
        variants={cardV}
        className="overflow-hidden rounded-[20px] border border-border/80 bg-card shadow-[var(--fy-shadow)]"
      >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-9 flex-none place-items-center rounded-xl bg-[var(--fy-soft)] text-[var(--fy-text)]">
                <Building2 className="size-4.5" strokeWidth={1.9} />
              </span>
              <div className="min-w-0">
                <h2 className="text-[15.5px] font-semibold tracking-[-0.015em] text-foreground">
                  Share Allocations
                </h2>
                <p className="hidden text-[12.5px] text-muted-foreground sm:block sm:truncate">
                  {isDailyInt
                    ? "Lender split with daily interest accrual, price-tier slabs, and computed incentive reward."
                    : "Lender-wise principal allocation, percentage, and applied commission tier."}
                </p>
              </div>
            </div>
          </div>

          {/* Mobile share allocation cards */}
          <div className="divide-y divide-border/60 sm:hidden">
            {computedAllocations.map((alloc) => (
              <div key={alloc.id || alloc.rowNo} className="space-y-2 p-3.5 text-[12.5px]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="tabular-nums text-muted-foreground">
                      #{String(alloc.rowNo).padStart(2, "0")}
                    </span>
                    <span className="font-semibold text-foreground">
                      {alloc.company || "—"}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                      {alloc.sharePct}% share
                    </span>
                    <span className="inline-flex h-5 items-center rounded-full bg-[var(--fy-soft)] px-2 text-[10.5px] font-semibold tabular-nums text-[var(--fy-text)]">
                      {isDailyInt ? `${alloc.tierRate.toFixed(1)}% Int` : `${formatRatePctValue(baseRatePct)}%`}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/40 p-2.5">
                  <div>
                    <span className="block text-[10px] uppercase tracking-[0.04em] text-muted-foreground">
                      Principal
                    </span>
                    <span className="font-medium tabular-nums text-foreground">
                      {formatINR(alloc.principal)}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="block text-[10px] uppercase tracking-[0.04em] text-[var(--fy-text)]">
                      Share Reward
                    </span>
                    <span className="font-semibold tabular-nums text-[var(--fy-text)]">
                      +{formatINR(alloc.shareReward)}
                    </span>
                  </div>
                  {isDailyInt ? (
                    <>
                      <div>
                        <span className="block text-[10px] uppercase tracking-[0.04em] text-muted-foreground">
                          Daily Int
                        </span>
                        <span className="font-medium tabular-nums text-foreground">
                          {formatINR(alloc.dailyInterest)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="block text-[10px] uppercase tracking-[0.04em] text-muted-foreground">
                          No. of Days
                        </span>
                        <span className="font-medium tabular-nums text-foreground">
                          {alloc.noOfDays}d
                        </span>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
            <div className="flex items-center justify-between bg-muted/35 px-3.5 py-3 text-[13px] font-semibold">
              <span className="text-foreground">
                Total ({computedAllocations.length}{" "}
                {computedAllocations.length === 1 ? "share" : "shares"})
              </span>
              <div className="text-right tabular-nums">
                <span className="text-foreground">{formatINR(totalPrincipal)}</span>
                <span className="ml-2 text-[var(--fy-text)]">· {formatINR(totalReward)}</span>
              </div>
            </div>
          </div>

          {/* Tablet & Monitor share table */}
          <div className="hidden sm:block">
          <Table className="min-w-[720px] text-left">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16 pl-6 pr-4">#</TableHead>
                <TableHead>Company Name</TableHead>
                <TableHead>Share%</TableHead>
                <TableHead className="text-right">Principal (₹)</TableHead>
                {isDailyInt ? (
                  <>
                    <TableHead className="text-right">Daily Int</TableHead>
                    <TableHead className="text-right">Days</TableHead>
                    <TableHead className="text-right">Tier Rate</TableHead>
                  </>
                ) : (
                  <TableHead className="text-right">Interest Rate%</TableHead>
                )}
                <TableHead className="pr-6 text-right">Share Reward</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {computedAllocations.map((alloc) => (
                <TableRow key={alloc.id || alloc.rowNo}>
                  <TableCell className="pl-6 pr-4 text-[13px] tabular-nums text-muted-foreground">
                    {String(alloc.rowNo).padStart(2, "0")}
                  </TableCell>
                  <TableCell className="font-semibold text-foreground">
                    {alloc.company || "—"}
                  </TableCell>
                  <TableCell>
                    <span className="text-[12.5px] font-medium tabular-nums text-muted-foreground">
                      {alloc.sharePct}%
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums text-foreground">
                    {formatINR(alloc.principal)}
                  </TableCell>
                  {isDailyInt ? (
                    <>
                      <TableCell className="text-right font-medium tabular-nums text-foreground">
                        {formatINR(alloc.dailyInterest)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-muted-foreground">
                        {alloc.noOfDays}d
                      </TableCell>
                      <TableCell className="text-right">
                        <span className="inline-flex h-5 items-center rounded-full bg-[var(--fy-soft)] px-2 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                          {alloc.tierRate.toFixed(1)}% Int
                        </span>
                      </TableCell>
                    </>
                  ) : (
                    <TableCell className="text-right">
                      <span className="inline-flex h-5 items-center rounded-full bg-[var(--fy-soft)] px-2 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                        {formatRatePctValue(baseRatePct)}%
                      </span>
                    </TableCell>
                  )}
                  <TableCell className="pr-6 text-right font-semibold tabular-nums text-[var(--fy-text)]">
                    +{formatINR(alloc.shareReward)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
            <TableFooter>
              <TableRow className="hover:bg-transparent">
                <TableCell className="pl-6 pr-4 font-semibold text-foreground" colSpan={2}>
                  Total Allocation ({computedAllocations.length}{" "}
                  {computedAllocations.length === 1 ? "share" : "shares"})
                </TableCell>
                <TableCell className="text-[12.5px] font-semibold tabular-nums text-foreground">
                  100%
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums text-foreground">
                  {formatINR(totalPrincipal)}
                </TableCell>
                {isDailyInt ? (
                  <>
                    <TableCell className="text-right tabular-nums text-muted-foreground">—</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums text-foreground">
                      {totalDaysAll}d
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-muted-foreground">
                      {rateBadge}
                    </TableCell>
                  </>
                ) : (
                  <TableCell className="text-right tabular-nums text-muted-foreground">
                    {rateBadge}
                  </TableCell>
                )}
                <TableCell className="pr-6 text-right text-[14px] font-bold tabular-nums text-[var(--fy-text)]">
                  {formatINR(totalReward)}
                </TableCell>
              </TableRow>
            </TableFooter>
          </Table>
          </div>
        </motion.section>
      </motion.div>
      ) : (
        <motion.div
          key="tab-status"
          variants={hasSwitchedTab ? viewV : DETAIL_TAB_INITIAL_V}
          initial="hidden"
          animate="show"
          exit="exit"
          className="space-y-4 sm:space-y-5"
        >
          {/* Approval Status Workflow Horizontal Card */}
          <motion.section
            variants={cardV}
            className="overflow-hidden rounded-[20px] border border-border/80 bg-card shadow-[var(--fy-shadow)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-4 pb-2 sm:px-6 sm:pt-5">
              <div className="flex items-center gap-2.5">
                <Shield
                  className="size-[18px] flex-none text-[var(--fy-text)]"
                  strokeWidth={2}
                />
                <h2 className="text-[12.5px] font-bold uppercase tracking-[0.06em] text-foreground sm:text-[13px]">
                  Approval Status Workflow
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-0.5 text-[11.5px] font-semibold ${getWorkflowHeaderBadge(stageMeta, viewerRole).cls}`}
                >
                  {getWorkflowHeaderBadge(stageMeta, viewerRole).label}
                </span>
              </div>
            </div>

            <div className="fy-scroll overflow-x-auto px-2.5 py-4 sm:px-6 sm:py-8 lg:px-10">
              <div
                className={`mx-auto flex w-full flex-row items-start justify-between gap-0 sm:min-w-fit ${
                  workflowTimeline.length <= 2
                    ? "sm:max-w-[480px]"
                    : workflowTimeline.length === 3
                      ? "sm:max-w-[740px]"
                      : workflowTimeline.length === 4
                        ? "sm:max-w-[980px]"
                        : ""
                }`}
              >
                {workflowTimeline.map((step, idx) => {
                  const visual = getNodeVisual(step);
                  const NodeIcon = visual.Icon;
                  const stepMeta = computeWorkflowStepTimestamps(step, timeline, record);
                  const nextStep = workflowTimeline[idx + 1];
                  const arrowActive =
                    step.state === "completed" &&
                    nextStep &&
                    (nextStep.state === "completed" || nextStep.state === "active");

                  return (
                    <div
                      key={step.key}
                      className={`flex flex-row items-start ${idx < workflowTimeline.length - 1 ? "min-w-0 flex-1" : "flex-none"}`}
                    >
                      <div className="flex w-[48px] shrink-0 flex-col items-center text-center sm:w-auto sm:min-w-[104px] md:min-w-[120px] lg:min-w-[140px]">
                        <WorkflowNodeHoverTrigger step={step} stepMeta={stepMeta}>
                          <span
                            className={`grid size-8 flex-none place-items-center rounded-full transition-shadow sm:size-[52px] ${visual.circleCls}`}
                          >
                            <NodeIcon className="size-3.5 sm:size-5.5" strokeWidth={visual.strokeWidth} />
                          </span>
                        </WorkflowNodeHoverTrigger>

                        <p className="mt-1.5 w-full truncate text-[10px] font-semibold leading-tight tracking-[-0.01em] text-foreground sm:mt-3 sm:max-w-[150px] sm:text-[13px] sm:leading-normal lg:max-w-[170px] lg:text-[14px]">
                          {step.actorName}
                        </p>
                        <p className={`mt-0.5 max-w-full truncate text-[9px] font-medium sm:text-[12px] ${visual.roleCls}`}>
                          {step.role}
                        </p>
                      </div>

                      {idx < workflowTimeline.length - 1 ? (
                        <div
                          aria-hidden="true"
                          className="flex h-8 min-w-3 flex-1 items-center px-0.5 sm:h-[52px] sm:px-1.5 md:px-3 xl:px-5"
                        >
                          <div className="relative flex w-full items-center">
                            <span
                              className={`h-[1.5px] min-w-[4px] flex-1 transition-colors ${
                                arrowActive
                                  ? "bg-[color-mix(in_srgb,var(--fy-600)_42%,var(--border))]"
                                  : "bg-border"
                              }`}
                            />
                            <ChevronRight
                              className={`-ml-1.5 size-3 flex-none transition-colors sm:-ml-2 sm:size-4 ${
                                arrowActive
                                  ? "text-[var(--fy-text)]"
                                  : "text-muted-foreground/65"
                              }`}
                              strokeWidth={1.8}
                            />
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </motion.section>

          {/* Detailed Stage Activity & Active Approver Actions */}
          <motion.section
            variants={cardV}
            className="overflow-hidden rounded-[20px] border border-border/80 bg-card shadow-[var(--fy-shadow)]"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 px-5 py-3.5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 flex-none place-items-center rounded-xl bg-[var(--fy-soft)] text-[var(--fy-text)]">
                  <ShieldCheck className="size-4" strokeWidth={1.9} />
                </span>
                <div>
                  <h3 className="text-[14.5px] font-semibold tracking-[-0.015em] text-foreground">
                    Approval History
                  </h3>
                  <p className="text-[12px] text-muted-foreground">
                    Timestamps and status from each approval stage.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-4 sm:p-6">
              <div className="relative grid gap-3">
                {historyTimeline.map((step, idx) => {
                  const isPending = step.state === "active";
                  const isRejected = step.state === "declined";
                  const statusLabel = isPending
                    ? "PENDING"
                    : isRejected
                      ? "REJECTED"
                      : step.key === "admin"
                        ? record?.approval?.stage === APPROVAL_STAGES.VERIFIER_SCHEDULED
                          ? "SCHEDULED"
                          : "SUBMITTED"
                        : viewerRole === "Accounts" && step.key === "accounts"
                          ? "PAID"
                          : "APPROVED";
                  const statusColor = isPending
                    ? "text-[var(--fy-amber)]"
                    : isRejected
                      ? "text-[var(--fy-rose)]"
                      : "text-[var(--fy-text)]";
                  const statusDot = isPending
                    ? "bg-[var(--fy-amber)]"
                    : isRejected
                      ? "bg-[var(--fy-rose)]"
                      : "bg-[var(--fy-600)]";
                  const stepCardStyle = isPending
                    ? "border-[color-mix(in_srgb,var(--fy-amber)_38%,var(--border))] bg-[color-mix(in_srgb,var(--fy-amber-bg)_35%,var(--card))]"
                    : isRejected
                        ? "border-[color-mix(in_srgb,var(--fy-rose)_28%,var(--border))] bg-[color-mix(in_srgb,var(--fy-rose-bg)_30%,var(--card))]"
                        : "border-[color-mix(in_srgb,var(--fy-600)_28%,var(--border))] bg-[color-mix(in_srgb,var(--fy-soft)_35%,var(--card))]";
                  const receivedTime = formatApprovalDateTime(
                    step.receivedAt || record?.approval?.createdAt
                  ).replace(" · ", " | ");
                  const stepIndex = timeline.findIndex((timelineStep) => timelineStep.key === step.key);
                  const nextActionTime = timeline
                    .slice(stepIndex + 1)
                    .find((timelineStep) => timelineStep.timestamp)?.timestamp;
                  const previousActionTime = timeline
                    .slice(0, stepIndex)
                    .reverse()
                    .find((timelineStep) => timelineStep.timestamp)?.timestamp;
                  const responseTimestamp =
                    step.timestamp ||
                    (step.state === "completed" || step.state === "declined"
                      ? nextActionTime ||
                        record?.approval?.updatedAt ||
                        record?.updatedAt ||
                        record?.paidAt ||
                        previousActionTime ||
                        record?.approval?.createdAt
                      : null);
                  const respondedTime =
                    step.key === "admin"
                      ? ""
                      : formatApprovalDateTime(responseTimestamp).replace(" · ", " | ");
                  const isActionStamped =
                    step.key !== "admin" && !isPending && Boolean(respondedTime);

                  return (
                    <div key={step.key} className="relative grid grid-cols-[32px_minmax(0,1fr)] items-stretch gap-3 sm:grid-cols-[40px_minmax(0,1fr)] sm:gap-4">
                      {idx < historyTimeline.length - 1 ? (
                        <span aria-hidden="true" className="absolute bottom-[-12px] left-4 top-8 w-px bg-border sm:left-5 sm:top-10" />
                      ) : null}
                      <span className={`z-10 mt-5 grid size-8 place-items-center rounded-full border text-[11px] font-semibold tabular-nums sm:mt-4 sm:size-10 ${isPending ? "border-[color-mix(in_srgb,var(--fy-amber)_38%,var(--border))] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]" : isRejected ? "border-[color-mix(in_srgb,var(--fy-rose)_28%,var(--border))] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]" : "border-[color-mix(in_srgb,var(--fy-600)_28%,var(--border))] bg-[var(--fy-soft)] text-[var(--fy-text)]"}`}>
                        {Number(step.stepNo)}
                      </span>
                      <article className={`min-w-0 rounded-xl border p-3 sm:p-4 ${stepCardStyle}`}>
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                          <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-foreground">
                            <span>{step.actorName}</span>
                            <span className="font-normal text-muted-foreground">({step.role})</span>
                            {step.key === "verifier" && isEditedByVerifier(record) ? (
                              <span className="inline-flex items-center gap-1 rounded-md border border-[color-mix(in_srgb,var(--fy-600)_32%,transparent)] bg-[var(--fy-soft)] px-1.5 py-0.5 text-[10.5px] font-semibold text-[var(--fy-text)]">
                                <Pencil className="size-2.5" strokeWidth={2.2} />
                                Edited
                              </span>
                            ) : null}
                          </p>
                          {receivedTime && !isActionStamped ? (
                            <p className="hidden text-right text-[11px] text-muted-foreground sm:block">
                              {step.key === "admin" ? "Created: " : "Received: "}
                              <time dateTime={step.receivedAt || record?.approval?.createdAt}>
                                {receivedTime}
                              </time>
                            </p>
                          ) : null}
                        </div>
                        {isActionStamped ? (
                          <>
                            <p className="mt-2 flex flex-wrap items-center gap-x-1.5 text-[11px] tabular-nums sm:text-[12px]">
                              <span aria-hidden="true" className={`size-1.5 flex-none rounded-full ${statusDot}`} />
                              <span className={`font-semibold ${statusColor}`}>
                                {isRejected ? "Declined at:" : "Approved at:"}
                              </span>
                              <time dateTime={responseTimestamp} className="font-medium text-muted-foreground">
                                {respondedTime}
                              </time>
                            </p>
                            {receivedTime ? (
                              <p className="mt-1 text-[10.5px] tabular-nums text-muted-foreground sm:text-[11px]">
                                Received at:{" "}
                                <time dateTime={step.receivedAt || record?.approval?.createdAt}>
                                  {receivedTime}
                                </time>
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <>
                            <div className="mt-2 flex items-center justify-between gap-1.5 sm:mt-2.5 sm:flex-wrap sm:gap-2">
                              <p className={`flex shrink-0 items-center gap-1.5 text-[10px] font-semibold ${statusColor}`}>
                                <span aria-hidden="true" className={`size-1.5 rounded-full ${statusDot}`} />
                                {statusLabel}
                              </p>
                            </div>
                            {receivedTime ? (
                              <p className="mt-1 text-[10.5px] tabular-nums text-muted-foreground sm:hidden">
                                {step.key === "admin" ? "Created: " : "Received: "}
                                <time dateTime={step.receivedAt || record?.approval?.createdAt}>
                                  {receivedTime}
                                </time>
                              </p>
                            ) : null}
                          </>
                        )}
                      </article>
                    </div>
                  );
                })}
              </div>

            </div>
          </motion.section>
        </motion.div>
      )}
      </AnimatePresence>
    </>
  );
}
