import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { formatApprovalDateTime, formatNumericDate } from "@/lib/workflow";

const fmtStepTime = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
});

/**
 * Formats an ISO timestamp as compact `DD-MM-YYYY, h:mm AM/PM` matching workflow timestamps.
 */
export function formatCompactStepTime(isoDate) {
  if (!isoDate) return "—";
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "—";
  return `${formatNumericDate(d)}, ${fmtStepTime.format(d)}`;
}

const STEP_STATUS_BADGE = {
  admin: {
    label: "Submitted",
    cls: "border-[color-mix(in_srgb,var(--fy-600)_32%,var(--border))] bg-[var(--fy-soft)] text-[var(--fy-text)]",
  },
  completed: {
    label: "Approved",
    cls: "border-[color-mix(in_srgb,var(--fy-600)_32%,var(--border))] bg-[var(--fy-soft)] text-[var(--fy-text)]",
  },
  active: {
    label: "Pending",
    cls: "border-[color-mix(in_srgb,var(--fy-amber)_34%,var(--border))] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
  },
  declined: {
    label: "Declined",
    cls: "border-[color-mix(in_srgb,var(--fy-rose)_34%,var(--border))] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
  },
  waiting: {
    label: "Queued",
    cls: "border-border bg-muted/65 text-muted-foreground",
  },
  halted: {
    label: "Halted",
    cls: "border-border bg-muted/65 text-muted-foreground",
  },
};

/**
 * Derives status metadata and Created/Received/Responded timestamps for a workflow node.
 */
export function computeWorkflowStepTimestamps(step, fullTimeline = [], record) {
  const isAdminStep = step?.key === "admin";
  const isCompleted = step?.state === "completed";
  const isActive = step?.state === "active";
  const isDeclined = step?.state === "declined";
  const isQueuedOrHalted = step?.state === "waiting" || step?.state === "halted";

  const fullStepIndex = fullTimeline.findIndex((s) => s.key === step?.key);
  const previousActionTime =
    fullStepIndex > 0
      ? [...fullTimeline.slice(0, fullStepIndex)]
        .reverse()
        .find((s) => s.timestamp)?.timestamp ?? null
      : null;
  const nextActionTime =
    fullStepIndex >= 0
      ? fullTimeline.slice(fullStepIndex + 1).find((s) => s.timestamp)?.timestamp ?? null
      : null;

  const receivedTimestamp = isAdminStep
    ? step?.timestamp || record?.approval?.createdAt || null
    : isQueuedOrHalted
      ? null
      : step?.key === "verifier"
        ? record?.approval?.sentToVerifierAt ||
        previousActionTime ||
        record?.approval?.createdAt ||
        null
        : previousActionTime || record?.approval?.createdAt || null;

  const responseTimestamp = isAdminStep
    ? null
    : isCompleted || isDeclined
      ? step?.timestamp ||
      nextActionTime ||
      record?.approval?.updatedAt ||
      record?.updatedAt ||
      record?.paidAt ||
      previousActionTime ||
      record?.approval?.createdAt ||
      null
      : null;

  const statusBadge = isAdminStep
    ? STEP_STATUS_BADGE.admin
    : STEP_STATUS_BADGE[step?.state] ?? STEP_STATUS_BADGE.waiting;

  return {
    isAdminStep,
    isCompleted,
    isActive,
    isDeclined,
    isQueuedOrHalted,
    receivedTimestamp,
    responseTimestamp,
    receivedText: formatCompactStepTime(receivedTimestamp),
    respondText: formatCompactStepTime(responseTimestamp),
    receivedTitle: formatApprovalDateTime(receivedTimestamp),
    respondTitle: formatApprovalDateTime(responseTimestamp),
    statusLabel: statusBadge.label,
    statusBadgeCls: statusBadge.cls,
  };
}

/**
 * Wraps a workflow profile icon with an unclipped portal hover/focus box
 * displaying the node's actor, status, and Created/Received/Responded timestamps.
 */
