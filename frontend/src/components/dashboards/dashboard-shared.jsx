import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { E_INOUT, E_OUT, E_P4, Highlight, RiseTitle, cardV, fileV, rowV } from "@/components/ui/view-motion";
import {
  APPROVAL_STAGES,
  COMPANY_CODES,
  INCENTIVE_TYPES,
  formatNumericDate,
  getIncentivesForUser,
  getRequestFilterStatusKey,
  getRequestsForUser,
} from "@/lib/workflow";

export function getFirstName(user) {
  const clean = String(user?.name || "").trim();
  if (!clean) return user?.role || "Member";
  return clean.split(/\s+/)[0] || clean;
}

export { COMPANY_CODES };

export const INCENTIVE_TYPE_LIST = INCENTIVE_TYPES.map((t) => t.label);

export function formatINR(value) {
  return `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function formatCompactINR(value) {
  const num = Number(value || 0);
  if (Math.abs(num) >= 1e7) {
    return `₹${(num / 1e7).toFixed(2)}Cr`;
  }
  if (Math.abs(num) >= 1e5) {
    return `₹${(num / 1e5).toFixed(2)}L`;
  }
  return formatINR(num);
}

export function formatDisplayDate(dateStr) {
  if (!dateStr) return "—";
  const d = new Date(`${dateStr}T12:00:00`);
  return Number.isNaN(d.getTime()) ? dateStr : formatNumericDate(d);
}

export function sumPrincipal(items) {
  return items.reduce(
    (acc, item) => acc + Number(item?.disbursedAmount ?? item?.principalAmount ?? 0),
    0
  );
}

export function sumReward(items) {
  return items.reduce((acc, item) => acc + Number(item?.rewardAmount || 0), 0);
}

export function isPaidStage(item) {
  const stage = item?.approval?.stage;
  return (
    stage === APPROVAL_STAGES.ACCOUNTS_PAID ||
    stage === APPROVAL_STAGES.MD_APPROVED ||
    item?.state === "paid"
  );
}

export function isDeclinedStage(item) {
  const stage = item?.approval?.stage;
  return (
    stage === APPROVAL_STAGES.VERIFIER_DECLINED ||
    stage === APPROVAL_STAGES.PARTNER_DECLINED ||
    stage === APPROVAL_STAGES.MD_DECLINED ||
    stage === APPROVAL_STAGES.ACCOUNTS_DECLINED ||
    item?.state === "declined"
  );
}

export function matchesDashboardQuery(item, q) {
  if (!q) return true;
  const companies = (item?.allocations ?? []).map((a) => a.company).join(" ");
  const hay = `${item?.requestCode ?? ""} ${item?.recipient ?? ""} ${item?.clientName ?? ""} ${item?.partner ?? ""} ${item?.incentiveType ?? ""} ${companies}`.toLowerCase();
  return hay.includes(q);
}

function useCountUpValue(to, { duration = 1.15, delay = 0.2 } = {}) {
  const reduce = useReducedMotion();
  const numericTarget = Number.isFinite(Number(to)) ? Number(to) : 0;
  const [v, setV] = useState(reduce ? numericTarget : 0);
  const cur = useRef(reduce ? numericTarget : 0);
  const first = useRef(true);

  useEffect(() => {
    if (reduce) {
      cur.current = numericTarget;
      return;
    }
    const c = animate(cur.current, numericTarget, {
      duration,
      delay: first.current ? delay : 0,
      ease: E_OUT,
      onUpdate: (x) => {
        cur.current = x;
        setV(x);
      },
    });
    first.current = false;
    return () => c.stop();
  }, [numericTarget, reduce, duration, delay]);

  return reduce ? numericTarget : v;
}

/** Animated count-up display with optional currency formatting. */
export function DashMetricNumber({ value, currency = false, suffix = "" }) {
  const animated = useCountUpValue(value);
  const rounded = currency ? Math.round(animated * 100) / 100 : Math.round(animated);
  if (currency) {
    return (
      <>
        {formatINR(rounded)}
        {suffix}
      </>
    );
  }
  return (
    <>
      {rounded.toLocaleString("en-IN")}
      {suffix}
    </>
  );
}

/** Shared dashboard header showing title, subtitle, and right-aligned action buttons. */
export function DashViewHead({ title, sub, headingId, children }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1 sm:mb-5 sm:px-0">
      <div className="min-w-0">
        <RiseTitle text={title} id={headingId} />
        {sub ? (
          <motion.p variants={fileV} className="mt-1.5 hidden text-muted-foreground sm:block">
            {sub}
          </motion.p>
        ) : null}
      </div>
      {children ? (
        <motion.div
          variants={fileV}
          className="flex w-full flex-wrap gap-2.5 sm:w-auto [&>*]:flex-1 sm:[&>*]:flex-none"
        >
          {children}
        </motion.div>
      ) : null}
    </div>
  );
}

/** Signature CredFlow rounded card wrapper. */
export function DashCard({ children, className = "", label, lift = false, as = "section", compactMobile = false }) {
  const Comp = as === "article" ? motion.article : motion.section;
  const padCls = compactMobile ? "p-3.5 sm:p-[18px] 2xl:p-5" : "p-4 sm:p-[18px] 2xl:p-5";
  return (
    <Comp
      variants={cardV}
      aria-label={label}
      whileHover={lift ? { y: -4, transition: { duration: 0.45, ease: E_OUT } } : undefined}
      className={`relative min-w-0 rounded-[20px] bg-card ${padCls} shadow-[var(--fy-shadow)] ${className}`}
    >
      {children}
    </Comp>
  );
}

/** Responsive 2-column KPI grid on mobile/tablet and 4-column row on desktop. */
export function DashStatGrid({ children }) {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4 xl:gap-4">
      {children}
    </div>
  );
}

/** Signature KPI card with optional emerald hero surface and route action button. */
export function DashStatCard({
  title,
  value,
  currency = false,
  suffix = "",
  note,
  pill,
  hero = false,
  onOpen,
  actionLabel,
}) {
  return (
    <DashCard
      as="article"
      lift
      compactMobile
      className={`flex min-h-[116px] flex-col sm:min-h-[132px] xl:min-h-[144px] ${hero ? "fy-hero" : ""}`}
    >
      <div className="flex items-start justify-between gap-1.5 sm:gap-2">
        <h2 className="text-[12.5px] font-medium leading-snug tracking-[-0.015em] sm:text-[15px] 2xl:text-[16px]">
          {title}
        </h2>
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            aria-label={actionLabel || `Open section from ${title}`}
            className={`fy-focus grid h-[26px] w-[26px] flex-none place-items-center rounded-full transition-[transform,background-color,color] duration-300 [transition-timing-function:cubic-bezier(.22,1,.36,1)] hover:rotate-45 sm:h-[34px] sm:w-[34px] ${hero
                ? "bg-[#f1f8f3] text-[var(--fy-950)] hover:bg-[var(--fy-400)]"
                : "shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-foreground hover:text-card"
              }`}
          >
            <ArrowUpRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
        ) : null}
      </div>
      <p className="mb-1.5 mt-auto truncate pt-2 text-[clamp(16px,4.6vw,21px)] font-semibold leading-none tracking-[-0.03em] tabular-nums sm:text-[28px] lg:text-[32px] 2xl:text-[36px]">
        <DashMetricNumber value={value} currency={currency} suffix={suffix} />
      </p>
      <p
        className={`flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[10.5px] sm:gap-x-2 sm:text-[12px] ${hero ? "text-[#b9e6cb]" : "text-muted-foreground"
          }`}
      >
        {pill ? (
          <span
            className={`inline-flex max-w-full items-center truncate rounded-[5px] px-1.5 py-0.5 text-[10px] font-semibold leading-none sm:text-[10.5px] ${hero
                ? "bg-white/15 text-white"
                : "bg-[var(--fy-soft)] text-[var(--fy-text)]"
              }`}
          >
            {pill}
          </span>
        ) : null}
        {note ? <span className="min-w-0 truncate">{note}</span> : null}
      </p>
    </DashCard>
  );
}

/**
 * Computes the 4 dashboard summary KPI cards strictly from:
 * - Admin / Accounts / User -> their Incentive section records
 * - Verifier / Partner / MD -> their My Requests table records
 */
export function computeRoleIncentiveSummary(incentives, currentUser) {
  const role = currentUser?.role || "User";
  const usesIncentiveSection =
    role === "Admin" || role === "Accounts" || role === "User";
  const records = usesIncentiveSection
    ? getIncentivesForUser(incentives, currentUser)
    : getRequestsForUser(incentives, currentUser);

  let approvedItems;
  let pendingItems;
  if (usesIncentiveSection) {
    approvedItems = records.filter(isPaidStage);
    pendingItems = records.filter(
      (item) => !isPaidStage(item) && !isDeclinedStage(item)
    );
  } else {
    approvedItems = [];
    pendingItems = [];
    for (const item of records) {
      const statusKey = getRequestFilterStatusKey(item, role, currentUser);
      if (statusKey === "approved") {
        approvedItems.push(item);
      } else if (statusKey === "pending") {
        pendingItems.push(item);
      }
    }
  }

  const roundMoney = (val) => Math.round(val * 100) / 100;
  const approvedReward = roundMoney(sumReward(approvedItems));
  const pendingReward = roundMoney(sumReward(pendingItems));

  return {
    targetSection: usesIncentiveSection ? "incentive" : "request",
    approvedCount: approvedItems.length,
    approvedReward,
    pendingCount: pendingItems.length,
    pendingReward,
    totalCount: approvedItems.length + pendingItems.length,
    totalReward: roundMoney(approvedReward + pendingReward),
  };
}

/**
 * Renders the standardized 4-card incentive summary layout across all role dashboards.
 */
export function DashIncentiveSummaryGrid({ summary, onGo }) {
  const target = summary.targetSection;
  const openSection = () => onGo?.(target);
  const sectionLabel = target === "request" ? "My Requests" : "Incentive ledger";

  return (
    <DashStatGrid>
      <DashStatCard
        hero
        title="Total Incentive Amount"
        value={summary.totalReward}
        currency
        note="Pending and approved amount"
        actionLabel={`Open ${sectionLabel}`}
        onOpen={openSection}
      />
      <DashStatCard
        title="Total Incentive"
        value={summary.totalCount}
        note="Pending and approved count"
        actionLabel={`Open ${sectionLabel}`}
        onOpen={openSection}
      />
      <DashStatCard
        title="Approved Incentive"
        value={summary.approvedReward}
        currency
        pill={`Count: ${summary.approvedCount}`}
        actionLabel={`View approved in ${sectionLabel}`}
        onOpen={openSection}
      />
      <DashStatCard
        title="Pending Incentive"
        value={summary.pendingReward}
        currency
        pill={`Count: ${summary.pendingCount}`}
        actionLabel={`View pending in ${sectionLabel}`}
        onOpen={openSection}
      />
    </DashStatGrid>
  );
}

/** Interactive pill or stacked capsule bar chart matching CredFlow's analytics visual style. */
export function DashBarChart({
  title,
  subtitle,
  items,
  valueFormatter = (v) => String(v),
  emptyHint = "Submit an incentive to populate breakdown metrics.",
  barVariant = "pill",
  showSegmentLegend = false,
  showTooltipItemLabel = true,
  clickToReveal = false,
}) {
  const cardRef = useRef(null);
  const barRefs = useRef([]);
  const tipRef = useRef(null);
  const [sel, setSel] = useState(() => (clickToReveal ? null : 0));
  const [hovered, setHovered] = useState(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);
  const id = useId();

  const getBarSegments = (bar) =>
    Array.isArray(bar?.segments) && bar.segments.length > 0 ? bar.segments : null;
  const getBarValue = (bar) => {
    const segs = getBarSegments(bar);
    if (!segs) return Math.max(0, Number(bar?.value || 0));
    return segs.reduce((sum, s) => sum + Math.max(0, Number(s?.value || 0)), 0);
  };

  const safeSel =
    sel !== null && items.length > 0 ? Math.min(sel, items.length - 1) : null;
  const activeIdx =
    hovered !== null && items.length > 0 ? Math.min(hovered, items.length - 1) : safeSel;
  const maxValue = items.reduce((m, it) => Math.max(m, getBarValue(it)), 0);
  const legendSegments = showSegmentLegend ? (getBarSegments(items.find(getBarSegments)) || []) : [];
  const isCapsuleVariant = barVariant === "capsule";
  const capsuleScaleMax = maxValue <= 2 ? 2 : maxValue % 2 === 0 ? maxValue : maxValue + 1;
  const yTicks = [capsuleScaleMax, capsuleScaleMax / 2, 0];

  useEffect(() => {
    if (!clickToReveal || safeSel === null) return;
    const onDocPointerDown = (event) => {
      if (cardRef.current && !cardRef.current.contains(event.target)) {
        setSel(null);
      }
    };
    document.addEventListener("pointerdown", onDocPointerDown);
    return () => document.removeEventListener("pointerdown", onDocPointerDown);
  }, [clickToReveal, safeSel]);

  useLayoutEffect(() => {
    if (isCapsuleVariant) return;
    const place = () => {
      const c = cardRef.current;
      const t = tipRef.current;
      const anchor = safeSel !== null ? barRefs.current[safeSel] : null;
      if (!c || !anchor || !t) return;
      const cr = c.getBoundingClientRect();
      const ar = anchor.getBoundingClientRect();
      const rawX = ar.left + ar.width / 2 - cr.left - t.offsetWidth / 2;
      const maxX = Math.max(8, cr.width - t.offsetWidth - 8);
      setPos({
        x: Math.min(Math.max(8, rawX), maxX),
        y: Math.max(8, ar.top - cr.top - t.offsetHeight - 10),
      });
    };
    place();
    const c = cardRef.current;
    if (!c) return;
    const ro = new ResizeObserver(place);
    ro.observe(c);
    return () => ro.disconnect();
  }, [safeSel, ready, items, isCapsuleVariant]);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 450);
    return () => window.clearTimeout(t);
  }, []);

  const handleBarActivate = (index) => {
    if (clickToReveal) {
      setSel((prev) => {
        if (prev === index) {
          setHovered(null);
          return null;
        }
        return index;
      });
    } else {
      setSel(index);
    }
  };

  const activeItem = safeSel !== null ? items[safeSel] : null;
  const activeSegments = activeItem ? getBarSegments(activeItem) : null;
  const activeNonZeroSegments = activeSegments
    ? activeSegments.filter((s) => Number(s?.value || 0) > 0)
    : [];
  const colCls =
    items.length === 6
      ? "grid-cols-6"
      : items.length === 4
        ? "grid-cols-4"
        : "grid-cols-5";

  return (
    <motion.section
      ref={(el) => {
        cardRef.current = el;
      }}
      variants={cardV}
      aria-labelledby={`${id}-h`}
      className="relative flex h-full min-w-0 flex-col rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)] sm:p-[18px] 2xl:p-5"
    >
      <div
        className={`flex flex-wrap items-start justify-between gap-2 ${
          isCapsuleVariant ? "border-b border-border/60 pb-3" : ""
        }`}
      >
        <div>
          <h2 id={`${id}-h`} className="text-[18px] font-medium tracking-[-0.02em]">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {maxValue === 0 && !isCapsuleVariant ? (
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            No activity yet
          </span>
        ) : legendSegments.length > 0 ? (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border/70 bg-muted/35 px-2.5 py-1 text-[11.5px] font-medium text-foreground/85">
            {legendSegments.map((seg) => (
              <span key={seg.key || seg.label} className="inline-flex items-center gap-1.5">
                <span aria-hidden="true" className={`size-2 rounded-full ${seg.dotClassName || ""}`} />
                {seg.label}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {isCapsuleVariant ? (
        <div className="relative my-auto flex items-start gap-2.5 pt-14 sm:gap-3.5 sm:pt-14">
          <div
            aria-hidden="true"
            className="flex h-[176px] w-5 flex-none flex-col justify-between text-right text-[11px] font-medium tabular-nums text-muted-foreground/75 sm:h-[192px] sm:w-6"
          >
            {yTicks.map((tick, idx) => (
              <span
                key={tick}
                className={`leading-none ${
                  idx === 0
                    ? ""
                    : idx === yTicks.length - 1
                      ? "translate-y-1"
                      : "-translate-y-1/2"
                }`}
              >
                {tick}
              </span>
            ))}
          </div>

          <div className="relative min-w-0 flex-1">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 flex h-[176px] flex-col justify-between sm:h-[192px]"
            >
              {yTicks.map((tick) => (
                <span key={tick} className="w-full border-t border-dashed border-border/75" />
              ))}
            </div>

            <ol className={`relative z-[1] grid gap-2 sm:gap-4 ${colCls}`}>
              {items.map((bar, i) => {
                const segs = getBarSegments(bar) || [];
                const approvedVal = Math.max(0, Number(segs[0]?.value || 0));
                const declinedVal = Math.max(0, Number(segs[1]?.value || 0));
                const totalVal = approvedVal + declinedVal;
                const totalPct =
                  capsuleScaleMax > 0 && totalVal > 0
                    ? Math.min(100, Math.max(18, Math.round((totalVal / capsuleScaleMax) * 100)))
                    : 0;
                const approvedInnerPct =
                  totalVal > 0 && approvedVal > 0
                    ? declinedVal > 0
                      ? Math.min(82, Math.max(22, Math.round((approvedVal / totalVal) * 100)))
                      : 100
                    : 0;
                const isSelected = activeIdx === i;
                const isPinned = safeSel === i;
                const ariaLabel = `${bar.label}: Approved ${approvedVal}, Declined ${declinedVal}`;

                return (
                  <li
                    key={bar.key || bar.label}
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "touch") setHovered(i);
                    }}
                    onPointerLeave={(event) => {
                      if (event.pointerType !== "touch") {
                        setHovered((prev) => (prev === i ? null : prev));
                      }
                    }}
                    className={`relative flex min-w-0 flex-col items-center gap-2.5 ${isSelected ? "z-20" : "z-[1]"}`}
                  >
                    <div className="relative h-[176px] w-9 sm:h-[192px] sm:w-11">
                      {isSelected ? (
                        <div
                          role="status"
                          aria-live="polite"
                          style={{ bottom: `calc(${totalPct}% + 10px)` }}
                          className="fy-stem pointer-events-none absolute left-1/2 z-30 -translate-x-1/2 rounded-[8px] border border-border bg-card px-2.5 py-1.5 text-[11.5px] font-semibold text-foreground shadow-[0_10px_24px_-8px_rgb(19_26_21/0.28)]"
                        >
                          <div className="flex flex-col items-start gap-0.5 whitespace-nowrap leading-tight">
                            <span className="inline-flex items-center gap-1.5">
                              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[var(--fy-700)]" />
                              <span>Approved: {approvedVal}</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <span aria-hidden="true" className="fy-sw-hatch size-2 shrink-0 rounded-full" />
                              <span>Declined: {declinedVal}</span>
                            </span>
                          </div>
                        </div>
                      ) : null}

                      <button
                        ref={(el) => {
                          barRefs.current[i] = el;
                        }}
                        type="button"
                        aria-label={ariaLabel}
                        aria-pressed={isPinned}
                        onClick={() => handleBarActivate(i)}
                        className={`fy-focus group relative h-full w-full cursor-pointer overflow-hidden rounded-full bg-muted/70 transition-shadow [-webkit-tap-highlight-color:transparent] ${
                          isSelected
                            ? "ring-2 ring-[var(--fy-600)]/65 ring-offset-2 ring-offset-card"
                            : "hover:ring-2 hover:ring-border hover:ring-offset-1 hover:ring-offset-card"
                        }`}
                      >
                        {totalPct > 0 ? (
                          <div
                            style={{ height: `${totalPct}%` }}
                            className="absolute inset-x-0 bottom-0 overflow-hidden rounded-full bg-card"
                          >
                            {declinedVal > 0 ? (
                              <motion.span
                                initial={{ y: "101%" }}
                                animate={{ y: "0%" }}
                                transition={{ duration: 0.75, ease: E_P4, delay: 0.1 + i * 0.05 }}
                                className="fy-hatch absolute inset-0 rounded-full transition-[filter] group-hover:brightness-105"
                              />
                            ) : null}
                            {approvedInnerPct > 0 ? (
                              <motion.span
                                initial={{ y: "101%" }}
                                animate={{ y: "0%" }}
                                transition={{ duration: 0.75, ease: E_P4, delay: 0.14 + i * 0.05 }}
                                style={{ height: `${approvedInnerPct}%` }}
                                className="absolute inset-x-0 bottom-0 z-[1] rounded-full bg-[var(--fy-700)] transition-[filter] group-hover:brightness-110"
                              />
                            ) : null}
                          </div>
                        ) : null}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleBarActivate(i)}
                      className={`max-w-full cursor-pointer truncate text-center text-[11px] sm:text-[12px] ${
                        isSelected ? "font-semibold text-foreground" : "font-medium text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {bar.shortLabel || bar.label}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      ) : (
        <ol className={`mt-8 grid min-h-[156px] flex-1 gap-1.5 sm:mt-6 sm:min-h-[168px] sm:gap-3 ${colCls}`}>
          {items.map((bar, i) => {
            const segs = getBarSegments(bar);
            const nonZeroSegs = segs ? segs.filter((s) => Number(s?.value || 0) > 0) : [];
            const val = getBarValue(bar);
            const heightPct =
              maxValue > 0
                ? Math.max(val > 0 ? (segs ? 24 : 22) : 12, Math.round((val / maxValue) * 100))
                : 16;
            const isSelected = safeSel === i;
            const ariaLabel = segs
              ? nonZeroSegs.length > 0
                ? `${bar.label}: ${nonZeroSegs.map((s) => `${s.label} ${s.value}`).join(", ")}`
                : `${bar.label}: ${valueFormatter(0)}`
              : `${bar.label}: ${valueFormatter(val)}`;

            return (
              <li key={bar.key || bar.label} className="grid min-w-0 grid-rows-[1fr_auto] gap-2">
                <button
                  ref={(el) => {
                    barRefs.current[i] = el;
                  }}
                  type="button"
                  aria-label={ariaLabel}
                  aria-pressed={isSelected}
                  onPointerEnter={clickToReveal ? undefined : () => setSel(i)}
                  onFocus={clickToReveal ? undefined : () => setSel(i)}
                  onClick={() => handleBarActivate(i)}
                  style={{ height: `${heightPct}%` }}
                  className="fy-focus group relative min-h-8 w-full self-end overflow-hidden rounded-full [-webkit-tap-highlight-color:transparent]"
                >
                  {val === 0 ? (
                    <motion.span
                      initial={{ y: "101%" }}
                      animate={{ y: "0%" }}
                      transition={{ duration: 0.85, ease: E_P4, delay: 0.15 + i * 0.05 }}
                      className="fy-hatch absolute inset-0 rounded-[inherit] opacity-65 transition-[filter] group-hover:brightness-110"
                    />
                  ) : segs ? (
                    <motion.span
                      initial={{ y: "101%" }}
                      animate={{ y: "0%" }}
                      transition={{ duration: 0.85, ease: E_P4, delay: 0.15 + i * 0.05 }}
                      className="absolute inset-0 flex flex-col-reverse overflow-hidden rounded-[inherit] transition-[filter] group-hover:brightness-110"
                    >
                      {nonZeroSegs.map((seg, segIdx) => (
                        <span
                          key={seg.key || seg.label}
                          style={{
                            height: `${(Number(seg.value || 0) / val) * 100}%`,
                            minHeight: nonZeroSegs.length > 1 ? "6px" : undefined,
                          }}
                          className={`w-full ${seg.barClassName || "bg-[var(--fy-700)]"} ${
                            segIdx > 0 ? "border-b-[1.5px] border-card/90" : ""
                          }`}
                        />
                      ))}
                    </motion.span>
                  ) : (
                    <motion.span
                      initial={{ y: "101%" }}
                      animate={{ y: "0%" }}
                      transition={{ duration: 0.85, ease: E_P4, delay: 0.15 + i * 0.05 }}
                      className={`absolute inset-0 rounded-[inherit] transition-[filter] group-hover:brightness-110 ${
                        bar.tone === "dark"
                          ? "bg-[var(--fy-strong)]"
                          : bar.tone === "light"
                            ? "bg-[var(--fy-400)]"
                            : bar.tone === "amber"
                              ? "bg-[var(--fy-amber)]"
                              : bar.tone === "rose"
                                ? "bg-[var(--fy-rose)]"
                                : "bg-[var(--fy-700)]"
                      }`}
                    />
                  )}
                </button>
                <span
                  aria-hidden="true"
                  className={`truncate text-center text-[10.5px] sm:text-[11.5px] ${
                    isSelected ? "font-semibold text-foreground" : "text-[var(--fy-faint)]"
                  }`}
                >
                  {bar.shortLabel || bar.label}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {maxValue === 0 ? (
        <p className="mt-2.5 text-center text-[12px] text-muted-foreground">{emptyHint}</p>
      ) : null}

      <AnimatePresence>
        {!isCapsuleVariant && activeItem ? (
          <motion.div
            key={activeItem.key || activeItem.label}
            ref={tipRef}
            aria-hidden="true"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{
              x: pos.x,
              y: pos.y,
              opacity: clickToReveal || ready ? 1 : 0,
              scale: clickToReveal || ready ? 1 : 0.9,
            }}
            exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.14 } }}
            transition={{
              x: { duration: 0.3, ease: E_OUT },
              y: { duration: 0.3, ease: E_OUT },
              opacity: { duration: 0.2 },
              scale: { type: "spring", bounce: 0, duration: 0.32 },
            }}
            className="fy-stem pointer-events-none absolute left-0 top-0 z-[2] max-w-[calc(100%-16px)] rounded-[7px] bg-card px-2.5 py-1 text-[11px] font-semibold shadow-[0_0_0_1px_var(--border),0_6px_16px_-8px_rgb(19_26_21/0.35)]"
          >
            {activeSegments ? (
              activeNonZeroSegments.length > 0 || !showTooltipItemLabel ? (
                <div className="flex flex-col items-start gap-0.5 whitespace-nowrap leading-tight">
                  {showTooltipItemLabel ? <span>{activeItem.label}</span> : null}
                  {(showTooltipItemLabel ? activeNonZeroSegments : activeSegments).map((seg) => (
                    <span key={seg.key || seg.label} className="inline-flex items-center gap-1.5">
                      <span aria-hidden="true" className={`size-1.5 shrink-0 rounded-full ${seg.dotClassName || ""}`} />
                      <span>
                        {seg.label}: {seg.value}
                      </span>
                    </span>
                  ))}
                </div>
              ) : (
                <span className="whitespace-nowrap">
                  {showTooltipItemLabel ? `${activeItem.label}: ` : ""}
                  {valueFormatter(0)}
                </span>
              )
            ) : (
              <span className="block truncate whitespace-nowrap">
                {showTooltipItemLabel ? `${activeItem.label}: ` : ""}
                {valueFormatter(getBarValue(activeItem))}
              </span>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </motion.section>
  );
}

/** Semicircular progress gauge matching CredFlow's Project Progress gauge. */
export function DashGauge({ title, subtitle, segments, primaryPercent = 0, centerLabel }) {
  const raw = useId();
  const pid = `fy-hatch-${raw.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const pct = useCountUpValue(primaryPercent, { duration: 1.05, delay: 0.25 });
  const total = segments.reduce((acc, s) => acc + Math.max(0, Number(s.value || 0)), 0);

  const { items: computedSegs } = segments.reduce(
    (acc, s) => {
      const len = total > 0 ? (Math.max(0, Number(s.value || 0)) / total) * 100 : 0;
      return {
        offset: acc.offset + len,
        items: [...acc.items, { ...s, len, off: -acc.offset }],
      };
    },
    { items: [], offset: 0 }
  );

  const D = "M32 120a98 98 0 0 1 196 0";

  return (
    <DashCard className="flex h-full flex-col" label={title}>
      <div>
        <h2 className="text-[18px] font-medium tracking-[-0.02em]">{title}</h2>
        {subtitle ? (
          <p className="mt-0.5 text-[12.5px] text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>

      <div className="@container relative mx-auto my-auto grid w-full max-w-[250px] place-items-end pt-3">
        <svg viewBox="0 0 260 142" className="h-auto w-full overflow-visible" aria-hidden="true">
          <defs>
            <pattern id={pid} patternUnits="userSpaceOnUse" width="8" height="8">
              <rect width="8" height="8" style={{ fill: "var(--card)" }} />
              <path
                d="M-2 2l4-4M0 8l8-8M6 10l4-4"
                style={{ stroke: "var(--fy-hatch)", strokeWidth: 2 }}
              />
            </pattern>
          </defs>
          <path
            d={D}
            pathLength={100}
            fill="none"
            strokeWidth={44}
            strokeLinecap="round"
            style={{ stroke: "var(--muted)" }}
          />
          {[...computedSegs].reverse().map((s, i) => (
            <motion.path
              key={s.key}
              d={D}
              pathLength={100}
              fill="none"
              strokeWidth={44}
              strokeLinecap="round"
              style={{ stroke: s.hatch ? `url(#${pid})` : s.stroke }}
              initial={{ strokeDasharray: "0 100", strokeDashoffset: 0, opacity: 0 }}
              animate={{
                strokeDasharray: `${s.len} 100`,
                strokeDashoffset: s.off,
                opacity: s.len < 0.5 ? 0 : 1,
              }}
              transition={{
                duration: 1.05,
                ease: E_INOUT,
                delay: 0.25 + (computedSegs.length - 1 - i) * 0.08,
              }}
            />
          ))}
        </svg>
        <p className="absolute inset-x-0 bottom-0 grid justify-items-center">
          <span className="text-[clamp(26px,17cqw,44px)] font-semibold leading-none tracking-[-0.05em]">
            {Math.round(pct)}%
          </span>
          <span className="mt-1 text-[clamp(11px,5cqw,13px)] text-muted-foreground">
            {centerLabel}
          </span>
        </p>
      </div>

      <ul className="mt-3 flex flex-wrap justify-center gap-x-3.5 gap-y-1.5 text-[12px] text-muted-foreground">
        {segments.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`h-3 w-3 rounded-full ${s.hatch ? "fy-sw-hatch" : ""}`}
              style={s.hatch ? undefined : { background: s.stroke }}
            />
            <span>
              {s.label} ({Number(s.value || 0)})
            </span>
          </li>
        ))}
      </ul>
    </DashCard>
  );
}

