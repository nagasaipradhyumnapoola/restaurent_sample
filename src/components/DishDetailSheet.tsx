"use client";

import React, { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Minus, Plus, X } from "lucide-react";
import { formatRupees, VegMark } from "@/components/VegMark";
import type { MenuItemDTO } from "@/types/dining";

interface Props {
  item: MenuItemDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (payload: {
    menuItemId: string;
    variantId: string | null;
    quantity: number;
    specialInstructions: string;
  }) => Promise<void>;
  disabled?: boolean;
}

export function DishDetailSheet({ item, open, onOpenChange, onAdd, disabled }: Props) {
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (item) {
      const def = item.variants.find((v) => v.isDefault) ?? item.variants[0] ?? null;
      setSelectedVariantId(def ? def.id : null);
      setQuantity(1);
      setInstructions("");
    }
  }, [item]);

  if (!item) return null;

  const activeVariant = item.variants.find((v) => v.id === selectedVariantId) ?? null;
  const activePrice = activeVariant ? activeVariant.pricePaise : item.pricePaise;
  const activeSource = activeVariant ? activeVariant.priceSource : item.priceSource;

  async function handleConfirm() {
    if (!item) return;
    setSaving(true);
    try {
      await onAdd({
        menuItemId: item.id,
        variantId: activeVariant ? activeVariant.id : null,
        quantity,
        specialInstructions: instructions.trim(),
      });
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#24231F]/40" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-[#FAF8F3] p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#5C5850]">
                <VegMark className="h-3.5 w-3.5" />
                <span>
                  {activeSource === "swiggy_indexed" ? "Swiggy-indexed price" : "Indicative price"}
                </span>
              </div>
              <Dialog.Title className="font-display mt-2 text-2xl font-semibold text-[#24231F]">
                {item.displayName}
              </Dialog.Title>
              {item.description && (
                <Dialog.Description className="mt-1 text-sm leading-relaxed text-[#5C5850]">
                  {item.description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close dish details"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#5C5850] hover:bg-[#F2EDE2] hover:text-[#24231F]"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          {item.variants.length > 0 && (
            <fieldset className="mt-6">
              <legend className="text-xs font-semibold uppercase tracking-wider text-[#5C5850]">
                Choose portion size
              </legend>
              <div className="mt-2 divide-y divide-[#ECE6D8] border-y border-[#ECE6D8]">
                {item.variants.map((variant) => {
                  const selected = variant.id === selectedVariantId;
                  return (
                    <label
                      key={variant.id}
                      className={`flex min-h-12 cursor-pointer items-center justify-between px-2 py-3 transition ${
                        selected ? "bg-[#F2EDE2]/70" : "hover:bg-[#F2EDE2]/40"
                      } ${!variant.isAvailable ? "opacity-50" : ""}`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="dish-variant"
                          checked={selected}
                          disabled={!variant.isAvailable}
                          onChange={() => setSelectedVariantId(variant.id)}
                          className="h-4 w-4 accent-[#A33D27]"
                        />
                        <span className="text-sm font-semibold text-[#24231F]">
                          {variant.name}
                          {!variant.isAvailable && " (Unavailable)"}
                        </span>
                      </span>
                      <span className="tabular-nums text-sm font-semibold text-[#24231F]">
                        {formatRupees(variant.pricePaise)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          <div className="mt-6">
            <label
              htmlFor="dish-instructions"
              className="block text-xs font-semibold uppercase tracking-wider text-[#5C5850]"
            >
              Preparation note <span className="font-normal normal-case">(optional)</span>
            </label>
            <input
              id="dish-instructions"
              type="text"
              maxLength={140}
              placeholder="e.g. Less spicy, serve hot"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              className="mt-1 min-h-11 w-full border-b border-[#CFC5AA] bg-transparent py-2.5 text-base text-[#24231F] placeholder:text-[#5C5850]/50 focus:border-[#A33D27] focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-[#5C5850]">
              Subject to kitchen feasibility upon staff approval.
            </p>
          </div>

          <div className="mt-6 flex items-center justify-between gap-4 pt-2">
            <div className="inline-flex items-center rounded-full bg-[#F2EDE2]">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex h-11 w-10 items-center justify-center rounded-l-full text-[#24231F] hover:bg-[#E8E2D5]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="tabular-nums min-w-7 text-center text-sm font-semibold">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                className="flex h-11 w-10 items-center justify-center rounded-r-full text-[#24231F] hover:bg-[#E8E2D5]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={disabled || saving || !item.isAvailable}
              onClick={() => void handleConfirm()}
              className="min-h-12 flex-1 rounded-full bg-[#A33D27] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#8C3320] disabled:opacity-50"
            >
              {saving
                ? "Adding..."
                : `Add to table cart · ${formatRupees(activePrice * quantity)}`}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
