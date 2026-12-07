import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { AnimatePresence, animate, motion, useReducedMotion } from "motion/react";
import { E_INOUT, E_OUT, E_P4, Highlight, RiseTitle, cardV, fileV, rowV } from "@/components/ui/view-motion";
import { APPROVAL_STAGES, formatNumericDate } from "@/lib/workflow";

export function getFirstName(user) {
  const clean = String(user?.name || "").trim();
  if (!clean) return user?.role || "Member";
  return clean.split(/\s+/)[0] || clean;
}

export const COMPANY_CODES = ["JC", "ASQ", "ACE", "SS", "NA"];

export const INCENTIVE_TYPE_LIST = [
  "Fresh - Own",
  "Fresh - Partner",
  "Ardent",
  "Renewal",
  "Daily Int",
];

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
          <motion.p variants={fileV} className="mt-1.5 text-muted-foreground">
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
export function DashCard({ children, className = "", label, lift = false, as = "section" }) {
  const Comp = as === "article" ? motion.article : motion.section;
  return (
    <Comp
      variants={cardV}
      aria-label={label}
      whileHover={lift ? { y: -4, transition: { duration: 0.45, ease: E_OUT } } : undefined}
      className={`relative min-w-0 rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)] sm:p-[18px] 2xl:p-5 ${className}`}
    >
      {children}
    </Comp>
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
      className={`flex min-h-[132px] flex-col xl:min-h-[144px] ${hero ? "fy-hero" : ""}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-[13.5px] font-medium tracking-[-0.015em] sm:text-[15px] 2xl:text-[16px]">
          {title}
        </h2>
        {onOpen ? (
          <button
            type="button"
            onClick={onOpen}
            aria-label={actionLabel || `Open section from ${title}`}
            className={`fy-focus grid h-[30px] w-[30px] flex-none place-items-center rounded-full transition-[transform,background-color,color] duration-300 [transition-timing-function:cubic-bezier(.22,1,.36,1)] hover:rotate-45 sm:h-[34px] sm:w-[34px] ${hero
                ? "bg-[#f1f8f3] text-[var(--fy-950)] hover:bg-[var(--fy-400)]"
                : "shadow-[inset_0_0_0_1.5px_currentColor] hover:bg-foreground hover:text-card"
              }`}
          >
            <ArrowUpRight className="h-4 w-4" />
          </button>
        ) : null}
      </div>
      <p className="mb-1.5 mt-auto truncate pt-2 text-[26px] font-semibold leading-none tracking-[-0.04em] tabular-nums sm:text-[30px] lg:text-[32px] 2xl:text-[36px]">
        <DashMetricNumber value={value} currency={currency} suffix={suffix} />
      </p>
      <p
        className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] sm:text-[12px] ${hero ? "text-[#b9e6cb]" : "text-muted-foreground"
          }`}
      >
        {pill ? (
          <span
            className={`inline-flex items-center rounded-[5px] px-1.5 py-0.5 text-[10.5px] font-semibold leading-none ${hero
                ? "bg-white/15 text-white"
                : "bg-[var(--fy-soft)] text-[var(--fy-text)]"
              }`}
          >
            {pill}
          </span>
        ) : null}
        <span className="min-w-0 truncate">{note}</span>
      </p>
    </DashCard>
  );
}

