"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ChefHat,
  Clock,
  Plus,
  Utensils,
  X,
  XCircle,
} from "lucide-react";
import { formatRupees } from "@/components/VegMark";
import { CANCELLATION_REASONS } from "@/lib/validation";
import type { OrderDTO, OrderItemDTO, OrderStatus } from "@/types/dining";

interface Props {
  orders: OrderDTO[];
  isLocked: boolean;
  onBrowseMenu: () => void;
  onRequestCancellation: (payload: {
    orderItemId: string;
    requestedQuantity: number;
    reasonCode: string;
    reasonNote: string;
  }) => Promise<{ ok: boolean; error?: string }>;
}

function StatusLabel({ status }: { status: OrderStatus }) {
  const config: Record<
    OrderStatus,
    { label: string; classes: string; icon: React.ReactNode }
  > = {
    awaiting_approval: {
      label: "Awaiting staff approval",
      classes: "text-[#92400E]",
      icon: <Clock className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    accepted: {
      label: "Accepted",
      classes: "text-[#2E6B47]",
      icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    preparing: {
      label: "Preparing in kitchen",
      classes: "text-[#A33D27]",
      icon: <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    ready_to_serve: {
      label: "Ready to serve",
      classes: "text-[#2E6B47]",
      icon: <Utensils className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    served: {
      label: "Served",
      classes: "text-[#24231F]",
      icon: <CheckCircle2 className="h-3.5 w-3.5 text-[#2E6B47]" aria-hidden="true" />,
    },
    rejected: {
      label: "Rejected",
      classes: "text-[#8C3320]",
      icon: <XCircle className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    cancelled: {
      label: "Cancelled",
      classes: "text-[#5C5850]",
      icon: <Ban className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  };

  const c = config[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${c.classes}`}>
      {c.icon}
      <span>{c.label}</span>
    </span>
  );
}

export function OrdersTab({
  orders,
  isLocked,
  onBrowseMenu,
  onRequestCancellation,
}: Props) {
  const [cancelTarget, setCancelTarget] = useState<OrderItemDTO | null>(null);
  const [cancelQty, setCancelQty] = useState(1);
  const [reasonCode, setReasonCode] = useState<string>(CANCELLATION_REASONS[0].code);
  const [reasonNote, setReasonNote] = useState("");
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function openCancelModal(item: OrderItemDTO) {
    const pendingQty = item.cancellations
      .filter((c) => c.status === "pending")
      .reduce((sum, c) => sum + c.requestedQuantity, 0);
    const maxQty = Math.max(1, item.effectiveQuantity - pendingQty);
    setCancelTarget(item);
    setCancelQty(maxQty);
    setReasonCode(CANCELLATION_REASONS[0].code);
    setReasonNote("");
    setCancelError(null);
  }

  async function handleSubmitCancel(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    setCancelError(null);
    setSubmitting(true);
    try {
      const res = await onRequestCancellation({
        orderItemId: cancelTarget.id,
        requestedQuantity: cancelQty,
        reasonCode,
        reasonNote: reasonNote.trim(),
      });
      if (!res.ok) {
        setCancelError(res.error ?? "Unable to send cancellation request.");
        return;
      }
      setCancelTarget(null);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5 pb-6">
      <div className="flex items-baseline justify-between gap-3 border-b border-[#E8E2D5] pb-3">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#24231F]">
            Table Orders
          </h2>
          <p className="mt-0.5 text-xs text-[#5C5850]">
            Live kitchen status for every round ordered.
          </p>
        </div>
        {!isLocked && (
          <button
            type="button"
            onClick={onBrowseMenu}
            className="flex min-h-11 shrink-0 items-center gap-1 whitespace-nowrap px-2 text-xs font-semibold text-[#A33D27] transition hover:text-[#8C3320]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add dishes</span>
          </button>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="py-10 text-center">
          <p className="font-display text-lg font-medium text-[#24231F]">No orders sent yet</p>
          <p className="mt-1 text-sm text-[#5C5850]">
            Browse the menu, add dishes to your table cart, and send your first round.
          </p>
          <button
            type="button"
            onClick={onBrowseMenu}
            className="mt-5 min-h-11 rounded-full bg-[#A33D27] px-6 py-2.5 text-sm font-semibold text-white"
          >
            Browse menu
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {orders.map((order) => (
            <article
              key={order.id}
              className="rounded-2xl bg-[#FFFFFF] p-4 shadow-[0_1px_2px_rgba(36,35,31,0.04)]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECE6D8] pb-3">
                <div>
                  <span className="font-display text-lg font-semibold text-[#24231F]">
                    Round {order.roundNumber}
                  </span>
                  <p className="text-xs text-[#5C5850]">
                    {order.submittedByLabel} ·{" "}
                    {new Date(order.createdAt + "Z").toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                <StatusLabel status={order.status} />
              </div>

              {order.status === "rejected" && (
                <div role="status" className="mt-3 flex items-start gap-2 text-xs text-[#8C3320]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">
                      Not accepted by restaurant (not added to your bill)
                    </p>
                    {order.rejectionReason && <p className="mt-0.5">{order.rejectionReason}</p>}
                  </div>
                </div>
              )}

              <ul className="mt-3 divide-y divide-[#ECE6D8]">
                {order.items.map((item) => {
                  const pendingCancelQty = item.cancellations
                    .filter((c) => c.status === "pending")
                    .reduce((s, c) => s + c.requestedQuantity, 0);
                  const canRequestCancel =
                    !isLocked &&
                    !["rejected", "cancelled"].includes(item.status) &&
                    item.effectiveQuantity - pendingCancelQty > 0;

                  return (
                    <li key={item.id} className="py-3 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#24231F]">
                            <span className="tabular-nums">{item.quantity} × </span>
                            {item.displayName}
                            {item.variantName ? ` (${item.variantName})` : ""}
                          </p>
                          {item.cancelledQuantity > 0 && (
                            <p className="mt-0.5 text-xs text-[#5C5850]">
                              {item.cancelledQuantity} cancelled · {item.effectiveQuantity} active
                            </p>
                          )}
                          {item.specialInstructions && (
                            <p className="mt-0.5 text-xs italic text-[#5C5850]">
                              Note: {item.specialInstructions}
                            </p>
                          )}
                          <div className="mt-1.5 flex flex-wrap items-center gap-3">
                            <StatusLabel status={item.status} />
                            {canRequestCancel && (
                              <button
                                type="button"
                                onClick={() => openCancelModal(item)}
                                className="min-h-8 text-xs font-medium text-[#5C5850] underline decoration-[#CFC5AA] underline-offset-4 transition hover:text-[#A33D27]"
                              >
                                Request cancellation
                              </button>
                            )}
                          </div>
                        </div>

                        <span className="tabular-nums text-sm font-semibold text-[#24231F]">
                          {order.status === "rejected" || item.status === "cancelled"
                            ? "₹0"
                            : formatRupees(item.unitPricePaise * item.effectiveQuantity)}
                        </span>
                      </div>

                      {item.cancellations.length > 0 && (
                        <div className="mt-2 space-y-1 pl-3 border-l-2 border-[#E8E2D5]">
                          {item.cancellations.map((cr) => (
                            <div
                              key={cr.id}
                              className={`py-0.5 text-xs ${
                                cr.status === "pending"
                                  ? "text-[#92400E]"
                                  : cr.status === "approved"
                                    ? "text-[#2E6B47]"
                                    : "text-[#8C3320]"
                              }`}
                            >
                              <p className="font-semibold">
                                Cancellation for {cr.requestedQuantity} qty:{" "}
                                {cr.status === "pending"
                                  ? "Pending manager approval"
                                  : cr.status === "approved"
                                    ? "Approved & removed from bill"
                                    : "Rejected by manager"}
                              </p>
                              {cr.decisionNote && (
                                <p className="mt-0.5 text-[#5C5850]">
                                  Manager note: {cr.decisionNote}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </article>
          ))}
        </div>
      )}

      {/* Minimal Cancellation Request Modal */}
      <Dialog.Root
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-[#24231F]/40" />
          <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md rounded-t-2xl bg-[#FAF8F3] p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="font-display text-lg font-semibold text-[#24231F]">
                  Request Item Cancellation
                </Dialog.Title>
                <Dialog.Description className="mt-0.5 text-xs text-[#5C5850]">
                  Sent to the manager for approval · {cancelTarget?.displayName}
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close cancellation dialog"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-[#5C5850] hover:bg-[#F2EDE2]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>

            {cancelTarget && (
              <form className="mt-5 space-y-4" onSubmit={handleSubmitCancel}>
                <div>
                  <label
                    htmlFor="cancel-qty"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#5C5850]"
                  >
                    Quantity to cancel
                  </label>
                  <select
                    id="cancel-qty"
                    value={cancelQty}
                    onChange={(e) => setCancelQty(Number(e.target.value))}
                    className="mt-1 min-h-11 w-full border-b border-[#CFC5AA] bg-transparent py-2 text-sm font-medium text-[#24231F] focus:border-[#A33D27] focus:outline-none"
                  >
                    {Array.from(
                      {
                        length: Math.max(
                          1,
                          cancelTarget.effectiveQuantity -
                            cancelTarget.cancellations
                              .filter((c) => c.status === "pending")
                              .reduce((s, c) => s + c.requestedQuantity, 0)
                        ),
                      },
                      (_, idx) => idx + 1
                    ).map((n) => (
                      <option key={n} value={n}>
                        {n} of {cancelTarget.effectiveQuantity}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cancel-reason"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#5C5850]"
                  >
                    Reason
                  </label>
                  <select
                    id="cancel-reason"
                    value={reasonCode}
                    onChange={(e) => setReasonCode(e.target.value)}
                    className="mt-1 min-h-11 w-full border-b border-[#CFC5AA] bg-transparent py-2 text-sm font-medium text-[#24231F] focus:border-[#A33D27] focus:outline-none"
                  >
                    {CANCELLATION_REASONS.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="cancel-note"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#5C5850]"
                  >
                    Additional details <span className="font-normal normal-case">(optional)</span>
                  </label>
                  <input
                    id="cancel-note"
                    type="text"
                    maxLength={180}
                    placeholder="Optional note for the manager"
                    value={reasonNote}
                    onChange={(e) => setReasonNote(e.target.value)}
                    className="mt-1 min-h-11 w-full border-b border-[#CFC5AA] bg-transparent py-2 text-sm text-[#24231F] focus:border-[#A33D27] focus:outline-none"
                  />
                </div>

                {cancelError && (
                  <p role="alert" className="text-sm font-medium text-[#A33D27]">
                    {cancelError}
                  </p>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-12 w-full rounded-full bg-[#A33D27] px-5 py-3 text-sm font-semibold text-white hover:bg-[#8C3320] disabled:opacity-50"
                  >
                    {submitting ? "Sending request..." : "Send cancellation request"}
                  </button>
                </div>
              </form>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
