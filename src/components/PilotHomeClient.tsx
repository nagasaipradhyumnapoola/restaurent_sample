"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, QrCode, ShieldCheck, Sparkles } from "lucide-react";
import {
  FloralRangoliDivider,
  HeritageSticker,
  JharokhaBorder,
  RangoliMandala,
  SteamingKaapiBadge,
} from "@/components/HeritageArt";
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
        <div className="heritage-frame w-full rounded-2xl p-6 text-center">
          <p className="text-sm font-medium text-[#9B2C25]">{error}</p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl items-center justify-center px-4 py-10">
        <div className="flex flex-col items-center gap-3">
          <RangoliMandala className="h-14 w-14" />
          <p className="text-sm font-medium text-[#5C473D]">Opening Classic Foods…</p>
        </div>
      </main>
    );
  }

  const { restaurant, tables } = data;

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-x-clip px-4 py-8 sm:px-6 sm:py-12">
      {/* Ambient rotating corner rangolis on larger screens */}
      <div className="pointer-events-none fixed -left-24 -top-24 opacity-25 hidden lg:block">
        <RangoliMandala className="h-72 w-72" />
      </div>
      <div className="pointer-events-none fixed -bottom-24 -right-24 opacity-25 hidden lg:block">
        <RangoliMandala className="h-72 w-72" reverse />
      </div>

      <div className="heritage-frame animate-heritage-in relative w-full max-w-2xl overflow-hidden rounded-3xl">
        {/* Illustrated Chennai Courtyard Heritage Banner */}
        <div className="relative h-44 w-full overflow-hidden border-b border-[#C2872B]/35 sm:h-52">
          <img
            src="/heritage/hero-courtyard.jpg"
            alt="Classic Foods sunlit courtyard illustration"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#3F0D12]/85 via-[#3F0D12]/25 to-transparent" />

          {/* Floating Heritage Stickers */}
          <div className="absolute left-4 top-4 flex flex-wrap gap-2">
            <HeritageSticker
              label="Pure Veg"
              sublabel="Chennai"
              tone="forest"
              rotate="-2deg"
              icon={<VegMark className="h-3 w-3" />}
            />
            <HeritageSticker
              label="Est. Pallavaram"
              tone="gold"
              rotate="1.5deg"
              icon={<Sparkles className="h-3 w-3" aria-hidden="true" />}
            />
          </div>

          {/* Rotating Painted Rangoli Medallion */}
          <div className="absolute -bottom-8 right-4 h-20 w-20 overflow-hidden rounded-full border-2 border-[#DFA944]/70 bg-[#FBF6EA] p-0.5 shadow-lg sm:h-24 sm:w-24">
            <img
              src="/heritage/sticker-mandala.jpg"
              alt=""
              aria-hidden="true"
              className="animate-rangoli-slow h-full w-full rounded-full object-cover"
            />
          </div>

          <div className="absolute bottom-3.5 left-5 right-28 text-[#FBF6EA]">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#DFA944]">
              Table Assiisst · Digital Dining
            </p>
            <h1 className="font-editorial mt-0.5 text-3xl font-bold tracking-tight text-white drop-shadow-sm sm:text-4xl">
              {restaurant.name}
            </h1>
          </div>
        </div>

        <JharokhaBorder className="h-4 w-full bg-[#FBF6EA]" />

        <div className="p-6 pt-3 sm:p-8 sm:pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-relaxed text-[#5C473D] sm:text-sm">
              {restaurant.branch.addressLine}, {restaurant.branch.city} —{" "}
              {restaurant.branch.postalCode}
            </p>
            <SteamingKaapiBadge className="h-9 w-9 shrink-0" />
          </div>

          <FloralRangoliDivider className="my-5" />

          {/* Customer Table QR Links */}
          <section>
            <div className="flex items-center justify-between">
              <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C151B]">
                Customer Table QR Links
              </h2>
              <span className="rounded-full bg-[#EADBC0] px-2.5 py-0.5 text-[11px] font-semibold text-[#5C151B]">
                {tables.length} Tables
              </span>
            </div>

            <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {tables.map((t, idx) => {
                const isOpen = t.sessionStatus === "open";
                return (
                  <li
                    key={t.tableNumber}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className="animate-heritage-in"
                  >
                    <Link
                      href={`/r/${restaurant.slug}/t/${t.token}`}
                      className="group flex min-h-14 items-center justify-between rounded-2xl border border-[#5C151B]/15 bg-[#F4EAD5]/65 px-4 py-3 text-sm font-semibold text-[#211613] transition hover:-translate-y-0.5 hover:border-[#C2872B] hover:bg-[#FBF6EA] hover:shadow-md"
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${
                            isOpen ? "bg-[#1E3F2D]" : "bg-[#9B2C25]/45"
                          }`}
                          aria-hidden="true"
                        />
                        <span>{t.displayLabel}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider ${
                            isOpen
                              ? "bg-[#1E3F2D]/12 text-[#1E3F2D]"
                              : "bg-[#5C151B]/10 text-[#5C473D]"
                          }`}
                        >
                          {t.sessionStatus.replace(/_/g, " ")}
                        </span>
                      </span>
                      <ArrowRight
                        className="h-4 w-4 text-[#5C151B] transition group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <FloralRangoliDivider className="my-6" />

          {/* Operations & QR Management */}
          <section className="heritage-tapestry rounded-2xl p-5 text-[#FBF6EA]">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h2 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#DFA944]">
                  Operations &amp; QR Management
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[#EADBC0]">
                  Demo staff logins:{" "}
                  <span className="font-mono font-semibold text-white">manager</span>,{" "}
                  <span className="font-mono font-semibold text-white">billing</span>,{" "}
                  <span className="font-mono font-semibold text-white">kitchen</span>,{" "}
                  <span className="font-mono font-semibold text-white">waiter</span> (e.g.{" "}
                  <span className="font-mono text-[#DFA944]">classic-manager-demo</span>).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href="/staff"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#DFA944] px-5 py-2.5 text-xs font-bold text-[#211613] shadow-md transition hover:bg-[#E9B95D]"
                >
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Open Staff Panel</span>
                </Link>
                <Link
                  href="/staff?tab=qr"
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-[#DFA944]/45 bg-[#3F0D12]/80 px-4 py-2.5 text-xs font-semibold text-[#FBF6EA] transition hover:border-[#DFA944] hover:bg-[#5C151B]"
                >
                  <QrCode className="h-4 w-4 text-[#DFA944]" aria-hidden="true" />
                  <span>Printable Table QR Cards</span>
                </Link>
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
