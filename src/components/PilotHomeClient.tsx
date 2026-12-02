"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, QrCode, ShieldCheck } from "lucide-react";
import { VegMark } from "@/components/VegMark";
import type { CustomerSessionData } from "@/types/dining";

interface OverviewData {
  restaurant: CustomerSessionData["restaurant"];
  tables: Array<{
    tableNumber: number;
    displayLabel: string;
    token: string;
    sessionStatus: string;
  }>;
}

export function PilotHomeClient() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/public/overview", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load restaurant overview.");
        return (await res.json()) as OverviewData;
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch(() => {
        if (active) setError("Unable to load Classic Foods tables right now.");
      });
    return () => {
      active = false;
    };
  }, []);

  if (error) {
    return (
      <main className="mx-auto min-h-dvh max-w-xl px-6 py-10">
        <p className="text-sm text-[#A33D27]">{error}</p>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto min-h-dvh max-w-xl px-6 py-10">
        <p className="text-sm text-[#5C5850]">Loading Classic Foods pilot…</p>
      </main>
    );
  }

  const { restaurant, tables } = data;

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
              <li key={t.tableNumber}>
                <Link
                  href={`/r/${restaurant.slug}/t/${t.token}`}
                  className="flex min-h-12 items-center justify-between py-3 text-sm font-semibold text-[#24231F] transition hover:text-[#A33D27]"
                >
                  <span>
                    {t.displayLabel}
                    <span className="ml-2 text-xs font-normal text-[#5C5850]">
                      {t.sessionStatus}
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
    </main>
  );
}
