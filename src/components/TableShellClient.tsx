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
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-8">
        <div className="space-y-2 text-center">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#2E6B47]">
            <VegMark className="h-3 w-3" />
            Pure Vegetarian
          </p>
          <p className="text-sm text-[#5C5850]">Opening your table menu…</p>
        </div>
      </main>
    );
  }

  if (view.state === "error") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-8">
        <div className="text-center">
          <AlertTriangle className="mx-auto h-7 w-7 text-[#A33D27]" aria-hidden="true" />
          <p className="mt-3 text-sm text-[#5C5850]">{view.message}</p>
          <button
            type="button"
            onClick={() => void loadTable()}
            className="mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#A33D27] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#8C3320]"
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
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-8">
        <div className="text-center">
          <AlertTriangle className="mx-auto h-7 w-7 text-[#A33D27]" aria-hidden="true" />
          <h1 className="font-display mt-4 text-2xl font-semibold text-[#24231F]">
            Table QR Not Recognised
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5C5850]">
            This QR code is invalid, expired, or has been replaced. Please scan the current card on
            your table or ask a staff member for help.
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-11 items-center justify-center px-4 text-sm font-semibold text-[#A33D27] underline decoration-[#CFC5AA] underline-offset-4"
          >
            Back to pilot overview
          </Link>
        </div>
      </main>
    );
  }

  if (view.state === "closed_table") {
    const { restaurant, tableLabel } = view;
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-6 py-8">
        <div>
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em]">
            <span className="inline-flex items-center gap-1.5 text-[#2E6B47]">
              <VegMark className="h-3 w-3" />
              Pure Vegetarian
            </span>
            <span className="text-[#A33D27]">{tableLabel}</span>
          </div>

          <h1 className="font-display mt-4 text-3xl font-semibold text-[#24231F]">
            {restaurant.name}
          </h1>
          <p className="mt-1 text-xs text-[#5C5850]">
            {restaurant.branch.addressLine}, {restaurant.branch.city}
          </p>

          <div className="mt-6 border-t border-[#E8E2D5] pt-5">
            <div className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#A33D27]" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-[#24231F]">
                  {tableLabel} is not open for ordering yet
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5C5850]">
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
            className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#A33D27] px-5 py-3 text-sm font-semibold text-white hover:bg-[#8C3320]"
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
