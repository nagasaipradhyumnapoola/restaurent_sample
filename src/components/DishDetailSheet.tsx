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
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#121216] p-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
                <VegMark className="h-3.5 w-3.5" />
                <span>
                  {activeSource === "swiggy_indexed" ? "Swiggy-indexed price" : "Indicative price"}
                </span>
              </div>
              <Dialog.Title className="mt-2 text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                {item.displayName}
              </Dialog.Title>
              {item.description && (
                <Dialog.Description className="mt-1.5 text-sm leading-relaxed text-[#A1A1AA]">
                  {item.description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close dish details"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#18181E] text-[#A1A1AA] hover:text-[#FAFAFA]"
              >
                <X className="h-5 w-5" />
              </button>
            </Dialog.Close>
          </div>

          {item.variants.length > 0 && (
            <fieldset className="mt-6">
              <legend className="text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]">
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
                          ? "border-[#E5A93C] bg-[#E5A93C]/10"
                          : "border-white/[0.08] bg-[#09090B] hover:border-white/20"
                      } ${!variant.isAvailable ? "opacity-50" : ""}`}
                    >
                      <span className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="dish-variant"
                          checked={selected}
                          disabled={!variant.isAvailable}
                          onChange={() => setSelectedVariantId(variant.id)}
                          className="h-4 w-4 accent-[#E5A93C]"
                        />
                        <span className="text-sm font-semibold text-[#FAFAFA]">
                          {variant.name}
                          {!variant.isAvailable && " (Unavailable)"}
                        </span>
                      </span>
                      <span className="tabular-nums text-sm font-semibold text-[#FAFAFA]">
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
              className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]"
            >
              Preparation note <span className="font-normal normal-case text-[#71717A]">(optional)</span>
            </label>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {INDIAN_PREP_CHIPS.map((chip) => {
                const active = instructions.toLowerCase().includes(chip.toLowerCase());
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => toggleChip(chip)}
                    className={`min-h-8 rounded-full border px-3 text-[11px] font-medium transition ${
                      active
                        ? "border-[#E5A93C] bg-[#E5A93C]/15 text-[#E5A93C]"
                        : "border-white/10 bg-[#18181E] text-[#A1A1AA] hover:text-[#FAFAFA]"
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
              className="mt-2.5 min-h-11 w-full rounded-xl border border-white/10 bg-[#09090B] px-3.5 py-2.5 text-sm text-[#FAFAFA] placeholder:text-[#52525B] focus:border-[#E5A93C] focus:outline-none"
            />
            <p className="mt-1.5 text-[11px] text-[#71717A]">
              Subject to kitchen feasibility upon staff approval.
            </p>
          </div>

          <div className="mt-6 flex items-center justify-between gap-3 border-t border-white/[0.08] pt-4">
            <div className="inline-flex items-center rounded-full border border-white/10 bg-[#18181E]">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="flex h-11 w-10 items-center justify-center rounded-l-full text-[#FAFAFA] hover:bg-white/[0.06]"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="tabular-nums min-w-7 text-center text-sm font-semibold text-[#FAFAFA]">
                {quantity}
              </span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                className="flex h-11 w-10 items-center justify-center rounded-r-full text-[#FAFAFA] hover:bg-white/[0.06]"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={disabled || saving || !item.isAvailable}
              onClick={() => void handleConfirm()}
              className="min-h-12 flex-1 rounded-full bg-[#E5A93C] px-5 py-3 text-sm font-semibold text-[#09090B] transition hover:bg-[#F0B94E] disabled:opacity-50"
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
