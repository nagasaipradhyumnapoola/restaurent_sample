import React from "react";

export function VegMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[3px] border-[1.5px] border-[#1E6B3E] bg-[#FBF6EA] p-[2px] print:border-[#15803D] print:bg-white ${className}`}
      role="img"
      aria-label="Vegetarian"
      title="100% Pure Vegetarian"
    >
      <span className="h-full w-full rounded-full bg-[#1E6B3E] print:bg-[#15803D]" />
    </span>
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
