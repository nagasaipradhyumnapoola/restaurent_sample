"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock, RefreshCw } from "lucide-react";
import { CustomerEntryClient } from "@/components/CustomerEntryClient";
import { DiningWorkspace } from "@/components/DiningWorkspace";
import { VegMark } from "@/components/VegMark";
import type { CustomerSessionData } from "@/types/dining";

type TableLookupState =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "invalid_qr" }
  | {
      state: "closed_table";
      restaurant: CustomerSessionData["restaurant"];
      tableLabel: string;
      tableNumber: number;
    }
  | { state: "active"; sessionData: CustomerSessionData }
  | {
      state: "needs_entry";
      entryInfo: {
        restaurantSlug: string;
        restaurantName: string;
        branchAddress: string;
        tableNumber: number;
        tableLabel: string;
        tableToken: string;
        priceDisclaimer: string;
        allowAssistedOrdering: boolean;
        existingTableLabel: string | null;
      };
    };

export function TableShellClient({
  restaurantSlug,
  tableToken,
}: {
  restaurantSlug: string;
  tableToken: string;
}) {
  const [view, setView] = useState<TableLookupState>({ state: "loading" });

  const loadTable = useCallback(async () => {
    setView({ state: "loading" });
    try {
      const res = await fetch(
        `/api/public/table?restaurantSlug=${encodeURIComponent(restaurantSlug)}&tableToken=${encodeURIComponent(tableToken)}`,
        { cache: "no-store" }
      );
      if (!res.ok) {
        setView({
          state: "error",
          message: "Unable to load table status right now. Please retry.",
        });
        return;
      }
      const data = await res.json();
      setView(data as TableLookupState);
    } catch {
      setView({
        state: "error",
        message: "Network error while loading your table. Check your connection and retry.",
      });
    }
  }, [restaurantSlug, tableToken]);

  useEffect(() => {
    void loadTable();
  }, [loadTable]);

  if (view.state === "loading") {
    return (
      <main className="relative flex min-h-dvh items-center justify-center bg-[#09090B] px-4 py-8">
        <div className="polar-card w-full max-w-md rounded-2xl p-8 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-[#18181B]">
            <VegMark className="h-4 w-4" />
          </div>
          <p className="mt-4 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#D4D4D8]">
            Pure Vegetarian
          </p>
          <p className="mt-2 text-sm text-[#A1A1AA]">Opening your table menu…</p>
        </div>
      </main>
    );
  }

  if (view.state === "error") {
    return (
      <main className="relative flex min-h-dvh items-center justify-center bg-[#09090B] px-4 py-8">
        <div className="polar-card w-full max-w-md rounded-2xl p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#18181B]">
            <AlertTriangle className="h-5 w-5 text-[#FAFAFA]" aria-hidden="true" />
          </div>
          <p className="mt-4 text-sm text-[#A1A1AA]">{view.message}</p>
          <button
            type="button"
            onClick={() => void loadTable()}
            className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#FAFAFA] px-6 py-2.5 text-sm font-semibold text-[#09090B] transition hover:bg-[#E4E4E7]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </main>
    );
  }

  if (view.state === "invalid_qr") {
    return (
      <main className="relative flex min-h-dvh items-center justify-center bg-[#09090B] px-4 py-8">
        <div className="polar-card w-full max-w-md rounded-2xl p-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-[#18181B]">
            <AlertTriangle className="h-5 w-5 text-[#FAFAFA]" aria-hidden="true" />
          </div>
          <h1 className="mt-5 text-2xl font-semibold tracking-tight text-[#FAFAFA]">
            Table QR Not Recognised
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-[#A1A1AA]">
            This QR code is invalid, expired, or has been replaced. Please scan the current card on
            your table or ask a staff member for help.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full border border-white/12 bg-[#18181B] px-5 text-sm font-semibold text-[#FAFAFA] transition hover:border-white/25"
          >
            Back to overview
          </Link>
        </div>
      </main>
    );
  }

  if (view.state === "closed_table") {
    const { restaurant, tableLabel } = view;
    return (
      <main className="relative flex min-h-dvh items-center justify-center bg-[#09090B] px-4 py-8">
        <div className="polar-card w-full max-w-md rounded-2xl p-6 sm:p-8">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em]">
            <span className="inline-flex items-center gap-1.5 text-[#D4D4D8]">
              <VegMark className="h-3.5 w-3.5" />
              Pure Vegetarian
            </span>
            <span className="rounded-full border border-white/15 bg-[#18181B] px-2.5 py-0.5 font-mono text-[#FAFAFA]">
              {tableLabel}
            </span>
          </div>

          <h1 className="font-editorial mt-5 text-3xl font-semibold tracking-tight text-[#FAFAFA]">
            {restaurant.name}
          </h1>
          <p className="mt-1 text-xs text-[#A1A1AA]">
            {restaurant.branch.addressLine}, {restaurant.branch.city}
          </p>

          <div className="polar-inset mt-6 rounded-xl p-4">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-[#18181B]">
                <Clock className="h-4 w-4 text-[#FAFAFA]" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#FAFAFA]">
                  {tableLabel} is not open for ordering yet
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                  Our staff opens each table session when guests are seated so previous bills are
                  never mixed with yours. Please ask your server to open {tableLabel}, then tap
                  refresh below.
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadTable()}
            className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FAFAFA] px-5 py-3 text-sm font-semibold text-[#09090B] transition hover:bg-[#E4E4E7]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Check again</span>
          </button>
        </div>
      </main>
    );
  }

  if (view.state === "active") {
    return <DiningWorkspace initialData={view.sessionData} tableToken={tableToken} />;
  }

  return (
    <CustomerEntryClient
      {...view.entryInfo}
      onJoined={(sessionData) => {
        if (sessionData) {
          setView({ state: "active", sessionData });
        } else {
          void loadTable();
        }
      }}
    />
  );
}
