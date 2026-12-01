import React from "react";
import Link from "next/link";
import { ArrowRight, QrCode, ShieldCheck, Utensils } from "lucide-react";
import { getDb } from "@/lib/db";
import { getRestaurantPublicConfig } from "@/lib/services/table-state";
import { VegMark } from "@/components/VegMark";

export const dynamic = "force-dynamic";

export default function PilotHomePage() {
  const db = getDb();
  const restaurant = getRestaurantPublicConfig(db, "classic-foods")!;
  const tables = db
    .prepare(
      `SELECT t.table_number, t.display_label, qi.token,
              ds.status AS session_status
       FROM tables t
       JOIN qr_identifiers qi ON qi.table_id = t.id AND qi.is_active = 1
       LEFT JOIN dining_sessions ds ON ds.table_id = t.id AND ds.status IN ('open', 'final_bill_requested', 'settled')
       WHERE t.restaurant_id = ? AND t.table_number IN (1, 2, 3, 6)
       ORDER BY t.table_number ASC`
    )
    .all(restaurant.id) as Array<{
    table_number: number;
    display_label: string;
    token: string;
    session_status: string | null;
  }>;

  return (
    <main className="mx-auto min-h-dvh max-w-2xl px-4 py-8 sm:px-6">
      <header className="border-b border-[#E5DEC9] pb-6">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2E6B47]/30 bg-[#2E6B47]/8 px-2.5 py-1 text-xs font-semibold text-[#2E6B47]">
            <VegMark className="h-3.5 w-3.5" />
            Pure Vegetarian Pilot
          </span>
          <span className="text-xs font-semibold tracking-wide text-[#5C5850]">
            TABLE ASSIISST
          </span>
        </div>
        <h1 className="font-display mt-3 text-3xl font-semibold tracking-tight text-[#24231F] sm:text-4xl">
          {restaurant.name}
        </h1>
        <p className="mt-1 text-sm text-[#5C5850]">
          {restaurant.branch.addressLine}, {restaurant.branch.city} — {restaurant.branch.postalCode}
        </p>
      </header>

      <section className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border border-[#E5DEC9] bg-[#FFFFFF] p-5">
          <div className="flex items-center gap-2 text-[#A33D27]">
            <Utensils className="h-5 w-5" aria-hidden="true" />
            <h2 className="font-display text-lg font-semibold text-[#24231F]">
              Customer Table Links
            </h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#5C5850]">
            Simulates scanning the QR card placed on a dining table. Tables 1–5 are pre-opened;
            Table 6 demonstrates a closed table awaiting staff opening.
          </p>
          <ul className="mt-4 space-y-2">
            {tables.map((t) => (
              <li key={t.table_number}>
                <Link
                  href={`/r/${restaurant.slug}/t/${t.token}`}
                  className="flex min-h-11 items-center justify-between rounded-lg border border-[#E5DEC9] bg-[#FAF8F3] px-3.5 py-2 text-sm font-semibold text-[#24231F] transition hover:border-[#A33D27]"
                >
                  <span>
                    {t.display_label}{" "}
                    <span className="ml-1 text-xs font-normal text-[#5C5850]">
                      ({t.session_status ?? "closed"})
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#A33D27]" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-[#E5DEC9] bg-[#FFFFFF] p-5">
          <div>
            <div className="flex items-center gap-2 text-[#2E6B47]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <h2 className="font-display text-lg font-semibold text-[#24231F]">
                Staff &amp; QR Control Panel
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#5C5850]">
              Protected operational console with role-based permissions for Manager, Billing Counter,
              Kitchen, and Waiter accounts, plus printable Table QR cards.
            </p>
            <div className="mt-4 rounded-lg border border-[#E5DEC9] bg-[#F3EFE6] p-3 text-xs text-[#24231F]">
              <p className="font-semibold">Demonstration Staff Accounts</p>
              <ul className="mt-1.5 space-y-1 font-mono text-[11px] text-[#5C5850]">
                <li>manager / classic-manager-demo</li>
                <li>billing / classic-billing-demo</li>
                <li>kitchen / classic-kitchen-demo</li>
                <li>waiter / classic-waiter-demo</li>
              </ul>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <Link
              href="/staff"
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#24231F] px-4 py-3 text-sm font-semibold text-white hover:bg-[#3A3832]"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Open Staff Control Panel</span>
            </Link>
            <Link
              href="/staff?tab=qr"
              className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#CFC5AA] bg-[#FAF8F3] px-4 py-2.5 text-xs font-semibold text-[#24231F] hover:bg-[#F3EFE6]"
            >
              <QrCode className="h-4 w-4 text-[#A33D27]" aria-hidden="true" />
              <span>Table QR Generator &amp; Print Cards</span>
            </Link>
          </div>
        </div>
      </section>

      <footer className="mt-8 border-t border-[#E5DEC9] pt-4 text-xs leading-relaxed text-[#5C5850]">
        <p>{restaurant.settings.priceDisclaimer}</p>
      </footer>
    </main>
  );
}
