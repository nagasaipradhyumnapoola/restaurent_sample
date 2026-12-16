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
import { formatRupees, KolamDivider, VegMark } from "@/components/VegMark";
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
  {
    label: "Manager",
    username: "manager",
    password: "classic-manager-demo",
    scope: "Approve rounds, cancellations, QR cards & settings",
  },
  {
    label: "Billing",
    username: "billing",
    password: "classic-billing-demo",
    scope: "Print invoices, finalise & settle UPI/Cash/Card",
  },
  {
    label: "Kitchen",
    username: "kitchen",
    password: "classic-kitchen-demo",
    scope: "Move accepted rounds through Prep & Ready",
  },
  {
    label: "Waiter",
    username: "waiter",
    password: "classic-waiter-demo",
    scope: "Serve ready dishes & handle table assistance",
  },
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
      <main className="flex min-h-dvh items-center justify-center bg-[#09090B] px-4 py-12 text-center text-sm text-[#A1A1AA]">
        Loading Classic Foods staff workspace...
      </main>
    );
  }

  if (!dashboard) {
    return (
      <main className="relative flex min-h-dvh items-center justify-center overflow-x-clip bg-[#09090B] px-4 py-8 sm:px-6">
        <div className="polar-glow pointer-events-none fixed inset-x-0 top-0 h-96" />

        <div className="relative w-full max-w-md lg:max-w-4xl">
          <div className="grid items-stretch gap-6 lg:grid-cols-[1fr_1fr]">
            {/* Laptop Operations Overview Panel */}
            <aside className="polar-card hidden flex-col justify-between rounded-3xl p-8 lg:flex">
              <div>
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-[#22C55E]">
                    <VegMark className="h-3.5 w-3.5" />
                    Pure Vegetarian
                  </span>
                  <span className="rounded-full border border-[#E5A93C]/30 bg-[#E5A93C]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#E5A93C]">
                    Staff OS
                  </span>
                </div>

                <h2 className="font-editorial mt-7 text-3xl font-semibold tracking-tight text-[#FAFAFA]">
                  Classic Foods Operations
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                  Real-time order approval, kitchen progression, floor assistance, and counter
                  settlement across all 15 tables.
                </p>

                <KolamDivider className="my-6" />

                <div className="space-y-3">
                  {DEMO_ACCOUNTS.map((acc) => (
                    <div
                      key={acc.username}
                      className="polar-inset flex items-center justify-between gap-3 rounded-xl px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#FAFAFA]">{acc.label}</p>
                        <p className="text-xs text-[#71717A]">{acc.scope}</p>
                      </div>
                      <span className="font-mono text-[11px] text-[#E5A93C]">{acc.username}</span>
                    </div>
                  ))}
                </div>
              </div>

              <p className="mt-6 border-t border-white/[0.06] pt-4 font-mono text-[11px] text-[#71717A]">
                No. 91, Dharga Road, Pallavaram, Chennai
              </p>
            </aside>

            {/* Sign-In Card */}
            <div className="polar-card flex flex-col justify-between rounded-3xl p-6 sm:p-8">
              <div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22C55E]">
                    <VegMark className="h-3.5 w-3.5" />
                    Classic Foods
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#18181E] px-2.5 py-0.5 text-xs font-semibold text-[#A1A1AA]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
                    Staff Access
                  </span>
                </div>

                <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                  Staff Control Panel
                </h1>
                <p className="mt-1 text-xs text-[#A1A1AA]">
                  Role-based operational interface for Manager, Billing Counter, Kitchen, and Waiter
                  testing.
                </p>

                <div className="mt-5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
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
                            ? "border-[#E5A93C] bg-[#E5A93C]/15 text-[#E5A93C]"
                            : "border-white/10 bg-[#09090B] text-[#FAFAFA] hover:border-white/20"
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
                      className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]"
                    >
                      Staff Username
                    </label>
                    <input
                      id="staff-user"
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-white/10 bg-[#09090B] px-3.5 text-sm text-[#FAFAFA] focus:border-[#E5A93C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="staff-pass"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]"
                    >
                      Password
                    </label>
                    <input
                      id="staff-pass"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-white/10 bg-[#09090B] px-3.5 text-sm text-[#FAFAFA] focus:border-[#E5A93C] focus:outline-none"
                    />
                  </div>

                  {authError && (
                    <p role="alert" className="text-xs font-semibold text-[#FCA5A5]">
                      {authError}
                    </p>
                  )}

                  <button
                    type="submit"
                    className="mt-1 min-h-12 w-full rounded-full bg-[#E5A93C] px-4 py-3 text-sm font-semibold text-[#09090B] transition hover:bg-[#F0B94E]"
                  >
                    Sign in to Staff Panel
                  </button>
                </form>
              </div>

              <div className="mt-5 border-t border-white/[0.06] pt-4 text-center">
                <Link href="/" className="text-xs font-semibold text-[#E5A93C] hover:underline">
                  Back to Pilot Overview
                </Link>
              </div>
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
    <div className="min-h-dvh bg-[#09090B] pb-14 text-[#FAFAFA]">
      {/* Top Frosted Staff Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/92 backdrop-blur-md no-print">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <VegMark className="h-3.5 w-3.5" />
              <h1 className="font-editorial truncate text-lg font-semibold text-[#FAFAFA]">
                {dashboard.restaurant.name} — Staff Controls
              </h1>
            </div>
            <p className="mt-0.5 text-xs text-[#A1A1AA]">
              Signed in as <strong className="text-[#FAFAFA]">{dashboard.staff.displayName}</strong>{" "}
              · Role:{" "}
              <span className="font-semibold text-[#E5A93C]">
                {dashboard.staff.roleDisplayName}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="flex min-h-10 items-center gap-1.5 rounded-full border border-white/10 bg-[#141418] px-3.5 text-xs font-semibold text-[#FAFAFA] transition hover:border-white/20"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="flex min-h-10 items-center gap-1.5 rounded-full border border-white/10 bg-[#141418] px-3.5 text-xs font-semibold text-[#A1A1AA] transition hover:border-[#E06D53]/40 hover:text-[#FCA5A5]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Switch Role</span>
            </button>
          </div>
        </div>

        {/* Polar Tab Navigation */}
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
                    ? "bg-[#FAFAFA] text-[#09090B]"
                    : "border border-white/[0.08] bg-[#141418] text-[#A1A1AA] hover:border-white/20 hover:text-[#FAFAFA]"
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
        {/* Live Operations Pulse Strip */}
        <section
          aria-label="Floor metrics"
          className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4 no-print"
        >
          <div className="polar-card rounded-xl px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
              Open Tables
            </p>
            <p className="mt-1 tabular-nums text-xl font-semibold text-[#FAFAFA]">
              {openTablesCount}{" "}
              <span className="text-xs font-normal text-[#71717A]">
                / {dashboard.tables.length}
              </span>
            </p>
          </div>
          <div className="polar-card rounded-xl px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
              Pending Rounds
            </p>
            <p className="mt-1 tabular-nums text-xl font-semibold text-[#E5A93C]">
              {pendingOrdersCount}
            </p>
          </div>
          <div className="polar-card rounded-xl px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
              Open Assistance
            </p>
            <p className="mt-1 tabular-nums text-xl font-semibold text-[#4ADE80]">
              {openAssistCount}
            </p>
          </div>
          <div className="polar-card rounded-xl px-4 py-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#71717A]">
              Cancellations
            </p>
            <p className="mt-1 tabular-nums text-xl font-semibold text-[#FAFAFA]">
              {pendingCancelCount}
            </p>
          </div>
        </section>

        {feedback && (
          <div
            role={feedback.type === "err" ? "alert" : "status"}
            className={`mb-5 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm no-print ${
              feedback.type === "err"
                ? "border-[#E06D53]/35 bg-[#E06D53]/10 text-[#FCA5A5]"
                : "border-[#22C55E]/30 bg-[#22C55E]/10 text-[#86EFAC]"
            }`}
          >
            {feedback.type === "err" ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-[#E06D53]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#22C55E]" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* ORDERS TAB */}
        {activeTab === "orders" && (
          <div className="space-y-6">
            {can("order:assisted") && (
              <section className="polar-card rounded-2xl p-4 sm:p-5">
                <h2 className="text-base font-semibold text-[#FAFAFA]">
                  Place Assisted Order (for guests without a phone)
                </h2>
                <div className="mt-3.5 grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[180px_1fr_92px_auto]">
                  <div>
                    <label
                      htmlFor="assist-table"
                      className="block text-xs font-medium text-[#A1A1AA]"
                    >
                      Open Table
                    </label>
                    <select
                      id="assist-table"
                      value={assistedSessionId}
                      onChange={(e) => setAssistedSessionId(e.target.value)}
                      className="mt-1.5 min-h-10 w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-xs font-semibold text-[#FAFAFA] focus:border-[#E5A93C] focus:outline-none"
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
                      className="block text-xs font-medium text-[#A1A1AA]"
                    >
                      Dish
                    </label>
                    <select
                      id="assist-dish"
                      value={assistedItemId}
                      onChange={(e) => setAssistedItemId(e.target.value)}
                      className="mt-1.5 min-h-10 w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-xs font-semibold text-[#FAFAFA] focus:border-[#E5A93C] focus:outline-none"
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
                      className="block text-xs font-medium text-[#A1A1AA]"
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
                      className="mt-1.5 min-h-10 w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-xs font-semibold text-[#FAFAFA] focus:border-[#E5A93C] focus:outline-none"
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
                    className="flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-[#E5A93C] px-5 text-xs font-semibold text-[#09090B] transition hover:bg-[#F0B94E] disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Assisted Order</span>
                  </button>
                </div>
              </section>
            )}

            {dashboard.orders.length === 0 ? (
              <div className="polar-card rounded-2xl p-8 text-center text-sm text-[#A1A1AA]">
                No active table orders right now.
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {dashboard.orders.map((order) => (
                  <article
                    key={order.id}
                    className="polar-card flex flex-col justify-between rounded-2xl p-4 sm:p-5"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 border-b border-white/[0.07] pb-3">
                        <div>
                          <span className="text-lg font-semibold tracking-tight text-[#FAFAFA]">
                            {order.tableLabel} · Round {order.roundNumber}
                          </span>
                          <p className="mt-0.5 font-mono text-[11px] text-[#A1A1AA]">
                            {order.submittedByLabel}
                          </p>
                        </div>
                        <span className="rounded-full border border-white/10 bg-[#18181E] px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-wide text-[#E5A93C]">
                          {order.status.replace(/_/g, " ")}
                        </span>
                      </div>

                      <ul className="mt-3 divide-y divide-white/[0.06]">
                        {order.items.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-start justify-between gap-2 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-[#FAFAFA]">
                                <span className="tabular-nums text-[#E5A93C]">
                                  {item.effectiveQuantity} ×{" "}
                                </span>
                                {item.displayName}
                                {item.variantName ? ` (${item.variantName})` : ""}
                              </p>
                              {item.specialInstructions && (
                                <p className="mt-0.5 italic text-[#A1A1AA]">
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
                                  className="shrink-0 rounded-full border border-white/10 bg-[#18181E] px-2.5 py-1 text-[11px] font-medium text-[#A1A1AA] transition hover:border-[#E06D53]/40 hover:text-[#FCA5A5]"
                                >
                                  Req. Cancel 1
                                </button>
                              )}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Role-gated action buttons */}
                    <div className="mt-4 space-y-2 border-t border-white/[0.07] pt-3.5">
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
                              className="min-h-10 flex-1 rounded-full bg-[#22C55E] px-3 text-xs font-semibold text-[#09090B] transition hover:bg-[#4ADE80]"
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
                              className="min-h-10 rounded-full border border-[#E06D53]/45 bg-[#E06D53]/10 px-4 text-xs font-semibold text-[#FCA5A5] transition hover:bg-[#E06D53]/20"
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
                            className="min-h-9 w-full rounded-xl border border-white/10 bg-[#09090B] px-3 text-xs text-[#FAFAFA] placeholder:text-[#52525B] focus:border-[#E5A93C] focus:outline-none"
                          />
                        </>
                      )}

                      {order.status === "awaiting_approval" && !can("order:approve") && (
                        <p className="polar-inset rounded-xl px-3 py-2.5 text-xs text-[#A1A1AA]">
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
                                className="min-h-10 rounded-full bg-[#E5A93C] px-3 text-xs font-semibold text-[#09090B] transition hover:bg-[#F0B94E]"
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
                              className="min-h-10 rounded-full bg-[#22C55E] px-3 text-xs font-semibold text-[#09090B] transition hover:bg-[#4ADE80]"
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
                          className="min-h-10 w-full rounded-full bg-[#FAFAFA] px-3 text-xs font-semibold text-[#09090B] transition hover:bg-[#E4E4E7]"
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
              <div className="polar-card rounded-2xl p-8 text-center text-sm text-[#A1A1AA]">
                No table assistance requests right now.
              </div>
            ) : (
              dashboard.serviceRequests.map((req) => (
                <div
                  key={req.id}
                  className="polar-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:p-5"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#E5A93C] px-2.5 py-0.5 font-mono text-xs font-semibold text-[#09090B]">
                        {req.tableLabel}
                      </span>
                      <span className="text-sm font-semibold text-[#FAFAFA]">
                        {req.requestLabel}
                        {req.quantity > 1 ? ` × ${req.quantity}` : ""}
                      </span>
                      {req.isEscalated && req.status === "requested" && (
                        <span className="rounded-full bg-[#E06D53] px-2 py-0.5 font-mono text-[10px] font-bold text-white">
                          ESCALATED
                        </span>
                      )}
                    </div>
                    {req.customNote && (
                      <p className="mt-1 text-xs text-[#A1A1AA]">Note: {req.customNote}</p>
                    )}
                    <p className="mt-1 font-mono text-xs text-[#A1A1AA]">
                      Status:{" "}
                      <strong className="text-[#FAFAFA]">{req.status.replace("_", " ")}</strong>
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
                          className="min-h-10 rounded-full bg-[#E5A93C] px-4 text-xs font-semibold text-[#09090B] transition hover:bg-[#F0B94E]"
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
                          className="min-h-10 rounded-full border border-white/12 bg-[#18181E] px-4 text-xs font-semibold text-[#FAFAFA]"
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
                          className="min-h-10 rounded-full bg-[#22C55E] px-4 text-xs font-semibold text-[#09090B] transition hover:bg-[#4ADE80]"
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
              <div className="polar-card rounded-2xl p-8 text-center text-sm text-[#A1A1AA]">
                No cancellation requests found.
              </div>
            ) : (
              dashboard.cancellationRequests.map((cr) => (
                <div key={cr.id} className="polar-card rounded-2xl p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-[#FAFAFA]">
                        {cr.tableLabel} (Round {cr.roundNumber}) — {cr.requestedQuantity} ×{" "}
                        {cr.itemName}
                        {cr.variantName ? ` (${cr.variantName})` : ""}
                      </p>
                      <p className="mt-1 text-xs text-[#A1A1AA]">
                        Reason: {cr.reasonCode.replace(/_/g, " ")}
                        {cr.reasonNote ? ` · ${cr.reasonNote}` : ""} · Initiated by{" "}
                        {cr.initiatedByType}
                      </p>
                    </div>
                    <span className="rounded-full border border-white/10 bg-[#18181E] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase text-[#FAFAFA]">
                      {cr.status}
                    </span>
                  </div>

                  {cr.status === "pending" && can("cancellation:decide") && (
                    <div className="mt-3.5 space-y-2.5 border-t border-white/[0.07] pt-3.5">
                      <input
                        type="text"
                        placeholder="Decision note (required if rejecting)"
                        value={cancelNotes[cr.id] ?? ""}
                        onChange={(e) =>
                          setCancelNotes((p) => ({ ...p, [cr.id]: e.target.value }))
                        }
                        className="min-h-10 w-full rounded-xl border border-white/10 bg-[#09090B] px-3.5 text-xs text-[#FAFAFA] placeholder:text-[#52525B] focus:border-[#E5A93C] focus:outline-none"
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
                          className="min-h-10 rounded-full bg-[#22C55E] px-4 text-xs font-semibold text-[#09090B]"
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
                          className="min-h-10 rounded-full border border-[#E06D53]/45 bg-[#E06D53]/10 px-4 text-xs font-semibold text-[#FCA5A5]"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  )}

                  {cr.status === "pending" && !can("cancellation:decide") && (
                    <p className="mt-2.5 text-xs font-medium text-[#FCA5A5]">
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
                className="polar-card flex flex-col justify-between rounded-xl p-4"
              >
                <div>
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="text-lg font-semibold text-[#FAFAFA]">{t.displayLabel}</h3>
                      <p className="font-mono text-[11px] text-[#71717A]">
                        Seats {t.seatingCapacity}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        t.sessionStatus === "closed"
                          ? "border-white/10 bg-white/[0.04] text-[#71717A]"
                          : t.sessionStatus === "settled"
                            ? "border-[#22C55E]/30 bg-[#22C55E]/15 text-[#4ADE80]"
                            : "border-[#E5A93C]/30 bg-[#E5A93C]/15 text-[#E5A93C]"
                      }`}
                    >
                      {t.sessionStatus.replace(/_/g, " ")}
                    </span>
                  </div>

                  {t.activeSessionId ? (
                    <div className="mt-3 space-y-2.5 border-t border-white/[0.07] pt-3 text-xs">
                      <div className="flex justify-between">
                        <span className="font-mono text-[#A1A1AA]">Bill {t.billNumber}</span>
                        <span className="tabular-nums text-sm font-bold text-[#FAFAFA]">
                          {formatRupees(t.totalPaise)}
                        </span>
                      </div>
                      <p className="text-[#71717A]">Bill status: {t.billStatus}</p>

                      {(can("bill:settle") || can("bill:view")) && (
                        <button
                          type="button"
                          onClick={() => setPrintingSessionId(t.activeSessionId)}
                          className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-full border border-white/12 bg-[#18181E] px-3 text-xs font-semibold text-[#FAFAFA] transition hover:border-white/25"
                        >
                          <Printer className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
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
                              className="min-h-9 w-full rounded-full border border-white/12 bg-[#09090B] px-3 text-xs font-semibold text-[#FAFAFA]"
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
                              className="min-h-9 flex-1 rounded-full border border-white/10 bg-[#09090B] px-3 text-xs text-[#FAFAFA]"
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
                              className="min-h-9 rounded-full bg-[#22C55E] px-3.5 text-xs font-semibold text-[#09090B]"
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
                              className="min-h-9 flex-1 rounded-full border border-[#E5A93C]/45 px-2.5 text-xs font-semibold text-[#E5A93C]"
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
                            className="min-h-9 flex-1 rounded-full bg-[#FAFAFA] px-2.5 text-xs font-semibold text-[#09090B]"
                          >
                            Close Session
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="mt-3 border-t border-white/[0.07] pt-3">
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
                          className="min-h-10 w-full rounded-full bg-[#E5A93C] px-3 text-xs font-semibold text-[#09090B] transition hover:bg-[#F0B94E]"
                        >
                          Open Dining Session
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {t.qrToken && (
                  <div className="mt-3 border-t border-white/[0.06] pt-2.5 text-right">
                    <Link
                      href={`/r/${dashboard.restaurant.slug}/t/${t.qrToken}`}
                      target="_blank"
                      className="text-xs font-semibold text-[#E5A93C] hover:underline"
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
            <div className="polar-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:p-5 no-print">
              <div>
                <h2 className="text-lg font-semibold text-[#FAFAFA]">
                  Printable Table QR Cards ({qrCards.length} tables)
                </h2>
                <p className="mt-0.5 text-xs text-[#A1A1AA]">
                  Each permanent QR opens its dedicated Classic Foods table URL. Dining sessions stay
                  isolated.
                </p>
              </div>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex min-h-11 items-center gap-2 rounded-full bg-[#FAFAFA] px-5 text-xs font-semibold text-[#09090B] transition hover:bg-[#E4E4E7]"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>Print All Cards</span>
              </button>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {qrCards.map((card) => (
                <article
                  key={card.tableId}
                  className="polar-card flex flex-col items-center justify-between rounded-2xl p-5 text-center break-inside-avoid print:border print:border-[#D4D4D8] print:bg-white print:text-black"
                >
                  <div className="w-full border-b border-white/[0.07] pb-3 print:border-[#E4E4E7]">
                    <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#22C55E] print:text-[#15803D]">
                      <VegMark className="h-3.5 w-3.5" />
                      <span>Pure Vegetarian</span>
                    </div>
                    <h3 className="font-editorial mt-1.5 text-2xl font-semibold text-[#FAFAFA] print:text-black">
                      {dashboard.restaurant.name}
                    </h3>
                    <p className="mt-1 font-mono text-xs font-bold uppercase tracking-widest text-[#E5A93C] print:text-[#9A3412]">
                      {card.displayLabel}
                    </p>
                  </div>

                  {/* High-contrast white scannable QR surface */}
                  <div
                    className="my-4 rounded-xl bg-white p-2.5 shadow-inner print:border print:border-[#E4E4E7]"
                    dangerouslySetInnerHTML={{ __html: card.svg }}
                  />

                  <div>
                    <p className="text-sm font-semibold text-[#FAFAFA] print:text-black">
                      Scan to order or request assistance
                    </p>
                    <p className="mt-1 text-[11px] font-medium text-[#A1A1AA] print:text-[#52525B]">
                      Powered by Table Assiisst
                    </p>
                    <p className="mt-1 break-all font-mono text-[10px] text-[#71717A] print:text-[#52525B]">
                      {card.relativePath}
                    </p>
                  </div>

                  <div className="mt-4 flex w-full gap-2 no-print">
                    <a
                      href={card.pngDataUrl}
                      download={`classic-foods-table-${card.tableNumber}.png`}
                      className="flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-white/12 bg-[#18181E] px-3 text-xs font-semibold text-[#FAFAFA] transition hover:border-white/25"
                    >
                      <Download className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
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
                      className="flex min-h-10 items-center justify-center gap-1 rounded-full border border-white/12 bg-[#18181E] px-3.5 text-xs font-semibold text-[#A1A1AA] transition hover:border-[#E5A93C]/40 hover:text-[#E5A93C]"
                    >
                      <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Rotate</span>
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* MENU & SETTINGS TAB */}
        {activeTab === "settings" && can("menu:manage") && (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="polar-card rounded-2xl p-5">
              <h2 className="text-lg font-semibold text-[#FAFAFA]">
                Tax, Escalation &amp; Contact Settings
              </h2>
              <div className="mt-4 space-y-3 text-sm text-[#FAFAFA]">
                <label className="polar-inset flex cursor-pointer items-center justify-between gap-2 rounded-xl px-4 py-3">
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
                    className="h-5 w-5 accent-[#E5A93C]"
                  />
                </label>

                <label className="polar-inset flex cursor-pointer items-center justify-between gap-2 rounded-xl px-4 py-3">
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
                    className="h-5 w-5 accent-[#E5A93C]"
                  />
                </label>
              </div>

              <h3 className="mt-6 text-base font-semibold text-[#FAFAFA]">Assistance Options</h3>
              <ul className="mt-2.5 max-h-72 divide-y divide-white/[0.06] overflow-y-auto text-xs">
                {dashboard.assistanceCatalogue.map((opt) => (
                  <li key={opt.id} className="flex items-center justify-between py-2.5">
                    <span className="font-medium text-[#FAFAFA]">{opt.label}</span>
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
                          ? "bg-[#22C55E]/15 text-[#4ADE80]"
                          : "bg-white/[0.06] text-[#71717A]"
                      }`}
                    >
                      {opt.isEnabled ? "Enabled" : "Disabled"}
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="polar-card rounded-2xl p-5">
              <h2 className="text-lg font-semibold text-[#FAFAFA]">
                Menu Availability ({dashboard.menu.items.length} dishes)
              </h2>
              <ul className="mt-3 max-h-[440px] divide-y divide-white/[0.06] overflow-y-auto text-xs">
                {dashboard.menu.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2.5">
                    <span className="font-medium text-[#FAFAFA]">
                      {item.displayName}{" "}
                      <span className="tabular-nums text-[#A1A1AA]">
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
                          ? "bg-[#22C55E]/15 text-[#4ADE80]"
                          : "bg-[#E06D53]/15 text-[#FCA5A5]"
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
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs print:static print:bg-white print:p-0"
          >
            <div className="w-full max-w-md rounded-3xl border border-white/12 bg-[#121216] p-6 text-[#FAFAFA] shadow-2xl print:border-0 print:bg-white print:text-black print:shadow-none">
              <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-3.5 print:border-[#E4E4E7]">
                <div>
                  <p className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#22C55E] print:text-[#15803D]">
                    <VegMark className="h-3 w-3" />
                    Pure Vegetarian
                  </p>
                  <h2 className="font-editorial mt-1 text-xl font-semibold text-[#FAFAFA] print:text-black">
                    {dashboard.restaurant.name}
                  </h2>
                  <p className="font-mono text-xs text-[#A1A1AA] print:text-[#52525B]">
                    {printTable.displayLabel} · {printTable.billNumber} · Status:{" "}
                    <span className="capitalize">{printTable.billStatus ?? "draft"}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPrintingSessionId(null)}
                  className="text-xs font-semibold text-[#A1A1AA] underline underline-offset-4 hover:text-[#FAFAFA] print:hidden"
                >
                  Close
                </button>
              </div>

              <div className="mt-4 max-h-72 overflow-y-auto">
                {billLines.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[#A1A1AA]">
                    No confirmed order items on this bill yet.
                  </p>
                ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-white/[0.08] text-left font-mono text-[11px] uppercase tracking-[0.1em] text-[#71717A] print:border-[#E4E4E7]">
                        <th className="py-1.5">Dish</th>
                        <th className="py-1.5 text-right">Qty</th>
                        <th className="py-1.5 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06] print:divide-[#E4E4E7]">
                      {billLines.map((line) => (
                        <tr key={line.id}>
                          <td className="py-2 pr-2 font-medium text-[#FAFAFA] print:text-black">
                            {line.displayName}
                            {line.variantName ? (
                              <span className="text-[#A1A1AA] print:text-[#52525B]">
                                {" "}
                                ({line.variantName})
                              </span>
                            ) : null}
                          </td>
                          <td className="py-2 text-right tabular-nums text-[#A1A1AA] print:text-black">
                            {line.quantity}
                          </td>
                          <td className="py-2 text-right tabular-nums font-medium text-[#FAFAFA] print:text-black">
                            {formatRupees(line.lineTotalPaise)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="mt-4 space-y-1.5 border-t border-white/[0.08] pt-3 text-xs print:border-[#E4E4E7]">
                <div className="flex justify-between text-[#A1A1AA] print:text-[#52525B]">
                  <span>Confirmed items subtotal</span>
                  <span className="tabular-nums text-[#FAFAFA] print:text-black">
                    {formatRupees(itemsSubtotalPaise)}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-bold text-[#FAFAFA] print:text-black">
                  <span>Bill Total (incl. GST &amp; adjustments)</span>
                  <span className="tabular-nums text-[#E5A93C] print:text-black">
                    {formatRupees(printTable.totalPaise)}
                  </span>
                </div>
                <p className="pt-1 text-[11px] text-[#71717A] print:text-[#52525B]">
                  Settlement at billing counter via Cash, Counter UPI, or Counter Card.
                </p>
              </div>

              <div className="mt-5 flex gap-2.5 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-[#E5A93C] px-4 text-xs font-semibold text-[#09090B] transition hover:bg-[#F0B94E]"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print Bill</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintingSessionId(null)}
                  className="min-h-10 rounded-full border border-white/12 bg-[#18181E] px-5 text-xs font-semibold text-[#FAFAFA]"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
