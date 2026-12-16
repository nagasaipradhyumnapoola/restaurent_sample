"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BellRing,
  ClipboardList,
  Receipt,
  RefreshCw,
  ShoppingBag,
  Type,
  UtensilsCrossed,
  WifiOff,
} from "lucide-react";
import { AssistanceTab } from "@/components/AssistanceTab";
import { BillTab } from "@/components/BillTab";
import { CartSheet } from "@/components/CartSheet";
import { DishDetailSheet } from "@/components/DishDetailSheet";
import { JharokhaBorder, RangoliMandala, SteamingKaapiBadge } from "@/components/HeritageArt";
import { MenuTab } from "@/components/MenuTab";
import { OrdersTab } from "@/components/OrdersTab";
import { formatRupees, VegMark } from "@/components/VegMark";
import type { CustomerSessionData, MenuItemDTO } from "@/types/dining";

type TabId = "menu" | "orders" | "assistance" | "bill";

interface Props {
  initialData: CustomerSessionData;
  tableToken: string;
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `ord-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function DiningWorkspace({ initialData, tableToken }: Props) {
  const [data, setData] = useState<CustomerSessionData>(initialData);
  const [activeTab, setActiveTab] = useState<TabId>("menu");
  const [largeText, setLargeText] = useState(false);
  const [selectedDish, setSelectedDish] = useState<MenuItemDTO | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch("/api/customer/session", { cache: "no-store" });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        if (err?.error?.code === "SESSION_CLOSED") {
          setData((prev) => ({
            ...prev,
            session: { ...prev.session, status: "closed" },
          }));
          return;
        }
        setSyncError("Could not refresh table updates. Tap retry.");
        return;
      }
      const next = (await res.json()) as CustomerSessionData;
      setData(next);
      setSyncError(null);
    } catch {
      setSyncError("Connection interrupted. Showing latest saved view.");
    }
  }, []);

  useEffect(() => {
    setIsOffline(!navigator.onLine);
    const goOffline = () => setIsOffline(true);
    const goOnline = () => {
      setIsOffline(false);
      void refreshSession();
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, [refreshSession]);

  useEffect(() => {
    const es = new EventSource("/api/stream/session");
    es.addEventListener("update", () => {
      void refreshSession();
    });
    return () => {
      es.close();
    };
  }, [refreshSession]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible") {
        void refreshSession();
      }
    }, 3_500);
    return () => clearInterval(timer);
  }, [refreshSession]);

  useEffect(() => {
    const onHashChange = () => {
      const hash = window.location.hash.replace("#", "") as TabId;
      if (["menu", "orders", "assistance", "bill"].includes(hash)) {
        setActiveTab(hash);
      }
    };
    onHashChange();
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  function switchTab(tab: TabId) {
    setActiveTab(tab);
    if (window.location.hash !== `#${tab}`) {
      window.history.pushState(null, "", `#${tab}`);
    }
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }

  async function handleQuickAdd(menuItemId: string, variantId: string | null, delta: number) {
    setSyncError(null);
    try {
      const res = await fetch("/api/cart/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ menuItemId, variantId, quantityDelta: delta }),
      });
      const json = await res.json();
      if (!res.ok) {
        setSyncError(json?.error?.message ?? "Could not update cart.");
        return;
      }
      if (json.cart) {
        setData((prev) => ({ ...prev, cart: json.cart }));
      }
    } catch {
      setSyncError("Offline or slow network — cart change could not be saved.");
    }
  }

  async function handleSheetAdd(payload: {
    menuItemId: string;
    variantId: string | null;
    quantity: number;
    specialInstructions: string;
  }) {
    setSyncError(null);
    const res = await fetch("/api/cart/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        menuItemId: payload.menuItemId,
        variantId: payload.variantId,
        quantityDelta: payload.quantity,
        specialInstructions: payload.specialInstructions,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setSyncError(json?.error?.message ?? "Could not add dish.");
      return;
    }
    if (json.cart) {
      setData((prev) => ({ ...prev, cart: json.cart }));
    }
  }

  async function handleUpdateCartItem(payload: {
    cartItemId: string;
    menuItemId: string;
    variantId: string | null;
    quantity: number;
    specialInstructions?: string;
  }) {
    setSyncError(null);
    const res = await fetch("/api/cart/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      setSyncError(json?.error?.message ?? "Could not update cart item.");
      return;
    }
    if (json.cart) {
      setData((prev) => ({ ...prev, cart: json.cart }));
    }
  }

  async function handleClearCart() {
    const res = await fetch("/api/cart/items", { method: "DELETE" });
    if (res.ok) {
      const json = await res.json();
      if (json.cart) setData((prev) => ({ ...prev, cart: json.cart }));
    }
  }

  async function handleSubmitOrder(): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          expectedCartVersion: data.cart.version,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json?.error?.message ?? "Order submission failed." };
      }
      idempotencyKeyRef.current = generateIdempotencyKey();
      if (json.snapshot) {
        setData((prev) => ({ ...prev, ...json.snapshot }));
      } else {
        await refreshSession();
      }
      setBannerNotice(
        `Round ${json.roundNumber} sent to Classic Foods staff for confirmation.`
      );
      switchTab("orders");
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error. Your cart is preserved — please tap retry." };
    }
  }

  async function handleRequestCancellation(payload: {
    orderItemId: string;
    requestedQuantity: number;
    reasonCode: string;
    reasonNote: string;
  }): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch("/api/cancellations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json?.error?.message ?? "Could not request cancellation." };
      }
      await refreshSession();
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error sending cancellation request." };
    }
  }

  async function handleCreateAssistance(payload: {
    catalogueItemId?: string;
    requestCode: string;
    quantity: number;
    customNote: string;
  }): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch("/api/assistance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json?.error?.message ?? "Could not send request." };
      }
      await refreshSession();
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error sending assistance request." };
    }
  }

  async function handleWithdrawAssistance(
    requestId: string
  ): Promise<{ ok: boolean; error?: string }> {
    try {
      const res = await fetch(`/api/assistance/${requestId}`, { method: "PATCH" });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json?.error?.message ?? "Could not withdraw request." };
      }
      await refreshSession();
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error withdrawing request." };
    }
  }

  async function handleRequestBill(mode: "printed" | "final", acknowledgePendingOrders = false) {
    try {
      const res = await fetch("/api/bill/request-final", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, acknowledgePendingOrders }),
      });
      const json = await res.json();
      if (!res.ok) {
        return {
          ok: false,
          code: json?.error?.code,
          error: json?.error?.message,
          pendingOrderCount: json?.error?.pendingOrderCount,
        };
      }
      await refreshSession();
      return { ok: true };
    } catch {
      return { ok: false, error: "Network error requesting bill." };
    }
  }

  if (data.session.status === "closed") {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4 py-8">
        <div className="heritage-frame animate-heritage-in w-full max-w-md overflow-hidden rounded-3xl text-center">
          <JharokhaBorder className="h-4 w-full" />
          <div className="p-8">
            <div className="mx-auto flex justify-center">
              <RangoliMandala className="h-16 w-16" />
            </div>
            <p className="mt-3 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C2872B]">
              Nandri · Thank you
            </p>
            <h1 className="font-editorial mt-1.5 text-2xl font-bold tracking-tight text-[#211613]">
              Dining Session Completed
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#5C473D]">
              Thank you for visiting{" "}
              <strong className="text-[#211613]">{data.restaurant.name}</strong>. This session for{" "}
              {data.session.tableLabel} has been closed by restaurant staff.
            </p>
            <a
              href={`/r/${data.restaurant.slug}/t/${tableToken}`}
              onClick={async (e) => {
                e.preventDefault();
                await fetch("/api/customer/session", { method: "DELETE" });
                window.location.reload();
              }}
              className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-full bg-[#5C151B] px-6 py-3 text-sm font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12]"
            >
              Start fresh if seated again
            </a>
          </div>
        </div>
      </main>
    );
  }

  const isLocked = data.session.status === "settled";
  const activeOrdersCount = data.orders.filter((o) =>
    ["awaiting_approval", "accepted", "preparing", "ready_to_serve"].includes(o.status)
  ).length;
  const activeAssistCount = data.serviceRequests.filter((r) =>
    ["requested", "acknowledged", "in_progress"].includes(r.status)
  ).length;

  return (
    <div
      className={`min-h-dvh text-[#211613] ${
        data.cart.itemCount > 0 ? "pb-44 md:pb-28" : "pb-28 md:pb-16"
      } ${largeText ? "text-scale-large" : ""}`}
    >
      {/* Frosted Heritage Top Masthead */}
      <header className="sticky top-0 z-30 border-b border-[#C2872B]/30 bg-[#FBF6EA]/92 backdrop-blur-md no-print">
        <div className="mx-auto flex h-[60px] max-w-5xl items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <SteamingKaapiBadge className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <VegMark className="h-3 w-3" />
                <h1 className="font-editorial truncate text-base font-bold leading-tight text-[#211613] sm:text-lg">
                  {data.restaurant.name}
                </h1>
              </div>
              <p className="truncate font-mono text-[11px] font-medium text-[#5C473D]">
                {data.session.tableLabel} · {data.member?.guestLabel ?? "Guest"}
              </p>
            </div>
          </div>

          {/* Desktop Heritage Pill Navigation */}
          <nav
            aria-label="Desktop table navigation"
            className="hidden items-center gap-1 rounded-full border border-[#C2872B]/35 bg-[#F4EAD5]/85 p-1 md:flex"
          >
            {(
              [
                { id: "menu", label: "Menu", badge: 0 },
                { id: "orders", label: "Orders", badge: activeOrdersCount },
                { id: "assistance", label: "Assistance", badge: activeAssistCount },
                { id: "bill", label: "Bill", badge: 0 },
              ] as const
            ).map((nav) => {
              const active = activeTab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => switchTab(nav.id)}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
                    active
                      ? "bg-[#5C151B] text-[#FBF6EA] shadow-sm"
                      : "text-[#5C473D] hover:text-[#211613]"
                  }`}
                >
                  <span>{nav.label}</span>
                  {nav.badge > 0 && (
                    <span
                      className={`tabular-nums rounded-full px-1.5 text-[10px] font-bold ${
                        active
                          ? "bg-[#DFA944] text-[#211613]"
                          : "bg-[#5C151B] text-[#FBF6EA]"
                      }`}
                    >
                      {nav.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setLargeText((v) => !v)}
            aria-pressed={largeText}
            aria-label="Toggle larger text"
            className={`flex min-h-9 shrink-0 items-center gap-1 rounded-full border px-3 text-xs font-semibold transition ${
              largeText
                ? "border-[#5C151B] bg-[#5C151B] text-[#FBF6EA]"
                : "border-[#5C151B]/20 bg-[#F4EAD5]/80 text-[#5C151B] hover:border-[#5C151B]/45"
            }`}
          >
            <Type className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Aa</span>
          </button>
        </div>
      </header>

      {/* Connectivity / Feedback Banners */}
      <div className="mx-auto max-w-5xl px-4 pt-2.5 sm:px-6 no-print">
        {(isOffline || syncError) && (
          <div
            role="alert"
            className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#9B2C25]/35 bg-[#9B2C25]/10 px-3.5 py-2.5 text-xs font-medium text-[#5C151B]"
          >
            <span className="flex items-center gap-2">
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-[#9B2C25]" aria-hidden="true" />
              <span>{isOffline ? "Offline — changes resume when connected." : syncError}</span>
            </span>
            <button
              type="button"
              onClick={() => void refreshSession()}
              className="flex min-h-8 shrink-0 items-center gap-1 rounded-full bg-[#5C151B] px-2.5 text-xs font-semibold text-[#FBF6EA]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {bannerNotice && (
          <div
            role="status"
            className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-[#1E3F2D]/30 bg-[#1E3F2D]/10 px-3.5 py-2.5 text-xs font-semibold text-[#1E3F2D]"
          >
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="shrink-0 underline underline-offset-4"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Centered Workspace Content */}
      <main className="mx-auto max-w-5xl px-4 pt-2 sm:px-6">
        {activeTab === "menu" && (
          <MenuTab
            categories={data.menu.categories}
            items={data.menu.items}
            cartItems={data.cart.items}
            priceDisclaimer={data.restaurant.settings.priceDisclaimer}
            isLocked={isLocked}
            onQuickAdd={handleQuickAdd}
            onSelectDish={(item) => setSelectedDish(item)}
          />
        )}

        {activeTab === "orders" && (
          <OrdersTab
            orders={data.orders}
            isLocked={isLocked}
            onBrowseMenu={() => switchTab("menu")}
            onRequestCancellation={handleRequestCancellation}
          />
        )}

        {activeTab === "assistance" && (
          <AssistanceTab
            catalogue={data.assistanceCatalogue}
            requests={data.serviceRequests}
            managerContactPhone={data.restaurant.settings.managerContactPhone}
            billingContactPhone={data.restaurant.settings.billingContactPhone}
            onCreateRequest={handleCreateAssistance}
            onWithdrawRequest={handleWithdrawAssistance}
          />
        )}

        {activeTab === "bill" && (
          <BillTab data={data} onRequestBill={handleRequestBill} />
        )}
      </main>

      {/* Persistent Royal Maroon Floating Cart Pill */}
      {data.cart.itemCount > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4.65rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md px-4 md:bottom-6 md:max-w-lg no-print">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="heritage-tapestry flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-[#FBF6EA] shadow-[0_14px_34px_rgba(63,13,18,0.45)] transition hover:-translate-y-0.5"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DFA944] text-[#211613]">
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="text-left">
                <p className="text-sm font-semibold leading-tight text-white">
                  {data.cart.itemCount} {data.cart.itemCount === 1 ? "item" : "items"} in table cart
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-[#EADBC0]">
                  {data.session.tableLabel} · {data.session.activeMembersCount}{" "}
                  {data.session.activeMembersCount === 1 ? "device" : "devices"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="tabular-nums text-sm font-bold text-[#DFA944]">
                {formatRupees(data.cart.subtotalPaise)}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#DFA944] px-3 py-1.5 text-xs font-bold text-[#211613]">
                <span>Review</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </div>
          </button>
        </div>
      )}

      {/* Minimal 4-Destination Bottom Navigation (Mobile) */}
      <nav
        aria-label="Primary table navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#C2872B]/35 bg-[#FBF6EA]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden no-print"
      >
        <div className="mx-auto grid max-w-2xl grid-cols-4">
          {(
            [
              { id: "menu", label: "Menu", icon: UtensilsCrossed, badge: 0 },
              { id: "orders", label: "Orders", icon: ClipboardList, badge: activeOrdersCount },
              { id: "assistance", label: "Assistance", icon: BellRing, badge: activeAssistCount },
              { id: "bill", label: "Bill", icon: Receipt, badge: 0 },
            ] as const
          ).map((nav) => {
            const Icon = nav.icon;
            const active = activeTab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => switchTab(nav.id)}
                aria-current={active ? "page" : undefined}
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-semibold transition ${
                  active ? "text-[#5C151B]" : "text-[#7A6255] hover:text-[#211613]"
                }`}
              >
                {active && (
                  <span
                    className="absolute top-0 h-[3px] w-10 rounded-full bg-[#5C151B]"
                    aria-hidden="true"
                  />
                )}
                <span className="relative">
                  <Icon className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
                  {nav.badge > 0 && (
                    <span className="tabular-nums absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#5C151B] px-1 text-[10px] font-bold text-[#FBF6EA]">
                      {nav.badge}
                    </span>
                  )}
                </span>
                <span>{nav.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Dish Detail & Customisation Sheet */}
      <DishDetailSheet
        item={selectedDish}
        open={Boolean(selectedDish)}
        onOpenChange={(open) => {
          if (!open) setSelectedDish(null);
        }}
        onAdd={handleSheetAdd}
        disabled={isLocked}
      />

      {/* Shared Table Cart Sheet */}
      <CartSheet
        open={cartOpen}
        onOpenChange={setCartOpen}
        data={data}
        onUpdateCartItem={handleUpdateCartItem}
        onClearCart={handleClearCart}
        onSubmitOrder={handleSubmitOrder}
      />
    </div>
  );
}
