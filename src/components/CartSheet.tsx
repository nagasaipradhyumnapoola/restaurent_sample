"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, CheckCircle2, Info, Minus, Plus, Send, Trash2, Users, X } from "lucide-react";
import { formatRupees } from "@/components/VegMark";
import type { CustomerSessionData } from "@/types/dining";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  data: CustomerSessionData;
  onUpdateCartItem: (payload: {
    cartItemId: string;
    menuItemId: string;
    variantId: string | null;
    quantity: number;
    specialInstructions?: string;
  }) => Promise<void>;
  onClearCart: () => Promise<void>;
  onSubmitOrder: () => Promise<{ ok: boolean; error?: string }>;
}

export function CartSheet({
  open,
  onOpenChange,
  data,
  onUpdateCartItem,
  onClearCart,
  onSubmitOrder,
}: Props) {
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  const { cart, restaurant, session } = data;
  const taxRateBps = restaurant.settings.taxRateBps;
  const taxInclusive = restaurant.settings.taxInclusive;
  const estimatedTax =
    taxRateBps <= 0
      ? 0
      : taxInclusive
        ? Math.round((cart.subtotalPaise * taxRateBps) / (10000 + taxRateBps))
        : Math.round((cart.subtotalPaise * taxRateBps) / 10000);
  const estimatedTotal = taxInclusive ? cart.subtotalPaise : cart.subtotalPaise + estimatedTax;

  const hasUnavailable = cart.items.some((i) => !i.isAvailable);
  const isLocked = session.status === "settled" || session.status === "closed";

  async function handleSubmit() {
    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await onSubmitOrder();
      if (!res.ok) {
        setSubmitError(res.error ?? "Could not send order. Please retry.");
        return;
      }
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#24231F]/45 backdrop-blur-[1px]" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-2xl border-t border-[#E5DEC9] bg-[#FAF8F3] shadow-xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border">
          <div className="flex items-center justify-between border-b border-[#E5DEC9] px-5 py-4">
            <div>
              <Dialog.Title className="font-display text-xl font-semibold text-[#24231F]">
                Shared Table Cart
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 flex items-center gap-1.5 text-xs text-[#5C5850]">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {session.tableLabel} · {session.activeMembersCount}{" "}
                  {session.activeMembersCount === 1 ? "device" : "devices"} connected
                </span>
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close shared cart"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-[#E5DEC9] bg-[#FFFFFF] text-[#24231F] hover:bg-[#F3EFE6]"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4">
            {cart.items.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-base font-medium text-[#24231F]">Your table cart is empty</p>
                <p className="mt-1 text-sm text-[#5C5850]">
                  Add dishes from the menu — everyone at {session.tableLabel} will see them here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-[#E5DEC9]">
                {cart.items.map((ci) => (
                  <li key={ci.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#24231F]">
                          {ci.displayName}
                          {ci.variantName ? ` (${ci.variantName})` : ""}
                        </p>
                        <p className="mt-0.5 text-xs text-[#5C5850]">
                          {formatRupees(ci.unitPricePaise)} each · Added by {ci.addedByLabel}
                        </p>
                        {!ci.isAvailable && (
                          <p className="mt-1 text-xs font-semibold text-[#A33D27]">
                            Currently unavailable — remove to send order
                          </p>
                        )}
                        {editingNoteId === ci.id ? (
                          <div className="mt-2 flex gap-2">
                            <input
                              type="text"
                              maxLength={140}
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="Preparation instruction"
                              className="min-h-9 flex-1 rounded-md border border-[#CFC5AA] bg-white px-2.5 text-xs text-[#24231F]"
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                await onUpdateCartItem({
                                  cartItemId: ci.id,
                                  menuItemId: ci.menuItemId,
                                  variantId: ci.variantId,
                                  quantity: ci.quantity,
                                  specialInstructions: noteDraft.trim(),
                                });
                                setEditingNoteId(null);
                              }}
                              className="min-h-9 rounded-md bg-[#24231F] px-3 text-xs font-semibold text-white"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <div className="mt-1 flex items-center gap-2">
                            {ci.specialInstructions ? (
                              <p className="text-xs italic text-[#5C5850]">
                                Note: {ci.specialInstructions}
                              </p>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(ci.id);
                                setNoteDraft(ci.specialInstructions);
                              }}
                              className="text-xs font-medium text-[#A33D27] underline-offset-2 hover:underline"
                            >
                              {ci.specialInstructions ? "Edit note" : "+ Add note"}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-1.5">
                        <div className="inline-flex items-center rounded-lg border border-[#CFC5AA] bg-[#FFFFFF]">
                          <button
                            type="button"
                            aria-label={`Decrease ${ci.displayName}`}
                            onClick={() =>
                              void onUpdateCartItem({
                                cartItemId: ci.id,
                                menuItemId: ci.menuItemId,
                                variantId: ci.variantId,
                                quantity: ci.quantity - 1,
                              })
                            }
                            className="flex h-10 w-10 items-center justify-center text-[#24231F] hover:bg-[#F3EFE6]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="tabular-nums min-w-7 text-center text-sm font-semibold">
                            {ci.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${ci.displayName}`}
                            onClick={() =>
                              void onUpdateCartItem({
                                cartItemId: ci.id,
                                menuItemId: ci.menuItemId,
                                variantId: ci.variantId,
                                quantity: ci.quantity + 1,
                              })
                            }
                            className="flex h-10 w-10 items-center justify-center text-[#24231F] hover:bg-[#F3EFE6]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="tabular-nums text-sm font-semibold text-[#24231F]">
                          {formatRupees(ci.lineTotalPaise)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {cart.items.length > 0 && (
              <div className="mt-4 rounded-xl border border-[#E5DEC9] bg-[#FFFFFF] p-3.5">
                <div className="flex justify-between text-sm text-[#5C5850]">
                  <span>Items subtotal</span>
                  <span className="tabular-nums font-medium text-[#24231F]">
                    {formatRupees(cart.subtotalPaise)}
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between text-sm text-[#5C5850]">
                  <span>
                    {restaurant.settings.taxLabel}
                    {taxInclusive ? " (included)" : ""}
                  </span>
                  <span className="tabular-nums font-medium text-[#24231F]">
                    {formatRupees(estimatedTax)}
                  </span>
                </div>
                <div className="mt-2.5 flex justify-between border-t border-[#E5DEC9] pt-2.5 text-base font-semibold text-[#24231F]">
                  <span>Estimated round total</span>
                  <span className="tabular-nums">{formatRupees(estimatedTotal)}</span>
                </div>
              </div>
            )}

            {cart.items.length > 0 && (
              <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E5DEC9] bg-[#F3EFE6] p-3 text-xs leading-relaxed text-[#24231F]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#A33D27]" aria-hidden="true" />
                <span>
                  {restaurant.settings.orderApprovalRequired
                    ? "Your order goes to Classic Foods staff for confirmation before preparation starts. Once sent, items move to Orders as a new round."
                    : "Sending submits this round directly to the kitchen."}
                </span>
              </div>
            )}

            {submitError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-lg border border-[#A33D27]/40 bg-[#A33D27]/8 p-3 text-sm text-[#8C3320]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}
          </div>

          {cart.items.length > 0 && (
            <div className="flex items-center gap-2.5 border-t border-[#E5DEC9] bg-[#FFFFFF] px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void onClearCart()}
                aria-label="Clear table cart"
                className="flex min-h-12 items-center justify-center gap-1.5 rounded-lg border border-[#CFC5AA] px-3.5 text-sm font-medium text-[#5C5850] hover:bg-[#FAF8F3] hover:text-[#A33D27]"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                <span>Clear</span>
              </button>

              <button
                type="button"
                disabled={submitting || hasUnavailable || isLocked}
                onClick={() => void handleSubmit()}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-lg bg-[#A33D27] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#8C3320] disabled:opacity-50"
              >
                {restaurant.settings.orderApprovalRequired ? (
                  <Send className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span>
                  {submitting
                    ? "Sending to staff..."
                    : restaurant.settings.orderApprovalRequired
                      ? "Send order for approval"
                      : "Send order to kitchen"}
                </span>
              </button>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
