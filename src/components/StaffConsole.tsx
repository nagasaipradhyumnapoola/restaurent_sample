"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Ban,
  BellRing,
  CheckCircle2,
  ClipboardList,
  Download,
  LogOut,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  RotateCw,
  Settings,
  ShieldCheck,
  Utensils,
} from "lucide-react";
import {
  FloralRangoliDivider,
  JharokhaBorder,
  RangoliMandala,
  SteamingKaapiBadge,
} from "@/components/HeritageArt";
import { formatRupees, VegMark } from "@/components/VegMark";
import { CANCELLATION_REASONS } from "@/lib/validation";

interface StaffDashboardData {
  staff: {
    id: string;
    username: string;
    displayName: string;
    roleName: "manager" | "billing" | "kitchen" | "waiter";
    roleDisplayName: string;
    permissions: string[];
  };
  restaurant: {
    id: string;
    slug: string;
    name: string;
    settings: {
      taxRateBps: number;
      taxInclusive: boolean;
      taxLabel: string;
      requestEscalationMinutes: number;
      showManagerContact: boolean;
      showBillingContact: boolean;
    };
  };
  tables: Array<{
    id: string;
    tableNumber: number;
    displayLabel: string;
    seatingCapacity: number;
    qrToken: string | null;
    activeSessionId: string | null;
    sessionStatus: string;
    billId: string | null;
    billNumber: string | null;
    billStatus: string | null;
    totalPaise: number;
  }>;
  orders: Array<{
    id: string;
    diningSessionId: string;
    roundNumber: number;
    status: string;
    tableNumber: number;
    tableLabel: string;
    submittedByLabel: string;
    rejectionReason: string | null;
    createdAt: string;
    items: Array<{
      id: string;
      displayName: string;
      variantName: string | null;
      unitPricePaise: number;
      quantity: number;
      cancelledQuantity: number;
      effectiveQuantity: number;
      specialInstructions: string;
      status: string;
    }>;
  }>;
  serviceRequests: Array<{
    id: string;
    diningSessionId: string;
    tableNumber: number;
    tableLabel: string;
    requestCode: string;
    requestLabel: string;
    quantity: number;
    customNote: string;
    status: string;
    isEscalated: boolean;
    acknowledgedByName: string | null;
    createdAt: string;
  }>;
  cancellationRequests: Array<{
    id: string;
    diningSessionId: string;
    orderId: string;
    orderItemId: string;
    roundNumber: number;
    tableNumber: number;
    tableLabel: string;
    itemName: string;
    variantName: string | null;
    unitPricePaise: number;
    requestedQuantity: number;
    reasonCode: string;
    reasonNote: string;
    status: string;
    initiatedByType: string;
    decisionNote: string | null;
    reviewerName: string | null;
    createdAt: string;
  }>;
  menu: {
    items: Array<{
      id: string;
      displayName: string;
      pricePaise: number;
      isAvailable: boolean;
      variants: Array<{ id: string; name: string; pricePaise: number }>;
    }>;
  };
  assistanceCatalogue: Array<{
    id: string;
    code: string;
    label: string;
    isEnabled: boolean;
  }>;
  auditLogs: Array<{
    id: string;
    actorType: string;
    actorId: string;
    action: string;
    entityType: string;
    entityId: string;
    createdAt: string;
  }>;
}

interface QrCard {
  tableId: string;
  tableNumber: number;
  displayLabel: string;
  seatingCapacity: number;
  token: string;
  relativePath: string;
  fullUrl: string;
  svg: string;
  pngDataUrl: string;
}

type StaffTab = "orders" | "assistance" | "cancellations" | "tables" | "qr" | "settings";

const DEMO_ACCOUNTS = [
  { label: "Manager", username: "manager", password: "classic-manager-demo" },
  { label: "Billing", username: "billing", password: "classic-billing-demo" },
  { label: "Kitchen", username: "kitchen", password: "classic-kitchen-demo" },
  { label: "Waiter", username: "waiter", password: "classic-waiter-demo" },
];

