"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  QrCode,
  Receipt,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { KolamDivider, VegMark } from "@/components/VegMark";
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

const BENTO_PILLARS = [
  {
    index: "01",
    title: "Table in, kitchen out",
    subtitle: "Shared Table Cart",
    description:
      "Every phone at the table joins one live cart. Add dishes independently, send rounds together, and watch kitchen progress in real time.",
    icon: Users,
    meta: "Multi-device sync · Zero OTP",
  },
  {
    index: "02",
    title: "Quiet floor hospitality",
    subtitle: "One-Tap Assistance",
    description:
      "Request drinking water, chutney refills, tissues, or table clearing silently — routed straight to floor staff without waving across the room.",
    icon: BellRing,
    meta: "25+ dining requests · Live status",
  },
  {
    index: "03",
    title: "Every rupee accounted",
    subtitle: "Counter Ledger & GST",
    description:
      "Confirmed rounds calculate 5% GST automatically. Settle effortlessly at the Classic Foods counter via Cash, Card, or Counter UPI.",
    icon: Receipt,
    meta: "UPI · Cash · Card at counter",
  },
];

const DEMO_ROLES = [
  { role: "Manager", username: "manager", scope: "Approvals, cancellations & QR" },
  { role: "Billing", username: "billing", scope: "Invoices & counter settlement" },
  { role: "Kitchen", username: "kitchen", scope: "Prep & ready-to-serve queue" },
  { role: "Waiter", username: "waiter", scope: "Table service & serving" },
];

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
      <main className="mx-auto flex min-h-dvh max-w-xl items-center justify-center px-6 py-12">
        <div className="polar-card w-full rounded-2xl p-6 text-center">
          <p className="text-sm font-medium text-[#E06D53]">{error}</p>
        </div>
      </main>
    );
  }

  if (!data) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-xl items-center justify-center px-6 py-12">
        <div className="flex flex-col items-center gap-3 text-center">
          <VegMark className="h-4 w-4" />
          <p className="text-sm text-[#A1A1AA]">Loading Classic Foods workspace…</p>
        </div>
      </main>
    );
  }

  const { restaurant, tables } = data;
  const firstOpenTable = tables.find((t) => t.sessionStatus === "open") ?? tables[0];
  const openCount = tables.filter((t) => t.sessionStatus === "open").length;

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-[#09090B] text-[#FAFAFA]">
      {/* Subtle Polar-style ambient radial spotlight */}
      <div className="polar-glow pointer-events-none absolute inset-x-0 top-0 h-[520px]" />

      {/* Top Announcement Strip */}
      <div className="relative border-b border-white/[0.06] bg-[#0D0D11]/90 px-4 py-2 text-center text-xs text-[#A1A1AA]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1.5 font-medium text-[#22C55E]">
            <VegMark className="h-3 w-3" />
            100% Pure Vegetarian
          </span>
          <span className="text-white/20">·</span>
          <span>
            {restaurant.branch.addressLine}, {restaurant.branch.city} —{" "}
            {restaurant.branch.postalCode}
          </span>
          <span className="hidden text-white/20 sm:inline">·</span>
          <Link
            href="/staff"
            className="inline-flex items-center gap-1 font-medium text-[#E5A93C] transition hover:text-[#F0B94E]"
          >
            <span>Staff Console</span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {/* Sticky Polar-style Frosted Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#09090B]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#141419]">
              <VegMark className="h-3.5 w-3.5" />
            </div>
            <div className="leading-tight">
              <span className="font-editorial text-base font-semibold tracking-tight text-[#FAFAFA]">
                {restaurant.name}
              </span>
              <span className="ml-2 hidden rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[#A1A1AA] sm:inline-block">
                Table Assiisst
              </span>
            </div>
          </div>

          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Overview navigation">
            <a
              href="#tables-directory"
              className="hidden min-h-10 items-center px-3 text-xs font-medium text-[#A1A1AA] transition hover:text-[#FAFAFA] sm:inline-flex"
            >
              Tables ({tables.length})
            </a>
            <Link
              href="/staff?tab=qr"
              className="hidden min-h-10 items-center gap-1.5 rounded-full border border-white/10 bg-[#141419] px-3.5 text-xs font-medium text-[#FAFAFA] transition hover:border-white/20 hover:bg-[#1C1C24] sm:inline-flex"
            >
              <QrCode className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
              <span>QR Cards</span>
            </Link>
            <Link
              href="/staff"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[#FAFAFA] px-4 text-xs font-semibold text-[#09090B] transition hover:bg-[#E4E4E7]"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open Staff Panel</span>
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl px-4 pb-20 pt-12 sm:px-6 sm:pt-16">
        {/* Centered Hero */}
        <section className="mx-auto max-w-3xl text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E5A93C]/25 bg-[#E5A93C]/10 px-3.5 py-1 text-xs font-medium text-[#E5A93C]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Vanakkam · Chennai Table-Side Dining OS</span>
          </div>

          <h1 className="mt-6 text-4xl font-semibold tracking-[-0.035em] text-[#FAFAFA] sm:text-6xl sm:leading-[1.06]">
            Scan in, dine together.
            <span className="mt-1 block text-[#A1A1AA]">
              Kitchen runs everything in between.
            </span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-[#A1A1AA] sm:text-base">
            Built for <strong className="font-medium text-[#FAFAFA]">{restaurant.name}</strong>,
            Dharga Road, Pallavaram. Guests order into one shared table cart without app
            downloads or OTPs while managers, kitchen, and billing stay synced in real time.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {firstOpenTable && (
              <Link
                href={`/r/${restaurant.slug}/t/${firstOpenTable.token}`}
                className="inline-flex min-h-12 items-center gap-2 rounded-full bg-[#E5A93C] px-6 text-sm font-semibold text-[#09090B] transition hover:bg-[#F0B94E]"
              >
                <span>Enter {firstOpenTable.displayLabel}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
            <Link
              href="/staff"
              className="inline-flex min-h-12 items-center gap-2 rounded-full border border-white/12 bg-[#141419] px-6 text-sm font-semibold text-[#FAFAFA] transition hover:border-white/25 hover:bg-[#1C1C24]"
            >
              <ShieldCheck className="h-4 w-4 text-[#A1A1AA]" aria-hidden="true" />
              <span>Open Staff Panel</span>
            </Link>
          </div>

          <KolamDivider className="mx-auto mt-12 max-w-md" />
        </section>

        {/* Polar Bento Feature Grid */}
        <section className="mt-12 grid gap-4 md:grid-cols-3" aria-label="Platform capabilities">
          {BENTO_PILLARS.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <article
                key={pillar.index}
                className="polar-card flex flex-col justify-between rounded-2xl p-6 transition hover:border-white/15"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-semibold tracking-wider text-[#E5A93C]">
                      {pillar.index}
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#18181E] text-[#A1A1AA]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#71717A]">
                    {pillar.subtitle}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#FAFAFA]">
                    {pillar.title}
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#A1A1AA]">
                    {pillar.description}
                  </p>
                </div>

                <div className="mt-6 border-t border-white/[0.06] pt-3 font-mono text-[11px] text-[#71717A]">
                  {pillar.meta}
                </div>
              </article>
            );
          })}
        </section>

        {/* Customer Table QR Directory */}
        <section id="tables-directory" className="mt-14 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#E5A93C]">
                Live Floor Map
              </p>
              <h2 className="mt-1 text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
                Customer Table QR Links
              </h2>
              <p className="mt-1 text-sm text-[#A1A1AA]">
                Launch any permanent table link directly. {openCount} of {tables.length} tables
                currently active.
              </p>
            </div>
            <Link
              href="/staff?tab=qr"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-white/10 bg-[#141419] px-4 text-xs font-semibold text-[#FAFAFA] transition hover:border-white/20"
            >
              <QrCode className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
              <span>Printable Table QR Cards</span>
            </Link>
          </div>

          <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((t) => {
              const isOpen = t.sessionStatus === "open";
              const isSettled = t.sessionStatus === "settled";
              return (
                <li key={t.tableNumber}>
                  <Link
                    href={`/r/${restaurant.slug}/t/${t.token}`}
                    className="polar-card group flex min-h-16 items-center justify-between gap-3 rounded-xl px-4 py-3.5 transition hover:border-white/20 hover:bg-[#17171D]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isOpen
                              ? "bg-[#22C55E]"
                              : isSettled
                                ? "bg-[#E5A93C]"
                                : "bg-[#52525B]"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-semibold text-[#FAFAFA]">
                          {t.displayLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 pl-4 font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                        {t.sessionStatus.replace(/_/g, " ")}
                      </p>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-[#71717A] transition group-hover:translate-x-0.5 group-hover:text-[#E5A93C]"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Operations & RBAC Showcase */}
        <section className="polar-card mt-14 rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div className="max-w-xl">
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#E5A93C]">
                Operations &amp; QR Management
              </p>
              <h2 className="mt-1.5 text-2xl font-semibold tracking-tight text-[#FAFAFA]">
                Four role-scoped consoles. Zero crosstalk.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">
                Demo logins for instant testing:{" "}
                <span className="font-mono text-xs text-[#FAFAFA]">classic-manager-demo</span>,{" "}
                <span className="font-mono text-xs text-[#FAFAFA]">classic-billing-demo</span>,{" "}
                <span className="font-mono text-xs text-[#FAFAFA]">classic-kitchen-demo</span>,{" "}
                <span className="font-mono text-xs text-[#FAFAFA]">classic-waiter-demo</span>.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href="/staff"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#FAFAFA] px-5 text-xs font-semibold text-[#09090B] transition hover:bg-[#E4E4E7]"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>Open Staff Panel</span>
              </Link>
              <Link
                href="/staff?tab=qr"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/12 bg-[#18181E] px-4 text-xs font-semibold text-[#FAFAFA] transition hover:border-white/25"
              >
                <QrCode className="h-4 w-4 text-[#E5A93C]" aria-hidden="true" />
                <span>Printable Table QR Cards</span>
              </Link>
            </div>
          </div>

          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {DEMO_ROLES.map((item) => (
              <div
                key={item.username}
                className="polar-inset rounded-xl px-4 py-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#FAFAFA]">{item.role}</span>
                  <span className="font-mono text-[11px] text-[#E5A93C]">{item.username}</span>
                </div>
                <p className="mt-1 text-xs text-[#71717A]">{item.scope}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
