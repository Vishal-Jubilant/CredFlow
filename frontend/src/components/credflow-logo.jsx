import { useId } from "react";

export function CredFlowLogo({ className = "" }) {
  const gradId = useId();
  return (
    <svg viewBox="0 0 36 36" className={className} fill="none" aria-hidden="true">
      <defs>
        <linearGradient
          id={gradId}
          x1="4"
          y1="2"
          x2="32"
          y2="34"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor="var(--fy-600)" />
          <stop offset="1" stopColor="var(--fy-950)" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="34" height="34" rx="10.5" fill={`url(#${gradId})`} />
      <rect
        x="1.5"
        y="1.5"
        width="33"
        height="33"
        rx="10"
        stroke="rgba(255,255,255,0.22)"
      />
      <path
        d="M9.5 15.5 C9.5 11.9 12.4 9 16 9 H24.5 C25.9 9 27 10.1 27 11.5 C27 12.9 25.9 14 24.5 14 H16 C15.2 14 14.5 14.7 14.5 15.5 V20.5 C14.5 21.9 13.4 23 12 23 C10.6 23 9.5 21.9 9.5 20.5 Z"
        fill="rgba(209, 250, 229, 0.58)"
      />
      <path
        d="M26.5 20.5 C26.5 24.1 23.6 27 20 27 H11.5 C10.1 27 9 25.9 9 24.5 C9 23.1 10.1 22 11.5 22 H20 C20.8 22 21.5 21.3 21.5 20.5 V15.5 C21.5 14.1 22.6 13 24 13 C25.4 13 26.5 14.1 26.5 15.5 Z"
        fill="#f6fcf8"
      />
    </svg>
  );
}
