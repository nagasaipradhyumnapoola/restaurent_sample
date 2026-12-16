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
import { FloralRangoliDivider, JharokhaBorder, SteamingKaapiBadge } from "@/components/HeritageArt";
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
      classes: "border-[#C2872B]/45 bg-[#DFA944]/20 text-[#5C151B]",
      icon: <Clock className="h-3 w-3" aria-hidden="true" />,
    },
    accepted: {
      label: "Accepted",
      classes: "border-[#1E3F2D]/30 bg-[#1E3F2D]/12 text-[#1E3F2D]",
      icon: <CheckCircle2 className="h-3 w-3" aria-hidden="true" />,
    },
    preparing: {
      label: "Preparing in kitchen",
      classes: "border-[#5C151B]/30 bg-[#5C151B]/12 text-[#5C151B]",
      icon: <ChefHat className="h-3 w-3" aria-hidden="true" />,
    },
    ready_to_serve: {
      label: "Ready to serve",
      classes: "border-[#1E3F2D] bg-[#1E3F2D] text-[#FBF6EA]",
      icon: <Utensils className="h-3 w-3" aria-hidden="true" />,
    },
    served: {
      label: "Served",
      classes: "border-[#C2872B]/40 bg-[#EADBC0] text-[#211613]",
      icon: <CheckCircle2 className="h-3 w-3 text-[#1E3F2D]" aria-hidden="true" />,
    },
    rejected: {
      label: "Rejected",
      classes: "border-[#9B2C25]/35 bg-[#9B2C25]/10 text-[#9B2C25]",
      icon: <XCircle className="h-3 w-3" aria-hidden="true" />,
    },
    cancelled: {
      label: "Cancelled",
      classes: "border-[#5C151B]/15 bg-[#EADBC0]/55 text-[#5C473D]",
      icon: <Ban className="h-3 w-3" aria-hidden="true" />,
    },
  };

  const c = config[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${c.classes}`}
    >
      {c.icon}
      <span>{c.label}</span>
    </span>
  );
}

const KITCHEN_STEPS: Array<{ key: OrderStatus; label: string }> = [
  { key: "accepted", label: "Accepted" },
  { key: "preparing", label: "Preparing" },
  { key: "ready_to_serve", label: "Ready" },
  { key: "served", label: "Served" },
];

function KitchenStepper({ status }: { status: OrderStatus }) {
  const activeIdx = KITCHEN_STEPS.findIndex((s) => s.key === status);
  if (activeIdx === -1) return null;

  return (
    <div className="mt-3 grid grid-cols-4 gap-1.5" aria-label="Kitchen progress">
      {KITCHEN_STEPS.map((step, idx) => {
        const done = idx <= activeIdx;
        return (
          <div key={step.key} className="space-y-1">
            <div
              className={`h-1.5 rounded-full transition ${
                done ? "bg-[#1E3F2D]" : "bg-[#EADBC0]"
              }`}
            />
            <p
              className={`text-[10px] font-semibold ${
                done ? "text-[#1E3F2D]" : "text-[#7A6255]"
              }`}
            >
              {step.label}
            </p>
          </div>
        );
      })}
    </div>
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
      <div className="flex items-center justify-between gap-3 border-b border-[#C2872B]/30 pb-3.5">
        <div className="flex items-center gap-3">
          <SteamingKaapiBadge className="h-9 w-9 shrink-0" />
          <div>
            <h2 className="font-editorial text-2xl font-bold tracking-tight text-[#211613]">
              Table Orders
            </h2>
            <p className="mt-0.5 text-xs text-[#5C473D]">
              Live kitchen status for every round ordered.
            </p>
          </div>
        </div>
        {!isLocked && (
          <button
            type="button"
            onClick={onBrowseMenu}
            className="flex min-h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#5C151B] px-3.5 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12]"
          >
            <Plus className="h-3.5 w-3.5 text-[#DFA944]" aria-hidden="true" />
            <span>Add dishes</span>
          </button>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="heritage-frame rounded-3xl p-8 text-center">
          <p className="font-editorial text-lg font-bold text-[#211613]">No orders sent yet</p>
          <p className="mt-1.5 text-sm text-[#5C473D]">
            Browse the menu, add dishes to your table cart, and send your first round.
          </p>
          <button
            type="button"
            onClick={onBrowseMenu}
            className="mt-5 min-h-11 rounded-full bg-[#5C151B] px-6 py-2.5 text-sm font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12]"
          >
            Browse menu
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 md:items-start">
          {orders.map((order) => (
            <article
              key={order.id}
              className="heritage-card animate-heritage-in overflow-hidden rounded-2xl p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#C2872B]/25 pb-3.5">
                <div>
                  <span className="font-editorial text-xl font-bold tracking-tight text-[#211613]">
                    Round {order.roundNumber}
                  </span>
                  <p className="mt-0.5 font-mono text-[11px] text-[#5C473D]">
                    {order.submittedByLabel} ·{" "}
                    {new Date(order.createdAt + "Z").toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                <StatusLabel status={order.status} />
              </div>

              <KitchenStepper status={order.status} />

              {order.status === "rejected" && (
                <div
                  role="status"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-[#9B2C25]/35 bg-[#9B2C25]/10 p-3 text-xs text-[#5C151B]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9B2C25]" aria-hidden="true" />
                  <div>
                    <p className="font-semibold">
                      Not accepted by restaurant (not added to your bill)
                    </p>
                    {order.rejectionReason && <p className="mt-0.5">{order.rejectionReason}</p>}
                  </div>
                </div>
              )}

              <ul className="mt-3.5 divide-y divide-[#5C151B]/10">
                {order.items.map((item) => {
                  const pendingCancelQty = item.cancellations
                    .filter((c) => c.status === "pending")
                    .reduce((s, c) => s + c.requestedQuantity, 0);
                  const canRequestCancel =
                    !isLocked &&
                    !["rejected", "cancelled"].includes(item.status) &&
                    item.effectiveQuantity - pendingCancelQty > 0;

                  return (
                    <li key={item.id} className="py-3.5 first:pt-0 last:pb-0">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-[#211613]">
                            <span className="tabular-nums text-[#5C151B]">{item.quantity} × </span>
                            {item.displayName}
                            {item.variantName ? ` (${item.variantName})` : ""}
                          </p>
                          {item.cancelledQuantity > 0 && (
                            <p className="mt-0.5 text-xs text-[#5C473D]">
                              {item.cancelledQuantity} cancelled · {item.effectiveQuantity} active
                            </p>
                          )}
                          {item.specialInstructions && (
                            <p className="mt-0.5 text-xs italic text-[#5C473D]">
                              Note: {item.specialInstructions}
                            </p>
                          )}
                          <div className="mt-2 flex flex-wrap items-center gap-2.5">
                            <StatusLabel status={item.status} />
                            {canRequestCancel && (
                              <button
                                type="button"
                                onClick={() => openCancelModal(item)}
                                className="min-h-8 rounded-full border border-[#5C151B]/20 bg-[#F4EAD5]/70 px-3 text-[11px] font-semibold text-[#5C151B] transition hover:border-[#9B2C25] hover:bg-[#EADBC0]"
                              >
                                Request cancellation
                              </button>
                            )}
                          </div>
                        </div>

                        <span className="tabular-nums text-sm font-bold text-[#211613]">
                          {order.status === "rejected" || item.status === "cancelled"
                            ? "₹0"
                            : formatRupees(item.unitPricePaise * item.effectiveQuantity)}
                        </span>
                      </div>

                      {item.cancellations.length > 0 && (
                        <div className="mt-2.5 space-y-1.5 border-l-2 border-[#C2872B]/60 pl-3">
                          {item.cancellations.map((cr) => (
                            <div
                              key={cr.id}
                              className={`py-0.5 text-xs ${
                                cr.status === "pending"
                                  ? "text-[#5C151B]"
                                  : cr.status === "approved"
                                    ? "text-[#1E3F2D]"
                                    : "text-[#9B2C25]"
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
                                <p className="mt-0.5 text-[#5C473D]">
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

      <FloralRangoliDivider className="pt-2" />

      {/* Cancellation Request Modal */}
      <Dialog.Root
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-[#211613]/50 backdrop-blur-xs" />
          <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md overflow-hidden rounded-t-3xl border border-[#C2872B]/45 bg-[#FBF6EA] pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            <JharokhaBorder className="h-3.5 w-full" />
            <div className="p-6 pt-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <Dialog.Title className="font-editorial text-lg font-bold text-[#211613]">
                    Request Item Cancellation
                  </Dialog.Title>
                  <Dialog.Description className="mt-0.5 text-xs text-[#5C473D]">
                    Sent to the manager for approval · {cancelTarget?.displayName}
                  </Dialog.Description>
                </div>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label="Close cancellation dialog"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[#5C151B]/15 bg-[#F4EAD5] text-[#5C151B] hover:bg-[#EADBC0]"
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
                      className="block text-xs font-bold uppercase tracking-wider text-[#5C151B]"
                    >
                      Quantity to cancel
                    </label>
                    <select
                      id="cancel-qty"
                      value={cancelQty}
                      onChange={(e) => setCancelQty(Number(e.target.value))}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3 py-2 text-sm font-semibold text-[#211613] focus:border-[#5C151B] focus:outline-none"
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
                      className="block text-xs font-bold uppercase tracking-wider text-[#5C151B]"
                    >
                      Reason
                    </label>
                    <select
                      id="cancel-reason"
                      value={reasonCode}
                      onChange={(e) => setReasonCode(e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3 py-2 text-sm font-semibold text-[#211613] focus:border-[#5C151B] focus:outline-none"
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
                      className="block text-xs font-bold uppercase tracking-wider text-[#5C151B]"
                    >
                      Additional details{" "}
                      <span className="font-normal normal-case text-[#7A6255]">(optional)</span>
                    </label>
                    <input
                      id="cancel-note"
                      type="text"
                      maxLength={180}
                      placeholder="Optional note for the manager"
                      value={reasonNote}
                      onChange={(e) => setReasonNote(e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3 py-2 text-sm text-[#211613] placeholder:text-[#7A6255]/65 focus:border-[#5C151B] focus:outline-none"
                    />
                  </div>

                  {cancelError && (
                    <p role="alert" className="text-sm font-semibold text-[#9B2C25]">
                      {cancelError}
                    </p>
                  )}

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-12 w-full rounded-full bg-[#5C151B] px-5 py-3 text-sm font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12] disabled:opacity-50"
                    >
                      {submitting ? "Sending request..." : "Send cancellation request"}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
