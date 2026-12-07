import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDown,
  Ban,
  Building2,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Download,
  Layers,
  Shield,
  ShieldCheck,
  UserRound,
  X,
  XCircle,
} from "lucide-react";
import {
  APPROVAL_STAGES,
  DAILY_INT_TYPE,
  computeDailyIntShareReward,
  formatApprovalDateTime,
  formatNumericDate,
  getApprovalTimeline,
  getDailyIntTierRate,
  getStageMeta,
  getVisibleApprovalTimeline,
} from "@/lib/workflow";
import { E_OUT, Magnetic, RiseTitle, cardV, fileV, viewV } from "@/components/ui/view-motion";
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

function getWorkflowHeaderBadge(stageMeta, viewerRole = "Admin") {
  if (viewerRole === "Partner") {
    if (stageMeta.stage === APPROVAL_STAGES.VERIFIER_SCHEDULED) {
      return {
        label: "Step 1 of 3",
        cls: "border-transparent bg-[#e0f2fe] text-[#0369a1] dark:bg-[#102d40] dark:text-[#7dd3fc]",
      };
    }
    if (
      stageMeta.stage === APPROVAL_STAGES.VERIFIER_PENDING ||
      stageMeta.stage === APPROVAL_STAGES.VERIFIER_DECLINED
    ) {
      const declined = stageMeta.stage === APPROVAL_STAGES.VERIFIER_DECLINED;
      return {
        label: "Step 2 of 3",
        cls: declined
          ? "border-[color-mix(in_srgb,var(--fy-rose)_34%,transparent)] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
          : "border-[color-mix(in_srgb,var(--fy-amber)_34%,transparent)] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
      };
    }
    if (
      stageMeta.stage === APPROVAL_STAGES.PARTNER_PENDING ||
      stageMeta.stage === APPROVAL_STAGES.PARTNER_DECLINED
    ) {
      const declined = stageMeta.stage === APPROVAL_STAGES.PARTNER_DECLINED;
      return {
        label: "Step 3 of 3",
        cls: declined
          ? "border-[color-mix(in_srgb,var(--fy-rose)_34%,transparent)] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
          : "border-[color-mix(in_srgb,var(--fy-amber)_34%,transparent)] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
      };
    }
    return {
      label: "Step 3 of 3",
      cls: "border-[color-mix(in_srgb,var(--fy-600)_32%,transparent)] bg-[var(--fy-soft)] text-[var(--fy-text)]",
    };
  }

  if (stageMeta.stage === APPROVAL_STAGES.VERIFIER_SCHEDULED) {
    return {
      label: "Step 1 of 5",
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
  if (current) {
    return {
      label: `Step ${current.step} of 5`,
      cls: current.declined
        ? "border-[color-mix(in_srgb,var(--fy-rose)_34%,transparent)] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
        : "border-[color-mix(in_srgb,var(--fy-amber)_34%,transparent)] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
    };
  }
  return {
    label: "Step 5 of 5",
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

function escapeCsv(val) {
  const s = String(val ?? "");
  return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}

/**
 * Full-page Incentive detail workspace replacing the table view when a record row is clicked.
 */
export function IncentiveDetailView({
  record,
  workspaceUsers = [],
  currentUser,
  initialTab = "allocations",
  onBack,
  onExportSuccess,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [prevRecordKey, setPrevRecordKey] = useState(`${record?.id ?? ""}:${initialTab}`);
  const currentRecordKey = `${record?.id ?? ""}:${initialTab}`;
  if (prevRecordKey !== currentRecordKey) {
    setPrevRecordKey(currentRecordKey);
    setActiveTab(initialTab);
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
  const statusMeta = STATUS_META[record?.state ?? stageMeta.state] ?? STATUS_META.paid;
  const viewerRole = currentUser?.role || "Admin";
  const showPendingRole = viewerRole === "Admin" || viewerRole === "User";
  const isPendingStage = stageMeta.state === "pending" || stageMeta.state === "eligible";
  const isPendingWithAccounts = stageMeta.stage === APPROVAL_STAGES.ACCOUNTS_PENDING;
  const displayStatusLabel = record?.approval
    ? isPendingWithAccounts && (showPendingRole || viewerRole === "Accounts")
      ? "Unpaid"
      : isPendingStage && viewerRole === "Accounts"
        ? "Unpaid"
        : isPendingStage && !showPendingRole
          ? "Pending"
          : stageMeta.label
    : statusMeta.label;
  const BannerIcon = statusMeta.Icon;

  const totalPrincipal = Number(record?.disbursedAmount || 0);
  const totalReward = Number(record?.rewardAmount || 0);
  const baseRatePct = Number(record?.ratePct ?? (isDailyInt ? 2.5 : 0.05));
  const rateBadge = isDailyInt
    ? `${baseRatePct.toFixed(1)}% Int`
    : `${baseRatePct.toFixed(2)}%`;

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

  const companiesList = computedAllocations
    .map((a) => a.company)
    .filter(Boolean)
    .join(", ");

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

  const handleExport = () => {
    const header = isDailyInt
      ? [
          "Client Name",
          "Recipient",
          "Partner",
          "Disbursed Date",
          "Incentive Type",
          "Month",
          "Status",
          "Share #",
          "Company",
          "Principal (INR)",
          "Daily Interest (INR)",
          "No. of Days",
          "Tier Rate (%)",
          "Share Reward (INR)",
        ]
      : [
          "Client Name",
          "Recipient",
          "Partner",
          "Disbursed Date",
          "Incentive Type",
          "Status",
          "Share #",
          "Company",
          "Principal (INR)",
          "Rate (%)",
          "Share Reward (INR)",
        ];

    const lines = [
      header.map(escapeCsv).join(","),
      ...computedAllocations.map((a) =>
        (isDailyInt
          ? [
              record?.clientName || "",
              record?.recipient || "",
              record?.partner || "",
              record?.disbursedDate || "",
              record?.incentiveType || "",
              record?.dailyIntMonth || "",
              displayStatusLabel,
              a.rowNo,
              a.company || "",
              a.principal,
              a.dailyInterest,
              a.noOfDays,
              a.tierRate.toFixed(1),
              a.shareReward,
            ]
          : [
              record?.clientName || "",
              record?.recipient || "",
              record?.partner || "",
              record?.disbursedDate || "",
              record?.incentiveType || "",
              displayStatusLabel,
              a.rowNo,
              a.company || "",
              a.principal,
              baseRatePct.toFixed(2),
              a.shareReward,
            ]
        )
          .map(escapeCsv)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const slugName = String(record?.clientName || record?.recipient || "incentive")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const link = document.createElement("a");
    link.href = url;
    link.download = `incentive-${slugName || "record"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onExportSuccess?.({
      variant: "success",
      title: "Export ready",
      description: `Exported ${record?.clientName || "incentive"} breakdown to CSV.`,
    });
  };

  const headerTitle = record?.clientName || record?.recipient || "Incentive Record";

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
              onClick={() => setActiveTab(tab.id)}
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
        variants={viewV}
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
            className="text-[22px] font-semibold leading-[1.15] tracking-[-0.025em] sm:text-[24px] xl:text-[26px] 2xl:text-[27px]"
          />
          <motion.p variants={fileV} className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-muted-foreground sm:text-[13.5px]">
            <span>{record?.incentiveType || "Fresh - Own"}</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span>Recipient</span>
              <span className="font-medium text-foreground">{record?.recipient || "—"}</span>
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span>Partner</span>
              <span className="font-medium text-foreground">{record?.partner || "—"}</span>
            </span>
          </motion.p>
        </div>
        <motion.div
          variants={fileV}
          className="flex w-full flex-wrap gap-3 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none"
        >
          <Magnetic
            className="fy-primary h-9 px-4 text-[13px] sm:h-9.5 sm:px-4 sm:text-[13.5px] 2xl:h-10 2xl:px-4.5"
            onClick={handleExport}
          >
            <Download className="size-3.5" strokeWidth={2} />
            <span>Export</span>
          </Magnetic>
        </motion.div>
      </div>

      {/* Status & Allocation Callout Banner */}
      <motion.section
        variants={cardV}
        className={`mb-4 flex items-start gap-3.5 rounded-[20px] border px-4 py-3.5 shadow-[var(--fy-shadow)] sm:mb-5 sm:px-5 sm:py-4 ${statusMeta.bannerCls}`}
      >
        <span
          className={`grid size-9 flex-none place-items-center rounded-xl shadow-xs ${statusMeta.iconWrapCls}`}
        >
          <BannerIcon className="size-4.5" strokeWidth={2} />
        </span>
        <div className="min-w-0 flex-1">
          <p className={`text-[11px] font-bold uppercase tracking-[0.06em] ${statusMeta.eyebrowCls}`}>
            {stageMeta.eyebrow} · {record?.incentiveType || "Fresh - Own"}
          </p>
          <p className="mt-0.5 text-[14px] font-semibold tracking-[-0.01em] text-foreground">
            {record?.recipient || "Member"} ({companiesList || "Allocated Lender"})
          </p>
          <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted-foreground">
            Total principal of {formatINR(totalPrincipal)} disbursed on{" "}
            {formatDisplayDate(record?.disbursedDate)} via partner{" "}
            <span className="font-medium text-foreground">{record?.partner || "—"}</span>, yielding{" "}
            <span className="font-semibold text-[var(--fy-text)]">{formatINR(totalReward)}</span>{" "}
            across {computedAllocations.length}{" "}
            {computedAllocations.length === 1 ? "company share" : "company shares"}.
          </p>
        </div>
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

            <p className="mb-1.5 mt-auto truncate pt-2 text-[18px] font-medium leading-tight tracking-[-0.025em] tabular-nums text-foreground sm:text-[24px] xl:text-[26px]">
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
                <p className="truncate text-[12.5px] text-muted-foreground">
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
                      {isDailyInt ? `${alloc.tierRate.toFixed(1)}% Int` : `${baseRatePct.toFixed(2)}%`}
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
                        {baseRatePct.toFixed(2)}%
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
          variants={viewV}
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

            <div className="px-5 py-7 sm:px-10 sm:py-8 lg:px-14">
              <div
                className={`mx-auto flex w-full flex-col items-center justify-between gap-4 sm:flex-row sm:items-start sm:gap-0 ${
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
                      className={`flex flex-col items-center sm:flex-row sm:items-start ${idx < workflowTimeline.length - 1 ? "w-full sm:flex-1" : "sm:flex-none"}`}
                    >
                      <div className="flex min-w-[120px] flex-col items-center text-center sm:min-w-[140px]">
                        <WorkflowNodeHoverTrigger step={step} stepMeta={stepMeta}>
                          <span
                            className={`grid size-[52px] flex-none place-items-center rounded-full transition-shadow ${visual.circleCls}`}
                          >
                            <NodeIcon className="size-5.5" strokeWidth={visual.strokeWidth} />
                          </span>
                        </WorkflowNodeHoverTrigger>

                        <p className="mt-3 max-w-[170px] truncate text-[14px] font-semibold tracking-[-0.01em] text-foreground">
                          {step.actorName}
                        </p>
                        <p className={`mt-0.5 text-[12px] font-medium ${visual.roleCls}`}>
                          {step.role}
                        </p>
                      </div>

                      {idx < workflowTimeline.length - 1 ? (
                        <>
                          {/* Horizontal Arrow Connector (Desktop / Tablet) */}
                          <div
                            aria-hidden="true"
                            className="hidden flex-1 items-center px-3 sm:flex sm:h-[52px] md:px-6"
                          >
                            <div className="relative flex w-full items-center">
                              <span
                                className={`h-[1.5px] flex-1 transition-colors ${
                                  arrowActive
                                    ? "bg-[color-mix(in_srgb,var(--fy-600)_42%,var(--border))]"
                                    : "bg-border"
                                }`}
                              />
                              <ChevronRight
                                className={`-ml-2 size-4 flex-none transition-colors ${
                                  arrowActive
                                    ? "text-[var(--fy-text)]"
                                    : "text-muted-foreground/65"
                                }`}
                                strokeWidth={1.8}
                              />
                            </div>
                          </div>

                          {/* Vertical Arrow Connector (Mobile) */}
                          <div aria-hidden="true" className="my-2 flex justify-center sm:hidden">
                            <ArrowDown className="size-4 text-muted-foreground/70" strokeWidth={1.8} />
                          </div>
                        </>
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
                    Timestamps and reviewer notes from each approval stage.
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
                  const comment =
                    step.note ||
                    (isPending
                      ? "Pending review..."
                      : step.key === "admin"
                        ? step.description
                        : "No comment provided.");

                  return (
                    <div key={step.key} className="relative grid grid-cols-[32px_minmax(0,1fr)] items-stretch gap-3 sm:grid-cols-[40px_minmax(0,1fr)] sm:gap-4">
                      {idx < historyTimeline.length - 1 ? (
                        <span aria-hidden="true" className="absolute bottom-[-12px] left-4 top-8 w-px bg-border sm:left-5 sm:top-10" />
                      ) : null}
                      <span className={`z-10 mt-5 grid size-8 place-items-center rounded-full border text-[11px] font-semibold tabular-nums sm:mt-6 sm:size-10 ${isPending ? "border-[color-mix(in_srgb,var(--fy-amber)_38%,var(--border))] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]" : isRejected ? "border-[color-mix(in_srgb,var(--fy-rose)_28%,var(--border))] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]" : "border-[color-mix(in_srgb,var(--fy-600)_28%,var(--border))] bg-[var(--fy-soft)] text-[var(--fy-text)]"}`}>
                        {Number(step.stepNo)}
                      </span>
                      <article className={`min-w-0 rounded-xl border p-3.5 sm:p-4 ${stepCardStyle}`}>
                        <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
                          <p className="text-[13px] font-semibold text-foreground">
                            {step.actorName} <span className="font-normal text-muted-foreground">({step.role})</span>
                          </p>
                          {receivedTime ? (
                            <p className="text-left text-[11px] text-muted-foreground sm:text-right">
                              {step.key === "admin" ? "Created: " : "Received: "}
                              <time dateTime={step.receivedAt || record?.approval?.createdAt}>
                                {receivedTime}
                              </time>
                            </p>
                          ) : null}
                        </div>
                        <div className="mt-2 rounded-lg border border-border/80 bg-card px-3 py-2">
                          <p className="text-[9.5px] font-semibold uppercase tracking-wide text-muted-foreground">Comment</p>
                          <p className="mt-0.5 text-[12px] leading-relaxed text-foreground">{comment}</p>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <p className={`flex items-center gap-1.5 text-[10px] font-semibold ${statusColor}`}>
                            <span aria-hidden="true" className={`size-1.5 rounded-full ${statusDot}`} />
                            {statusLabel}
                          </p>
                          {respondedTime ? (
                            <p className="text-[11px] text-muted-foreground">
                              Respond:{" "}
                              <time dateTime={responseTimestamp}>{respondedTime}</time>
                            </p>
                          ) : null}
                        </div>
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
