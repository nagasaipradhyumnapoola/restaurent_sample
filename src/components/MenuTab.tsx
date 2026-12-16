"use client";

import React, { useMemo, useRef, useState } from "react";
import { ChevronDown, Minus, Plus, Search, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { formatRupees, VegMark } from "@/components/VegMark";
import type { CartItemDTO, MenuCategoryDTO, MenuItemDTO } from "@/types/dining";

interface Props {
  categories: MenuCategoryDTO[];
  items: MenuItemDTO[];
  cartItems: CartItemDTO[];
  priceDisclaimer: string;
  isLocked: boolean;
  onQuickAdd: (menuItemId: string, variantId: string | null, delta: number) => Promise<void>;
  onSelectDish: (item: MenuItemDTO) => void;
}

export function MenuTab({
  categories,
  items,
  cartItems,
  priceDisclaimer,
  isLocked,
  onQuickAdd,
  onSelectDish,
}: Props) {
  const [search, setSearch] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "available" | "indexed">("all");
  const [activeCategoryId, setActiveCategoryId] = useState<string>(categories[0]?.id ?? "");
  const [jumpOpen, setJumpOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const cartQtyByItem = useMemo(() => {
    const map = new Map<string, number>();
    for (const ci of cartItems) {
      map.set(ci.menuItemId, (map.get(ci.menuItemId) ?? 0) + ci.quantity);
    }
    return map;
  }, [cartItems]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (filterMode === "available" && !item.isAvailable) return false;
      if (filterMode === "indexed" && item.priceSource !== "swiggy_indexed") return false;
      if (!q) return true;
      return (
        item.displayName.toLowerCase().includes(q) ||
        (item.description ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, search, filterMode]);

  const grouped = useMemo(() => {
    const byCat = new Map<string, MenuItemDTO[]>();
    for (const item of filteredItems) {
      const list = byCat.get(item.categoryId) ?? [];
      list.push(item);
      byCat.set(item.categoryId, list);
    }
    return categories
      .map((cat) => ({
        category: cat,
        items: byCat.get(cat.id) ?? [],
      }))
      .filter((g) => g.items.length > 0);
  }, [categories, filteredItems]);

  function scrollToCategory(categoryId: string) {
    setActiveCategoryId(categoryId);
    setJumpOpen(false);
    const el = sectionRefs.current[categoryId];
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 190;
      window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
    }
  }

  async function handleStep(item: MenuItemDTO, delta: number) {
    if (isLocked) return;
    setBusyId(item.id);
    try {
      await onQuickAdd(item.id, null, delta);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="pb-6">
      {/* Sticky Polar Search & Filter Dock */}
      <div className="sticky top-[56px] z-20 -mx-4 border-b border-white/[0.08] bg-[#09090B]/92 px-4 pb-2.5 pt-2.5 backdrop-blur-md sm:mx-0 sm:rounded-b-2xl sm:px-0">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#71717A]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes..."
              aria-label="Search menu dishes"
              className="min-h-11 w-full rounded-xl border border-white/10 bg-[#121216] pl-10 pr-9 text-sm text-[#FAFAFA] placeholder:text-[#71717A] focus:border-[#E5A93C] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#A1A1AA] hover:text-[#FAFAFA]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setJumpOpen(true)}
            aria-label="Jump to menu category"
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-white/10 bg-[#121216] px-3.5 text-xs font-semibold text-[#FAFAFA] transition hover:border-white/20"
          >
            <span>Sections</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
          </button>
        </div>

        {/* Segmented Filter Tabs */}
        <div className="mt-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: "all", label: `All (${items.length})` },
              { id: "available", label: "Available" },
              { id: "indexed", label: "Swiggy indexed" },
            ] as const
          ).map((chip) => {
            const active = filterMode === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setFilterMode(chip.id)}
                aria-pressed={active}
                className={`min-h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition ${
                  active
                    ? "bg-[#FAFAFA] text-[#09090B]"
                    : "border border-white/[0.08] bg-[#121216] text-[#A1A1AA] hover:text-[#FAFAFA]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Category Pill Strip */}
        <nav
          aria-label="Menu categories"
          className="mt-2 flex gap-1.5 overflow-x-auto border-t border-white/[0.06] pt-2 no-scrollbar"
        >
          {grouped.map(({ category }) => {
            const active = activeCategoryId === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => scrollToCategory(category.id)}
                className={`min-h-8 shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-[#E5A93C]/15 text-[#E5A93C] ring-1 ring-[#E5A93C]/40"
                    : "text-[#A1A1AA] hover:bg-white/[0.04] hover:text-[#FAFAFA]"
                }`}
              >
                {category.name}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Provenance Caption */}
      <div className="mt-3.5 rounded-xl border border-white/[0.06] bg-[#111115] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#A1A1AA]">
        <span className="font-semibold text-[#22C55E]">Pure Veg</span>
        <span className="mx-1.5 text-white/20">·</span>
        <span>{priceDisclaimer}</span>
      </div>

      {isLocked && (
        <div className="mt-2.5 rounded-xl border border-[#E06D53]/30 bg-[#E06D53]/10 px-3.5 py-2.5 text-xs font-medium text-[#FCA5A5]">
          Your table bill is settled. Ask staff to reopen the table to add more dishes.
        </div>
      )}

      {/* Dish Sections */}
      {grouped.length === 0 ? (
        <div className="polar-card mt-8 rounded-2xl p-8 text-center">
          <p className="text-lg font-semibold text-[#FAFAFA]">No matching dishes</p>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Clear your search or switch back to the full menu.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setFilterMode("all");
            }}
            className="mt-4 min-h-11 rounded-full bg-[#E5A93C] px-5 text-xs font-semibold text-[#09090B]"
          >
            Show full menu
          </button>
        </div>
      ) : (
        <div className="mt-5 space-y-6">
          {grouped.map(({ category, items: catItems }, catIndex) => (
            <section
              key={category.id}
              ref={(el) => {
                sectionRefs.current[category.id] = el;
              }}
              aria-labelledby={`cat-heading-${category.id}`}
              className="polar-card overflow-hidden rounded-2xl"
            >
              <div className="border-b border-white/[0.07] bg-[#141419] px-4 py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-[11px] font-semibold text-[#E5A93C]">
                      {String(catIndex + 1).padStart(2, "0")}
                    </span>
                    <h2
                      id={`cat-heading-${category.id}`}
                      className="text-base font-semibold tracking-tight text-[#FAFAFA] sm:text-lg"
                    >
                      {category.name}
                    </h2>
                  </div>
                  <span className="tabular-nums rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#A1A1AA]">
                    {catItems.length}
                  </span>
                </div>
                {category.description && (
                  <p className="mt-1 text-xs leading-relaxed text-[#71717A]">
                    {category.description}
                  </p>
                )}
              </div>

              <ul className="grid divide-y divide-white/[0.06] md:grid-cols-2 md:gap-px md:divide-y-0 md:bg-white/[0.06]">
                {catItems.map((item) => {
                  const inCartQty = cartQtyByItem.get(item.id) ?? 0;
                  const hasVariants = item.variants.length > 0;
                  const minPrice = hasVariants
                    ? Math.min(...item.variants.map((v) => v.pricePaise))
                    : item.pricePaise;

                  return (
                    <li
                      key={item.id}
                      className="bg-[#111115] px-4 py-3.5 transition hover:bg-[#16161C]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectDish(item)}
                          className="min-w-0 flex-1 text-left focus:outline-none"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <VegMark className="h-3.5 w-3.5" />
                            <span className="text-[15px] font-semibold leading-snug text-[#FAFAFA]">
                              {item.displayName}
                            </span>
                            {item.portionSize && !hasVariants && (
                              <span className="text-xs font-normal text-[#71717A]">
                                · {item.portionSize}
                              </span>
                            )}
                          </div>

                          {item.description && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#A1A1AA]">
                              {item.description}
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                            <span className="tabular-nums text-sm font-semibold text-[#FAFAFA]">
                              {hasVariants
                                ? `From ${formatRupees(minPrice)}`
                                : formatRupees(item.pricePaise)}
                            </span>
                            <span
                              className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                                item.priceSource === "swiggy_indexed"
                                  ? "bg-[#22C55E]/10 text-[#4ADE80]"
                                  : "bg-white/[0.04] text-[#71717A]"
                              }`}
                            >
                              {item.priceSource === "swiggy_indexed"
                                ? "Swiggy indexed"
                                : "Indicative"}
                            </span>
                            {hasVariants && (
                              <span className="text-[11px] font-medium text-[#E5A93C]">
                                · {item.variants.length} portions
                              </span>
                            )}
                            {!item.isAvailable && (
                              <span className="text-[11px] font-semibold text-[#E06D53]">
                                · Unavailable
                              </span>
                            )}
                          </div>
                        </button>

                        <div className="shrink-0">
                          {!item.isAvailable ? (
                            <span className="inline-flex min-h-10 items-center rounded-full border border-white/[0.06] bg-white/[0.03] px-3 text-xs font-medium text-[#71717A]">
                              Sold out
                            </span>
                          ) : hasVariants ? (
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => onSelectDish(item)}
                              className={`min-h-10 rounded-full px-3.5 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                                inCartQty > 0
                                  ? "bg-[#E5A93C] text-[#09090B]"
                                  : "border border-white/15 bg-[#18181E] text-[#FAFAFA] hover:border-[#E5A93C]/60 hover:text-[#E5A93C]"
                              }`}
                            >
                              {inCartQty > 0 ? `In cart (${inCartQty})` : "Select size"}
                            </button>
                          ) : inCartQty > 0 ? (
                            <div className="inline-flex items-center rounded-full bg-[#E5A93C] text-[#09090B] shadow-sm">
                              <button
                                type="button"
                                disabled={isLocked || busyId === item.id}
                                aria-label={`Remove one ${item.displayName}`}
                                onClick={() => void handleStep(item, -1)}
                                className="flex h-10 w-9 items-center justify-center rounded-l-full hover:bg-black/10 disabled:opacity-50"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="tabular-nums min-w-5 text-center text-xs font-bold">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                disabled={isLocked || busyId === item.id}
                                aria-label={`Add one more ${item.displayName}`}
                                onClick={() => void handleStep(item, 1)}
                                className="flex h-10 w-9 items-center justify-center rounded-r-full hover:bg-black/10 disabled:opacity-50"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isLocked || busyId === item.id}
                              onClick={() => void handleStep(item, 1)}
                              aria-label={`Add ${item.displayName}`}
                              className="flex min-h-10 min-w-[74px] items-center justify-center gap-1 rounded-full border border-[#E5A93C]/35 bg-[#E5A93C]/10 px-3.5 py-2 text-xs font-semibold text-[#E5A93C] transition hover:bg-[#E5A93C] hover:text-[#09090B] disabled:opacity-40"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Add</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {/* Category Jump Sheet */}
      <Dialog.Root open={jumpOpen} onOpenChange={setJumpOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs" />
          <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[75dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-white/10 bg-[#121216] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3.5">
              <Dialog.Title className="text-lg font-semibold text-[#FAFAFA]">
                Menu Sections
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close sections"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-[#18181E] text-[#A1A1AA] hover:text-[#FAFAFA]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            <ul className="mt-2 divide-y divide-white/[0.06]">
              {grouped.map(({ category, items: catItems }, idx) => (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => scrollToCategory(category.id)}
                    className="flex min-h-12 w-full items-center justify-between py-2.5 text-left text-sm font-medium text-[#FAFAFA] transition hover:text-[#E5A93C]"
                  >
                    <span className="flex items-center gap-2.5">
                      <span className="font-mono text-[11px] text-[#71717A]">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span>{category.name}</span>
                    </span>
                    <span className="tabular-nums rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-[#A1A1AA]">
                      {catItems.length}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