/** Interactive pill-bar chart matching CredFlow's analytics visual style. */
export function DashBarChart({
  title,
  subtitle,
  items,
  valueFormatter = (v) => String(v),
  emptyHint = "Submit an incentive to populate breakdown metrics.",
}) {
  const cardRef = useRef(null);
  const barRefs = useRef([]);
  const tipRef = useRef(null);
  const [sel, setSel] = useState(0);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);
  const id = useId();

  const safeSel = items.length > 0 ? Math.min(sel, items.length - 1) : 0;
  const maxValue = items.reduce((m, it) => Math.max(m, Number(it.value || 0)), 0);

  useLayoutEffect(() => {
    const place = () => {
      const c = cardRef.current;
      const b = barRefs.current[safeSel];
      const t = tipRef.current;
      if (!c || !b || !t) return;
      const cr = c.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      const rawX = br.left + br.width / 2 - cr.left - t.offsetWidth / 2;
      const maxX = Math.max(8, cr.width - t.offsetWidth - 8);
      setPos({
        x: Math.min(Math.max(8, rawX), maxX),
        y: br.top - cr.top - t.offsetHeight - 10,
      });
    };
    place();
    const c = cardRef.current;
    if (!c) return;
    const ro = new ResizeObserver(place);
    ro.observe(c);
    return () => ro.disconnect();
  }, [safeSel, ready, items]);

  useEffect(() => {
    const t = window.setTimeout(() => setReady(true), 450);
    return () => window.clearTimeout(t);
  }, []);

  const activeItem = items[safeSel];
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
      className="relative flex min-w-0 flex-col rounded-[20px] bg-card p-4 shadow-[var(--fy-shadow)] sm:p-[18px] 2xl:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 id={`${id}-h`} className="text-[18px] font-medium tracking-[-0.02em]">
            {title}
          </h2>
          {subtitle ? (
            <p className="mt-0.5 text-[12.5px] text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
        {maxValue === 0 ? (
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            No activity yet
          </span>
        ) : null}
      </div>

      <ol
        className={`mt-8 grid min-h-[156px] flex-1 gap-1.5 sm:mt-6 sm:min-h-[168px] sm:gap-3 ${colCls}`}
      >
        {items.map((bar, i) => {
          const val = Number(bar.value || 0);
          const heightPct = maxValue > 0 ? Math.max(val > 0 ? 22 : 12, Math.round((val / maxValue) * 100)) : 16;
          const isSelected = safeSel === i;
          return (
            <li key={bar.key || bar.label} className="grid min-w-0 grid-rows-[1fr_auto] gap-2">
              <button
                ref={(el) => {
                  barRefs.current[i] = el;
                }}
                type="button"
                aria-label={`${bar.label}: ${valueFormatter(val)}`}
                aria-pressed={isSelected}
                onPointerEnter={() => setSel(i)}
                onFocus={() => setSel(i)}
                onClick={() => setSel(i)}
                style={{ height: `${heightPct}%` }}
                className="fy-focus relative min-h-8 w-full self-end overflow-hidden rounded-full [-webkit-tap-highlight-color:transparent]"
              >
                <motion.span
                  initial={{ y: "101%" }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 0.85, ease: E_P4, delay: 0.15 + i * 0.05 }}
                  className={`absolute inset-0 rounded-[inherit] transition-[filter] hover:brightness-110 ${val === 0
                      ? "fy-hatch opacity-65"
                      : bar.tone === "dark"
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
              </button>
              <span
                aria-hidden="true"
                className={`truncate text-center text-[10.5px] sm:text-[11.5px] ${isSelected ? "font-semibold text-foreground" : "text-[var(--fy-faint)]"
                  }`}
              >
                {bar.shortLabel || bar.label}
              </span>
            </li>
          );
        })}
      </ol>

      {maxValue === 0 ? (
        <p className="mt-2 text-center text-[12px] text-muted-foreground">{emptyHint}</p>
      ) : null}

      {activeItem ? (
        <motion.div
          ref={tipRef}
          aria-hidden="true"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{
            x: pos.x,
            y: pos.y,
            opacity: ready ? 1 : 0,
            scale: ready ? 1 : 0.85,
          }}
          transition={{
            x: { duration: 0.38, ease: E_OUT },
            y: { duration: 0.38, ease: E_OUT },
            opacity: { duration: 0.25 },
            scale: { type: "spring", bounce: 0, duration: 0.38 },
          }}
          className="fy-stem pointer-events-none absolute left-0 top-0 z-[2] whitespace-nowrap rounded-[7px] bg-card px-2.5 py-[3px] text-[11px] font-semibold shadow-[0_0_0_1px_var(--border),0_6px_16px_-8px_rgb(19_26_21/0.35)]"
        >
          {activeItem.label}: {valueFormatter(Number(activeItem.value || 0))}
        </motion.div>
      ) : null}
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
    <DashCard className="flex flex-col" label={title}>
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
    <DashCard className="flex flex-col" label={title}>
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-[18px] font-medium tracking-[-0.02em]">{title}</h2>
            {badgeText ? (
              <span className="rounded-full bg-[var(--fy-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fy-text)]">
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
