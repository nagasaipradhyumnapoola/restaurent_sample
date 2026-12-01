"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Info,
  Printer,
  Receipt,
  Store,
} from "lucide-react";
import { formatRupees } from "@/components/VegMark";
import type { CustomerSessionData } from "@/types/dining";

interface Props {
  data: CustomerSessionData;
  onRequestBill: (
    mode: "printed" | "final",
    acknowledgePendingOrders?: boolean
  ) => Promise<{ ok: boolean; code?: string; error?: string; pendingOrderCount?: number }>;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cash: "Cash at counter",
  counter_upi: "UPI at billing counter",
  counter_card: "Card at billing counter",
  other_offline: "Offline counter settlement",
};

export function BillTab({ data, onRequestBill }: Props) {
  const { bill, restaurant, session } = data;
  const [busyMode, setBusyMode] = useState<"printed" | "final" | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [pendingWarnCount, setPendingWarnCount] = useState<number | null>(null);

  async function triggerBillRequest(mode: "printed" | "final", acknowledgePending = false) {
    setMessage(null);
    setBusyMode(mode);
    try {
      const res = await onRequestBill(mode, acknowledgePending);
      if (!res.ok) {
        if (res.code === "PENDING_ORDERS_EXIST") {
          setPendingWarnCount(res.pendingOrderCount ?? 1);
          return;
        }
        setMessage({ type: "err", text: res.error ?? "Unable to send bill request." });
        return;
      }
      setPendingWarnCount(null);
      setMessage({
        type: "ok",
        text:
          mode === "printed"
            ? "Printed bill request sent to the counter."
            : "Final bill requested. Please settle at the Classic Foods billing counter.",
      });
    } finally {
      setBusyMode(null);
    }
  }

  function downloadReceiptText() {
    const lines = [
      `${restaurant.name} — ${restaurant.branch.name}`,
      `${restaurant.branch.addressLine}, ${restaurant.branch.city} ${restaurant.branch.postalCode}`,
      `Bill No: ${bill.billNumber}   |   ${session.tableLabel}`,
      `Status: ${bill.status.toUpperCase()}`,
      "----------------------------------------",
      ...bill.confirmedLines.map(
        (l) =>
          `${l.effectiveQuantity}x ${l.displayName}${l.variantName ? ` (${l.variantName})` : ""}  ${formatRupees(l.lineTotalPaise)}`
      ),
      "----------------------------------------",
      `Subtotal: ${formatRupees(bill.subtotalPaise)}`,
      ...(bill.discountPaise > 0 ? [`Discount: -${formatRupees(bill.discountPaise)}`] : []),
      `${restaurant.settings.taxLabel}: ${formatRupees(bill.taxPaise)}`,
      `Grand Total: ${formatRupees(bill.totalPaise)}`,
      ...(bill.settlement
        ? [
            `Paid via: ${PAYMENT_METHOD_LABELS[bill.settlement.paymentMethod] ?? bill.settlement.paymentMethod}`,
            `Settled at: ${bill.settlement.settledAt}`,
          ]
        : ["Pay at counter after dining."]),
      "----------------------------------------",
      "Powered by Table Assiisst",
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${bill.billNumber}-classic-foods-receipt.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const isSettled = bill.status === "settled" && Boolean(bill.settlement);

  return (
    <div className="space-y-6 pb-6">
      {/* Editorial Bill Masthead */}
      <section className="border-b border-[#E8E2D5] pb-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C5850]">
              {session.tableLabel} · Bill {bill.billNumber}
            </p>
            <h2 className="font-display mt-1.5 text-4xl font-semibold tabular-nums tracking-tight text-[#24231F]">
              {formatRupees(bill.totalPaise)}
            </h2>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              isSettled
                ? "text-[#2E6B47]"
                : bill.status === "final_requested" || bill.status === "finalised"
                  ? "text-[#92400E]"
                  : "text-[#5C5850]"
            }`}
          >
            {isSettled ? (
              <>
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Paid &amp; Settled</span>
              </>
            ) : bill.status === "final_requested" ? (
              <>
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>Final bill requested</span>
              </>
            ) : bill.status === "finalised" ? (
              <>
                <Receipt className="h-4 w-4" aria-hidden="true" />
                <span>Finalised · Pay at counter</span>
              </>
            ) : (
              <span>Running table bill</span>
            )}
          </span>
        </div>

        <p className="mt-2 text-xs text-[#5C5850]">
          Includes all accepted dishes for {session.tableLabel}. Rejected or cancelled items are
          excluded.
        </p>
      </section>

      {message && !isSettled && (
        <div
          role={message.type === "err" ? "alert" : "status"}
          className={`flex items-start gap-2 text-sm font-medium ${
            message.type === "err" ? "text-[#A33D27]" : "text-[#2E6B47]"
          }`}
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{message.text}</span>
        </div>
      )}

      {pendingWarnCount !== null && (
        <div role="alert" className="border-l-2 border-[#B45309] pl-4 text-sm text-[#92400E]">
          <p className="font-semibold">
            {pendingWarnCount} order round{pendingWarnCount > 1 ? "s are" : " is"} still awaiting
            staff approval
          </p>
          <p className="mt-1 text-xs text-[#5C5850]">
            Pending dishes are not yet in your confirmed bill. Request the final bill anyway?
          </p>
          <div className="mt-3 flex items-center gap-4">
            <button
              type="button"
              onClick={() => void triggerBillRequest("final", true)}
              className="min-h-10 rounded-full bg-[#92400E] px-4 text-xs font-semibold text-white"
            >
              Yes, request final bill
            </button>
            <button
              type="button"
              onClick={() => setPendingWarnCount(null)}
              className="min-h-10 px-2 text-xs font-semibold text-[#5C5850]"
            >
              Wait
            </button>
          </div>
        </div>
      )}

      {/* Pending Items */}
      {bill.pendingLines.length > 0 && (
        <section className="border-l-2 border-[#B45309]/60 pl-4">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#92400E]">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pending approval — not yet billed</span>
          </div>
          <ul className="mt-2 divide-y divide-[#ECE6D8]">
            {bill.pendingLines.map((line) => (
              <li key={line.orderItemId} className="flex justify-between py-2 text-xs text-[#5C5850]">
                <span>
                  {line.quantity} × {line.displayName}
                  {line.variantName ? ` (${line.variantName})` : ""}
                </span>
                <span className="tabular-nums font-medium">
                  {formatRupees(line.lineTotalPaise)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Paper-like Itemised Bill */}
      <section className="rounded-2xl bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(36,35,31,0.04)]">
        <h3 className="font-display text-lg font-semibold text-[#24231F]">Itemised Bill</h3>

        {bill.confirmedLines.length === 0 ? (
          <p className="mt-3 text-sm text-[#5C5850]">
            No confirmed dishes billed yet. Accepted items appear here automatically.
          </p>
        ) : (
          <>
            <ul className="mt-3 divide-y divide-[#ECE6D8]">
              {bill.confirmedLines.map((line) => (
                <li key={line.orderItemId} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#24231F]">
                      {line.effectiveQuantity} × {line.displayName}
                      {line.variantName ? ` (${line.variantName})` : ""}
                    </p>
                    <p className="text-xs text-[#5C5850]">
                      {formatRupees(line.unitPricePaise)} each
                      {line.cancelledQuantity > 0
                        ? ` · ${line.cancelledQuantity} cancelled`
                        : ""}
                    </p>
                  </div>
                  <span className="tabular-nums text-sm font-semibold text-[#24231F]">
                    {formatRupees(line.lineTotalPaise)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-3 space-y-1.5 border-t border-[#E8E2D5] pt-3 text-sm">
              <div className="flex justify-between text-[#5C5850]">
                <span>Confirmed subtotal</span>
                <span className="tabular-nums font-medium text-[#24231F]">
                  {formatRupees(bill.subtotalPaise)}
                </span>
              </div>
              {bill.discountPaise > 0 && (
                <div className="flex justify-between text-[#2E6B47]">
                  <span>Discount</span>
                  <span className="tabular-nums font-medium">
                    -{formatRupees(bill.discountPaise)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-[#5C5850]">
                <span>
                  {restaurant.settings.taxLabel}
                  {bill.taxInclusive ? " (included)" : ""}
                </span>
                <span className="tabular-nums font-medium text-[#24231F]">
                  {formatRupees(bill.taxPaise)}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E8E2D5] pt-2.5 text-base font-bold text-[#24231F]">
                <span>Total payable</span>
                <span className="tabular-nums">{formatRupees(bill.totalPaise)}</span>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Settlement Receipt OR Pay-at-counter Actions */}
      {isSettled && bill.settlement ? (
        <section className="rounded-2xl bg-[#FFFFFF] p-5 shadow-[0_1px_2px_rgba(36,35,31,0.04)]">
          <div className="flex items-center gap-2 text-[#2E6B47]">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <h3 className="font-display text-lg font-semibold">Payment Recorded</h3>
          </div>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-[#5C5850]">Method</dt>
              <dd className="font-medium text-[#24231F]">
                {PAYMENT_METHOD_LABELS[bill.settlement.paymentMethod] ??
                  bill.settlement.paymentMethod}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#5C5850]">Amount settled</dt>
              <dd className="tabular-nums font-semibold text-[#24231F]">
                {formatRupees(bill.settlement.amountPaise)}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[#5C5850]">Recorded by</dt>
              <dd className="text-[#24231F]">{bill.settlement.recordedByName ?? "Billing Counter"}</dd>
            </div>
          </dl>

          <p className="mt-4 text-xs leading-relaxed text-[#5C5850]">
            Thank you for dining at Classic Foods. Ask a staff member to reopen {session.tableLabel}{" "}
            if you wish to order more.
          </p>

          <div className="mt-5 flex items-center gap-4 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex min-h-11 items-center gap-1.5 px-2 text-xs font-semibold text-[#24231F] hover:text-[#A33D27]"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>Print receipt</span>
            </button>
            <button
              type="button"
              onClick={downloadReceiptText}
              className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#24231F] px-4 text-xs font-semibold text-white"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Download receipt</span>
            </button>
          </div>
        </section>
      ) : (
        <section className="space-y-4 pt-1 no-print">
          <div className="flex items-start gap-3">
            <Store className="mt-0.5 h-5 w-5 shrink-0 text-[#A33D27]" aria-hidden="true" />
            <div>
              <h3 className="font-display text-base font-semibold text-[#24231F]">
                Pay at Billing Counter
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#5C5850]">
                Settle at the Classic Foods counter by cash, card, or counter UPI after dining.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busyMode !== null || session.status === "closed"}
              onClick={() => void triggerBillRequest("printed")}
              className="flex min-h-12 items-center gap-1.5 px-3 text-xs font-semibold text-[#24231F] underline decoration-[#CFC5AA] underline-offset-4 hover:text-[#A33D27] disabled:opacity-50"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>{busyMode === "printed" ? "Sending..." : "Request printed bill"}</span>
            </button>

            <button
              type="button"
              disabled={busyMode !== null || session.status !== "open"}
              onClick={() => void triggerBillRequest("final")}
              className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#A33D27] px-5 text-sm font-semibold text-white hover:bg-[#8C3320] disabled:opacity-50"
            >
              <Receipt className="h-4 w-4" aria-hidden="true" />
              <span>
                {session.status === "final_bill_requested"
                  ? "Final bill requested"
                  : busyMode === "final"
                    ? "Requesting..."
                    : "Request final bill"}
              </span>
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
