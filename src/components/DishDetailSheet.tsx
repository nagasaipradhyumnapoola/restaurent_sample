"use client";

import React, { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Minus, Plus, X } from "lucide-react";
import { JharokhaBorder } from "@/components/HeritageArt";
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

const INDIAN_PREP_CHIPS = [
  "Less spicy",
  "No onion / garlic",
  "Extra crispy",
  "Serve piping hot",
];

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

  function toggleChip(chip: string) {
    setInstructions((prev) => {
      const parts = prev
        .split(",")
        .map((p) => p.trim())
        .filter(Boolean);
      const exists = parts.some((p) => p.toLowerCase() === chip.toLowerCase());
      const next = exists
        ? parts.filter((p) => p.toLowerCase() !== chip.toLowerCase())
        : [...parts, chip];
      return next.join(", ").slice(0, 140);
    });
  }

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
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#211613]/50 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#C2872B]/45 bg-[#FBF6EA] pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          <JharokhaBorder className="h-3.5 w-full" />
          <div className="p-6 pt-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-medium text-[#1E3F2D]">
                  <VegMark className="h-3.5 w-3.5" />
                  <span>
                    {activeSource === "swiggy_indexed" ? "Swiggy-indexed price" : "Indicative price"}
                  </span>
                </div>
                <Dialog.Title className="font-editorial mt-2 text-2xl font-bold tracking-tight text-[#211613]">
                  {item.displayName}
                </Dialog.Title>
                {item.description && (
                  <Dialog.Description className="mt-1.5 text-sm leading-relaxed text-[#5C473D]">
                    {item.description}
                  </Dialog.Description>
                )}
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close dish details"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#5C151B]/15 bg-[#F4EAD5] text-[#5C151B] hover:bg-[#EADBC0]"
                >
                  <X className="h-5 w-5" />
                </button>
              </Dialog.Close>
            </div>

            {item.variants.length > 0 && (
              <fieldset className="mt-6">
                <legend className="text-xs font-bold uppercase tracking-wider text-[#5C151B]">
                  Choose portion size
                </legend>
                <div className="mt-2.5 space-y-2">
                  {item.variants.map((variant) => {
                    const selected = variant.id === selectedVariantId;
                    return (
                      <label
                        key={variant.id}
                        className={`flex min-h-12 cursor-pointer items-center justify-between rounded-xl border px-3.5 py-3 transition ${
                          selected
                            ? "border-[#5C151B] bg-[#EADBC0]/75"
                            : "border-[#5C151B]/15 bg-[#F4EAD5]/50 hover:border-[#C2872B]"
                        } ${!variant.isAvailable ? "opacity-50" : ""}`}
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type="radio"
                            name="dish-variant"
                            checked={selected}
                            disabled={!variant.isAvailable}
                            onChange={() => setSelectedVariantId(variant.id)}
                            className="h-4 w-4 accent-[#5C151B]"
                          />
                          <span className="text-sm font-semibold text-[#211613]">
                            {variant.name}
                            {!variant.isAvailable && " (Unavailable)"}
                          </span>
                        </span>
                        <span className="tabular-nums text-sm font-bold text-[#5C151B]">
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
                className="block text-xs font-bold uppercase tracking-wider text-[#5C151B]"
              >
                Preparation note{" "}
                <span className="font-normal normal-case text-[#7A6255]">(optional)</span>
              </label>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {INDIAN_PREP_CHIPS.map((chip) => {
                  const active = instructions.toLowerCase().includes(chip.toLowerCase());
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => toggleChip(chip)}
                      className={`min-h-8 rounded-full border px-3 text-[11px] font-semibold transition ${
                        active
                          ? "border-[#5C151B] bg-[#5C151B] text-[#FBF6EA]"
                          : "border-[#5C151B]/20 bg-[#EADBC0]/55 text-[#5C151B] hover:border-[#5C151B]"
                      }`}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>

              <input
                id="dish-instructions"
                type="text"
                maxLength={140}
                placeholder="e.g. Less spicy, serve hot"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="mt-2.5 min-h-11 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/55 px-3.5 py-2.5 text-sm text-[#211613] placeholder:text-[#7A6255]/65 focus:border-[#5C151B] focus:bg-[#FFFDF8] focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] text-[#7A6255]">
                Subject to kitchen feasibility upon staff approval.
              </p>
            </div>

            <div className="mt-6 flex items-center justify-between gap-3 border-t border-[#C2872B]/25 pt-4">
              <div className="inline-flex items-center rounded-full border border-[#5C151B]/20 bg-[#EADBC0]/75">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="flex h-11 w-10 items-center justify-center rounded-l-full text-[#5C151B] hover:bg-[#EADBC0]"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="tabular-nums min-w-7 text-center text-sm font-bold text-[#211613]">
                  {quantity}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                  className="flex h-11 w-10 items-center justify-center rounded-r-full text-[#5C151B] hover:bg-[#EADBC0]"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={disabled || saving || !item.isAvailable}
                onClick={() => void handleConfirm()}
                className="min-h-12 flex-1 rounded-full bg-[#5C151B] px-5 py-3 text-sm font-semibold text-[#FBF6EA] shadow-md transition hover:bg-[#3F0D12] disabled:opacity-50"
              >
                {saving
                  ? "Adding..."
                  : `Add to table cart · ${formatRupees(activePrice * quantity)}`}
              </button>
            </div>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
