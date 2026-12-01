import React from "react";
import Link from "next/link";
import { AlertTriangle, Clock, RefreshCw } from "lucide-react";
import { getDb } from "@/lib/db";
import { getCustomerContextFromCookie } from "@/lib/auth";
import {
  getCustomerSessionSnapshot,
  getMenuForRestaurant,
  getRestaurantPublicConfig,
} from "@/lib/services/table-state";
import { CustomerEntryClient } from "@/components/CustomerEntryClient";
import { DiningWorkspace } from "@/components/DiningWorkspace";
import { VegMark } from "@/components/VegMark";
import type { CustomerSessionData } from "@/types/dining";

export const dynamic = "force-dynamic";

export default async function TableEntryPage({
  params,
}: {
  params: Promise<{ restaurantSlug: string; tableToken: string }>;
}) {
  const { restaurantSlug, tableToken } = await params;
  const db = getDb();

  const qrRow = db
    .prepare(
      `SELECT r.id AS restaurant_id, r.slug AS restaurant_slug, r.name AS restaurant_name,
              t.id AS table_id, t.table_number, t.display_label AS table_label, t.is_active AS table_active,
              qi.is_active AS qr_active
       FROM qr_identifiers qi
       JOIN tables t ON t.id = qi.table_id
       JOIN restaurants r ON r.id = qi.restaurant_id
       WHERE qi.token = ? AND r.slug = ?`
    )
    .get(tableToken, restaurantSlug) as
    | {
        restaurant_id: string;
        restaurant_slug: string;
        restaurant_name: string;
        table_id: string;
        table_number: number;
        table_label: string;
        table_active: number;
        qr_active: number;
      }
    | undefined;

  if (!qrRow || qrRow.qr_active !== 1 || qrRow.table_active !== 1) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-8">
        <div className="rounded-2xl border border-[#E5DEC9] bg-[#FFFFFF] p-6 text-center">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#A33D27]/10 text-[#A33D27]">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </span>
          <h1 className="font-display mt-4 text-2xl font-semibold text-[#24231F]">
            Table QR Not Recognised
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5C5850]">
            This QR code is invalid, expired, or has been replaced. Please scan the current card on
            your table or ask a staff member for help.
          </p>
          <Link
            href="/"
            className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg border border-[#CFC5AA] bg-[#FAF8F3] px-4 text-sm font-semibold text-[#24231F]"
          >
            Back to pilot overview
          </Link>
        </div>
      </main>
    );
  }

  const restaurant = getRestaurantPublicConfig(db, qrRow.restaurant_id)!;

  const activeSession = db
    .prepare(
      `SELECT id, status
       FROM dining_sessions
       WHERE table_id = ? AND status IN ('open', 'final_bill_requested', 'settled')
       LIMIT 1`
    )
    .get(qrRow.table_id) as { id: string; status: string } | undefined;

  if (!activeSession) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-8">
        <div className="rounded-2xl border border-[#E5DEC9] bg-[#FFFFFF] p-6">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E6B47]">
              <VegMark className="h-3.5 w-3.5" />
              Pure Vegetarian
            </span>
            <span className="rounded-full bg-[#F3EFE6] px-3 py-1 text-xs font-semibold text-[#24231F]">
              {qrRow.table_label}
            </span>
          </div>

          <h1 className="font-display mt-3 text-2xl font-semibold text-[#24231F]">
            {restaurant.name}
          </h1>
          <p className="mt-0.5 text-xs text-[#5C5850]">
            {restaurant.branch.addressLine}, {restaurant.branch.city}
          </p>

          <div className="mt-5 rounded-xl border border-[#E5DEC9] bg-[#FAF8F3] p-4">
            <div className="flex items-start gap-2.5">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#A33D27]" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-[#24231F]">
                  {qrRow.table_label} is not open for ordering yet
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5C5850]">
                  Our staff opens each table session when guests are seated so previous bills are
                  never mixed with yours. Please ask your server to open {qrRow.table_label}, then
                  tap refresh below.
                </p>
              </div>
            </div>
          </div>

          <a
            href={`/r/${restaurantSlug}/t/${tableToken}`}
            className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#A33D27] px-5 py-3 text-sm font-semibold text-white hover:bg-[#8C3320]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Check again</span>
          </a>
        </div>
      </main>
    );
  }

  const existingCtx = await getCustomerContextFromCookie();
  if (
    existingCtx &&
    existingCtx.diningSessionId === activeSession.id &&
    existingCtx.sessionStatus !== "closed"
  ) {
    const snapshot = getCustomerSessionSnapshot(db, activeSession.id, existingCtx.memberId);
    if (snapshot) {
      const menu = getMenuForRestaurant(db, restaurant.id);
      const initialData = {
        ...snapshot,
        menu,
      } as CustomerSessionData;

      return <DiningWorkspace initialData={initialData} tableToken={tableToken} />;
    }
  }

  return (
    <CustomerEntryClient
      restaurantSlug={restaurant.slug}
      restaurantName={restaurant.name}
      branchAddress={`${restaurant.branch.addressLine}, ${restaurant.branch.city} — ${restaurant.branch.postalCode}`}
      tableNumber={qrRow.table_number}
      tableLabel={qrRow.table_label}
      tableToken={tableToken}
      priceDisclaimer={restaurant.settings.priceDisclaimer}
      allowAssistedOrdering={restaurant.settings.allowAssistedOrdering}
      existingTableLabel={
        existingCtx && existingCtx.sessionStatus !== "closed" ? existingCtx.tableLabel : null
      }
    />
  );
}
