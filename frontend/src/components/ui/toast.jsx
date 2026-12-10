import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CircleAlert, CircleCheck, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";

const DEFAULT_DURATION = 4200;

const TOAST_VARIANTS = {
  success: {
    icon: CircleCheck,
    border: "border-[color-mix(in_srgb,var(--fy-600)_28%,var(--border))]",
    iconWrap:
      "border-[color-mix(in_srgb,var(--fy-600)_24%,transparent)] bg-[var(--fy-soft)] text-[var(--fy-text)]",
    bar: "bg-[var(--fy-600)]",
  },
  error: {
    icon: CircleAlert,
    border: "border-[color-mix(in_srgb,var(--fy-rose)_30%,var(--border))]",
    iconWrap:
      "border-[color-mix(in_srgb,var(--fy-rose)_26%,transparent)] bg-[var(--fy-rose-bg)] text-[var(--fy-rose)]",
    bar: "bg-[var(--fy-rose)]",
  },
  warning: {
    icon: AlertTriangle,
    border: "border-[color-mix(in_srgb,var(--fy-amber)_30%,var(--border))]",
    iconWrap:
      "border-[color-mix(in_srgb,var(--fy-amber)_26%,transparent)] bg-[var(--fy-amber-bg)] text-[var(--fy-amber)]",
    bar: "bg-[var(--fy-amber)]",
  },
  info: {
    icon: Info,
    border: "border-border",
    iconWrap: "border-border/80 bg-muted text-foreground/80",
    bar: "bg-foreground/30",
  },
};

/**
 * Normalizes either a plain string or structured toast payload into a toast item.
 */
export function normalizeToastPayload(input, id) {
  if (typeof input === "string") {
    return {
      id,
      title: input,
      description: "",
      variant: "success",
      duration: DEFAULT_DURATION,
    };
  }
  const variant = TOAST_VARIANTS[input?.variant] ? input.variant : "success";
  return {
    id,
    title: input?.title || input?.msg || "Notification",
    description: input?.description || "",
    variant,
    duration: typeof input?.duration === "number" ? input.duration : DEFAULT_DURATION,
  };
}

function ToastCard({ toast, onDismiss }) {
  const [paused, setPaused] = useState(false);
  const duration = toast.duration ?? DEFAULT_DURATION;
  const remainingRef = useRef(duration);
  const meta = TOAST_VARIANTS[toast.variant] ?? TOAST_VARIANTS.success;
  const Icon = meta.icon;

  useEffect(() => {
    if (paused || duration <= 0) return;
    const startedAt = performance.now();
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, remainingRef.current);
    return () => {
      remainingRef.current = Math.max(
        0,
        remainingRef.current - (performance.now() - startedAt)
      );
      window.clearTimeout(timer);
    };
  }, [paused, duration, toast.id, onDismiss]);

  return (
    <motion.div
      layout="position"
      role={toast.variant === "error" ? "alert" : "status"}
      initial={{ opacity: 0, y: 16, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{
        opacity: 0,
        y: 8,
        scale: 0.96,
        transition: { duration: 0.16, ease: [0.4, 0, 1, 1] },
      }}
      transition={{ type: "spring", stiffness: 460, damping: 34 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={cn(
        "pointer-events-auto relative w-full overflow-hidden rounded-[14px] border bg-card/98 text-card-foreground backdrop-blur-xl sm:w-[368px]",
        "shadow-[0_18px_42px_-12px_rgb(13_24_17/0.22),0_4px_12px_-2px_rgb(13_24_17/0.08)]",
        "dark:shadow-[0_22px_50px_-14px_rgb(0_0_0/0.68),0_0_0_1px_var(--border)]",
        meta.border
      )}
    >
      <div className="flex items-start gap-3 px-3.5 py-3">
        <span
          className={cn(
            "mt-0.5 grid size-8 flex-none place-items-center rounded-[10px] border",
            meta.iconWrap
          )}
        >
          <Icon className="size-4" strokeWidth={2.1} />
        </span>

        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-[13.5px] font-semibold leading-snug tracking-[-0.015em] text-foreground">
            {toast.title}
          </p>
          {toast.description ? (
            <p className="mt-0.5 text-[12.5px] leading-[1.45] text-muted-foreground">
              {toast.description}
            </p>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          aria-label="Dismiss notification"
          className="fy-focus -mr-1 -mt-0.5 inline-flex size-6 flex-none items-center justify-center rounded-md text-muted-foreground/75 transition-colors hover:bg-muted hover:text-foreground"
        >
          <X className="size-3.5" strokeWidth={2} />
        </button>
      </div>

      {duration > 0 ? (
        <div aria-hidden="true" className="h-[2px] w-full bg-border/45">
          <div
            className={cn("h-full w-full origin-left opacity-75", meta.bar)}
            style={{
              animation: `fy-toast-progress ${duration}ms linear forwards`,
              animationPlayState: paused ? "paused" : "running",
            }}
          />
        </div>
      ) : null}
    </motion.div>
  );
}

/**
 * Shadcn/Sonner-style toast viewport supporting stacked notifications and hover-pause.
 */
export function Toaster({ toasts, onDismiss, className }) {
  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className={cn(
        "pointer-events-none fixed inset-x-3 bottom-[calc(82px+env(safe-area-inset-bottom))] z-[90] flex flex-col items-end gap-2.5 sm:inset-x-auto sm:right-6 lg:bottom-6",
        className
      )}
    >
      <AnimatePresence initial={false} mode="popLayout">
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={onDismiss} />
        ))}
      </AnimatePresence>
    </div>
  );
}
