import React from "react";

export function VegMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[3px] border-[1.5px] border-[#22C55E] bg-[#0B1F13] p-[2px] print:bg-white print:border-[#15803D] ${className}`}
      role="img"
      aria-label="Vegetarian"
      title="100% Pure Vegetarian"
    >
      <span className="h-full w-full rounded-full bg-[#22C55E] print:bg-[#15803D]" />
    </span>
  );
}

/**
 * Minimal South-Indian Kolam geometric hairline divider for subtle cultural craft.
 */
export function KolamDivider({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`} aria-hidden="true">
      <div className="h-px flex-1 bg-gradient-to-r from-transparent via-white/12 to-white/15" />
      <svg
        viewBox="0 0 36 16"
        fill="none"
        className="h-3.5 w-8 shrink-0 text-[#E5A93C]/70"
      >
        <path
          d="M18 1.5L23 8L18 14.5L13 8L18 1.5Z"
          stroke="currentColor"
          strokeWidth="1.1"
        />
        <circle cx="18" cy="8" r="1.5" fill="currentColor" />
        <path
          d="M6 8H10.5M25.5 8H30"
          stroke="currentColor"
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <circle cx="3.5" cy="8" r="1" fill="currentColor" opacity="0.65" />
        <circle cx="32.5" cy="8" r="1" fill="currentColor" opacity="0.65" />
      </svg>
      <div className="h-px flex-1 bg-gradient-to-l from-transparent via-white/12 to-white/15" />
    </div>
  );
}

export function formatRupees(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}
