import React from "react";
import Link from "next/link";
import { ArrowRight, QrCode, ShieldCheck } from "lucide-react";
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
    <main className="mx-auto min-h-dvh max-w-xl px-6 py-10">
      <header className="border-b border-[#E8E2D5] pb-6">
        <div className="flex items-center justify-between gap-3 text-[11px] font-semibold uppercase tracking-[0.14em]">
          <span className="inline-flex items-center gap-1.5 text-[#2E6B47]">
            <VegMark className="h-3 w-3" />
            Pure Vegetarian
          </span>
          <span className="text-[#5C5850]">Table Assiisst</span>
        </div>
        <h1 className="font-display mt-4 text-4xl font-semibold tracking-tight text-[#24231F]">
          {restaurant.name}
        </h1>
        <p className="mt-1.5 text-sm text-[#5C5850]">
          {restaurant.branch.addressLine}, {restaurant.branch.city} — {restaurant.branch.postalCode}
        </p>
      </header>

      <section className="mt-8 space-y-8">
        <div>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C5850]">
            Customer Table QR Links
          </h2>
          <ul className="mt-2 divide-y divide-[#ECE6D8]">
            {tables.map((t) => (
              <li key={t.table_number}>
                <Link
                  href={`/r/${restaurant.slug}/t/${t.token}`}
                  className="flex min-h-12 items-center justify-between py-3 text-sm font-semibold text-[#24231F] transition hover:text-[#A33D27]"
                >
                  <span>
                    {t.display_label}
                    <span className="ml-2 text-xs font-normal text-[#5C5850]">
                      {t.session_status ?? "closed"}
                    </span>
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#A33D27]" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="border-t border-[#E8E2D5] pt-6">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C5850]">
            Operations &amp; QR Management
          </h2>
          <p className="mt-2 text-xs leading-relaxed text-[#5C5850]">
            Demo staff logins: <span className="font-mono">manager</span>,{" "}
            <span className="font-mono">billing</span>, <span className="font-mono">kitchen</span>,{" "}
            <span className="font-mono">waiter</span> (e.g.{" "}
            <span className="font-mono">classic-manager-demo</span>).
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-4">
            <Link
              href="/staff"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#24231F] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#3A3832]"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              <span>Open Staff Panel</span>
            </Link>
            <Link
              href="/staff?tab=qr"
              className="inline-flex min-h-11 items-center gap-1.5 px-2 text-xs font-semibold text-[#A33D27] underline decoration-[#CFC5AA] underline-offset-4 hover:text-[#8C3320]"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>Printable Table QR Cards</span>
            </Link>
          </div>
        </div>
      </section>

      <footer className="mt-10 border-t border-[#E8E2D5] pt-4 text-[11px] leading-relaxed text-[#5C5850]">
        <p>{restaurant.settings.priceDisclaimer}</p>
      </footer>
    </main>
  );
}
