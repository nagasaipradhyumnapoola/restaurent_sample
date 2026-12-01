"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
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

  // Maintain one idempotency key per cart submission attempt until cleared/succeeded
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

  // Online / Offline listeners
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

  // Real-time SSE subscription for multi-device cart, orders, assistance & bill sync
  useEffect(() => {
    const es = new EventSource("/api/stream/session");
    es.addEventListener("update", () => {
      void refreshSession();
    });
    es.onerror = () => {
      // Browser EventSource reconnects automatically; we also revalidate cleanly
    };
    return () => {
      es.close();
    };
  }, [refreshSession]);

  // Fallback periodic sync every 15s for ultra-reliable multi-device recovery
  useEffect(() => {
    const timer = setInterval(() => {
      if (navigator.onLine) void refreshSession();
    }, 15_000);
    return () => clearInterval(timer);
  }, [refreshSession]);

  // Support browser back navigation across tabs cleanly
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
      // Rotate key for the next round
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

  // Closed dining session screen
  if (data.session.status === "closed") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-8">
        <div className="rounded-2xl border border-[#E5DEC9] bg-[#FFFFFF] p-6 text-center">
          <VegMark className="mx-auto h-5 w-5" />
          <h1 className="font-display mt-3 text-2xl font-semibold text-[#24231F]">
            Dining Session Completed
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5C5850]">
            Thank you for visiting <strong className="text-[#24231F]">{data.restaurant.name}</strong>
            . This session for {data.session.tableLabel} has been closed by restaurant staff.
          </p>
          <a
            href={`/r/${data.restaurant.slug}/t/${tableToken}`}
            onClick={async (e) => {
              e.preventDefault();
              await fetch("/api/customer/session", { method: "DELETE" });
              window.location.reload();
            }}
            className="mt-5 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[#A33D27] px-5 py-3 text-sm font-semibold text-white"
          >
            Start fresh if seated again
          </a>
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
    <div className={`min-h-dvh pb-36 ${largeText ? "text-scale-large" : ""}`}>
      {/* Sticky Top Header */}
      <header className="sticky top-0 z-30 border-b border-[#E5DEC9] bg-[#FAF8F3]/95 backdrop-blur-sm no-print">
        <div className="mx-auto flex h-[60px] max-w-2xl items-center justify-between gap-2 px-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <VegMark className="h-3.5 w-3.5" />
              <h1 className="font-display truncate text-lg font-semibold text-[#24231F]">
                {data.restaurant.name}
              </h1>
            </div>
            <p className="truncate text-xs text-[#5C5850]">
              {data.session.tableLabel} · {data.member?.guestLabel ?? "Guest"}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLargeText((v) => !v)}
              aria-pressed={largeText}
              aria-label="Toggle larger text"
              className={`flex min-h-10 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold ${
                largeText
                  ? "border-[#24231F] bg-[#24231F] text-white"
                  : "border-[#CFC5AA] bg-[#FFFFFF] text-[#24231F]"
              }`}
            >
              <Type className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Aa</span>
            </button>
          </div>
        </div>
      </header>

      {/* Connectivity / Feedback Banners */}
      <div className="mx-auto max-w-2xl px-4 pt-2 no-print">
        {(isOffline || syncError) && (
          <div
            role="alert"
            className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-[#A33D27]/40 bg-[#A33D27]/10 px-3 py-2 text-xs font-medium text-[#8C3320]"
          >
            <span className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{isOffline ? "You appear offline. Cart changes will resume when connected." : syncError}</span>
            </span>
            <button
              type="button"
              onClick={() => void refreshSession()}
              className="flex min-h-8 items-center gap-1 rounded bg-white px-2.5 text-xs font-semibold text-[#A33D27]"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {bannerNotice && (
          <div
            role="status"
            className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-[#2E6B47]/35 bg-[#2E6B47]/10 px-3 py-2 text-xs font-medium text-[#2E6B47]"
          >
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}
      </div>

      {/* Main Content */}
      <main className="mx-auto max-w-2xl px-4 pt-2">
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

      {/* Persistent Compact Cart Bar (only when cart has items) */}
      {data.cart.itemCount > 0 && (
        <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-2xl px-4 no-print">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex min-h-13 w-full items-center justify-between gap-3 rounded-xl bg-[#A33D27] px-4 py-3 text-white shadow-lg transition hover:bg-[#8C3320]"
          >
            <div className="flex items-center gap-2.5">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
              <div className="text-left">
                <p className="text-sm font-semibold leading-tight">
                  {data.cart.itemCount} {data.cart.itemCount === 1 ? "item" : "items"} in table cart
                </p>
                <p className="text-[11px] text-white/85">Shared across {data.session.tableLabel}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="tabular-nums text-base font-bold">
                {formatRupees(data.cart.subtotalPaise)}
              </span>
              <span className="rounded-md bg-white/15 px-2.5 py-1 text-xs font-semibold">
                Review &amp; Send
              </span>
            </div>
          </button>
        </div>
      )}

      {/* Exactly 4 Primary Bottom Navigation Destinations */}
      <nav
        aria-label="Primary table navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5DEC9] bg-[#FFFFFF]/98 pb-[env(safe-area-inset-bottom)] backdrop-blur-sm no-print"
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
                className={`relative flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-xs font-semibold transition ${
                  active ? "text-[#A33D27]" : "text-[#5C5850] hover:text-[#24231F]"
                }`}
              >
                {active && (
                  <span className="absolute top-0 h-[3px] w-10 rounded-b-full bg-[#A33D27]" />
                )}
                <span className="relative">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                  {nav.badge > 0 && (
                    <span className="tabular-nums absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#A33D27] px-1 text-[10px] font-bold text-white">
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
