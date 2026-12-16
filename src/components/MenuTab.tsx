"use client";

import React, { useMemo, useRef, useState } from "react";
import { ChevronDown, Minus, Plus, Search, Sparkles, X } from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { HeritageSticker, JharokhaBorder, RangoliMandala } from "@/components/HeritageArt";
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
      const y = el.getBoundingClientRect().top + window.scrollY - 196;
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
      {/* Sticky Warm Parchment Search & Filter Dock */}
      <div className="sticky top-[60px] z-20 -mx-4 border-b border-[#C2872B]/30 bg-[#F4EAD5]/95 px-4 pb-2.5 pt-2.5 backdrop-blur-md sm:mx-0 sm:px-0">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7A6255]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dishes..."
              aria-label="Search menu dishes"
              className="min-h-11 w-full rounded-xl border border-[#5C151B]/20 bg-[#FBF6EA] pl-10 pr-9 text-sm text-[#211613] placeholder:text-[#7A6255]/75 focus:border-[#5C151B] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#5C473D] hover:text-[#211613]"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setJumpOpen(true)}
            aria-label="Jump to menu category"
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-[#5C151B]/20 bg-[#FBF6EA] px-3.5 text-xs font-semibold text-[#5C151B] transition hover:border-[#5C151B]"
          >
            <span>Sections</span>
            <ChevronDown className="h-3.5 w-3.5 text-[#C2872B]" aria-hidden="true" />
          </button>
        </div>

        {/* Filter Pills */}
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
                    ? "bg-[#5C151B] text-[#FBF6EA] shadow-sm"
                    : "border border-[#5C151B]/15 bg-[#FBF6EA] text-[#5C473D] hover:text-[#211613]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Category Strip */}
        <nav
          aria-label="Menu categories"
          className="mt-2 flex gap-1.5 overflow-x-auto border-t border-[#C2872B]/20 pt-2 no-scrollbar"
        >
          {grouped.map(({ category }) => {
            const active = activeCategoryId === category.id;
            return (
              <button
                key={category.id}
                type="button"
                onClick={() => scrollToCategory(category.id)}
                className={`min-h-8 shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  active
                    ? "bg-[#EADBC0] text-[#5C151B] ring-1 ring-[#C2872B]/55"
                    : "text-[#5C473D] hover:bg-[#EADBC0]/50 hover:text-[#211613]"
                }`}
              >
                {category.name}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Heritage Kitchen Sticker & Provenance Card */}
      <div className="heritage-card mt-3.5 flex items-center justify-between gap-3 rounded-2xl p-3.5">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <HeritageSticker
              label="Pure Veg"
              sublabel="Freshly Prepared"
              tone="forest"
              rotate="-1deg"
              icon={<VegMark className="h-3 w-3" />}
            />
            <HeritageSticker
              label="South-Indian Kitchen"
              tone="gold"
              rotate="1deg"
              icon={<Sparkles className="h-3 w-3" aria-hidden="true" />}
            />
          </div>
          <p className="text-[11px] leading-relaxed text-[#5C473D]">{priceDisclaimer}</p>
        </div>
        <img
          src="/heritage/sticker-tiffin.jpg"
          alt=""
          aria-hidden="true"
          className="animate-sticker-float hidden h-16 w-16 shrink-0 rounded-xl object-cover mix-blend-multiply sm:block"
        />
      </div>

      {isLocked && (
        <div className="mt-2.5 rounded-xl border border-[#9B2C25]/35 bg-[#9B2C25]/10 px-3.5 py-2.5 text-xs font-semibold text-[#5C151B]">
          Your table bill is settled. Ask staff to reopen the table to add more dishes.
        </div>
      )}

      {/* Dish Sections */}
      {grouped.length === 0 ? (
        <div className="heritage-frame mt-8 rounded-3xl p-8 text-center">
          <p className="font-editorial text-lg font-semibold text-[#211613]">No matching dishes</p>
          <p className="mt-1 text-sm text-[#5C473D]">
            Clear your search or switch back to the full menu.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setFilterMode("all");
            }}
            className="mt-4 min-h-11 rounded-full bg-[#5C151B] px-5 text-xs font-semibold text-[#FBF6EA]"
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
              className="heritage-card animate-heritage-in overflow-hidden rounded-2xl"
            >
              <div className="relative overflow-hidden border-b border-[#C2872B]/25 bg-[#EADBC0]/45 px-4 py-3.5">
                <div className="pointer-events-none absolute -right-5 -top-5 opacity-20">
                  <RangoliMandala className="h-20 w-20" reverse={catIndex % 2 === 1} />
                </div>
                <div className="relative flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-md bg-[#5C151B] px-2 py-0.5 font-mono text-[10px] font-bold text-[#DFA944]">
                      {String(catIndex + 1).padStart(2, "0")}
                    </span>
                    <h2
                      id={`cat-heading-${category.id}`}
                      className="font-editorial text-lg font-bold tracking-tight text-[#211613] sm:text-xl"
                    >
                      {category.name}
                    </h2>
                  </div>
                  <span className="tabular-nums rounded-full border border-[#C2872B]/40 bg-[#FBF6EA] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#5C151B]">
                    {catItems.length}
                  </span>
                </div>
                {category.description && (
                  <p className="relative mt-1 text-xs leading-relaxed text-[#5C473D]">
                    {category.description}
                  </p>
                )}
              </div>

              <ul className="grid divide-y divide-[#5C151B]/10 md:grid-cols-2 md:gap-px md:divide-y-0 md:bg-[#5C151B]/10">
                {catItems.map((item) => {
                  const inCartQty = cartQtyByItem.get(item.id) ?? 0;
                  const hasVariants = item.variants.length > 0;
                  const minPrice = hasVariants
                    ? Math.min(...item.variants.map((v) => v.pricePaise))
                    : item.pricePaise;

                  return (
                    <li
                      key={item.id}
                      className="bg-[#FBF6EA] px-4 py-3.5 transition hover:bg-[#FFFDF8]"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => onSelectDish(item)}
                          className="min-w-0 flex-1 text-left focus:outline-none"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <VegMark className="h-3.5 w-3.5" />
                            <span className="text-[15px] font-semibold leading-snug text-[#211613]">
                              {item.displayName}
                            </span>
                            {item.portionSize && !hasVariants && (
                              <span className="text-xs font-normal text-[#7A6255]">
                                · {item.portionSize}
                              </span>
                            )}
                          </div>

                          {item.description && (
                            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#5C473D]">
                              {item.description}
                            </p>
                          )}

                          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                            <span className="tabular-nums text-sm font-bold text-[#211613]">
                              {hasVariants
                                ? `From ${formatRupees(minPrice)}`
                                : formatRupees(item.pricePaise)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                item.priceSource === "swiggy_indexed"
                                  ? "bg-[#1E3F2D]/12 text-[#1E3F2D]"
                                  : "bg-[#EADBC0]/75 text-[#5C473D]"
                              }`}
                            >
                              {item.priceSource === "swiggy_indexed"
                                ? "Swiggy indexed"
                                : "Indicative"}
                            </span>
                            {hasVariants && (
                              <span className="text-[11px] font-semibold text-[#5C151B]">
                                · {item.variants.length} portions
                              </span>
                            )}
                            {!item.isAvailable && (
                              <span className="text-[11px] font-semibold text-[#9B2C25]">
                                · Unavailable
                              </span>
                            )}
                          </div>
                        </button>

                        <div className="shrink-0">
                          {!item.isAvailable ? (
                            <span className="inline-flex min-h-10 items-center rounded-full border border-[#5C151B]/15 bg-[#EADBC0]/45 px-3 text-xs font-medium text-[#7A6255]">
                              Sold out
                            </span>
                          ) : hasVariants ? (
                            <button
                              type="button"
                              disabled={isLocked}
                              onClick={() => onSelectDish(item)}
                              className={`min-h-10 rounded-full px-3.5 py-2 text-xs font-semibold transition disabled:opacity-40 ${
                                inCartQty > 0
                                  ? "bg-[#5C151B] text-[#FBF6EA] shadow-sm"
                                  : "border border-[#5C151B]/25 bg-[#EADBC0]/55 text-[#5C151B] hover:border-[#5C151B] hover:bg-[#5C151B] hover:text-[#FBF6EA]"
                              }`}
                            >
                              {inCartQty > 0 ? `In cart (${inCartQty})` : "Select size"}
                            </button>
                          ) : inCartQty > 0 ? (
                            <div className="inline-flex items-center rounded-full bg-[#5C151B] text-[#FBF6EA] shadow-sm">
                              <button
                                type="button"
                                disabled={isLocked || busyId === item.id}
                                aria-label={`Remove one ${item.displayName}`}
                                onClick={() => void handleStep(item, -1)}
                                className="flex h-10 w-9 items-center justify-center rounded-l-full hover:bg-black/15 disabled:opacity-50"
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
                                className="flex h-10 w-9 items-center justify-center rounded-r-full hover:bg-black/15 disabled:opacity-50"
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
                              className="flex min-h-10 min-w-[74px] items-center justify-center gap-1 rounded-full border border-[#5C151B]/30 bg-[#EADBC0]/55 px-3.5 py-2 text-xs font-bold text-[#5C151B] transition hover:bg-[#5C151B] hover:text-[#FBF6EA] disabled:opacity-40"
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
          <Dialog.Overlay className="fixed inset-0 z-40 bg-[#211613]/50 backdrop-blur-xs" />
          <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[75dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-[#C2872B]/40 bg-[#FBF6EA] pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl focus:outline-none sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            <JharokhaBorder className="h-3.5 w-full" />
            <div className="p-5 pt-3">
              <div className="flex items-center justify-between border-b border-[#5C151B]/12 pb-3">
                <Dialog.Title className="font-editorial text-lg font-bold text-[#211613]">
                  Menu Sections
                </Dialog.Title>
                <Dialog.Close asChild>
                  <button
                    type="button"
                    aria-label="Close sections"
                    className="flex h-9 w-9 items-center justify-center rounded-full border border-[#5C151B]/15 bg-[#F4EAD5] text-[#5C151B] hover:bg-[#EADBC0]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </Dialog.Close>
              </div>
              <ul className="mt-2 divide-y divide-[#5C151B]/10">
                {grouped.map(({ category, items: catItems }, idx) => (
                  <li key={category.id}>
                    <button
                      type="button"
                      onClick={() => scrollToCategory(category.id)}
                      className="flex min-h-12 w-full items-center justify-between py-2.5 text-left text-sm font-semibold text-[#211613] transition hover:text-[#5C151B]"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="font-mono text-[11px] font-bold text-[#C2872B]">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <span>{category.name}</span>
                      </span>
                      <span className="tabular-nums rounded-full bg-[#EADBC0] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#5C151B]">
                        {catItems.length}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
