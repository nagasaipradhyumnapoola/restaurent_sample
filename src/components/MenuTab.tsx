"use client";

import React, { useMemo, useRef, useState } from "react";
import { ChevronDown, ListFilter, Minus, Plus, Search, SlidersHorizontal, X } from "lucide-react";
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
      const y = el.getBoundingClientRect().top + window.scrollY - 148;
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
      {/* Sticky Search & Category Navigation */}
      <div className="sticky top-[60px] z-20 -mx-4 border-b border-[#E5DEC9] bg-[#FAF8F3]/95 px-4 pb-2.5 pt-2 backdrop-blur-sm sm:mx-0 sm:px-0">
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
              placeholder="Search fries, fried rice, paneer, waffles..."
              aria-label="Search menu dishes"
              className="min-h-11 w-full rounded-lg border border-[#CFC5AA] bg-[#FFFFFF] pl-9 pr-9 text-sm text-[#24231F] placeholder:text-[#5C5850]/70 focus:border-[#A33D27] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#5C5850] hover:bg-[#F3EFE6]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setJumpOpen(true)}
            aria-label="Jump to menu category"
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg border border-[#CFC5AA] bg-[#FFFFFF] px-3 text-xs font-semibold text-[#24231F] hover:bg-[#F3EFE6]"
          >
            <ListFilter className="h-4 w-4 text-[#A33D27]" aria-hidden="true" />
            <span>Sections</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#5C5850]" aria-hidden="true" />
          </button>
        </div>

        {/* Filters */}
        <div className="mt-2 flex items-center gap-2 overflow-x-auto no-scrollbar">
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[#5C5850]">
            <SlidersHorizontal className="h-3 w-3" aria-hidden="true" />
          </span>
          {(
            [
              { id: "all", label: `All (${items.length})` },
              { id: "available", label: "Available now" },
              { id: "indexed", label: "Swiggy-indexed prices" },
            ] as const
          ).map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => setFilterMode(chip.id)}
              aria-pressed={filterMode === chip.id}
              className={`min-h-8 shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition ${
                filterMode === chip.id
                  ? "border-[#24231F] bg-[#24231F] text-white"
                  : "border-[#E5DEC9] bg-[#FFFFFF] text-[#5C5850] hover:border-[#CFC5AA]"
              }`}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {/* Category Pills */}
        <nav aria-label="Menu categories" className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
          {grouped.map(({ category }) => {
            const active = activeCategoryId === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => scrollToCategory(category.id)}
                className={`min-h-9 shrink-0 rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-[#A33D27] text-white"
                    : "bg-[#F3EFE6] text-[#24231F] hover:bg-[#E5DEC9]"
                }`}
              >
                {category.name}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Price provenance note */}
      <div className="mt-3 rounded-lg border border-[#E5DEC9] bg-[#F3EFE6]/70 px-3.5 py-2.5 text-xs leading-relaxed text-[#5C5850]">
        <strong className="font-semibold text-[#24231F]">Classic Foods Pilot Menu · Pure Veg.</strong>{" "}
        {priceDisclaimer}
      </div>

      {isLocked && (
        <div className="mt-3 rounded-lg border border-[#A33D27]/35 bg-[#A33D27]/8 px-3.5 py-2.5 text-xs font-medium text-[#8C3320]">
          Your table bill is settled. Ask staff to reopen the table if you wish to order additional dishes.
        </div>
      )}

      {/* Dish Sections */}
      {grouped.length === 0 ? (
        <div className="mt-10 rounded-xl border border-[#E5DEC9] bg-[#FFFFFF] p-6 text-center">
          <p className="font-display text-lg font-semibold text-[#24231F]">No matching dishes</p>
          <p className="mt-1 text-sm text-[#5C5850]">
            Try clearing your search or switching back to all dishes.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setFilterMode("all");
            }}
            className="mt-4 min-h-11 rounded-lg bg-[#24231F] px-4 py-2 text-sm font-semibold text-white"
          >
            Show full menu
          </button>
        </div>
      ) : (
        <div className="mt-4 space-y-7">
          {grouped.map(({ category, items: catItems }) => (
            <section
              key={category.id}
              ref={(el) => {
                sectionRefs.current[category.id] = el;
              }}
              aria-labelledby={`cat-heading-${category.id}`}
            >
              <div className="border-b border-[#E5DEC9] pb-2">
                <div className="flex items-baseline justify-between gap-2">
                  <h2
                    id={`cat-heading-${category.id}`}
                    className="font-display text-xl font-semibold text-[#24231F]"
                  >
                    {category.name}
                  </h2>
                  <span className="text-xs font-medium text-[#5C5850]">
                    {catItems.length} {catItems.length === 1 ? "item" : "items"}
                  </span>
                </div>
                {category.description && (
                  <p className="mt-0.5 text-xs text-[#5C5850]">{category.description}</p>
                )}
              </div>

              <ul className="divide-y divide-[#E5DEC9]">
                {catItems.map((item) => {
                  const inCartQty = cartQtyByItem.get(item.id) ?? 0;
                  const hasVariants = item.variants.length > 0;
                  const minPrice = hasVariants
                    ? Math.min(...item.variants.map((v) => v.pricePaise))
                    : item.pricePaise;

                  return (
                    <li key={item.id} className="py-3">
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectDish(item)}
                          className="min-w-0 flex-1 text-left focus:outline-none"
                        >
                          <div className="flex items-center gap-2">
                            <VegMark className="h-3.5 w-3.5" />
                            <span className="text-[15px] font-semibold leading-snug text-[#24231F]">
                              {item.displayName}
                            </span>
                            {item.portionSize && !hasVariants && (
                              <span className="rounded bg-[#F3EFE6] px-1.5 py-0.5 text-[11px] font-medium text-[#5C5850]">
                                {item.portionSize}
                              </span>
                            )}
                          </div>

                          {item.description && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5C5850]">
                              {item.description}
                            </p>
                          )}

                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <span className="tabular-nums text-sm font-semibold text-[#24231F]">
                              {hasVariants ? `From ${formatRupees(minPrice)}` : formatRupees(item.pricePaise)}
                            </span>
                            <span
                              className={`text-[11px] font-medium ${
                                item.priceSource === "swiggy_indexed"
                                  ? "text-[#2E6B47]"
                                  : "text-[#5C5850]"
                              }`}
                            >
                              {item.priceSource === "swiggy_indexed" ? "· Swiggy indexed" : "· Indicative"}
                            </span>
                            {hasVariants && (
                              <span className="text-[11px] font-medium text-[#A33D27]">
                                · {item.variants.length} portions
                              </span>
                            )}
                            {!item.isAvailable && (
                              <span className="rounded bg-[#A33D27]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#A33D27]">
                                Unavailable
                              </span>
                            )}
                          </div>
                        </button>

                        <div className="shrink-0 pt-0.5">
                          {!item.isAvailable ? (
                            <span className="inline-flex min-h-11 items-center rounded-lg border border-[#E5DEC9] bg-[#F3EFE6] px-3 text-xs font-medium text-[#5C5850]">
                              Sold out
                            </span>
                          ) : hasVariants ? (
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => onSelectDish(item)}
                              className="min-h-11 rounded-lg border border-[#A33D27] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#A33D27] transition hover:bg-[#A33D27] hover:text-white disabled:opacity-40"
                            >
                              {inCartQty > 0 ? `In cart (${inCartQty})` : "Select size"}
                            </button>
                          ) : inCartQty > 0 ? (
                            <div className="inline-flex items-center rounded-lg border border-[#A33D27] bg-[#A33D27] text-white">
                              <button
                                type="button"
                                disabled={isLocked || busyId === item.id}
                                aria-label={`Remove one ${item.displayName}`}
                                onClick={() => void handleStep(item, -1)}
                                className="flex h-11 w-10 items-center justify-center hover:bg-[#8C3320] disabled:opacity-50"
                              >
                                <Minus className="h-4 w-4" />
                              </button>
                              <span className="tabular-nums min-w-6 text-center text-sm font-semibold">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                disabled={isLocked || busyId === item.id}
                                aria-label={`Add one more ${item.displayName}`}
                                onClick={() => void handleStep(item, 1)}
                                className="flex h-11 w-10 items-center justify-center hover:bg-[#8C3320] disabled:opacity-50"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isLocked || busyId === item.id}
                              onClick={() => void handleStep(item, 1)}
                              aria-label={`Add ${item.displayName}`}
                              className="flex min-h-11 min-w-[78px] items-center justify-center gap-1 rounded-lg border border-[#A33D27] bg-[#FFFFFF] px-3.5 py-2 text-xs font-semibold text-[#A33D27] transition hover:bg-[#A33D27] hover:text-white disabled:opacity-40"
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
          <Dialog.Overlay className="fixed inset-0 z-40 bg-[#24231F]/45" />
          <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[75dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border-t border-[#E5DEC9] bg-[#FAF8F3] p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:border">
            <div className="flex items-center justify-between pb-3 border-b border-[#E5DEC9]">
              <Dialog.Title className="font-display text-lg font-semibold text-[#24231F]">
                Menu Sections
              </Dialog.Title>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close sections"
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E5DEC9] bg-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </Dialog.Close>
            </div>
            <ul className="mt-2 divide-y divide-[#E5DEC9]">
              {grouped.map(({ category, items: catItems }) => (
                <li key={category.id}>
                  <button
                    type="button"
                    onClick={() => scrollToCategory(category.id)}
                    className="flex min-h-12 w-full items-center justify-between py-2.5 text-left text-sm font-medium text-[#24231F] hover:text-[#A33D27]"
                  >
                    <span>{category.name}</span>
                    <span className="tabular-nums rounded-full bg-[#F3EFE6] px-2.5 py-0.5 text-xs text-[#5C5850]">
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
