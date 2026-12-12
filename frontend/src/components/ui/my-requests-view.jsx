import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarDays,
  ArrowRight,
  Building2,
  Check,
  Clock3,
  ClipboardCheck,
  Pencil,
  Search,
  Shield,
  UserRound,
  X,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  IncentiveFilterGroup,
  buildCompanyFilterOptions,
  buildIncentiveDropdownFilters,
  buildIncentiveTypeFilterOptions,
  buildUniqueTextFilterOptions,
  matchesIncentiveDropdownFilters,
  sortFilterOptionsAscending,
} from "@/components/ui/incentive-filters";
import {
  TABLE_PAGE_SIZE,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TablePagination,
  TableRow,
} from "@/components/ui/table";
import { Highlight, RiseTitle, cardV, fileV } from "@/components/ui/view-motion";
import {
  WorkflowNodeHoverTrigger,
  computeWorkflowStepTimestamps,
} from "@/components/ui/workflow-step-tooltip";
import {
  APPROVAL_STAGES,
  PAYOUT_STATUS_ROLES,
  canUserActOnIncentive,
  computeDailyIntShareReward,
  formatApprovalDateTime,
  formatNumericDate,
  formatRatePctValue,
  formatVerifierEditBadge,
  getApprovalTimeline,
  getDailyIntTierRate,
  getDefaultRatePctForType,
  getIncentiveTypeBadgeClass,
  getRequestFilterStatusKey,
  getRequestStatus,
  getRequestsForUser,
  getStageMeta,
  getVisibleApprovalTimeline,
  isEditedByVerifier,
} from "@/lib/workflow";

const DAILY_INT_TYPE = "Daily Int";
const formatINR = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return "—";
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return formatNumericDate(d);
};

/**
 * Returns the badge tone key and display label for My Requests rows and modal headers.
 * Admin, User, and Accounts show Pending / Unpaid / Paid; approver roles (Verifier, Partner, MD) show Pending / Approved.
 */
function getRequestBadgeMeta(record, role, user) {
  const stageMeta = getStageMeta(record);
  if (stageMeta.state === "scheduled") {
    return { stageStatus: "Scheduled", statusLabel: "Scheduled" };
  }
  if (PAYOUT_STATUS_ROLES.has(role)) {
    if (stageMeta.state === "declined") {
      return { stageStatus: "Rejected", statusLabel: "Declined" };
    }
    if (stageMeta.state === "paid") {
      return { stageStatus: "Approved", statusLabel: "Paid" };
    }
    if (stageMeta.stage === APPROVAL_STAGES.ACCOUNTS_PENDING) {
      return { stageStatus: "Pending", statusLabel: "Unpaid" };
    }
    return {
      stageStatus: "Pending",
      statusLabel:
        role === "Accounts"
          ? "Unpaid"
          : role === "Admin" && stageMeta.state === "pending"
            ? stageMeta.label
            : "Pending",
    };
  }
  const reqStatus = getRequestStatus(record, role, user);
  const statusLabel =
    reqStatus === "Approved"
      ? "Approved"
      : reqStatus === "Rejected"
        ? "Declined"
        : "Pending";
  return { stageStatus: reqStatus, statusLabel };
}

