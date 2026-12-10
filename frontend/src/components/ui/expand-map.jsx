import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Award,
  Building2,
  CalendarDays,
  ChevronDown,
  IdCard,
  Percent,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  computeDailyIntShareReward,
  formatNumericDate,
  formatRatePctValue,
  getDailyIntTierRate,
  getDefaultRatePctForType,
} from "@/lib/workflow";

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
    dot: "bg-emerald-400",
    cls: "border-[color-mix(in_srgb,var(--fy-600)_28%,transparent)] bg-[var(--fy-soft)] text-[var(--fy-text)]",
  },
  eligible: {
    label: "Eligible",
    dot: "bg-[var(--fy-amber)]",
    cls: "border-[color-mix(in_srgb,var(--fy-amber)_28%,transparent)] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  },
  pending: {
    label: "Pending",
    dot: "bg-[var(--fy-rose)]",
    cls: "border-[color-mix(in_srgb,var(--fy-rose)_28%,transparent)] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
  },
};

/**
 * Expandable read-only allocation share card with clean breakdown motion.
 */
function ExpandableAllocationCard({
  alloc,
  index,
  isDailyInt,
  baseRatePct,
  totalDisbursed,
  defaultExpanded = false,
}) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  const principal = Number(alloc.principal || 0);
  const dailyInterest = Number(alloc.dailyInterest || 0);
  const noOfDays = Number(alloc.noOfDays || 0);
  const tierRate = isDailyInt ? getDailyIntTierRate(dailyInterest) : baseRatePct;
  const shareReward = isDailyInt
    ? computeDailyIntShareReward(dailyInterest, noOfDays)
    : Math.round(principal * (baseRatePct / 100) * 100) / 100;
  const weightPct =
    totalDisbursed > 0 ? Math.round((principal / totalDisbursed) * 100) : 0;

  return (
    <motion.div
      layout
      onClick={() => setIsExpanded((prev) => !prev)}
      role="button"
      tabIndex={0}
      aria-expanded={isExpanded}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setIsExpanded((prev) => !prev);
        }
      }}
      className="fy-focus relative cursor-pointer select-none overflow-hidden rounded-xl border border-border bg-card transition-colors hover:border-[color-mix(in_srgb,var(--fy-600)_36%,var(--border))]"
      transition={{ type: "spring", stiffness: 400, damping: 35 }}
    >
      <div className="relative p-3.5 sm:p-4">
        {/* Header Row */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-8 flex-none place-items-center rounded-lg border border-border bg-muted/60 text-muted-foreground">
              <Building2 className="size-4" strokeWidth={1.8} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                  Share {String(index + 1).padStart(2, "0")}
                </span>
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10.5px] font-semibold tabular-nums text-muted-foreground">
                  {weightPct}% share
                </span>
              </div>
              <p className="truncate text-[14px] font-semibold tracking-tight text-foreground">
                {alloc.company || "—"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="text-right">
              <span className="block text-[13.5px] font-semibold tabular-nums text-foreground">
                {formatINR(principal)}
              </span>
              <span className="block text-[11.5px] font-semibold tabular-nums text-[var(--fy-text)]">
                +{formatINR(shareReward)}
              </span>
            </div>
            <motion.span
              animate={{ rotate: isExpanded ? 180 : 0 }}
              transition={{ duration: 0.22 }}
              className="grid size-7 place-items-center rounded-lg bg-muted/70 text-muted-foreground"
            >
              <ChevronDown className="size-4" strokeWidth={1.9} />
            </motion.span>
          </div>
        </div>

        {/* Expandable Breakdown */}
        <AnimatePresence initial={false}>
          {isExpanded ? (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              className="overflow-hidden"
            >
              <div className="mt-3 grid gap-2 border-t border-border/70 pt-3 sm:grid-cols-3">
                <div className="rounded-lg border border-border/80 bg-card/85 px-3 py-2">
                  <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
                    Principal Amount
                  </span>
                  <span className="mt-0.5 block font-mono text-[13px] font-semibold tabular-nums text-foreground">
                    {formatINR(principal)}
                  </span>
                </div>

                {isDailyInt ? (
                  <>
                    <div className="rounded-lg border border-border/80 bg-card/85 px-3 py-2">
                      <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
                        Daily Int × Days
                      </span>
                      <span className="mt-0.5 block font-mono text-[13px] font-semibold tabular-nums text-foreground">
                        {formatINR(dailyInterest)} × {noOfDays}d
                      </span>
                    </div>
                    <div className="rounded-lg border border-[color-mix(in_srgb,var(--fy-600)_26%,transparent)] bg-[color-mix(in_srgb,var(--fy-soft)_65%,var(--card))] px-3 py-2">
                      <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-[var(--fy-text)]">
                        Reward ({tierRate.toFixed(1)}% Int)
                      </span>
                      <span className="mt-0.5 block font-mono text-[13px] font-semibold tabular-nums text-[var(--fy-text)]">
                        +{formatINR(shareReward)}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="rounded-lg border border-border/80 bg-card/85 px-3 py-2">
                      <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
                        Applied Rate
                      </span>
                      <span className="mt-0.5 block font-mono text-[13px] font-semibold tabular-nums text-foreground">
                        {formatRatePctValue(baseRatePct)}%
                      </span>
                    </div>
                    <div className="rounded-lg border border-[color-mix(in_srgb,var(--fy-600)_26%,transparent)] bg-[color-mix(in_srgb,var(--fy-soft)_65%,var(--card))] px-3 py-2">
                      <span className="block text-[10.5px] font-medium uppercase tracking-[0.04em] text-[var(--fy-text)]">
                        Share Reward
                      </span>
                      <span className="mt-0.5 block font-mono text-[13px] font-semibold tabular-nums text-[var(--fy-text)]">
                        +{formatINR(shareReward)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

/**
 * Read-only animated Incentive Record viewer with clean summary tiles and expandable share cards.
 */
export function IncentiveRecordDetailModal({ record, onClose }) {
  const closeBtnRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const prev = document.activeElement;
    closeBtnRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      prev?.focus?.();
    };
  }, [onClose]);

  const allocs = Array.isArray(record?.allocations) ? record.allocations : [];
  const isDailyInt = record?.incentiveType === "Daily Int";
  const statusMeta = STATUS_META[record?.state] ?? STATUS_META.paid;
  const baseRatePct = Number(
    record?.ratePct ?? (isDailyInt ? 2.5 : getDefaultRatePctForType(record?.incentiveType))
  );
  const rateBadge = isDailyInt
    ? `${baseRatePct.toFixed(1)}% Int`
    : `${formatRatePctValue(baseRatePct)}%`;

  const detailItems = [
    {
      label: "Recipient",
      value: record?.recipient || "—",
      icon: UserRound,
    },
    {
      label: "Client Name",
      value: record?.clientName || "—",
      icon: IdCard,
    },
    {
      label: "Partner",
      value: record?.partner || "—",
      icon: Users,
    },
    {
      label: "Disbursed Date",
      value: formatDisplayDate(record?.disbursedDate),
      icon: CalendarDays,
    },
    {
      label: "Incentive Type",
      value: record?.incentiveType || "Fresh - Own",
      icon: Award,
      meta: rateBadge,
    },
    ...(isDailyInt && record?.dailyIntMonth
      ? [
          {
            label: "Daily Int Month",
            value: record.dailyIntMonth,
            icon: Percent,
          },
        ]
      : []),
  ];

  return (
    <motion.div
      className="fixed inset-0 z-[60] grid place-items-center p-3 sm:p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close record details"
        className="absolute inset-0 cursor-default bg-black/50 backdrop-blur-[5px]"
        onClick={onClose}
      />

      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{
          opacity: 0,
          scale: 0.97,
          y: 8,
          transition: { duration: 0.16 },
        }}
        transition={{ type: "spring", stiffness: 400, damping: 34 }}
        className="relative flex max-h-[90dvh] w-full max-w-[680px] flex-col overflow-hidden rounded-[22px] border border-border bg-card text-foreground shadow-[0_28px_80px_-20px_rgb(10_18_13/0.45)]"
      >
        {/* Clean Header */}
        <div className="relative overflow-hidden border-b border-border px-5 py-4 sm:px-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-[radial-gradient(85%_85%_at_18%_0%,color-mix(in_srgb,var(--fy-400)_14%,transparent),transparent_72%)]"
          />

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id={titleId}
                  className="text-[18px] font-semibold leading-snug tracking-[-0.025em] text-foreground"
                >
                  Incentive Details
                </h2>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.cls}`}
                >
                  <span
                    aria-hidden="true"
                    className={`size-1.5 rounded-full ${statusMeta.dot}`}
                  />
                  {statusMeta.label}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[12.5px] text-muted-foreground">
                {record?.clientName || "Client"} &middot;{" "}
                {formatDisplayDate(record?.disbursedDate)}
              </p>
            </div>

            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="fy-focus inline-flex size-8 flex-none items-center justify-center rounded-lg bg-muted/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="size-4" strokeWidth={1.95} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="fy-scroll flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6 sm:py-5">
          {/* Summary KPI Strip */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.06 }}
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-3"
          >
            <div className="rounded-xl border border-border/80 bg-muted/40 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
                Total Disbursed
              </span>
              <span className="mt-0.5 block text-[17px] font-semibold tabular-nums tracking-[-0.02em] text-foreground">
                {formatINR(record?.disbursedAmount)}
              </span>
            </div>

            <div className="rounded-xl border border-border/80 bg-muted/40 px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-[0.04em] text-muted-foreground">
                Applied Tier
              </span>
              <span className="mt-0.5 flex items-center gap-1.5 text-[15px] font-semibold tabular-nums text-foreground">
                <span>{rateBadge}</span>
                <span className="text-[12px] font-normal text-muted-foreground">
                  &middot; {allocs.length} {allocs.length === 1 ? "share" : "shares"}
                </span>
              </span>
            </div>

            <div className="rounded-xl border border-[color-mix(in_srgb,var(--fy-600)_26%,transparent)] bg-[color-mix(in_srgb,var(--fy-soft)_72%,var(--card))] px-3.5 py-2.5">
              <span className="block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--fy-text)]">
                Net Reward
              </span>
              <span className="mt-0.5 block text-[17px] font-semibold tabular-nums tracking-[-0.02em] text-[var(--fy-text)]">
                {formatINR(record?.rewardAmount)}
              </span>
            </div>
          </motion.div>

          {/* Section 01: Read-Only Deal Details */}
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.12 }}
          >
            <div className="mb-3 flex items-center gap-2.5">
              <span className="inline-flex h-5 items-center rounded-md bg-[var(--fy-soft)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                01
              </span>
              <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-foreground">
                Saved Deal Details
              </h3>
              <div aria-hidden="true" className="h-px flex-1 bg-border/80" />
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {detailItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="flex items-center gap-3 rounded-xl border border-border/80 bg-muted/25 px-3.5 py-2.5"
                  >
                    <span className="grid size-8 flex-none place-items-center rounded-lg border border-border/70 bg-card text-muted-foreground">
                      <Icon className="size-4" strokeWidth={1.8} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] font-medium text-muted-foreground">
                        {item.label}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13.5px] font-semibold text-foreground">
                          {item.value}
                        </span>
                        {item.meta ? (
                          <span className="rounded-md bg-[var(--fy-soft)] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                            {item.meta}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.section>

          {/* Section 02: Expandable Company Allocations */}
          <motion.section
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32, delay: 0.18 }}
          >
            <div className="mb-3 flex items-center justify-between gap-2.5">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <span className="inline-flex h-5 items-center rounded-md bg-[var(--fy-soft)] px-1.5 text-[11px] font-semibold tabular-nums text-[var(--fy-text)]">
                  02
                </span>
                <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-foreground">
                  Company Allocations
                </h3>
                <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                  {allocs.length} {allocs.length === 1 ? "share" : "shares"}
                </span>
                <div aria-hidden="true" className="hidden h-px flex-1 bg-border/80 sm:block" />
              </div>
              <span className="text-[11px] text-muted-foreground">
                Click a share to expand
              </span>
            </div>

            <div className="grid gap-2.5">
              {allocs.map((alloc, idx) => (
                <ExpandableAllocationCard
                  key={alloc.id || idx}
                  alloc={alloc}
                  index={idx}
                  isDailyInt={isDailyInt}
                  baseRatePct={baseRatePct}
                  totalDisbursed={Number(record?.disbursedAmount || 0)}
                  defaultExpanded={idx === 0}
                />
              ))}
            </div>
          </motion.section>
        </div>
      </motion.div>
    </motion.div>
  );
}