export function WorkflowNodeHoverTrigger({
  step,
  stepMeta,
  children,
}) {
  const [anchor, setAnchor] = useState(null);
  const triggerRef = useRef(null);

  const openBox = (target, sticky = false) => {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const viewportWidth = window.innerWidth || 1280;
    const halfBox = Math.min(124, Math.max(90, (viewportWidth - 24) / 2));
    const centerX = rect.left + rect.width / 2;
    const clampedX = Math.max(halfBox + 12, Math.min(viewportWidth - halfBox - 12, centerX));
    const placeBelow = rect.top < 140;
    setAnchor({
      top: placeBelow ? rect.bottom + 10 : rect.top - 10,
      left: clampedX,
      arrowOffset: centerX - clampedX,
      placeBelow,
      sticky,
      container: target.closest(".fy-root") ?? document.body,
    });
  };

  const closeBox = () => setAnchor(null);

  useEffect(() => {
    if (!anchor?.sticky) return undefined;
    const onOutsideDown = (event) => {
      if (!triggerRef.current?.contains(event.target)) {
        setAnchor(null);
      }
    };
    const onScrollOrResize = () => setAnchor(null);
    document.addEventListener("pointerdown", onOutsideDown);
    window.addEventListener("resize", onScrollOrResize);
    return () => {
      document.removeEventListener("pointerdown", onOutsideDown);
      window.removeEventListener("resize", onScrollOrResize);
    };
  }, [anchor?.sticky]);

  const primaryLabel = stepMeta.isAdminStep ? "Created" : "Received";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onMouseEnter={(e) => openBox(e.currentTarget, false)}
        onMouseLeave={() => {
          if (!anchor?.sticky) closeBox();
        }}
        onFocus={(e) => openBox(e.currentTarget, false)}
        onBlur={() => {
          if (!anchor?.sticky) closeBox();
        }}
        onClick={(e) => {
          if (anchor?.sticky) {
            closeBox();
          } else {
            openBox(e.currentTarget, true);
          }
        }}
        aria-label={`${step.actorName} (${step.role}) — ${stepMeta.statusLabel}`}
        className="group relative inline-flex cursor-pointer items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {children}
      </button>

      {anchor && anchor.container
        ? createPortal(
          <div
            role="tooltip"
            style={{
              top: `${anchor.top}px`,
              left: `${anchor.left}px`,
              transform: anchor.placeBelow ? "translate(-50%, 0)" : "translate(-50%, -100%)",
            }}
            className="pointer-events-none fixed z-[120] w-[min(248px,calc(100vw-24px))] rounded-xl border border-border/90 bg-popover px-3.5 py-2.5 text-left text-popover-foreground shadow-[var(--fy-pop)]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[12px] font-semibold leading-tight text-foreground">
                  {step.actorName}
                </p>
                <p className="truncate text-[10.5px] font-medium text-muted-foreground">
                  {step.role}
                </p>
              </div>
              <span
                className={`inline-flex flex-none items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold ${stepMeta.statusBadgeCls}`}
              >
                {stepMeta.statusLabel}
              </span>
            </div>

            {!stepMeta.isQueuedOrHalted && stepMeta.receivedTimestamp ? (
              <dl className="mt-2 space-y-1 border-t border-border/60 pt-2 text-[11px] leading-tight">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-muted-foreground">{primaryLabel}</dt>
                  <dd>
                    <time
                      dateTime={stepMeta.receivedTimestamp}
                      title={stepMeta.receivedTitle}
                      className="whitespace-nowrap font-medium tabular-nums text-foreground/90"
                    >
                      {stepMeta.receivedText}
                    </time>
                  </dd>
                </div>

                {!stepMeta.isAdminStep ? (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-muted-foreground">Responded</dt>
                    <dd className="whitespace-nowrap font-medium tabular-nums">
                      {stepMeta.responseTimestamp ? (
                        <time
                          dateTime={stepMeta.responseTimestamp}
                          title={stepMeta.respondTitle}
                          className="text-foreground/90"
                        >
                          {stepMeta.respondText}
                        </time>
                      ) : (
                        <span className="text-[var(--fy-amber)]">Awaiting action</span>
                      )}
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="mt-2 border-t border-border/60 pt-2 text-[11px] leading-tight text-muted-foreground">
                {step.state === "halted"
                  ? "Halted after earlier decline"
                  : "Awaiting previous approval"}
              </p>
            )}

            <span
              aria-hidden="true"
              style={{ left: `calc(50% + ${anchor.arrowOffset}px)` }}
              className={`absolute size-2.5 -translate-x-1/2 rotate-45 bg-popover ${anchor.placeBelow
                  ? "-top-[5px] border-l border-t border-border/90"
                  : "-bottom-[5px] border-r border-b border-border/90"
                }`}
            />
          </div>,
          anchor.container
        )
        : null}
    </>
  );
}
