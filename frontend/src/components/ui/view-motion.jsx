import { motion, useReducedMotion } from "motion/react";
import { cn } from "cn";

export const E_OUT = [0.22, 1, 0.36, 1];
export const E_P4 = [0.16, 1, 0.3, 1];
export const E_IN = [0.4, 0, 1, 1];
export const E_INOUT = [0.65, 0, 0.35, 1];

export const viewV = {
  hidden: { opacity: 0, y: -18 },
  show: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.48, ease: E_OUT, staggerChildren: 0.07, delayChildren: 0.12 },
  },
  exit: { opacity: 0, y: 14, transition: { duration: 0.22, ease: E_IN } },
};

export const cardV = {
  hidden: { opacity: 0, y: 36, scale: 0.985 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.85, ease: E_OUT } },
};

export const fileV = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: E_OUT } },
};

export const rowV = {
  hidden: { opacity: 0, x: 18 },
  show: (i) => ({
    opacity: 1,
    x: 0,
    transition: { duration: 0.55, ease: E_OUT, delay: 0.55 + i * 0.045 },
  }),
};

/** Character-by-character upward mask entrance used across main view headers. */
export function RiseTitle({ text, id, className = "", delay = 0.05 }) {
  const safeText = String(text || "");
  const words = safeText.split(" ");
  let n = 0;
  return (
    <h1
      id={id}
      aria-label={safeText}
      className={cn(
        "text-[28px] font-semibold leading-[1.1] tracking-[-0.035em] sm:text-[32px] xl:text-[34px] 2xl:text-[38px]",
        className
      )}
    >
      {words.map((w, wi) => (
        <span key={wi}>
          {wi > 0 ? " " : null}
          <span
            aria-hidden="true"
            className="-mb-[0.08em] inline-block overflow-hidden pb-[0.08em] align-top"
          >
            {[...w].map((c, ci) => {
              const i = n++;
              return (
                <motion.span
                  key={ci}
                  className="inline-block"
                  initial={{ y: "115%" }}
                  animate={{ y: "0%" }}
                  transition={{ duration: 0.85, ease: E_P4, delay: delay + i * 0.024 }}
                >
                  {c}
                </motion.span>
              );
            })}
          </span>
        </span>
      ))}
    </h1>
  );
}

/** Highlight substring matches cleanly across searchable table cells. */
export function Highlight({ text, q }) {
  const str = String(text ?? "");
  if (!q) return <>{str}</>;
  const i = str.toLowerCase().indexOf(q);
  if (i < 0) return <>{str}</>;
  return (
    <>
      {str.slice(0, i)}
      <mark>{str.slice(i, i + q.length)}</mark>
      {str.slice(i + q.length)}
    </>
  );
}

/** Primary and secondary view-header action button with crisp sheen hover and tactile press motion. */
export function Magnetic({ children, className = "", onClick, label, size = "default" }) {
  const reduce = useReducedMotion();
  const compact = size === "sm";
  return (
    <motion.button
      type="button"
      aria-label={label}
      onClick={onClick}
      whileTap={reduce ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.14, ease: E_OUT }}
      className={cn(
        compact
          ? "group fy-focus relative inline-flex h-9 items-center justify-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full px-4 text-[13px] font-medium transition-[background-color,box-shadow,filter,color] duration-200 hover:brightness-[1.06] hover:shadow-[0_10px_24px_-10px_color-mix(in_srgb,var(--fy-950)_48%,transparent)] sm:h-9 sm:gap-1.5 sm:px-4 sm:text-[13px] 2xl:h-9 2xl:px-4"
          : "group fy-focus relative inline-flex h-10 items-center justify-center gap-2 overflow-hidden whitespace-nowrap rounded-full px-4 text-[14px] font-medium transition-[background-color,box-shadow,filter,color] duration-200 hover:brightness-[1.06] hover:shadow-[0_10px_24px_-10px_color-mix(in_srgb,var(--fy-950)_48%,transparent)] sm:h-11 sm:gap-2.5 sm:px-5 sm:text-[15px] 2xl:h-12 2xl:px-6",
        className
      )}
    >
      {reduce ? null : (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 -left-full w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-500 ease-out group-hover:translate-x-[320%]"
        />
      )}
      <span className={`relative inline-flex items-center ${compact ? "gap-1.5" : "gap-2 sm:gap-2.5"}`}>
        {children}
      </span>
    </motion.button>
  );
}