const STATUS_CLS = {
  Approved: "bg-[var(--fy-soft)] text-[var(--fy-text)]",
  Pending: "bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  Scheduled: "bg-[#e0f2fe] text-[#0369a1] dark:bg-[#102d40] dark:text-[#7dd3fc]",
  Rejected: "bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
};

/**
 * Shared Incentive Details modal showing summary metrics, Share Allocations, Approval Status Workflow,
 * and role-specific Approve/Mark as Paid/Decline actions.
 */
export function IncentiveRequestDetailsModal({
  record,
  currentUser,
  workspaceUsers = [],
  onClose,
  onDecision,
}) {
  const role = currentUser?.role || "Admin";
  const fullSelectedTimeline = record
    ? getApprovalTimeline(record, workspaceUsers)
    : [];
  const selectedTimeline = record
    ? getVisibleApprovalTimeline(record, workspaceUsers, role)
    : [];

  useEffect(() => {
    if (!record) return undefined;
    const previousOverflow = document.body.style.overflow;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [record, onClose]);

  const selectedAllocations = Array.isArray(record?.allocations)
    ? record.allocations.map((allocation, index) => {
        const principal = Number(allocation.principal || 0);
        const dailyInterest = Number(allocation.dailyInterest || 0);
        const noOfDays = Number(allocation.noOfDays || 0);
        const totalPrincipal = Number(record.disbursedAmount || 0);
        const isDailyInt = record.incentiveType === DAILY_INT_TYPE;
        const ratePct = Number(
          record.ratePct ?? (isDailyInt ? 2.5 : getDefaultRatePctForType(record.incentiveType))
        );
        return {
          ...allocation,
          rowNo: index + 1,
          principal,
          dailyInterest,
          noOfDays,
          sharePct: totalPrincipal > 0 ? (principal / totalPrincipal) * 100 : 0,
          tierRate: isDailyInt ? getDailyIntTierRate(dailyInterest) : ratePct,
          shareReward: isDailyInt
            ? computeDailyIntShareReward(dailyInterest, noOfDays)
            : Math.round(principal * (ratePct / 100) * 100) / 100,
        };
      })
    : [];
  const selectedIsDailyInt = record?.incentiveType === DAILY_INT_TYPE;
  const selectedTotalDays = selectedAllocations.reduce(
    (total, allocation) => total + allocation.noOfDays,
    0
  );
  const selectedTotalInterest = selectedAllocations.reduce(
    (total, allocation) => total + allocation.dailyInterest * allocation.noOfDays,
    0
  );
  const selectedRateBadge = selectedIsDailyInt
    ? `${Number(record?.ratePct ?? 2.5).toFixed(1)}% Int`
    : `${formatRatePctValue(record?.ratePct ?? getDefaultRatePctForType(record?.incentiveType))}%`;

  const modal = (
    <AnimatePresence>
      {record ? (() => {
        const { stageStatus: modalStatus, statusLabel: workflowLabel } = getRequestBadgeMeta(
          record,
          role,
          currentUser
        );
        const canAct = canUserActOnIncentive(record, currentUser);
        const requestedAt = record.approval?.createdAt;
        return (
          <motion.div
            key={record.id}
            className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.16 } }}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) {
                onClose?.();
              }
            }}
          >
            <button
              type="button"
              tabIndex={-1}
              aria-label="Close request details"
              className="absolute inset-0 cursor-default bg-black/45 backdrop-blur-[5px]"
              onClick={() => {
                onClose?.();
              }}
            />
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="request-modal-title"
              initial={{ opacity: 0, y: 16, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex max-h-[92dvh] w-full max-w-[1200px] flex-col overflow-hidden rounded-[20px] border border-border/80 bg-card text-foreground shadow-[0_32px_90px_-24px_rgb(10_20_14/0.55)] sm:rounded-[24px]"
            >
              <header className="flex shrink-0 items-center justify-between gap-3 border-b border-border/70 bg-muted/35 px-4 py-3.5 sm:gap-4 sm:px-6 sm:py-4 lg:px-7 lg:py-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2
                      id="request-modal-title"
                      className="truncate text-[20px] font-semibold tracking-[-0.03em] sm:text-[23px]"
                    >
                      Incentive Details
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${STATUS_CLS[modalStatus]}`}
                    >
                      {modalStatus === "Pending" ? <Clock3 className="size-3" /> : null}
                      {workflowLabel}
                    </span>
                    {isEditedByVerifier(record) ? (
                      <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-[color-mix(in_srgb,var(--fy-600)_32%,transparent)] bg-[var(--fy-soft)] px-2.5 py-1 text-[11px] font-semibold leading-snug text-[var(--fy-text)]">
                        <Pencil className="size-3 shrink-0" />
                        <span>{formatVerifierEditBadge(record)}</span>
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <CalendarDays className="size-3.5" />
                    Requested{" "}
                    {requestedAt
                      ? formatApprovalDateTime(requestedAt).replace(" · ", " at ")
                      : formatDisplayDate(record.disbursedDate)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close request details"
                  onClick={() => {
                    onClose?.();
                  }}
                  className="fy-focus grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--fy-rose-bg)] hover:text-[var(--fy-rose)]"
                >
                  <X className="size-4.5" />
                </button>
              </header>

              <div className="fy-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 lg:px-7">
                <section aria-labelledby="request-client-heading">
                  <h3
                    id="request-client-heading"
                    className="text-[21px] font-semibold leading-tight tracking-[-0.03em] text-foreground sm:text-[23px]"
                  >
                    {record.clientName || "Incentive request"}
                  </h3>
                  <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-muted-foreground sm:text-[13px]">
                    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${getIncentiveTypeBadgeClass(record.incentiveType || "Fresh - Own")}`}>
                      {record.incentiveType || "Fresh - Own"}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Recipient{" "}
                      <span className="ml-1 font-medium text-foreground">
                        {record.recipient || "—"}
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Partner{" "}
                      <span className="ml-1 font-medium text-foreground">
                        {record.partner || "—"}
                      </span>
                    </span>
                  </p>
                </section>

                <section
                  aria-label="Incentive summary"
                  className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4"
                >
                  {[
                    {
                      id: "principal",
                      title: "Total Principal",
                      value: formatINR(record.disbursedAmount),
                      badge: "100%",
                      note: `Disbursed across ${selectedAllocations.length} ${
                        selectedAllocations.length === 1 ? "share" : "shares"
                      }`,
                    },
                    {
                      id: "rate",
                      title: "Interest Rate%",
                      value: selectedRateBadge,
                      badge: selectedIsDailyInt
                        ? record.dailyIntMonth || "Tier"
                        : "Tier",
                      note: record.incentiveType || "Fresh - Own",
                    },
                    {
                      id: "reward",
                      title: "Net Reward",
                      value: formatINR(record.rewardAmount),
                      note: `Credited to ${record.recipient || "—"}`,
                    },
                    {
                      id: "shares",
                      title: selectedIsDailyInt ? "Total Daily Interest" : "Company Shares",
                      value: selectedIsDailyInt
                        ? formatINR(selectedTotalInterest)
                        : selectedAllocations.length,
                      badge: selectedIsDailyInt
                        ? `${selectedTotalDays}d`
                        : "Partner",
                      note: record.partner || "—",
                    },
                  ].map((metric) => (
                    <article
                      key={metric.id}
                      className="flex min-h-[104px] min-w-0 flex-col rounded-2xl border border-border/60 bg-card p-3.5 shadow-[var(--fy-shadow)] sm:min-h-[124px] sm:p-4"
                    >
                      <h4 className="text-[11.5px] font-medium text-muted-foreground sm:text-[12px]">
                        {metric.title}
                      </h4>
                      <p className="mb-1 mt-auto truncate pt-2 text-[clamp(15px,4.2vw,18px)] font-medium leading-tight tracking-[-0.025em] tabular-nums text-foreground sm:text-[20px] lg:text-[21px]">
                        {metric.value}
                      </p>
                      <p
                        className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] ${
                          metric.id === "reward"
                            ? "text-[var(--fy-text)]"
                            : "text-muted-foreground"
                        }`}
                      >
                        {metric.badge ? (
                          <span className="inline-flex items-center rounded-[5px] px-1.5 leading-4 shadow-[inset_0_0_0_1px_currentColor]">
                            {metric.badge}
                          </span>
                        ) : null}
                        <span className="min-w-0 truncate">{metric.note}</span>
                      </p>
                    </article>
                  ))}
                </section>

                <section className="mt-5 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[var(--fy-shadow)]">
                  <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3.5 sm:flex-wrap sm:gap-3 sm:px-5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid size-8 flex-none place-items-center rounded-lg bg-[var(--fy-soft)] text-[var(--fy-text)]">
                        <Building2 className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-[14px] font-semibold">Share Allocations</h3>
                        <p className="hidden text-[11.5px] text-muted-foreground sm:block">
                          Lender-wise principal allocation, percentage, and applied commission tier.
                        </p>
                      </div>
                    </div>
                    <p className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-muted-foreground">
                      Disbursed {formatDisplayDate(record.disbursedDate)}
                    </p>
                  </div>
                  {/* Mobile share allocation cards */}
                  <div className="divide-y divide-border/60 sm:hidden">
                    {selectedAllocations.map((allocation) => (
                      <div
                        key={allocation.id || `${allocation.company}-${allocation.rowNo}`}
                        className="space-y-2 p-3.5 text-[12px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="tabular-nums text-muted-foreground">
                              #{String(allocation.rowNo).padStart(2, "0")}
                            </span>
                            <span className="font-semibold text-foreground">
                              {allocation.company || "—"}
                            </span>
                          </div>
                          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                            {Number(allocation.sharePct.toFixed(1))}% share
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2 rounded-xl bg-muted/40 p-2.5">
                          <div>
                            <span className="block text-[10px] uppercase tracking-[0.04em] text-muted-foreground">
                              Principal
                            </span>
                            <span className="font-medium tabular-nums text-foreground">
                              {formatINR(allocation.principal)}
                            </span>
                          </div>
                          {role !== "Verifier" ? (
                            <div className="text-right">
                              <span className="block text-[10px] uppercase tracking-[0.04em] text-[var(--fy-text)]">
                                Share Reward
                              </span>
                              <span className="font-semibold tabular-nums text-[var(--fy-text)]">
                                +{formatINR(allocation.shareReward)}
                              </span>
                            </div>
                          ) : null}
                          {role !== "Verifier" && selectedIsDailyInt ? (
                            <>
                              <div>
                                <span className="block text-[10px] uppercase tracking-[0.04em] text-muted-foreground">
                                  Daily Int
                                </span>
                                <span className="font-medium tabular-nums text-foreground">
                                  {formatINR(allocation.dailyInterest)}
                                </span>
                              </div>
                              <div className="text-right">
                                <span className="block text-[10px] uppercase tracking-[0.04em] text-muted-foreground">
                                  Days / Tier
                                </span>
                                <span className="font-medium tabular-nums text-foreground">
                                  {allocation.noOfDays}d · {allocation.tierRate.toFixed(1)}%
                                </span>
                              </div>
                            </>
                          ) : null}
                        </div>
                      </div>
                    ))}
                    <div className="flex items-center justify-between bg-muted/35 px-3.5 py-3 text-[12.5px] font-semibold">
                      <span className="text-foreground">
                        Total ({selectedAllocations.length}{" "}
                        {selectedAllocations.length === 1 ? "share" : "shares"})
                      </span>
                      <div className="text-right tabular-nums">
                        <span className="text-foreground">{formatINR(record.disbursedAmount)}</span>
                        {role !== "Verifier" ? (
                          <span className="ml-2 text-[var(--fy-text)]">
                            · {formatINR(record.rewardAmount)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  {/* Tablet & Monitor share table */}
                  <div className="fy-scroll hidden overflow-x-auto sm:block">
                    <table
                      className={`w-full ${role === "Verifier" ? "min-w-[520px]" : "min-w-[720px]"} text-left text-[12px]`}
                    >
                      <thead className="border-b border-border/70 bg-muted/35 text-muted-foreground">
                        <tr className="h-11">
                          <th className="w-16 px-4 font-medium">#</th>
                          <th className="px-4 font-medium">Company Name</th>
                          <th className="px-4 font-medium">Share%</th>
                          <th className="px-4 text-right font-medium">Principal (₹)</th>
                          {role !== "Verifier" ? (
                            <>
                              {selectedIsDailyInt ? (
                                <>
                                  <th className="px-4 text-right font-medium">Daily Int</th>
                                  <th className="px-4 text-right font-medium">Days</th>
                                  <th className="px-4 text-right font-medium">Tier Rate</th>
                                </>
                              ) : (
                                <th className="px-4 text-right font-medium">Interest Rate%</th>
                              )}
                              <th className="px-4 text-right font-medium">Share Reward</th>
                            </>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/60">
                        {selectedAllocations.map((allocation) => (
                          <tr
                            key={allocation.id || `${allocation.company}-${allocation.rowNo}`}
                            className="h-12 transition-colors hover:bg-muted/25"
                          >
                            <td className="px-4 text-[12px] tabular-nums text-muted-foreground">
                              {String(allocation.rowNo).padStart(2, "0")}
                            </td>
                            <td className="px-4 font-semibold text-foreground">
                              {allocation.company || "—"}
                            </td>
                            <td className="px-4 tabular-nums text-muted-foreground">
                              {Number(allocation.sharePct.toFixed(1))}%
                            </td>
                            <td className="px-4 text-right font-medium tabular-nums text-foreground">
                              {formatINR(allocation.principal)}
                            </td>
                            {role !== "Verifier" ? (
                              <>
                                {selectedIsDailyInt ? (
                                  <>
                                    <td className="px-4 text-right font-medium tabular-nums text-foreground">
                                      {formatINR(allocation.dailyInterest)}
                                    </td>
                                    <td className="px-4 text-right tabular-nums text-muted-foreground">
                                      {allocation.noOfDays}d
                                    </td>
                                    <td className="px-4 text-right">
                                      <span className="inline-flex h-5 items-center rounded-full bg-[var(--fy-soft)] px-2 text-[10.5px] font-semibold tabular-nums text-[var(--fy-text)]">
                                        {allocation.tierRate.toFixed(1)}% Int
                                      </span>
                                    </td>
                                  </>
                                ) : (
                                  <td className="px-4 text-right">
                                    <span className="inline-flex h-5 items-center rounded-full bg-[var(--fy-soft)] px-2 text-[10.5px] font-semibold tabular-nums text-[var(--fy-text)]">
                                      {selectedRateBadge}
                                    </span>
                                  </td>
                                )}
                                <td className="px-4 text-right font-semibold tabular-nums text-[var(--fy-text)]">
                                  +{formatINR(allocation.shareReward)}
                                </td>
                              </>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t border-border bg-muted/35">
                        <tr className="h-12 font-semibold">
                          <td colSpan={2} className="px-4 text-foreground">
                            Total Allocation ({selectedAllocations.length}{" "}
                            {selectedAllocations.length === 1 ? "share" : "shares"})
                          </td>
                          <td className="px-4 tabular-nums text-foreground">100%</td>
                          <td className="px-4 text-right tabular-nums text-foreground">
                            {formatINR(record.disbursedAmount)}
                          </td>
                          {role !== "Verifier" ? (
                            <>
                              {selectedIsDailyInt ? (
                                <>
                                  <td className="px-4 text-right tabular-nums text-muted-foreground">—</td>
                                  <td className="px-4 text-right tabular-nums text-foreground">
                                    {selectedTotalDays}d
                                  </td>
                                  <td className="px-4 text-right tabular-nums text-muted-foreground">
                                    {selectedRateBadge}
                                  </td>
                                </>
                              ) : (
                                <td className="px-4 text-right tabular-nums text-muted-foreground">
                                  {selectedRateBadge}
                                </td>
                              )}
                              <td className="px-4 text-right text-[13px] tabular-nums text-[var(--fy-text)]">
                                {formatINR(record.rewardAmount)}
                              </td>
                            </>
                          ) : null}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </section>

                {role !== "Verifier" ? (
                  <section
                    aria-labelledby="request-workflow-heading"
                    className="mt-5 overflow-hidden rounded-2xl border border-border/80 bg-card shadow-[var(--fy-shadow)]"
                  >
                    <div className="flex items-center gap-2.5 border-b border-border/70 px-4 py-3.5 sm:px-5">
                      <Shield className="size-[18px] flex-none text-[var(--fy-text)]" strokeWidth={2} />
                      <h3
                        id="request-workflow-heading"
                        className="text-[12.5px] font-bold uppercase tracking-[0.06em] text-foreground sm:text-[13px]"
                      >
                        Approval Status Workflow
                      </h3>
                    </div>

                    <div className="fy-scroll overflow-x-auto px-2.5 py-4 sm:px-5 sm:py-6">
                      <div
                        className={`mx-auto flex w-full flex-row items-start justify-between gap-0 sm:min-w-fit ${
                          selectedTimeline.length <= 2
                            ? "sm:max-w-[440px]"
                            : selectedTimeline.length === 3
                              ? "sm:max-w-[680px]"
                              : selectedTimeline.length === 4
                                ? "sm:max-w-[920px]"
                                : ""
                        }`}
                      >
                        {selectedTimeline.map((step, index) => {
                          const stepMeta = computeWorkflowStepTimestamps(
                            step,
                            fullSelectedTimeline,
                            record
                          );
                          const { isAdminStep, isCompleted, isActive, isDeclined } = stepMeta;
                          const nodeStyle = isCompleted
                            ? "bg-[var(--fy-700)] text-white shadow-[0_0_0_5px_var(--fy-soft)]"
                            : isActive
                              ? "border border-[color-mix(in_srgb,var(--fy-amber)_38%,var(--border))] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]"
                              : isDeclined
                                ? "border border-[color-mix(in_srgb,var(--fy-rose)_32%,var(--border))] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]"
                                : isAdminStep
                                  ? "border border-[color-mix(in_srgb,var(--fy-600)_45%,var(--border))] bg-[var(--fy-soft)] text-[var(--fy-text)]"
                                  : "border border-border bg-muted/50 text-muted-foreground";
                          return (
                            <div
                              key={step.key}
                              className={`flex flex-row items-start ${
                                index < selectedTimeline.length - 1 ? "min-w-0 flex-1" : "flex-none"
                              }`}
                            >
                              <div className="flex w-[48px] flex-none flex-col items-center text-center sm:w-[112px] md:w-[130px] lg:w-[152px]">
                                <WorkflowNodeHoverTrigger step={step} stepMeta={stepMeta}>
                                  <span className={`grid size-8 place-items-center rounded-full sm:size-11 ${nodeStyle}`}>
                                    {isAdminStep ? (
                                      <UserRound className="size-3.5 sm:size-5" strokeWidth={1.8} />
                                    ) : isCompleted ? (
                                      <Check className="size-3.5 sm:size-5" strokeWidth={2.2} />
                                    ) : isActive ? (
                                      <Clock3 className="size-3.5 sm:size-5" strokeWidth={1.9} />
                                    ) : isDeclined ? (
                                      <X className="size-3.5 sm:size-5" strokeWidth={2} />
                                    ) : (
                                      <span className="text-[11px] font-semibold tabular-nums sm:text-sm">
                                        {step.stepNo}
                                      </span>
                                    )}
                                  </span>
                                </WorkflowNodeHoverTrigger>
                                <span className="mt-1.5 max-w-full truncate text-[10px] font-semibold leading-tight text-foreground sm:mt-3 sm:text-[13px] sm:leading-normal">
                                  {step.actorName}
                                </span>
                                <span className="mt-0.5 max-w-full truncate text-[9px] font-medium text-muted-foreground sm:text-[11px]">
                                  {step.role}
                                </span>
                              </div>
                              {index < selectedTimeline.length - 1 ? (
                                <div
                                  aria-hidden="true"
                                  className={`mx-0 flex h-8 min-w-3 flex-1 items-center px-0.5 sm:-mx-3 sm:h-11 sm:min-w-8 sm:px-0 md:-mx-4 lg:-mx-5 lg:min-w-12 ${
                                    isCompleted ? "text-[var(--fy-text)]" : "text-muted-foreground/50"
                                  }`}
                                >
                                  <span className={`h-px min-w-[4px] flex-1 ${isCompleted ? "bg-[var(--fy-600)]" : "bg-border"}`} />
                                  <ArrowRight className="-ml-1 size-3 flex-none sm:size-3.5" strokeWidth={1.8} />
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </section>
                ) : null}
              </div>

              <footer className="shrink-0 border-t border-border/70 bg-muted/20 px-4 py-3.5 sm:px-6 lg:px-7">
                {canAct && onDecision ? (
                  <div className="flex w-full items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        onDecision(record, "declined");
                        onClose?.();
                      }}
                      className="fy-focus inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-[color-mix(in_srgb,var(--fy-rose)_35%,var(--border))] bg-card px-4 text-[13px] font-semibold text-[var(--fy-rose)] transition-colors hover:bg-[var(--fy-rose-bg)] sm:flex-none"
                    >
                      <X className="size-4" />
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDecision(record, "approved");
                        onClose?.();
                      }}
                      className="fy-primary fy-focus inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl px-4 text-[13px] font-semibold sm:flex-none"
                    >
                      <Check className="size-4" />
                      {{
                        Verifier: "Approve",
                        Partner: "Approve",
                        MD: "Approve",
                        Accounts: "Mark as Paid",
                      }[role] ?? "Approve"}
                    </button>
                  </div>
                ) : (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => onClose?.()}
                      className="fy-focus inline-flex h-10 w-full items-center justify-center rounded-xl border border-border bg-card px-4 text-[13px] font-semibold text-foreground hover:bg-muted sm:w-auto"
                    >
                      Close
                    </button>
                  </div>
                )}
              </footer>
            </motion.section>
          </motion.div>
        );
      })() : null}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return null;

  const activeRoot = document.querySelector(".fy-root");
  const isDark = activeRoot?.classList.contains("fy-dark") ?? false;
  const accent = activeRoot ? getComputedStyle(activeRoot).getPropertyValue("--fy-a").trim() : "";

  return createPortal(
    <div
      className={`fy-root${isDark ? " fy-dark" : ""}`}
      style={accent ? { "--fy-a": accent } : undefined}
    >
      {modal}
    </div>,
    document.body
  );
}

const getDefaultRequestStatusFilter = (role) =>
  role === "Accounts" ? [] : ["pending"];

export function MyRequestsView({
  q = "",
  incentives = [],
  currentUser,
  workspaceUsers = [],
  requestOpenTarget = null,
  onEditScheduled,
  onEditVerifier,
  onDecision,
}) {
  const role = currentUser?.role || "Admin";
  const [statusFilter, setStatusFilter] = useState(() =>
    getDefaultRequestStatusFilter(role)
  );
  const [prevRole, setPrevRole] = useState(role);
  if (prevRole !== role) {
    setPrevRole(role);
    setStatusFilter(getDefaultRequestStatusFilter(role));
  }
  const [companyFilter, setCompanyFilter] = useState([]);
  const [recipientFilter, setRecipientFilter] = useState([]);
  const [partnerFilter, setPartnerFilter] = useState([]);
  const [typeFilter, setTypeFilter] = useState([]);
  const [page, setPage] = useState(1);
  const [selectedRequestId, setSelectedRequestId] = useState(
    () => requestOpenTarget?.incentiveId ?? null
  );
  const isPartnerRole = role === "Partner";
  const isAdminRole = role === "Admin";
  const isVerifierRole = role === "Verifier";
  const isAccountsRole = role === "Accounts";
  const showEditColumn = isAdminRole || isVerifierRole;
  const includePartnerFilter = !isPartnerRole;
  const showPartnerColumn = !isPartnerRole;
  const emptyColSpan = 7 + (showPartnerColumn ? 1 : 0) + (showEditColumn ? 1 : 0);
  const cleanQ = q.trim().toLowerCase();

  const resetKey = `${q}:${statusFilter.join(",")}:${companyFilter.join(",")}:${recipientFilter.join(",")}:${partnerFilter.join(",")}:${typeFilter.join(",")}:${role}`;
  const [prevKey, setPrevKey] = useState(resetKey);
  const [prevOpenTargetKey, setPrevOpenTargetKey] = useState(requestOpenTarget?.key ?? null);

  if (prevKey !== resetKey) {
    setPrevKey(resetKey);
    setPage(1);
  }
  if ((requestOpenTarget?.key ?? null) !== prevOpenTargetKey) {
    setPrevOpenTargetKey(requestOpenTarget?.key ?? null);
    if (requestOpenTarget?.incentiveId) {
      setSelectedRequestId(requestOpenTarget.incentiveId);
    }
  }

  const roleRequests = useMemo(() => {
    const requests = getRequestsForUser(incentives, currentUser);
    return isAdminRole
      ? requests.filter((item) => getStageMeta(item).state !== "paid")
      : requests;
  }, [incentives, currentUser, isAdminRole]);
  const selectedRequest = roleRequests.find((item) => item.id === selectedRequestId) ?? null;

  const companyOptions = useMemo(() => buildCompanyFilterOptions(roleRequests), [roleRequests]);
  const recipientOptions = useMemo(
    () => buildUniqueTextFilterOptions(roleRequests, (item) => item?.recipient, "All Recipients"),
    [roleRequests]
  );
  const partnerOptions = useMemo(
    () => buildUniqueTextFilterOptions(roleRequests, (item) => item?.partner, "All Partners"),
    [roleRequests]
  );
  const incentiveTypeOptions = useMemo(
    () => buildIncentiveTypeFilterOptions(roleRequests),
    [roleRequests]
  );
  const statusOptions = useMemo(() => {
    const itemOptions = isAccountsRole
      ? [
          { value: "unpaid", label: "Unpaid", dot: "bg-[var(--fy-amber)]" },
          { value: "paid", label: "Paid", dot: "bg-[var(--fy-600)]" },
          { value: "declined", label: "Declined", dot: "bg-[var(--fy-rose)]" },
        ]
      : isAdminRole
        ? [
            { value: "pending", label: "Pending", dot: "bg-[var(--fy-amber)]" },
            { value: "unpaid", label: "Unpaid", dot: "bg-[var(--fy-amber)]" },
            { value: "paid", label: "Paid", dot: "bg-[var(--fy-600)]" },
            {
              value: "scheduled",
              label: "Scheduled",
              dot: "bg-[#0284c7] dark:bg-[#7dd3fc]",
            },
            { value: "declined", label: "Declined", dot: "bg-[var(--fy-rose)]" },
          ]
        : PAYOUT_STATUS_ROLES.has(role)
          ? [
              { value: "pending", label: "Pending", dot: "bg-[var(--fy-amber)]" },
              { value: "unpaid", label: "Unpaid", dot: "bg-[var(--fy-amber)]" },
              { value: "paid", label: "Paid", dot: "bg-[var(--fy-600)]" },
              { value: "declined", label: "Declined", dot: "bg-[var(--fy-rose)]" },
            ]
          : [
              { value: "pending", label: "Pending", dot: "bg-[var(--fy-amber)]" },
              { value: "approved", label: "Approved", dot: "bg-[var(--fy-600)]" },
              { value: "declined", label: "Declined", dot: "bg-[var(--fy-rose)]" },
            ];
    return sortFilterOptionsAscending("All Statuses", itemOptions);
  }, [isAccountsRole, isAdminRole, role]);
  const hasActiveDropdownFilters =
    companyFilter.length > 0 ||
    recipientFilter.length > 0 ||
    typeFilter.length > 0 ||
    statusFilter.length > 0 ||
    (includePartnerFilter && partnerFilter.length > 0);
  const resetDropdownFilters = () => {
    setCompanyFilter([]);
    setRecipientFilter([]);
    setPartnerFilter([]);
    setTypeFilter([]);
    setStatusFilter([]);
  };
  const dropdownFilters = buildIncentiveDropdownFilters({
    prefix: `fy-${String(role).toLowerCase()}-request-filter`,
    includePartner: includePartnerFilter,
    showReset: hasActiveDropdownFilters,
    recipientFilter,
    onRecipientChange: setRecipientFilter,
    recipientOptions,
    partnerFilter,
    onPartnerChange: setPartnerFilter,
    partnerOptions,
    typeFilter,
    onTypeChange: setTypeFilter,
    typeOptions: incentiveTypeOptions,
    companyFilter,
    onCompanyChange: setCompanyFilter,
    companyOptions,
    statusFilter,
    onStatusChange: setStatusFilter,
    statusOptions,
  });

  const shown = useMemo(() => {
    const list = roleRequests.filter((item) => {
      if (
        !matchesIncentiveDropdownFilters(item, {
          companyFilter,
          recipientFilter,
          partnerFilter,
          typeFilter,
          includePartner: includePartnerFilter,
        })
      ) {
        return false;
      }
      if (
        statusFilter.length > 0 &&
        !statusFilter.includes(getRequestFilterStatusKey(item, role, currentUser))
      ) {
        return false;
      }
      if (!cleanQ) return true;
      const companies = (item.allocations ?? []).map((a) => a.company).join(" ");
      const status = getRequestStatus(item, role, currentUser);
      const stageMeta = getStageMeta(item);
      const { statusLabel: displayLabel } = getRequestBadgeMeta(item, role, currentUser);
      const hay = `${item.recipient ?? ""} ${item.clientName ?? ""} ${item.partner ?? ""} ${item.incentiveType ?? ""} ${companies} ${status} ${stageMeta.label} ${displayLabel}`.toLowerCase();
      return hay.includes(cleanQ);
    });

    return [...list].sort((a, b) => {
      const actA = canUserActOnIncentive(a, currentUser) ? 1 : 0;
      const actB = canUserActOnIncentive(b, currentUser) ? 1 : 0;
      if (actA !== actB) return actB - actA;
      const tA = new Date(a.approval?.createdAt || a.disbursedDate || 0).getTime();
      const tB = new Date(b.approval?.createdAt || b.disbursedDate || 0).getTime();
      return tB - tA;
    });
  }, [
    roleRequests,
    companyFilter,
    recipientFilter,
    partnerFilter,
    typeFilter,
    includePartnerFilter,
    statusFilter,
    cleanQ,
    role,
    currentUser,
  ]);

  const totalPages = Math.max(1, Math.ceil(shown.length / TABLE_PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * TABLE_PAGE_SIZE;
  const paged = shown.slice(startIdx, startIdx + TABLE_PAGE_SIZE);
  const subtitle =
    role === "Verifier"
      ? "Review submitted incentive requests before they reach the assigned Partner."
      : role === "Partner"
        ? `Incentive approval requests assigned to ${currentUser?.name || "you"}.`
        : role === "MD"
          ? "Partner-approved incentive requests awaiting MD approval."
          : role === "Accounts"
            ? "MD-approved requests waiting for payout confirmation."
            : role === "User"
              ? "Incentive requests where you are listed as recipient."
              : "Incentive approval requests across Pending, Approved, and Rejected stages.";

  return (
    <>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 px-1 sm:mb-5 sm:px-0">
        <div className="min-w-0">
          <RiseTitle text="My Requests" id="fy-h-request" />
          <motion.p variants={fileV} className="mt-1.5 hidden text-muted-foreground sm:block">
            {subtitle}
          </motion.p>
        </div>

        <motion.div variants={fileV} className="w-full min-w-0 max-w-full 2xl:w-auto 2xl:flex-none">
          <IncentiveFilterGroup
            ariaLabel={`Filter ${String(role).toLowerCase()} requests`}
            filters={dropdownFilters}
            showReset={hasActiveDropdownFilters}
            onReset={resetDropdownFilters}
            className="w-full 2xl:w-auto"
          />
        </motion.div>
      </div>

      <motion.section variants={cardV} className="min-w-0">
        <Card className="flex min-w-0 flex-col gap-0 overflow-hidden rounded-[20px] border border-border/80 bg-card !p-0 shadow-[var(--fy-shadow)]">
          {/* Mobile card list */}
          <div className="divide-y divide-border/70 md:hidden">
            {paged.map((item, idx) => {
              const rowNum = startIdx + idx + 1;
              const recipientName = item.recipient || "Member";
              const stageMeta = getStageMeta(item);
              const { stageStatus, statusLabel } = getRequestBadgeMeta(item, role, currentUser);

              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  aria-haspopup="dialog"
                  aria-label={`View details for ${recipientName}, ${item.clientName || "client"}`}
                  onClick={() => setSelectedRequestId(item.id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedRequestId(item.id);
                    }
                  }}
                  className="cursor-pointer space-y-2 p-3.5 transition-colors active:bg-muted/60 hover:bg-muted/40 focus-visible:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--fy-600)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                        #{String(rowNum).padStart(2, "0")}
                      </span>
                      <span className="truncate text-[14.5px] font-semibold text-foreground">
                        <Highlight text={item.clientName || recipientName} q={cleanQ} />
                      </span>
                    </div>
                    <span
                      className={`inline-flex flex-none items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS_CLS[stageStatus]}`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11.5px] text-muted-foreground">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <span className="min-w-0 truncate text-[12px] font-medium text-foreground/90">
                        <Highlight text={recipientName} q={cleanQ} />
                      </span>
                      <span className={`shrink-0 whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-medium ${getIncentiveTypeBadgeClass(item.incentiveType || "Fresh - Own")}`}>
                        <Highlight text={item.incentiveType || "Fresh - Own"} q={cleanQ} />
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="tabular-nums">
                        {formatDisplayDate(item.disbursedDate || "")}
                      </span>
                      {(isAdminRole && stageMeta.state === "scheduled") || (isVerifierRole && stageMeta.stage === APPROVAL_STAGES.VERIFIER_PENDING) ? (
                        <button
                          type="button"
                          aria-label={isVerifierRole ? `Edit company allocations for ${recipientName}` : `Edit scheduled request for ${recipientName}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            if (isVerifierRole) {
                              onEditVerifier?.(item);
                            } else {
                              onEditScheduled?.(item);
                            }
                          }}
                          className="fy-focus inline-flex size-7 items-center justify-center rounded-lg border border-border/70 bg-card text-muted-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)]"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              );
            })}

            {shown.length === 0 ? (
              <div className="px-4 py-14 text-center">
                <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                  <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                    {cleanQ ? <Search className="size-4" /> : <ClipboardCheck className="size-4" />}
                  </span>
                  <p className="text-sm font-medium text-foreground">
                    {cleanQ
                      ? "No requests match your search"
                      : hasActiveDropdownFilters
                        ? "No requests match selected filters"
                        : "No requests yet"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {cleanQ
                      ? "Try clearing or updating the search query above."
                      : hasActiveDropdownFilters
                        ? "Try changing or resetting the filters above."
                        : role === "Partner"
                          ? "Requests appear here when Admin assigns an incentive to you."
                          : role === "MD"
                            ? "Requests appear here once approved by the assigned Partner."
                            : "Created incentive requests will appear here."}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {/* Tablet & Monitor table */}
          <div className="hidden md:flex md:flex-1 md:flex-col">
          <Table
            stable
            className={`${
              showEditColumn
                ? "min-w-[980px]"
                : showPartnerColumn
                  ? "min-w-[920px]"
                  : "min-w-[820px]"
            } text-left`}
          >
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-16 pl-6 pr-4">#</TableHead>
                <TableHead>Recipient</TableHead>
                <TableHead>Client Name</TableHead>
                {showPartnerColumn ? <TableHead>Partner</TableHead> : null}
                <TableHead>Disbursed Date</TableHead>
                <TableHead>Incentive Type</TableHead>
                <TableHead>Company</TableHead>
                <TableHead className="pr-6 text-center">Status</TableHead>
                {showEditColumn ? <TableHead className="pr-6 text-center">Edit</TableHead> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paged.map((item, idx) => {
                const rowNum = startIdx + idx + 1;
                const recipientName = item.recipient || "Member";
                const allocs = Array.isArray(item.allocations) ? item.allocations : [];
                const primaryCompany = allocs[0]?.company ?? "—";
                const extraShares = Math.max(0, allocs.length - 1);
                const stageMeta = getStageMeta(item);
                const { stageStatus, statusLabel } = getRequestBadgeMeta(item, role, currentUser);

                return (
                    <TableRow
                      key={item.id}
                      tabIndex={0}
                      role="button"
                      aria-haspopup="dialog"
                      aria-label={`View details for ${recipientName}, ${item.clientName || "client"}`}
                      onClick={() => {
                        setSelectedRequestId(item.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedRequestId(item.id);
                        }
                      }}
                      className="cursor-pointer transition-colors hover:bg-muted/55 focus-visible:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--fy-600)]"
                    >
                    <TableCell className="pl-6 pr-4 text-[13px] tabular-nums text-muted-foreground">
                      {String(rowNum).padStart(2, "0")}
                    </TableCell>
                    <TableCell className="font-semibold text-foreground">
                      <Highlight text={recipientName} q={cleanQ} />
                    </TableCell>
                    <TableCell className="text-foreground/90">
                      <Highlight text={item.clientName || "—"} q={cleanQ} />
                    </TableCell>
                    {showPartnerColumn ? (
                      <TableCell className="text-foreground/90">
                        <Highlight text={item.partner || "—"} q={cleanQ} />
                      </TableCell>
                    ) : null}
                    <TableCell className="text-muted-foreground">
                      {formatDisplayDate(item.disbursedDate || "")}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="text-foreground/90">
                          <Highlight text={item.incentiveType || "Fresh - Own"} q={cleanQ} />
                        </span>
                        {!isVerifierRole && item.incentiveType === DAILY_INT_TYPE ? (
                          <span className="inline-flex h-5 items-center rounded-full bg-[var(--fy-soft)] px-2 text-[11px] font-medium tabular-nums text-[var(--fy-text)]">
                            {`${Number(item.ratePct ?? 2.5).toFixed(1)}% Int`}
                          </span>
                        ) : null}
                        {item.dailyIntMonth ? (
                          <span className="text-[12px] text-muted-foreground">
                            {item.dailyIntMonth}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="truncate text-foreground/90">
                          <Highlight text={primaryCompany} q={cleanQ} />
                        </span>
                        {extraShares > 0 ? (
                          <span
                            title={allocs.map((a) => a.company).join(", ")}
                            className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground"
                          >
                            +{extraShares}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="pr-6 text-center">
                      <span
                        className={`inline-flex items-center whitespace-nowrap rounded-full px-3 py-0.5 text-[11.5px] font-medium ${STATUS_CLS[stageStatus]}`}
                      >
                        {statusLabel}
                      </span>
                    </TableCell>
                    {showEditColumn ? (
                      <TableCell className="pr-6 text-center">
                        {(isAdminRole && stageMeta.state === "scheduled") || (isVerifierRole && stageMeta.stage === APPROVAL_STAGES.VERIFIER_PENDING) ? (
                          <button
                            type="button"
                            aria-label={isVerifierRole ? `Edit company allocations for ${recipientName}` : `Edit scheduled request for ${recipientName}`}
                            title={isVerifierRole ? "Edit company allocations" : "Edit scheduled request"}
                            onClick={(event) => {
                              event.stopPropagation();
                              if (isVerifierRole) {
                                onEditVerifier?.(item);
                              } else {
                                onEditScheduled?.(item);
                              }
                            }}
                            className="fy-focus inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-[var(--fy-soft)] hover:text-[var(--fy-text)]"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                        ) : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                    ) : null}
                    </TableRow>
                );
              })}

              {shown.length === 0 ? (
                <TableRow data-empty="true" className="h-[560px] hover:bg-transparent">
                  <TableCell colSpan={emptyColSpan} className="h-[560px] py-12 text-center align-middle whitespace-normal">
                    <div className="mx-auto flex max-w-xs flex-col items-center gap-2">
                      <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
                        {cleanQ ? <Search className="size-4" /> : <ClipboardCheck className="size-4" />}
                      </span>
                      <p className="text-sm font-medium text-foreground">
                        {cleanQ
                          ? "No requests match your search"
                          : hasActiveDropdownFilters
                            ? "No requests match selected filters"
                            : "No requests yet"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {cleanQ
                          ? "Try clearing or updating the search query above."
                          : hasActiveDropdownFilters
                            ? "Try changing or resetting the filters above."
                            : role === "Partner"
                              ? "Requests appear here when Admin assigns an incentive to you."
                              : role === "MD"
                                ? "Requests appear here once approved by the assigned Partner."
                                : "Created incentive requests will appear here."}
                      </p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
          </div>

          <TablePagination page={safePage} totalItems={shown.length} onPageChange={setPage} />
        </Card>
      </motion.section>

      <IncentiveRequestDetailsModal
        record={selectedRequest}
        currentUser={currentUser}
        workspaceUsers={workspaceUsers}
        onClose={() => setSelectedRequestId(null)}
        onDecision={onDecision}
      />
    </>
  );
}