/** Interactive queue / recent activity list for role-specific dashboards. */
export function DashQueueCard({
  title,
  subtitle,
  badgeText,
  items,
  q,
  emptyTitle,
  emptyDesc,
  getBadge,
  renderMeta,
  onSelectItem,
  actionLabel = "Inspect",
  headerAction,
}) {
  return (
    <DashCard className="flex h-full flex-col" label={title}>
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 sm:justify-start">
            <h2 className="min-w-0 text-[16px] font-medium leading-snug tracking-[-0.02em] sm:text-[18px]">{title}</h2>
            {badgeText ? (
              <span className="shrink-0 whitespace-nowrap rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">
                {badgeText}
              </span>
            ) : null}
          </div>
          {subtitle ? (
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {headerAction || null}
      </div>

      {items.length > 0 ? (
        <ul className="fy-scroll mt-3.5 grid max-h-[296px] content-start gap-2.5 overflow-y-auto overscroll-contain pr-1">
          <AnimatePresence initial={false}>
            {items.map((item, i) => {
              const pill = getBadge(item);
              return (
                <motion.li
                  key={item.id}
                  layout="position"
                  custom={i}
                  variants={rowV}
                  exit={{ opacity: 0, x: 16, transition: { duration: 0.18 } }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectItem?.(item)}
                    className="fy-focus group flex w-full flex-col items-stretch gap-2 rounded-2xl border border-border/75 bg-muted/35 px-3.5 py-2.5 text-left transition-colors hover:border-[color-mix(in_srgb,var(--fy-600)_32%,var(--border))] hover:bg-[var(--fy-soft)]/55 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate text-[14px] font-semibold text-foreground">
                          <Highlight text={item.clientName || item.recipient || "Record"} q={q} />
                        </span>
                        {item.incentiveType ? (
                          <span className="rounded-md bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]">
                            <Highlight text={item.incentiveType} q={q} />
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-muted-foreground">
                        {renderMeta(item)}
                      </p>
                    </div>

                    <div className="flex flex-none items-center justify-between gap-2.5 border-t border-border/50 pt-2 sm:justify-end sm:border-t-0 sm:pt-0">
                      <div className="text-left sm:text-right">
                        <p className="text-[13.5px] font-semibold tabular-nums text-[var(--fy-text)]">
                          {formatINR(item.rewardAmount)}
                        </p>
                        {item.disbursedAmount || item.principalAmount ? (
                          <p className="text-[11px] tabular-nums text-muted-foreground">
                            {formatINR(item.disbursedAmount ?? item.principalAmount)}
                          </p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-2">
                        {pill ? (
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pill.cls}`}
                          >
                            {pill.text}
                          </span>
                        ) : null}
                        <span
                          aria-hidden="true"
                          title={actionLabel}
                          className="hidden size-7 place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors group-hover:border-[var(--fy-600)] group-hover:text-[var(--fy-text)] sm:grid"
                        >
                          <ArrowUpRight className="size-3.5" />
                        </span>
                      </div>
                    </div>
                  </button>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      ) : (
        <div className="my-auto flex flex-col items-center justify-center py-10 text-center">
          <p className="text-[14px] font-semibold text-foreground">
            {q ? "No matching records" : emptyTitle}
          </p>
          <p className="mt-1 max-w-xs text-[12.5px] text-muted-foreground">
            {q ? "Try adjusting your search filter above." : emptyDesc}
          </p>
        </div>
      )}
    </DashCard>
  );
}
