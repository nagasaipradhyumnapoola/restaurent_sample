import React from "react";

export function VegMark({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-[3px] border-[1.5px] border-[#D4D4D8] bg-[#18181B] p-[2px] print:border-[#09090B] print:bg-white ${className}`}
      role="img"
      aria-label="Vegetarian"
      title="Pure Vegetarian"
    >
      <span className="h-full w-full rounded-full bg-[#FAFAFA] print:bg-[#09090B]" />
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
