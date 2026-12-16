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
    <div className="space-y-5 pb-6">
      {/* Polar Monochrome Ledger Header */}
      <section className="polar-card rounded-2xl p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#A1A1AA]">
              {session.tableLabel} · Bill {bill.billNumber}
            </p>
            <h2 className="mt-1.5 text-4xl font-semibold tabular-nums tracking-tight text-[#FAFAFA]">
              {formatRupees(bill.totalPaise)}
            </h2>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              isSettled
                ? "border-white bg-[#FAFAFA] text-[#09090B]"
                : bill.status === "final_requested" || bill.status === "finalised"
                  ? "border-white/25 bg-white/10 text-[#FAFAFA]"
                  : "border-white/12 bg-white/[0.04] text-[#A1A1AA]"
            }`}
          >
            {isSettled ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Paid &amp; Settled</span>
              </>
            ) : bill.status === "final_requested" ? (
              <>
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Final bill requested</span>
              </>
            ) : bill.status === "finalised" ? (
              <>
                <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Finalised · Pay at counter</span>
              </>
            ) : (
              <span>Running table bill</span>
            )}
          </span>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-[#A1A1AA]">
          Includes all accepted dishes for {session.tableLabel}. Rejected or cancelled items are
          excluded.
        </p>
      </section>

      {message && !isSettled && (
        <div
          role={message.type === "err" ? "alert" : "status"}
          className="flex items-start gap-2 rounded-xl border border-white/15 bg-[#18181B] px-3.5 py-2.5 text-xs font-medium text-[#FAFAFA]"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
          <span>{message.text}</span>
        </div>
      )}

      {pendingWarnCount !== null && (
        <div role="alert" className="polar-card rounded-2xl border-white/20 p-4 text-sm text-[#FAFAFA]">
          <p className="font-semibold">
            {pendingWarnCount} order round{pendingWarnCount > 1 ? "s are" : " is"} still awaiting
            staff approval
          </p>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            Pending dishes are not yet in your confirmed bill. Request the final bill anyway?
          </p>
          <div className="mt-3.5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => void triggerBillRequest("final", true)}
              className="min-h-10 rounded-full bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B]"
            >
              Yes, request final bill
            </button>
            <button
              type="button"
              onClick={() => setPendingWarnCount(null)}
              className="min-h-10 px-2 text-xs font-semibold text-[#A1A1AA] hover:text-[#FAFAFA]"
            >
              Wait
            </button>
          </div>
        </div>
      )}

      {/* Pending Items */}
      {bill.pendingLines.length > 0 && (
        <section className="polar-card rounded-2xl p-4">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#D4D4D8]">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pending approval — not yet billed</span>
          </div>
          <ul className="mt-2.5 divide-y divide-white/[0.06]">
            {bill.pendingLines.map((line) => (
              <li
                key={line.orderItemId}
                className="flex justify-between py-2 text-xs text-[#A1A1AA]"
              >
                <span>
                  {line.quantity} × {line.displayName}
                  {line.variantName ? ` (${line.variantName})` : ""}
                </span>
                <span className="tabular-nums font-medium text-[#FAFAFA]">
                  {formatRupees(line.lineTotalPaise)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Itemised Bill + Counter Settlement */}
      <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
        <section className="polar-card rounded-2xl p-5">
          <h3 className="text-lg font-semibold text-[#FAFAFA]">Itemised Bill</h3>

          {bill.confirmedLines.length === 0 ? (
            <p className="mt-3 text-sm text-[#A1A1AA]">
              No confirmed dishes billed yet. Accepted items appear here automatically.
            </p>
          ) : (
            <>
              <ul className="mt-3 divide-y divide-white/[0.06]">
                {bill.confirmedLines.map((line) => (
                  <li key={line.orderItemId} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#FAFAFA]">
                        {line.effectiveQuantity} × {line.displayName}
                        {line.variantName ? ` (${line.variantName})` : ""}
                      </p>
                      <p className="mt-0.5 text-xs text-[#A1A1AA]">
                        {formatRupees(line.unitPricePaise)} each
                        {line.cancelledQuantity > 0
                          ? ` · ${line.cancelledQuantity} cancelled`
                          : ""}
                      </p>
                    </div>
                    <span className="tabular-nums text-sm font-semibold text-[#FAFAFA]">
                      {formatRupees(line.lineTotalPaise)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="polar-inset mt-4 space-y-2 rounded-xl p-4 text-sm">
                <div className="flex justify-between text-[#A1A1AA]">
                  <span>Confirmed subtotal</span>
                  <span className="tabular-nums font-medium text-[#FAFAFA]">
                    {formatRupees(bill.subtotalPaise)}
                  </span>
                </div>
                {bill.discountPaise > 0 && (
                  <div className="flex justify-between text-[#D4D4D8]">
                    <span>Discount</span>
                    <span className="tabular-nums font-medium">
                      -{formatRupees(bill.discountPaise)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-[#A1A1AA]">
                  <span>
                    {restaurant.settings.taxLabel}
                    {bill.taxInclusive ? " (included)" : ""}
                  </span>
                  <span className="tabular-nums font-medium text-[#FAFAFA]">
                    {formatRupees(bill.taxPaise)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-white/[0.08] pt-2.5 text-base font-bold text-[#FAFAFA]">
                  <span>Total payable</span>
                  <span className="tabular-nums">{formatRupees(bill.totalPaise)}</span>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Settlement Receipt OR Pay-at-counter Actions */}
        {isSettled && bill.settlement ? (
          <section className="polar-card rounded-2xl p-5">
            <div className="flex items-center gap-2 text-[#FAFAFA]">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <h3 className="text-lg font-semibold">Payment Recorded</h3>
            </div>
            <dl className="mt-3.5 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-[#A1A1AA]">Method</dt>
                <dd className="font-medium text-[#FAFAFA]">
                  {PAYMENT_METHOD_LABELS[bill.settlement.paymentMethod] ??
                    bill.settlement.paymentMethod}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#A1A1AA]">Amount settled</dt>
                <dd className="tabular-nums font-semibold text-[#FAFAFA]">
                  {formatRupees(bill.settlement.amountPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#A1A1AA]">Recorded by</dt>
                <dd className="text-[#FAFAFA]">
                  {bill.settlement.recordedByName ?? "Billing Counter"}
                </dd>
              </div>
            </dl>

            <p className="mt-4 border-t border-white/[0.06] pt-4 text-xs leading-relaxed text-[#A1A1AA]">
              Thank you for dining at Classic Foods. Ask a staff member to reopen{" "}
              {session.tableLabel} if you wish to order more.
            </p>

            <div className="mt-5 flex items-center gap-3 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex min-h-11 items-center gap-1.5 rounded-full border border-white/12 bg-[#18181B] px-4 text-xs font-semibold text-[#FAFAFA] transition hover:border-white/25"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Print receipt</span>
              </button>
              <button
                type="button"
                onClick={downloadReceiptText}
                className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition hover:bg-[#E4E4E7]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download receipt</span>
              </button>
            </div>
          </section>
        ) : (
          <section className="polar-card space-y-4 rounded-2xl p-5 no-print">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#18181B] text-[#FAFAFA]">
                <Store className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-base font-semibold text-[#FAFAFA]">Pay at Billing Counter</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">
                  Settle at the Classic Foods counter by cash, card, or counter UPI (GPay, PhonePe,
                  Paytm) after dining.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={busyMode !== null || session.status === "closed"}
                onClick={() => void triggerBillRequest("printed")}
                className="flex min-h-11 items-center gap-1.5 rounded-full border border-white/12 bg-[#18181B] px-4 text-xs font-semibold text-[#FAFAFA] transition hover:border-white/25 disabled:opacity-50"
              >
                <Printer className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
                <span>{busyMode === "printed" ? "Sending..." : "Request printed bill"}</span>
              </button>

              <button
                type="button"
                disabled={busyMode !== null || session.status !== "open"}
                onClick={() => void triggerBillRequest("final")}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#FAFAFA] px-5 text-sm font-semibold text-[#09090B] transition hover:bg-[#E4E4E7] disabled:opacity-50"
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
    </div>
  );
}
