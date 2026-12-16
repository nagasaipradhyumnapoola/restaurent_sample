"use client";

import React, { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AlertCircle, CheckCircle2, Minus, Plus, Send, Users, X } from "lucide-react";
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
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[90dvh] w-full max-w-lg flex-col rounded-t-3xl border border-white/10 bg-[#121216] shadow-2xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
            <div>
              <Dialog.Title className="text-xl font-semibold text-[#FAFAFA]">
                Shared Table Cart
              </Dialog.Title>
              <Dialog.Description className="mt-1 flex items-center gap-1.5 font-mono text-xs text-[#A1A1AA]">
                <Users className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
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
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-[#18181E] text-[#A1A1AA] hover:text-[#FAFAFA]"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-4">
            {cart.items.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-lg font-medium text-[#FAFAFA]">Your table cart is empty</p>
                <p className="mt-1 text-sm text-[#A1A1AA]">
                  Dishes added from any phone at {session.tableLabel} appear here.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-white/[0.06]">
                {cart.items.map((ci) => (
                  <li key={ci.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#FAFAFA]">
                          {ci.displayName}
                          {ci.variantName ? ` (${ci.variantName})` : ""}
                        </p>
                        <p className="mt-0.5 text-xs text-[#A1A1AA]">
                          {formatRupees(ci.unitPricePaise)} each · Added by {ci.addedByLabel}
                        </p>
                        {!ci.isAvailable && (
                          <p className="mt-1 text-xs font-semibold text-[#E06D53]">
                            Unavailable — remove to send order
                          </p>
                        )}
                        {editingNoteId === ci.id ? (
                          <div className="mt-2 flex items-center gap-2">
                            <input
                              type="text"
                              maxLength={140}
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              placeholder="Preparation instruction"
                              className="min-h-9 flex-1 rounded-lg border border-white/10 bg-[#09090B] px-2.5 text-xs text-[#FAFAFA] focus:border-[#E5A93C] focus:outline-none"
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
                              className="min-h-9 rounded-lg bg-[#E5A93C] px-3 text-xs font-semibold text-[#09090B]"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <div className="mt-1.5 flex items-center gap-2">
                            {ci.specialInstructions ? (
                              <p className="text-xs italic text-[#A1A1AA]">
                                Note: {ci.specialInstructions}
                              </p>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNoteId(ci.id);
                                setNoteDraft(ci.specialInstructions);
                              }}
                              className="text-xs font-medium text-[#E5A93C] hover:underline"
                            >
                              {ci.specialInstructions ? "Edit note" : "+ Add note"}
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col items-end gap-1.5">
                        <div className="inline-flex items-center rounded-full border border-white/10 bg-[#18181E]">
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
                            className="flex h-9 w-9 items-center justify-center rounded-l-full text-[#FAFAFA] hover:bg-white/[0.06]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="tabular-nums min-w-6 text-center text-xs font-semibold text-[#FAFAFA]">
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
                            className="flex h-9 w-9 items-center justify-center rounded-r-full text-[#FAFAFA] hover:bg-white/[0.06]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="tabular-nums text-sm font-semibold text-[#FAFAFA]">
                          {formatRupees(ci.lineTotalPaise)}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            {cart.items.length > 0 && (
              <div className="polar-inset mt-5 space-y-2 rounded-2xl p-4">
                <div className="flex justify-between text-sm text-[#A1A1AA]">
                  <span>Items subtotal</span>
                  <span className="tabular-nums font-medium text-[#FAFAFA]">
                    {formatRupees(cart.subtotalPaise)}
                  </span>
                </div>
                <div className="flex justify-between text-sm text-[#A1A1AA]">
                  <span>
                    {restaurant.settings.taxLabel}
                    {taxInclusive ? " (included)" : ""}
                  </span>
                  <span className="tabular-nums font-medium text-[#FAFAFA]">
                    {formatRupees(estimatedTax)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-white/[0.08] pt-2.5 text-base font-semibold text-[#FAFAFA]">
                  <span>Estimated round total</span>
                  <span className="tabular-nums text-[#E5A93C]">{formatRupees(estimatedTotal)}</span>
                </div>
              </div>
            )}

            {cart.items.length > 0 && (
              <p className="mt-4 text-xs leading-relaxed text-[#71717A]">
                {restaurant.settings.orderApprovalRequired
                  ? "Orders go to Classic Foods staff for confirmation before preparation starts."
                  : "Sending submits this round directly to the kitchen."}
              </p>
            )}

            {submitError && (
              <div
                role="alert"
                className="mt-3 flex items-start gap-2 rounded-xl border border-[#E06D53]/30 bg-[#E06D53]/10 p-3 text-xs text-[#FCA5A5]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#E06D53]" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            )}
          </div>

          {cart.items.length > 0 && (
            <div className="flex items-center gap-3 border-t border-white/[0.08] bg-[#121216] px-6 py-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void onClearCart()}
                aria-label="Clear table cart"
                className="min-h-12 rounded-full border border-white/10 px-4 text-xs font-semibold text-[#A1A1AA] transition hover:border-white/25 hover:text-[#FAFAFA]"
              >
                Clear
              </button>

              <button
                type="button"
                disabled={submitting || hasUnavailable || isLocked}
                onClick={() => void handleSubmit()}
                className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#E5A93C] px-6 py-3 text-sm font-semibold text-[#09090B] transition hover:bg-[#F0B94E] disabled:opacity-50"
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
