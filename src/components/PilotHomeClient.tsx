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
      <main className="mx-auto flex min-h-dvh max-w-xl items-center justify-center px-4 py-10">
        <div className="polar-card w-full rounded-2xl p-6 text-center">
          <p className="text-sm text-[#D4D4D8]">{error}</p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl items-center justify-center px-4 py-10">
        <p className="text-sm text-[#A1A1AA]">Loading Classic Foods…</p>
      </main>
    );
  }

  const { restaurant, tables } = data;

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center bg-[#09090B] px-4 py-10 sm:px-6">
      <div className="polar-glow pointer-events-none fixed inset-x-0 top-0 h-80" />

      <div className="polar-card relative w-full max-w-xl rounded-2xl p-6 sm:p-8">
        <header className="border-b border-white/[0.08] pb-6">
          <div className="flex items-center justify-between gap-3 text-[11px] font-semibold uppercase tracking-[0.14em]">
            <span className="inline-flex items-center gap-1.5 text-[#D4D4D8]">
              <VegMark className="h-3 w-3" />
              Pure Vegetarian
            </span>
            <span className="font-mono text-[#71717A]">Table Assiisst</span>
          </div>
          <h1 className="font-editorial mt-4 text-3xl font-semibold tracking-tight text-[#FAFAFA] sm:text-4xl">
            {restaurant.name}
          </h1>
          <p className="mt-1.5 text-sm text-[#A1A1AA]">
            {restaurant.branch.addressLine}, {restaurant.branch.city} — {restaurant.branch.postalCode}
          </p>
        </header>

        <section className="mt-6 space-y-7">
          <div>
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#71717A]">
              Customer Table QR Links
            </h2>
            <ul className="polar-inset mt-3 divide-y divide-white/[0.06] overflow-hidden rounded-xl">
              {tables.map((t) => (
                <li key={t.tableNumber}>
                  <Link
                    href={`/r/${restaurant.slug}/t/${t.token}`}
                    className="group flex min-h-12 items-center justify-between px-4 py-3 text-sm font-semibold text-[#FAFAFA] transition hover:bg-white/[0.04]"
                  >
                    <span className="flex items-center gap-2.5">
                      <span>{t.displayLabel}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider ${
                          t.sessionStatus === "open"
                            ? "border-white/25 bg-white/10 text-[#FAFAFA]"
                            : "border-white/[0.08] bg-white/[0.03] text-[#71717A]"
                        }`}
                      >
                        {t.sessionStatus.replace(/_/g, " ")}
                      </span>
                    </span>
                    <ArrowRight
                      className="h-4 w-4 text-[#71717A] transition group-hover:translate-x-0.5 group-hover:text-[#FAFAFA]"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-white/[0.08] pt-6">
            <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#71717A]">
              Operations &amp; QR Management
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-[#A1A1AA]">
              Demo staff logins: <span className="font-mono text-[#FAFAFA]">manager</span>,{" "}
              <span className="font-mono text-[#FAFAFA]">billing</span>,{" "}
              <span className="font-mono text-[#FAFAFA]">kitchen</span>,{" "}
              <span className="font-mono text-[#FAFAFA]">waiter</span> (e.g.{" "}
              <span className="font-mono text-[#FAFAFA]">classic-manager-demo</span>).
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <Link
                href="/staff"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#FAFAFA] px-5 py-2.5 text-xs font-semibold text-[#09090B] transition hover:bg-[#E4E4E7]"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Open Staff Panel</span>
              </Link>
              <Link
                href="/staff?tab=qr"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/12 bg-[#18181B] px-4 py-2.5 text-xs font-semibold text-[#FAFAFA] transition hover:border-white/25 hover:bg-[#27272A]"
              >
                <QrCode className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
                <span>Printable Table QR Cards</span>
              </Link>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