export function StaffConsole({ initialTab }: { initialTab?: string }) {
  const [dashboard, setDashboard] = useState<StaffDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [username, setUsername] = useState("manager");
  const [password, setPassword] = useState("classic-manager-demo");
  const [activeTab, setActiveTab] = useState<StaffTab>(
    initialTab && ["orders", "assistance", "cancellations", "tables", "qr", "settings"].includes(initialTab)
      ? (initialTab as StaffTab)
      : "orders"
  );
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [qrCards, setQrCards] = useState<QrCard[]>([]);
  const [rejectDrafts, setRejectDrafts] = useState<Record<string, string>>({});
  const [cancelNotes, setCancelNotes] = useState<Record<string, string>>({});
  const [paymentMethodBySession, setPaymentMethodBySession] = useState<Record<string, string>>({});
  const [printingSessionId, setPrintingSessionId] = useState<string | null>(null);
  const [assistedSessionId, setAssistedSessionId] = useState("");
  const [assistedItemId, setAssistedItemId] = useState("");
  const [assistedQty, setAssistedQty] = useState(1);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/staff/dashboard", { cache: "no-store" });
      if (res.status === 401) {
        setDashboard(null);
        setLoading(false);
        return;
      }
      const data = (await res.json()) as StaffDashboardData;
      setDashboard(data);
      setLoading(false);

      if (data.tables) {
        const openTables = data.tables.filter(
          (t) => t.activeSessionId && t.sessionStatus === "open"
        );
        if (
          openTables.length > 0 &&
          !openTables.some((t) => t.activeSessionId === assistedSessionId)
        ) {
          setAssistedSessionId(openTables[0].activeSessionId!);
        } else if (openTables.length === 0 && assistedSessionId) {
          setAssistedSessionId("");
        }
      }
      if (!assistedItemId && data.menu?.items?.[0]) {
        setAssistedItemId(data.menu.items[0].id);
      }
    } catch {
      setLoading(false);
    }
  }, [assistedItemId, assistedSessionId]);

  const loadQrCards = useCallback(async () => {
    if (typeof window === "undefined") return;
    const res = await fetch(`/api/staff/qr?origin=${encodeURIComponent(window.location.origin)}`, {
      cache: "no-store",
    });
    if (res.ok) {
      const json = await res.json();
      setQrCards(json.cards ?? []);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!dashboard) return;
    if (dashboard.staff.permissions.includes("qr:manage")) {
      void loadQrCards();
    }
    const es = new EventSource("/api/stream/staff");
    es.addEventListener("update", () => {
      void loadDashboard();
    });
    const poll = setInterval(() => {
      if (navigator.onLine && document.visibilityState === "visible") {
        void loadDashboard();
      }
    }, 3_500);
    return () => {
      clearInterval(poll);
      es.close();
    };
  }, [dashboard?.staff.id, loadDashboard, loadQrCards]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const res = await fetch("/api/staff/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const json = await res.json();
    if (!res.ok) {
      setAuthError(json?.error?.message ?? "Sign in failed.");
      return;
    }
    await loadDashboard();
  }

  async function handleLogout() {
    await fetch("/api/staff/logout", { method: "POST" });
    setDashboard(null);
    setQrCards([]);
    setActiveTab("orders");
  }

  async function postAction(url: string, body: object, okText: string) {
    setFeedback(null);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setFeedback({ type: "err", text: json?.error?.message ?? "Action not permitted or failed." });
      return false;
    }
    setFeedback({ type: "ok", text: okText });
    await loadDashboard();
    return true;
  }

  if (loading) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4 py-12 text-center text-sm text-[#5C473D]">
        Loading Classic Foods staff workspace...
      </main>
    );
  }

  if (!dashboard) {
    return (
      <main className="relative flex min-h-dvh items-center justify-center overflow-x-clip px-4 py-8 sm:px-6">
        <div className="pointer-events-none fixed -left-24 -top-24 hidden opacity-20 lg:block">
          <RangoliMandala className="h-64 w-64" />
        </div>
        <div className="pointer-events-none fixed -bottom-24 -right-24 hidden opacity-20 lg:block">
          <RangoliMandala className="h-64 w-64" reverse />
        </div>

        <div className="heritage-frame animate-heritage-in relative w-full max-w-md overflow-hidden rounded-3xl">
          <JharokhaBorder className="h-4 w-full" />
          <div className="p-6 pt-4 sm:p-8 sm:pt-5">
            <div className="flex items-center justify-between border-b border-[#C2872B]/25 pb-4">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3F2D]">
                <VegMark className="h-3.5 w-3.5" />
                Classic Foods
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C2872B]/40 bg-[#EADBC0]/65 px-2.5 py-0.5 text-xs font-semibold text-[#5C151B]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#5C151B]" aria-hidden="true" />
                Staff Access
              </span>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3">
              <div>
                <h1 className="font-editorial text-2xl font-bold tracking-tight text-[#211613]">
                  Staff Control Panel
                </h1>
                <p className="mt-1 text-xs text-[#5C473D]">
                  Role-based operational interface for Manager, Billing Counter, Kitchen, and Waiter
                  testing.
                </p>
              </div>
              <div className="h-12 w-12 shrink-0 overflow-hidden rounded-full border border-[#C2872B]/50">
                <img
                  src="/heritage/sticker-mandala.jpg"
                  alt=""
                  aria-hidden="true"
                  className="animate-rangoli-slow h-full w-full object-cover"
                />
              </div>
            </div>

            <div className="mt-5">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#5C151B]">
                Quick-fill demo role:
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.username}
                    type="button"
                    onClick={() => {
                      setUsername(acc.username);
                      setPassword(acc.password);
                      setAuthError(null);
                    }}
                    className={`min-h-10 rounded-xl border px-3 text-xs font-semibold transition ${
                      username === acc.username
                        ? "border-[#5C151B] bg-[#5C151B] text-[#FBF6EA] shadow-sm"
                        : "border-[#5C151B]/20 bg-[#F4EAD5]/65 text-[#211613] hover:border-[#C2872B]"
                    }`}
                  >
                    {acc.label}
                  </button>
                ))}
              </div>
            </div>

            <form className="mt-5 space-y-3.5" onSubmit={handleLogin}>
              <div>
                <label
                  htmlFor="staff-user"
                  className="block text-xs font-bold uppercase tracking-wider text-[#5C151B]"
                >
                  Staff Username
                </label>
                <input
                  id="staff-user"
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3.5 text-sm text-[#211613] focus:border-[#5C151B] focus:bg-[#FFFDF8] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="staff-pass"
                  className="block text-xs font-bold uppercase tracking-wider text-[#5C151B]"
                >
                  Password
                </label>
                <input
                  id="staff-pass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3.5 text-sm text-[#211613] focus:border-[#5C151B] focus:bg-[#FFFDF8] focus:outline-none"
                />
              </div>

              {authError && (
                <p role="alert" className="text-xs font-semibold text-[#9B2C25]">
                  {authError}
                </p>
              )}

              <button
                type="submit"
                className="mt-1 min-h-12 w-full rounded-full bg-[#5C151B] px-4 py-3 text-sm font-semibold text-[#FBF6EA] shadow-md transition hover:bg-[#3F0D12]"
              >
                Sign in to Staff Panel
              </button>
            </form>

            <div className="mt-5 border-t border-[#C2872B]/25 pt-4 text-center">
              <Link href="/" className="text-xs font-semibold text-[#5C151B] hover:underline">
                Back to Pilot Overview
              </Link>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const perms = new Set(dashboard.staff.permissions);
  const can = (p: string) => perms.has(p);

  const pendingOrdersCount = dashboard.orders.filter((o) => o.status === "awaiting_approval").length;
  const openAssistCount = dashboard.serviceRequests.filter((r) =>
    ["requested", "acknowledged", "in_progress"].includes(r.status)
  ).length;
  const pendingCancelCount = dashboard.cancellationRequests.filter(
    (c) => c.status === "pending"
  ).length;
  const openTablesCount = dashboard.tables.filter((t) => t.sessionStatus === "open").length;

  return (
    <div className="min-h-dvh pb-14 text-[#211613]">
      {/* Frosted Heritage Staff Header */}
      <header className="sticky top-0 z-30 border-b border-[#C2872B]/35 bg-[#FBF6EA]/95 backdrop-blur-md no-print">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <SteamingKaapiBadge className="h-8 w-8 shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <VegMark className="h-3.5 w-3.5" />
                <h1 className="font-editorial truncate text-lg font-bold text-[#211613]">
                  {dashboard.restaurant.name} — Staff Controls
                </h1>
              </div>
              <p className="mt-0.5 text-xs text-[#5C473D]">
                Signed in as{" "}
                <strong className="text-[#211613]">{dashboard.staff.displayName}</strong> · Role:{" "}
                <span className="font-bold text-[#5C151B]">{dashboard.staff.roleDisplayName}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="flex min-h-10 items-center gap-1.5 rounded-full border border-[#5C151B]/20 bg-[#F4EAD5] px-3.5 text-xs font-semibold text-[#5C151B] transition hover:border-[#5C151B]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex min-h-10 items-center gap-1.5 rounded-full border border-[#5C151B]/20 bg-[#FBF6EA] px-3.5 text-xs font-semibold text-[#5C473D] transition hover:border-[#9B2C25] hover:text-[#9B2C25]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Switch Role</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav
          aria-label="Staff sections"
          className="mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 pb-3 no-scrollbar sm:px-6"
        >
          {(
            [
              { id: "orders", label: `Orders (${pendingOrdersCount} pending)`, icon: ClipboardList },
              { id: "assistance", label: `Assistance (${openAssistCount})`, icon: BellRing },
              { id: "cancellations", label: `Cancellations (${pendingCancelCount})`, icon: Ban },
              { id: "tables", label: "Tables & Billing", icon: Receipt },
              ...(can("qr:manage") ? [{ id: "qr", label: "Table QR Cards", icon: QrCode }] : []),
              ...(can("menu:manage")
                ? [{ id: "settings", label: "Menu & Settings", icon: Settings }]
                : []),
            ] as Array<{
              id: StaffTab;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
            }>
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold transition ${
                  active
                    ? "bg-[#5C151B] text-[#FBF6EA] shadow-sm"
                    : "border border-[#5C151B]/15 bg-[#F4EAD5]/75 text-[#5C473D] hover:border-[#C2872B] hover:text-[#211613]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-5 sm:px-6">
        {/* Colorful Heritage Floor Metrics */}
        <section
          aria-label="Floor metrics"
          className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4 no-print"
        >
          <div className="heritage-card rounded-2xl border-l-4 border-l-[#1E3F2D] px-4 py-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#1E3F2D]">
              Open Tables
            </p>
            <p className="mt-1 tabular-nums text-2xl font-bold text-[#211613]">
              {openTablesCount}{" "}
              <span className="text-xs font-normal text-[#7A6255]">
                / {dashboard.tables.length}
              </span>
            </p>
          </div>
          <div className="heritage-card rounded-2xl border-l-4 border-l-[#5C151B] px-4 py-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#5C151B]">
              Pending Rounds
            </p>
            <p className="mt-1 tabular-nums text-2xl font-bold text-[#5C151B]">
              {pendingOrdersCount}
            </p>
          </div>
          <div className="heritage-card rounded-2xl border-l-4 border-l-[#1B4D66] px-4 py-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#1B4D66]">
              Open Assistance
            </p>
            <p className="mt-1 tabular-nums text-2xl font-bold text-[#1B4D66]">
              {openAssistCount}
            </p>
          </div>
          <div className="heritage-card rounded-2xl border-l-4 border-l-[#C2872B] px-4 py-3">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#9B2C25]">
              Cancellations
            </p>
            <p className="mt-1 tabular-nums text-2xl font-bold text-[#211613]">
              {pendingCancelCount}
            </p>
          </div>
        </section>

        {feedback && (
          <div
            role={feedback.type === "err" ? "alert" : "status"}
            className={`mb-5 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold no-print ${
              feedback.type === "err"
                ? "border-[#9B2C25]/40 bg-[#9B2C25]/10 text-[#5C151B]"
                : "border-[#1E3F2D]/35 bg-[#1E3F2D]/10 text-[#1E3F2D]"
            }`}
          >
            {feedback.type === "err" ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#9B2C25]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1E3F2D]" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* ORDERS TAB */}
        {activeTab === "orders" && (
          <div className="space-y-6">
            {can("order:assisted") && (
              <section className="heritage-card rounded-2xl p-4 sm:p-5">
                <h2 className="font-editorial text-lg font-bold text-[#211613]">
                  Place Assisted Order (for guests without a phone)
                </h2>
                <div className="mt-3.5 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[180px_1fr_92px_auto]">
                  <div>
                    <label
                      htmlFor="assist-table"
                      className="block text-xs font-semibold text-[#5C473D]"
                    >
                      Open Table
                    </label>
                    <select
                      id="assist-table"
                      value={assistedSessionId}
                      onChange={(e) => setAssistedSessionId(e.target.value)}
                      className="mt-1.5 min-h-10 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3 text-xs font-semibold text-[#211613] focus:border-[#5C151B] focus:outline-none"
                    >
                      {dashboard.tables
                        .filter((t) => t.activeSessionId && t.sessionStatus === "open")
                        .map((t) => (
                          <option key={t.id} value={t.activeSessionId!}>
                            {t.displayLabel}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="assist-dish"
                      className="block text-xs font-semibold text-[#5C473D]"
                    >
                      Dish
                    </label>
                    <select
                      id="assist-dish"
                      value={assistedItemId}
                      onChange={(e) => setAssistedItemId(e.target.value)}
                      className="mt-1.5 min-h-10 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3 text-xs font-semibold text-[#211613] focus:border-[#5C151B] focus:outline-none"
                    >
                      {dashboard.menu.items
                        .filter((i) => i.isAvailable)
                        .map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.displayName} ({formatRupees(i.pricePaise)})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="assist-qty"
                      className="block text-xs font-semibold text-[#5C473D]"
                    >
                      Qty
                    </label>
                    <input
                      id="assist-qty"
                      type="number"
                      min={1}
                      max={20}
                      value={assistedQty}
                      onChange={(e) => setAssistedQty(Math.max(1, Number(e.target.value)))}
                      className="mt-1.5 min-h-10 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3 text-xs font-semibold text-[#211613] focus:border-[#5C151B] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!assistedSessionId || !assistedItemId}
                    onClick={() =>
                      void postAction(
                        "/api/staff/orders/assisted",
                        {
                          diningSessionId: assistedSessionId,
                          items: [{ menuItemId: assistedItemId, quantity: assistedQty }],
                        },
                        "Assisted order created."
                      )
                    }
                    className="flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#5C151B] px-5 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#DFA944]" />
                    <span>Add Assisted Order</span>
                  </button>
                </div>
              </section>
            )}

            {dashboard.orders.length === 0 ? (
              <div className="heritage-card rounded-2xl p-8 text-center text-sm text-[#5C473D]">
                No active table orders right now.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {dashboard.orders.map((order) => (
                  <article
                    key={order.id}
                    className="heritage-card flex flex-col justify-between rounded-2xl p-4 sm:p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 border-b border-[#C2872B]/25 pb-3">
                        <div>
                          <span className="font-editorial text-lg font-bold tracking-tight text-[#211613]">
                            {order.tableLabel} · Round {order.roundNumber}
                          </span>
                          <p className="mt-0.5 font-mono text-[11px] text-[#5C473D]">
                            {order.submittedByLabel}
                          </p>
                        </div>
                        <span className="rounded-full border border-[#C2872B]/40 bg-[#EADBC0]/75 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wide text-[#5C151B]">
                          {order.status.replace(/_/g, " ")}
                        </span>
                      </div>

                      <ul className="mt-3 divide-y divide-[#5C151B]/10">
                        {order.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-start justify-between gap-2 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-[#211613]">
                                <span className="tabular-nums text-[#5C151B]">
                                  {item.effectiveQuantity} ×{" "}
                                </span>
                                {item.displayName}
                                {item.variantName ? ` (${item.variantName})` : ""}
                              </p>
                              {item.specialInstructions && (
                                <p className="mt-0.5 italic text-[#5C473D]">
                                  Note: {item.specialInstructions}
                                </p>
                              )}
                            </div>
                            {can("cancellation:request") &&
                              !["rejected", "cancelled"].includes(item.status) &&
                              item.effectiveQuantity > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void postAction(
                                      "/api/staff/cancellations",
                                      {
                                        orderItemId: item.id,
                                        requestedQuantity: 1,
                                        reasonCode: CANCELLATION_REASONS[0].code,
                                        reasonNote: "Initiated by billing counter",
                                      },
                                      "Cancellation request sent to manager."
                                    )
                                  }
                                  className="shrink-0 rounded-full border border-[#5C151B]/25 bg-[#F4EAD5] px-2.5 py-1 text-[11px] font-semibold text-[#5C151B] transition hover:bg-[#EADBC0]"
                                >
                                  Req. Cancel 1
                                </button>
                              )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Role-gated action buttons */}
                    <div className="mt-4 space-y-2 border-t border-[#C2872B]/25 pt-3.5">
                      {order.status === "awaiting_approval" && can("order:approve") && (
                        <>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void postAction(
                                  `/api/staff/orders/${order.id}/action`,
                                  { action: "accept" },
                                  `Round ${order.roundNumber} accepted and sent to kitchen.`
                                )
                              }
                              className="min-h-10 flex-1 rounded-full bg-[#1E3F2D] px-3 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#152E20]"
                            >
                              Approve &amp; Accept
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void postAction(
                                  `/api/staff/orders/${order.id}/action`,
                                  {
                                    action: "reject",
                                    rejectionReason:
                                      rejectDrafts[order.id]?.trim() ||
                                      "Item unavailable in kitchen right now.",
                                  },
                                  `Round ${order.roundNumber} rejected.`
                                )
                              }
                              className="min-h-10 rounded-full border border-[#9B2C25]/45 bg-[#9B2C25]/10 px-4 text-xs font-semibold text-[#9B2C25] transition hover:bg-[#9B2C25]/20"
                            >
                              Reject
                            </button>
                          </div>
                          <input
                            type="text"
                            placeholder="Rejection reason (required if rejecting)"
                            value={rejectDrafts[order.id] ?? ""}
                            onChange={(e) =>
                              setRejectDrafts((p) => ({ ...p, [order.id]: e.target.value }))
                            }
                            className="min-h-9 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3 text-xs text-[#211613] placeholder:text-[#7A6255]/65 focus:border-[#5C151B] focus:outline-none"
                          />
                        </>
                      )}

                      {order.status === "awaiting_approval" && !can("order:approve") && (
                        <p className="rounded-xl bg-[#EADBC0]/65 px-3 py-2.5 text-xs text-[#5C473D]">
                          Waiting for manager approval before kitchen preparation starts.
                        </p>
                      )}

                      {(order.status === "accepted" || order.status === "preparing") &&
                        can("order:prepare") && (
                          <div
                            className={`grid gap-2 ${
                              order.status === "accepted" ? "grid-cols-2" : "grid-cols-1"
                            }`}
                          >
                            {order.status === "accepted" && (
                              <button
                                type="button"
                                onClick={() =>
                                  void postAction(
                                    `/api/staff/orders/${order.id}/action`,
                                    { action: "preparing" },
                                    `Round ${order.roundNumber} marked preparing.`
                                  )
                                }
                                className="min-h-10 rounded-full bg-[#5C151B] px-3 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12]"
                              >
                                Start Preparing
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                void postAction(
                                  `/api/staff/orders/${order.id}/action`,
                                  { action: "ready_to_serve" },
                                  `Round ${order.roundNumber} ready to serve.`
                                )
                              }
                              className="min-h-10 rounded-full bg-[#1E3F2D] px-3 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#152E20]"
                            >
                              Mark Ready to Serve
                            </button>
                          </div>
                        )}

                      {order.status === "ready_to_serve" && can("order:serve") && (
                        <button
                          type="button"
                          onClick={() =>
                            void postAction(
                              `/api/staff/orders/${order.id}/action`,
                              { action: "served" },
                              `Round ${order.roundNumber} marked served.`
                            )
                          }
                          className="min-h-10 w-full rounded-full bg-[#1B4D66] px-3 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#133A4E]"
                        >
                          <Utensils className="mr-1.5 inline h-3.5 w-3.5" />
                          Mark Served to Table
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ASSISTANCE TAB */}
        {activeTab === "assistance" && (
          <div className="space-y-3">
            {dashboard.serviceRequests.length === 0 ? (
              <div className="heritage-card rounded-2xl p-8 text-center text-sm text-[#5C473D]">
                No table assistance requests right now.
              </div>
            ) : (
              dashboard.serviceRequests.map((req) => (
                <div
                  key={req.id}
                  className="heritage-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#5C151B] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#FBF6EA]">
                        {req.tableLabel}
                      </span>
                      <span className="text-sm font-semibold text-[#211613]">
                        {req.requestLabel}
                        {req.quantity > 1 ? ` × ${req.quantity}` : ""}
                      </span>
                      {req.isEscalated && req.status === "requested" && (
                        <span className="rounded-full bg-[#9B2C25] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                          ESCALATED
                        </span>
                      )}
                    </div>
                    {req.customNote && (
                      <p className="mt-1 text-xs text-[#5C473D]">Note: {req.customNote}</p>
                    )}
                    <p className="mt-1 font-mono text-xs text-[#5C473D]">
                      Status:{" "}
                      <strong className="text-[#211613]">{req.status.replace("_", " ")}</strong>
                      {req.acknowledgedByName ? ` · ${req.acknowledgedByName}` : ""}
                    </p>
                  </div>

                  {can("assistance:handle") && (
                    <div className="flex flex-wrap gap-2">
                      {req.status === "requested" && (
                        <button
                          type="button"
                          onClick={() =>
                            void postAction(
                              `/api/staff/assistance/${req.id}/action`,
                              { action: "acknowledged" },
                              `Acknowledged ${req.requestLabel} for ${req.tableLabel}.`
                            )
                          }
                          className="min-h-10 rounded-full bg-[#5C151B] px-4 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12]"
                        >
                          Acknowledge
                        </button>
                      )}
                      {["requested", "acknowledged"].includes(req.status) && (
                        <button
                          type="button"
                          onClick={() =>
                            void postAction(
                              `/api/staff/assistance/${req.id}/action`,
                              { action: "in_progress" },
                              "Marked in progress."
                            )
                          }
                          className="min-h-10 rounded-full border border-[#5C151B]/25 bg-[#F4EAD5] px-4 text-xs font-semibold text-[#5C151B]"
                        >
                          In Progress
                        </button>
                      )}
                      {["requested", "acknowledged", "in_progress"].includes(req.status) && (
                        <button
                          type="button"
                          onClick={() =>
                            void postAction(
                              `/api/staff/assistance/${req.id}/action`,
                              { action: "completed" },
                              `Completed ${req.requestLabel}.`
                            )
                          }
                          className="min-h-10 rounded-full bg-[#1E3F2D] px-4 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#152E20]"
                        >
                          Complete
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* CANCELLATIONS TAB */}
        {activeTab === "cancellations" && (
          <div className="space-y-3">
            {dashboard.cancellationRequests.length === 0 ? (
              <div className="heritage-card rounded-2xl p-8 text-center text-sm text-[#5C473D]">
                No cancellation requests found.
              </div>
            ) : (
              dashboard.cancellationRequests.map((cr) => (
                <div key={cr.id} className="heritage-card rounded-2xl p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#211613]">
                        {cr.tableLabel} (Round {cr.roundNumber}) — {cr.requestedQuantity} ×{" "}
                        {cr.itemName}
                        {cr.variantName ? ` (${cr.variantName})` : ""}
                      </p>
                      <p className="mt-1 text-xs text-[#5C473D]">
                        Reason: {cr.reasonCode.replace(/_/g, " ")}
                        {cr.reasonNote ? ` · ${cr.reasonNote}` : ""} · Initiated by{" "}
                        {cr.initiatedByType}
                      </p>
                    </div>
                    <span className="rounded-full border border-[#C2872B]/40 bg-[#EADBC0] px-2.5 py-1 font-mono text-[11px] font-bold uppercase text-[#5C151B]">
                      {cr.status}
                    </span>
                  </div>

                  {cr.status === "pending" && can("cancellation:decide") && (
                    <div className="mt-3.5 space-y-2.5 border-t border-[#C2872B]/25 pt-3.5">
                      <input
                        type="text"
                        placeholder="Decision note (required if rejecting)"
                        value={cancelNotes[cr.id] ?? ""}
                        onChange={(e) =>
                          setCancelNotes((p) => ({ ...p, [cr.id]: e.target.value }))
                        }
                        className="min-h-10 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3.5 text-xs text-[#211613] placeholder:text-[#7A6255]/65 focus:border-[#5C151B] focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            void postAction(
                              `/api/staff/cancellations/${cr.id}/decision`,
                              {
                                decision: "approved",
                                decisionNote: cancelNotes[cr.id]?.trim() || "Approved by manager",
                              },
                              "Cancellation approved and bill updated."
                            )
                          }
                          className="min-h-10 rounded-full bg-[#1E3F2D] px-4 text-xs font-semibold text-[#FBF6EA]"
                        >
                          Approve Cancellation
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void postAction(
                              `/api/staff/cancellations/${cr.id}/decision`,
                              {
                                decision: "rejected",
                                decisionNote:
                                  cancelNotes[cr.id]?.trim() ||
                                  "Dish is already prepared/served.",
                              },
                              "Cancellation rejected."
                            )
                          }
                          className="min-h-10 rounded-full border border-[#9B2C25]/45 bg-[#9B2C25]/10 px-4 text-xs font-semibold text-[#9B2C25]"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  )}

                  {cr.status === "pending" && !can("cancellation:decide") && (
                    <p className="mt-2.5 text-xs font-semibold text-[#9B2C25]">
                      Manager authorisation is required to approve or reject cancellations.
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TABLES & BILLING TAB (Keep div.rounded-xl selector for E2E tests) */}
        {activeTab === "tables" && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {dashboard.tables.map((t) => (
              <div
                key={t.id}
                className="heritage-card flex flex-col justify-between rounded-xl p-4"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-editorial text-lg font-bold text-[#211613]">
                        {t.displayLabel}
                      </h3>
                      <p className="font-mono text-[11px] text-[#7A6255]">
                        Seats {t.seatingCapacity}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        t.sessionStatus === "closed"
                          ? "bg-[#EADBC0]/75 text-[#5C473D]"
                          : t.sessionStatus === "settled"
                            ? "bg-[#1E3F2D] text-[#FBF6EA]"
                            : "bg-[#5C151B] text-[#DFA944]"
                      }`}
                    >
                      {t.sessionStatus.replace(/_/g, " ")}
                    </span>
                  </div>

                  {t.activeSessionId ? (
                    <div className="mt-3 space-y-2.5 border-t border-[#C2872B]/25 pt-3 text-xs">
                      <div className="flex justify-between">
                        <span className="font-mono text-[#5C473D]">Bill {t.billNumber}</span>
                        <span className="tabular-nums text-sm font-bold text-[#211613]">
                          {formatRupees(t.totalPaise)}
                        </span>
                      </div>
                      <p className="text-[#5C473D]">Bill status: {t.billStatus}</p>

                      {(can("bill:settle") || can("bill:view")) && (
                        <button
                          type="button"
                          onClick={() => setPrintingSessionId(t.activeSessionId)}
                          className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-full border border-[#5C151B]/25 bg-[#F4EAD5] px-3 text-xs font-semibold text-[#5C151B] transition hover:bg-[#EADBC0]"
                        >
                          <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View &amp; Print Bill</span>
                        </button>
                      )}

                      {can("bill:settle") && t.billStatus !== "settled" && (
                        <div className="space-y-2 pt-1">
                          {t.billStatus !== "finalised" && (
                            <button
                              type="button"
                              onClick={() =>
                                void postAction(
                                  `/api/staff/bill/${t.activeSessionId}/action`,
                                  { action: "finalise" },
                                  `Bill finalised for ${t.displayLabel}.`
                                )
                              }
                              className="min-h-9 w-full rounded-full border border-[#5C151B]/25 bg-[#FBF6EA] px-3 text-xs font-semibold text-[#211613]"
                            >
                              Finalise Bill
                            </button>
                          )}
                          <div className="flex gap-1.5">
                            <select
                              aria-label={`Payment method for ${t.displayLabel}`}
                              value={paymentMethodBySession[t.activeSessionId] ?? "cash"}
                              onChange={(e) =>
                                setPaymentMethodBySession((p) => ({
                                  ...p,
                                  [t.activeSessionId!]: e.target.value,
                                }))
                              }
                              className="min-h-9 flex-1 rounded-full border border-[#5C151B]/25 bg-[#F4EAD5]/75 px-3 text-xs font-medium text-[#211613]"
                            >
                              <option value="cash">Cash</option>
                              <option value="counter_upi">Counter UPI</option>
                              <option value="counter_card">Counter Card</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                void postAction(
                                  `/api/staff/bill/${t.activeSessionId}/action`,
                                  {
                                    action: "settle",
                                    paymentMethod:
                                      paymentMethodBySession[t.activeSessionId!] ?? "cash",
                                  },
                                  `Offline payment recorded for ${t.displayLabel}.`
                                )
                              }
                              className="min-h-9 rounded-full bg-[#1E3F2D] px-3.5 text-xs font-semibold text-[#FBF6EA]"
                            >
                              Record Paid
                            </button>
                          </div>
                        </div>
                      )}

                      {can("session:manage") && (
                        <div className="flex gap-2 pt-1">
                          {t.sessionStatus === "settled" && (
                            <button
                              type="button"
                              onClick={() =>
                                void postAction(
                                  "/api/staff/sessions",
                                  { action: "reopen", sessionId: t.activeSessionId },
                                  `${t.displayLabel} reopened for additional orders.`
                                )
                              }
                              className="min-h-9 flex-1 rounded-full border border-[#5C151B]/35 bg-[#F4EAD5] px-2.5 text-xs font-semibold text-[#5C151B]"
                            >
                              Reopen
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              void postAction(
                                "/api/staff/sessions",
                                { action: "close", sessionId: t.activeSessionId },
                                `${t.displayLabel} session closed.`
                              )
                            }
                            className="min-h-9 flex-1 rounded-full bg-[#211613] px-2.5 text-xs font-semibold text-[#FBF6EA]"
                          >
                            Close Session
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 border-t border-[#C2872B]/25 pt-3">
                      {can("session:manage") && (
                        <button
                          type="button"
                          onClick={() =>
                            void postAction(
                              "/api/staff/sessions",
                              { action: "open", tableId: t.id },
                              `Fresh dining session opened for ${t.displayLabel}.`
                            )
                          }
                          className="min-h-10 w-full rounded-full bg-[#5C151B] px-3 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12]"
                        >
                          Open Dining Session
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {t.qrToken && (
                  <div className="mt-3 border-t border-[#C2872B]/20 pt-2.5 text-right">
                    <Link
                      href={`/r/${dashboard.restaurant.slug}/t/${t.qrToken}`}
                      target="_blank"
                      className="text-xs font-semibold text-[#5C151B] hover:underline"
                    >
                      Open Table Link →
                    </Link>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* TABLE QR GENERATOR & PRINTABLE CARDS */}
        {activeTab === "qr" && can("qr:manage") && (
          <div className="space-y-5">
            <div className="heritage-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:p-5 no-print">
              <div>
                <h2 className="font-editorial text-lg font-bold text-[#211613]">
                  Printable Table QR Cards ({qrCards.length} tables)
                </h2>
                <p className="mt-0.5 text-xs text-[#5C473D]">
                  Each permanent QR opens its dedicated Classic Foods table URL. Dining sessions stay
                  isolated.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex min-h-11 items-center gap-2 rounded-full bg-[#5C151B] px-5 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12]"
              >
                <Printer className="h-4 w-4 text-[#DFA944]" aria-hidden="true" />
                <span>Print All Cards</span>
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {qrCards.map((card) => (
                <article
                  key={card.tableId}
                  className="heritage-frame flex flex-col items-center justify-between overflow-hidden rounded-3xl text-center break-inside-avoid print:border print:border-[#D4D4D8] print:bg-white print:shadow-none"
                >
                  <JharokhaBorder className="h-3.5 w-full" />
                  <div className="flex w-full flex-1 flex-col items-center justify-between p-5 pt-3">
                    <div className="w-full border-b border-[#C2872B]/30 pb-3">
                      <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#1E3F2D]">
                        <VegMark className="h-3.5 w-3.5" />
                        <span>Pure Vegetarian</span>
                      </div>
                      <h3 className="font-editorial mt-1.5 text-2xl font-bold text-[#211613]">
                        {dashboard.restaurant.name}
                      </h3>
                      <p className="mt-1 font-mono text-xs font-bold uppercase tracking-widest text-[#5C151B]">
                        {card.displayLabel}
                      </p>
                    </div>

                    <div
                      className="my-4 rounded-xl border border-[#C2872B]/40 bg-white p-2.5 shadow-inner"
                      dangerouslySetInnerHTML={{ __html: card.svg }}
                    />

                    <div>
                      <p className="text-sm font-semibold text-[#211613]">
                        Scan to order or request assistance
                      </p>
                      <p className="mt-1 text-[11px] font-medium text-[#5C473D]">
                        Powered by Table Assiisst
                      </p>
                      <p className="mt-1 break-all font-mono text-[10px] text-[#7A6255]">
                        {card.relativePath}
                      </p>
                    </div>

                    <div className="mt-4 flex w-full gap-2 no-print">
                      <a
                        href={card.pngDataUrl}
                        download={`classic-foods-table-${card.tableNumber}.png`}
                        className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-[#5C151B]/25 bg-[#F4EAD5] px-3 text-xs font-semibold text-[#5C151B] transition hover:bg-[#EADBC0]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>PNG</span>
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await postAction(
                            "/api/staff/config",
                            { kind: "rotate_qr", tableId: card.tableId },
                            `QR token rotated for ${card.displayLabel}.`
                          );
                          if (ok) await loadQrCards();
                        }}
                        className="flex min-h-10 items-center justify-center gap-1 rounded-full border border-[#5C151B]/20 bg-[#FBF6EA] px-3.5 text-xs font-semibold text-[#5C473D] transition hover:border-[#9B2C25] hover:text-[#9B2C25]"
                      >
                        <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Rotate</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* MENU & SETTINGS TAB */}
        {activeTab === "settings" && can("menu:manage") && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="heritage-card rounded-2xl p-5">
              <h2 className="font-editorial text-lg font-bold text-[#211613]">
                Tax, Escalation &amp; Contact Settings
              </h2>
              <div className="mt-4 space-y-3 text-sm text-[#211613]">
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#C2872B]/30 bg-[#F4EAD5]/60 px-4 py-3">
                  <span>Tax inclusive pricing</span>
                  <input
                    type="checkbox"
                    checked={dashboard.restaurant.settings.taxInclusive}
                    onChange={(e) =>
                      void postAction(
                        "/api/staff/config",
                        {
                          kind: "settings_update",
                          taxRateBps: dashboard.restaurant.settings.taxRateBps,
                          taxInclusive: e.target.checked,
                          showManagerContact: dashboard.restaurant.settings.showManagerContact,
                          showBillingContact: dashboard.restaurant.settings.showBillingContact,
                          requestEscalationMinutes:
                            dashboard.restaurant.settings.requestEscalationMinutes,
                        },
                        "Tax settings updated."
                      )
                    }
                    className="h-5 w-5 accent-[#5C151B]"
                  />
                </label>

                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#C2872B]/30 bg-[#F4EAD5]/60 px-4 py-3">
                  <span>Show manager business phone to guests</span>
                  <input
                    type="checkbox"
                    checked={dashboard.restaurant.settings.showManagerContact}
                    onChange={(e) =>
                      void postAction(
                        "/api/staff/config",
                        {
                          kind: "settings_update",
                          taxRateBps: dashboard.restaurant.settings.taxRateBps,
                          taxInclusive: dashboard.restaurant.settings.taxInclusive,
                          showManagerContact: e.target.checked,
                          showBillingContact: dashboard.restaurant.settings.showBillingContact,
                          requestEscalationMinutes:
                            dashboard.restaurant.settings.requestEscalationMinutes,
                        },
                        "Contact visibility updated."
                      )
                    }
                    className="h-5 w-5 accent-[#5C151B]"
                  />
                </label>
              </div>

              <FloralRangoliDivider className="my-5" />

              <h3 className="font-editorial text-base font-bold text-[#211613]">
                Assistance Options
              </h3>
              <ul className="mt-2.5 max-h-72 divide-y divide-[#5C151B]/10 overflow-y-auto text-xs">
                {dashboard.assistanceCatalogue.map((opt) => (
                  <li key={opt.id} className="flex items-center justify-between py-2.5">
                    <span className="font-medium text-[#211613]">{opt.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        void postAction(
                          "/api/staff/config",
                          {
                            kind: "assistance_toggle",
                            catalogueId: opt.id,
                            isEnabled: !opt.isEnabled,
                          },
                          `${opt.label} ${opt.isEnabled ? "disabled" : "enabled"}.`
                        )
                      }
                      className={`min-h-8 rounded-full px-3 font-semibold ${
                        opt.isEnabled
                          ? "bg-[#1E3F2D] text-[#FBF6EA]"
                          : "bg-[#EADBC0] text-[#5C473D]"
                      }`}
                    >
                      {opt.isEnabled ? "Enabled" : "Disabled"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="heritage-card rounded-2xl p-5">
              <h2 className="font-editorial text-lg font-bold text-[#211613]">
                Menu Availability ({dashboard.menu.items.length} dishes)
              </h2>
              <ul className="mt-3 max-h-[440px] divide-y divide-[#5C151B]/10 overflow-y-auto text-xs">
                {dashboard.menu.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                    <span className="font-medium text-[#211613]">
                      {item.displayName}{" "}
                      <span className="tabular-nums text-[#5C473D]">
                        ({formatRupees(item.pricePaise)})
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        void postAction(
                          "/api/staff/config",
                          {
                            kind: "menu_availability",
                            itemId: item.id,
                            isAvailable: !item.isAvailable,
                          },
                          `${item.displayName} marked ${item.isAvailable ? "sold out" : "available"}.`
                        )
                      }
                      className={`min-h-8 shrink-0 rounded-full px-3 font-semibold ${
                        item.isAvailable
                          ? "bg-[#1E3F2D] text-[#FBF6EA]"
                          : "bg-[#9B2C25]/15 text-[#9B2C25]"
                      }`}
                    >
                      {item.isAvailable ? "Available" : "Sold Out"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </main>

      {printingSessionId && (() => {
        const printTable = dashboard.tables.find((t) => t.activeSessionId === printingSessionId);
        if (!printTable) return null;
        const billLines = dashboard.orders
          .filter(
            (o) =>
              o.diningSessionId === printingSessionId &&
              ["accepted", "preparing", "ready_to_serve", "served"].includes(o.status)
          )
          .flatMap((o) =>
            o.items
              .filter((item) => item.effectiveQuantity > 0)
              .map((item) => ({
                id: `${o.id}-${item.id}`,
                roundNumber: o.roundNumber,
                displayName: item.displayName,
                variantName: item.variantName,
                quantity: item.effectiveQuantity,
                unitPricePaise: item.unitPricePaise,
                lineTotalPaise: item.effectiveQuantity * item.unitPricePaise,
              }))
          );
        const itemsSubtotalPaise = billLines.reduce((sum, line) => sum + line.lineTotalPaise, 0);

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Bill preview for ${printTable.displayLabel}`}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#211613]/55 p-4 backdrop-blur-xs print:static print:bg-white print:p-0"
          >
            <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#C2872B]/50 bg-[#FBF6EA] text-[#211613] shadow-2xl print:border-0 print:bg-white print:text-black print:shadow-none">
              <JharokhaBorder className="h-3.5 w-full print:hidden" />
              <div className="p-6 pt-4">
                <div className="flex items-start justify-between gap-3 border-b border-[#C2872B]/30 pb-3.5 print:border-[#E4E4E7]">
                  <div>
                    <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1E3F2D] print:text-black">
                      <VegMark className="h-3 w-3" />
                      Pure Vegetarian
                    </p>
                    <h2 className="font-editorial mt-1 text-xl font-bold text-[#211613] print:text-black">
                      {dashboard.restaurant.name}
                    </h2>
                    <p className="font-mono text-xs text-[#5C473D] print:text-[#52525B]">
                      {printTable.displayLabel} · {printTable.billNumber} · Status:{" "}
                      <span className="capitalize">{printTable.billStatus ?? "draft"}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPrintingSessionId(null)}
                    className="text-xs font-semibold text-[#5C151B] underline underline-offset-4 print:hidden"
                  >
                    Close
                  </button>
                </div>

                <div className="mt-4 max-h-72 overflow-y-auto">
                  {billLines.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[#5C473D]">
                      No confirmed order items on this bill yet.
                    </p>
                  ) : (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#C2872B]/25 text-left font-mono text-[11px] uppercase tracking-[0.1em] text-[#7A6255] print:border-[#E4E4E7]">
                          <th className="py-1.5">Dish</th>
                          <th className="py-1.5 text-right">Qty</th>
                          <th className="py-1.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#5C151B]/10 print:divide-[#E4E4E7]">
                        {billLines.map((line) => (
                          <tr key={line.id}>
                            <td className="py-2 pr-2 font-semibold text-[#211613] print:text-black">
                              {line.displayName}
                              {line.variantName ? (
                                <span className="font-normal text-[#5C473D] print:text-[#52525B]">
                                  {" "}
                                  ({line.variantName})
                                </span>
                              ) : null}
                            </td>
                            <td className="py-2 text-right tabular-nums text-[#5C473D] print:text-black">
                              {line.quantity}
                            </td>
                            <td className="py-2 text-right tabular-nums font-semibold text-[#211613] print:text-black">
                              {formatRupees(line.lineTotalPaise)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="mt-4 space-y-1.5 border-t border-[#C2872B]/30 pt-3 text-xs print:border-[#E4E4E7]">
                  <div className="flex justify-between text-[#5C473D] print:text-[#52525B]">
                    <span>Confirmed items subtotal</span>
                    <span className="tabular-nums font-semibold text-[#211613] print:text-black">
                      {formatRupees(itemsSubtotalPaise)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-[#211613] print:text-black">
                    <span>Bill Total (incl. GST &amp; adjustments)</span>
                    <span className="tabular-nums text-[#5C151B] print:text-black">
                      {formatRupees(printTable.totalPaise)}
                    </span>
                  </div>
                  <p className="pt-1 text-[11px] text-[#7A6255] print:text-[#52525B]">
                    Settlement at billing counter via Cash, Counter UPI, or Counter Card.
                  </p>
                </div>

                <div className="mt-5 flex gap-2.5 print:hidden">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#5C151B] px-4 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12]"
                  >
                    <Printer className="h-3.5 w-3.5 text-[#DFA944]" aria-hidden="true" />
                    <span>Print Bill</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintingSessionId(null)}
                    className="min-h-10 rounded-full border border-[#5C151B]/25 bg-[#F4EAD5] px-5 text-xs font-semibold text-[#5C151B]"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
