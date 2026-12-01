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
      const y = el.getBoundingClientRect().top + window.scrollY - 142;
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
      {/* Quiet Editorial Search & Section Index */}
      <div className="sticky top-[56px] z-20 -mx-4 border-b border-[#E8E2D5] bg-[#FAF8F3]/95 px-4 pb-2 pt-2 backdrop-blur-sm sm:mx-0 sm:px-0">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5C5850]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes..."
              aria-label="Search menu dishes"
              className="min-h-11 w-full rounded-full bg-[#F2EDE2]/85 pl-9 pr-9 text-sm text-[#24231F] placeholder:text-[#5C5850]/75 focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#A33D27]"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#5C5850] hover:text-[#24231F]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setJumpOpen(true)}
            aria-label="Jump to menu category"
            className="flex min-h-11 shrink-0 items-center gap-1 px-2.5 text-xs font-semibold text-[#24231F] transition hover:text-[#A33D27]"
          >
            <span>Sections</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#5C5850]" aria-hidden="true" />
          </button>
        </div>

        {/* Borderless Typographic Filters */}
        <div className="mt-1.5 flex items-center gap-4 overflow-x-auto no-scrollbar">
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
                className={`min-h-8 shrink-0 py-1 text-xs transition ${
                  active
                    ? "font-semibold text-[#24231F] underline decoration-[#A33D27] decoration-2 underline-offset-4"
                    : "font-medium text-[#5C5850] hover:text-[#24231F]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Borderless Category Index Strip */}
        <nav
          aria-label="Menu categories"
          className="mt-1 flex gap-4 overflow-x-auto border-t border-[#ECE6D8] pt-1.5 no-scrollbar"
        >
          {grouped.map(({ category }) => {
            const active = activeCategoryId === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => scrollToCategory(category.id)}
                className={`min-h-9 shrink-0 border-b-2 pb-1 text-xs transition ${
                  active
                    ? "border-[#A33D27] font-semibold text-[#A33D27]"
                    : "border-transparent font-medium text-[#5C5850] hover:text-[#24231F]"
                }`}
              >
                {category.name}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Subtle Price Provenance Caption */}
      <p className="mt-3 text-[11px] leading-relaxed text-[#5C5850]">
        <span className="font-semibold text-[#2E6B47]">Pure Veg</span> · {priceDisclaimer}
      </p>

      {isLocked && (
        <p className="mt-2 text-xs font-medium text-[#A33D27]">
          Your table bill is settled. Ask staff to reopen the table to add more dishes.
        </p>
      )}

      {/* Dish Sections */}
      {grouped.length === 0 ? (
        <div className="mt-12 text-center">
          <p className="font-display text-lg font-medium text-[#24231F]">No matching dishes</p>
          <p className="mt-1 text-sm text-[#5C5850]">
            Clear your search or switch back to the full menu.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setFilterMode("all");
            }}
            className="mt-4 min-h-11 px-4 text-sm font-semibold text-[#A33D27] underline underline-offset-4"
          >
            Show full menu
          </button>
        </div>
      ) : (
        <div className="mt-5 space-y-8">
          {grouped.map(({ category, items: catItems }) => (
            <section
              key={category.id}
              ref={(el) => {
                sectionRefs.current[category.id] = el;
              }}
              aria-labelledby={`cat-heading-${category.id}`}
            >
              <div className="border-b border-[#E8E2D5] pb-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h2
                    id={`cat-heading-${category.id}`}
                    className="font-display text-xl font-semibold tracking-tight text-[#24231F]"
                  >
                    {category.name}
                  </h2>
                  <span className="tabular-nums text-[11px] font-medium text-[#5C5850]">
                    {catItems.length}
                  </span>
                </div>
                {category.description && (
                  <p className="mt-0.5 text-xs text-[#5C5850]">{category.description}</p>
                )}
              </div>

              <ul className="divide-y divide-[#ECE6D8]">
                {catItems.map((item) => {
                  const inCartQty = cartQtyByItem.get(item.id) ?? 0;
                  const hasVariants = item.variants.length > 0;
                  const minPrice = hasVariants
                    ? Math.min(...item.variants.map((v) => v.pricePaise))
                    : item.pricePaise;

                  return (
                    <li key={item.id} className="py-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectDish(item)}
                          className="min-w-0 flex-1 text-left focus:outline-none"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <VegMark className="h-3.5 w-3.5" />
                            <span className="text-[15px] font-semibold leading-snug text-[#24231F]">
                              {item.displayName}
                            </span>
                            {item.portionSize && !hasVariants && (
                              <span className="text-xs font-normal text-[#5C5850]">
                                · {item.portionSize}
                              </span>
                            )}
                          </div>

                          {item.description && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5C5850]">
                              {item.description}
                            </p>
                          )}

                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                            <span className="tabular-nums text-sm font-semibold text-[#24231F]">
                              {hasVariants
                                ? `From ${formatRupees(minPrice)}`
                                : formatRupees(item.pricePaise)}
                            </span>
                            <span
                              className={`text-[11px] ${
                                item.priceSource === "swiggy_indexed"
                                  ? "font-medium text-[#2E6B47]"
                                  : "text-[#5C5850]"
                              }`}
                            >
                              {item.priceSource === "swiggy_indexed"
                                ? "Swiggy indexed"
                                : "Indicative"}
                            </span>
                            {hasVariants && (
                              <span className="text-[11px] font-medium text-[#A33D27]">
                                · {item.variants.length} portions
                              </span>
                            )}
                            {!item.isAvailable && (
                              <span className="text-[11px] font-semibold text-[#A33D27]">
                                · Unavailable
                              </span>
                            )}
                          </div>
                        </button>

                        <div className="shrink-0 pt-0.5">
                          {!item.isAvailable ? (
                            <span className="inline-flex min-h-11 items-center px-2 text-xs font-medium text-[#5C5850]">
                              Sold out
                            </span>
                          ) : hasVariants ? (
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => onSelectDish(item)}
                              className="min-h-11 rounded-full px-3 py-2 text-xs font-semibold text-[#A33D27] transition hover:bg-[#A33D27]/8 disabled:opacity-40"
                            >
                              {inCartQty > 0 ? `In cart (${inCartQty})` : "Select size"}
                            </button>
                          ) : inCartQty > 0 ? (
                            <div className="inline-flex items-center rounded-full bg-[#A33D27] text-white">
                              <button
                                type="button"
                                disabled={isLocked || busyId === item.id}
                                aria-label={`Remove one ${item.displayName}`}
                                onClick={() => void handleStep(item, -1)}
                                className="flex h-10 w-9 items-center justify-center rounded-l-full hover:bg-[#8C3320] disabled:opacity-50"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="tabular-nums min-w-5 text-center text-xs font-semibold">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                disabled={isLocked || busyId === item.id}
                                aria-label={`Add one more ${item.displayName}`}
                                onClick={() => void handleStep(item, 1)}
                                className="flex h-10 w-9 items-center justify-center rounded-r-full hover:bg-[#8C3320] disabled:opacity-50"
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
                              className="flex min-h-11 min-w-[70px] items-center justify-center gap-1 rounded-full px-3 py-2 text-xs font-semibold text-[#A33D27] transition hover:bg-[#A33D27]/8 active:bg-[#A33D27]/12 disabled:opacity-40"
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

      {/* Minimal Category Jump Sheet */}
      <Dialog.Root open={jumpOpen} onOpenChange={setJumpOpen}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-[#24231F]/40" />
          <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[75dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-[#FAF8F3] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl">
            <div className="flex items-center justify-between border-b border-[#E8E2D5] pb-3">
              <Dialog.Title className="font-display text-lg font-semibold text-[#24231F]">
                Menu Sections
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close sections"
                  className="flex h-10 w-10 items-center justify-center rounded-full text-[#5C5850] hover:bg-[#F2EDE2] hover:text-[#24231F]"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            <ul className="mt-1 divide-y divide-[#ECE6D8]">
              {grouped.map(({ category, items: catItems }) => (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => scrollToCategory(category.id)}
                    className="flex min-h-12 w-full items-center justify-between py-2.5 text-left text-sm font-medium text-[#24231F] hover:text-[#A33D27]"
                  >
                    <span>{category.name}</span>
                    <span className="tabular-nums text-xs text-[#5C5850]">{catItems.length}</span>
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
