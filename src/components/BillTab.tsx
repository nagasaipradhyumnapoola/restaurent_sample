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
import { FloralRangoliDivider, HeritageSticker, JharokhaBorder } from "@/components/HeritageArt";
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
      {/* Illuminated Heritage Ledger Banner */}
      <section className="heritage-tapestry relative overflow-hidden rounded-3xl p-5 text-[#FBF6EA] sm:p-6">
        <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 opacity-20">
          <img
            src="/heritage/sticker-mandala.jpg"
            alt=""
            aria-hidden="true"
            className="animate-rangoli-slow h-full w-full rounded-full object-cover"
          />
        </div>

        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#DFA944]">
              {session.tableLabel} · Bill {bill.billNumber}
            </p>
            <h2 className="font-editorial mt-1.5 text-4xl font-bold tabular-nums tracking-tight text-white">
              {formatRupees(bill.totalPaise)}
            </h2>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
              isSettled
                ? "border-[#DFA944] bg-[#1E3F2D] text-[#FBF6EA]"
                : bill.status === "final_requested" || bill.status === "finalised"
                  ? "border-[#DFA944] bg-[#DFA944] text-[#211613]"
                  : "border-[#DFA944]/40 bg-[#3F0D12]/80 text-[#FBF6EA]"
            }`}
          >
            {isSettled ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-[#DFA944]" aria-hidden="true" />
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

        <p className="relative mt-2.5 text-xs leading-relaxed text-[#EADBC0]">
          Includes all accepted dishes for {session.tableLabel}. Rejected or cancelled items are
          excluded.
        </p>
      </section>

      {message && !isSettled && (
        <div
          role={message.type === "err" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            message.type === "err"
              ? "border-[#9B2C25]/35 bg-[#9B2C25]/10 text-[#5C151B]"
              : "border-[#1E3F2D]/30 bg-[#1E3F2D]/10 text-[#1E3F2D]"
          }`}
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{message.text}</span>
        </div>
      )}

      {pendingWarnCount !== null && (
        <div
          role="alert"
          className="heritage-card rounded-2xl border-[#C2872B] p-4 text-sm text-[#5C151B]"
        >
          <p className="font-semibold">
            {pendingWarnCount} order round{pendingWarnCount > 1 ? "s are" : " is"} still awaiting
            staff approval
          </p>
          <p className="mt-1 text-xs text-[#5C473D]">
            Pending dishes are not yet in your confirmed bill. Request the final bill anyway?
          </p>
          <div className="mt-3.5 flex items-center gap-3">
            <button
              type="button"
              onClick={() => void triggerBillRequest("final", true)}
              className="min-h-10 rounded-full bg-[#5C151B] px-4 text-xs font-semibold text-[#FBF6EA]"
            >
              Yes, request final bill
            </button>
            <button
              type="button"
              onClick={() => setPendingWarnCount(null)}
              className="min-h-10 px-2 text-xs font-semibold text-[#5C473D] hover:text-[#211613]"
            >
              Wait
            </button>
          </div>
        </div>
      )}

      {/* Pending Items */}
      {bill.pendingLines.length > 0 && (
        <section className="heritage-card rounded-2xl border-[#C2872B]/50 p-4">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9B2C25]">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Pending approval — not yet billed</span>
          </div>
          <ul className="mt-2.5 divide-y divide-[#5C151B]/10">
            {bill.pendingLines.map((line) => (
              <li
                key={line.orderItemId}
                className="flex justify-between py-2 text-xs text-[#5C473D]"
              >
                <span>
                  {line.quantity} × {line.displayName}
                  {line.variantName ? ` (${line.variantName})` : ""}
                </span>
                <span className="tabular-nums font-semibold text-[#211613]">
                  {formatRupees(line.lineTotalPaise)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Itemised Bill + Counter Settlement */}
      <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
        <section className="heritage-frame overflow-hidden rounded-2xl">
          <JharokhaBorder className="h-3.5 w-full" />
          <div className="p-5 pt-3">
            <h3 className="font-editorial text-xl font-bold text-[#211613]">Itemised Bill</h3>

            {bill.confirmedLines.length === 0 ? (
              <p className="mt-3 text-sm text-[#5C473D]">
                No confirmed dishes billed yet. Accepted items appear here automatically.
              </p>
            ) : (
              <>
                <ul className="mt-3 divide-y divide-[#5C151B]/10">
                  {bill.confirmedLines.map((line) => (
                    <li
                      key={line.orderItemId}
                      className="flex items-start justify-between gap-3 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#211613]">
                          {line.effectiveQuantity} × {line.displayName}
                          {line.variantName ? ` (${line.variantName})` : ""}
                        </p>
                        <p className="mt-0.5 text-xs text-[#5C473D]">
                          {formatRupees(line.unitPricePaise)} each
                          {line.cancelledQuantity > 0
                            ? ` · ${line.cancelledQuantity} cancelled`
                            : ""}
                        </p>
                      </div>
                      <span className="tabular-nums text-sm font-bold text-[#211613]">
                        {formatRupees(line.lineTotalPaise)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-4 space-y-2 rounded-xl border border-[#C2872B]/35 bg-[#F4EAD5]/75 p-4 text-sm">
                  <div className="flex justify-between text-[#5C473D]">
                    <span>Confirmed subtotal</span>
                    <span className="tabular-nums font-semibold text-[#211613]">
                      {formatRupees(bill.subtotalPaise)}
                    </span>
                  </div>
                  {bill.discountPaise > 0 && (
                    <div className="flex justify-between text-[#1E3F2D]">
                      <span>Discount</span>
                      <span className="tabular-nums font-semibold">
                        -{formatRupees(bill.discountPaise)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#5C473D]">
                    <span>
                      {restaurant.settings.taxLabel}
                      {bill.taxInclusive ? " (included)" : ""}
                    </span>
                    <span className="tabular-nums font-semibold text-[#211613]">
                      {formatRupees(bill.taxPaise)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#C2872B]/35 pt-2.5 text-base font-bold text-[#211613]">
                    <span>Total payable</span>
                    <span className="tabular-nums text-[#5C151B]">
                      {formatRupees(bill.totalPaise)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        {/* Settlement Receipt OR Pay-at-counter Actions */}
        {isSettled && bill.settlement ? (
          <section className="heritage-card relative overflow-hidden rounded-2xl border-[#1E3F2D]/35 p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[#1E3F2D]">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <h3 className="font-editorial text-lg font-bold">Payment Recorded</h3>
              </div>
              <HeritageSticker label="Settled" tone="forest" rotate="2deg" />
            </div>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-[#5C473D]">Method</dt>
                <dd className="font-semibold text-[#211613]">
                  {PAYMENT_METHOD_LABELS[bill.settlement.paymentMethod] ??
                    bill.settlement.paymentMethod}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5C473D]">Amount settled</dt>
                <dd className="tabular-nums font-bold text-[#211613]">
                  {formatRupees(bill.settlement.amountPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5C473D]">Recorded by</dt>
                <dd className="font-medium text-[#211613]">
                  {bill.settlement.recordedByName ?? "Billing Counter"}
                </dd>
              </div>
            </dl>

            <FloralRangoliDivider className="my-4" />

            <p className="text-xs leading-relaxed text-[#5C473D]">
              Thank you for dining at Classic Foods. Ask a staff member to reopen{" "}
              {session.tableLabel} if you wish to order more.
            </p>

            <div className="mt-5 flex items-center gap-3 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex min-h-11 items-center gap-1.5 rounded-full border border-[#5C151B]/25 bg-[#F4EAD5] px-4 text-xs font-semibold text-[#5C151B] transition hover:bg-[#EADBC0]"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Print receipt</span>
              </button>
              <button
                type="button"
                onClick={downloadReceiptText}
                className="flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1E3F2D] px-4 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#152E20]"
              >
                <Download className="h-4 w-4 text-[#DFA944]" aria-hidden="true" />
                <span>Download receipt</span>
              </button>
            </div>
          </section>
        ) : (
          <section className="heritage-card space-y-4 rounded-2xl p-5 no-print">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#5C151B] text-[#DFA944]">
                <Store className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-editorial text-base font-bold text-[#211613]">
                  Pay at Billing Counter
                </h3>
                <p className="mt-0.5 text-xs leading-relaxed text-[#5C473D]">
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
                className="flex min-h-11 items-center gap-1.5 rounded-full border border-[#5C151B]/25 bg-[#F4EAD5] px-4 text-xs font-semibold text-[#5C151B] transition hover:bg-[#EADBC0] disabled:opacity-50"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>{busyMode === "printed" ? "Sending..." : "Request printed bill"}</span>
              </button>

              <button
                type="button"
                disabled={busyMode !== null || session.status !== "open"}
                onClick={() => void triggerBillRequest("final")}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full bg-[#5C151B] px-5 text-sm font-semibold text-[#FBF6EA] shadow-md transition hover:bg-[#3F0D12] disabled:opacity-50"
              >
                <Receipt className="h-4 w-4 text-[#DFA944]" aria-hidden="true" />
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
