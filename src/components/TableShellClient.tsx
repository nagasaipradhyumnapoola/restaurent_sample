"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Clock, RefreshCw } from "lucide-react";
import { CustomerEntryClient } from "@/components/CustomerEntryClient";
import { DiningWorkspace } from "@/components/DiningWorkspace";
import { JharokhaBorder, RangoliMandala } from "@/components/HeritageArt";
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
      <main className="flex min-h-dvh items-center justify-center px-4 py-8">
        <div className="heritage-frame w-full max-w-md rounded-3xl p-8 text-center">
          <div className="mx-auto flex justify-center">
            <RangoliMandala className="h-16 w-16" />
          </div>
          <p className="mt-4 inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1E3F2D]">
            <VegMark className="h-3 w-3" />
            Pure Vegetarian
          </p>
          <p className="mt-2 text-sm text-[#5C473D]">Opening your table menu…</p>
        </div>
      </main>
    );
  }

  if (view.state === "error") {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4 py-8">
        <div className="heritage-frame w-full max-w-md rounded-3xl p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#9B2C25]/30 bg-[#9B2C25]/10">
            <AlertTriangle className="h-5 w-5 text-[#9B2C25]" aria-hidden="true" />
          </div>
          <p className="mt-4 text-sm text-[#5C473D]">{view.message}</p>
          <button
            type="button"
            onClick={() => void loadTable()}
            className="mt-6 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#5C151B] px-6 py-2.5 text-sm font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12]"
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
      <main className="flex min-h-dvh items-center justify-center px-4 py-8">
        <div className="heritage-frame w-full max-w-md overflow-hidden rounded-3xl text-center">
          <JharokhaBorder className="h-4 w-full" />
          <div className="p-8">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#9B2C25]/30 bg-[#9B2C25]/10">
              <AlertTriangle className="h-5 w-5 text-[#9B2C25]" aria-hidden="true" />
            </div>
            <h1 className="font-editorial mt-5 text-2xl font-semibold text-[#211613]">
              Table QR Not Recognised
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-[#5C473D]">
              This QR code is invalid, expired, or has been replaced. Please scan the current card
              on your table or ask a staff member for help.
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full border border-[#5C151B]/25 bg-[#EADBC0]/60 px-5 text-sm font-semibold text-[#5C151B] transition hover:bg-[#EADBC0]"
            >
              Back to pilot overview
            </Link>
          </div>
        </div>
      </main>
    );
  }

  if (view.state === "closed_table") {
    const { restaurant, tableLabel } = view;
    return (
      <main className="flex min-h-dvh items-center justify-center px-4 py-8">
        <div className="heritage-frame w-full max-w-md overflow-hidden rounded-3xl">
          <JharokhaBorder className="h-4 w-full" />
          <div className="p-6 sm:p-8">
            <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em]">
              <span className="inline-flex items-center gap-1.5 text-[#1E3F2D]">
                <VegMark className="h-3.5 w-3.5" />
                Pure Vegetarian
              </span>
              <span className="rounded-full border border-[#C2872B]/50 bg-[#5C151B] px-3 py-0.5 font-mono text-[#FBF6EA]">
                {tableLabel}
              </span>
            </div>

            <h1 className="font-editorial mt-4 text-3xl font-bold tracking-tight text-[#211613]">
              {restaurant.name}
            </h1>
            <p className="mt-1 text-xs text-[#5C473D]">
              {restaurant.branch.addressLine}, {restaurant.branch.city}
            </p>

            <div className="mt-5 rounded-2xl border border-[#C2872B]/35 bg-[#F4EAD5]/70 p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#5C151B] text-[#DFA944]">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#211613]">
                    {tableLabel} is not open for ordering yet
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#5C473D]">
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
              className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#5C151B] px-5 py-3 text-sm font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Check again</span>
            </button>
          </div>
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
