"use client";

import React, { useState } from "react";
import { AlertCircle, ArrowRight, BellRing, Phone, Receipt, ShieldCheck, Users } from "lucide-react";
import { KolamDivider, VegMark } from "@/components/VegMark";
import type { CustomerSessionData } from "@/types/dining";

interface Props {
  restaurantSlug: string;
  restaurantName: string;
  branchAddress: string;
  tableNumber: number;
  tableLabel: string;
  tableToken: string;
  priceDisclaimer: string;
  allowAssistedOrdering: boolean;
  existingTableLabel: string | null;
  onJoined?: (sessionData?: CustomerSessionData | null) => void;
}

const ENTRY_HIGHLIGHTS = [
  {
    num: "01",
    title: "Shared Table Cart",
    desc: "Order together from any phone at your table.",
    icon: Users,
  },
  {
    num: "02",
    title: "Quiet Floor Service",
    desc: "Request water, chutney refills, or napkins in one tap.",
    icon: BellRing,
  },
  {
    num: "03",
    title: "Transparent Counter Bill",
    desc: "Live 5% GST ledger · Settle via UPI, Cash, or Card.",
    icon: Receipt,
  },
];

export function CustomerEntryClient({
  restaurantSlug,
  restaurantName,
  branchAddress,
  tableLabel,
  tableToken,
  priceDisclaimer,
  allowAssistedOrdering,
  existingTableLabel,
  onJoined,
}: Props) {
  const [phoneInput, setPhoneInput] = useState("");
  const [guestName, setGuestName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [switchConflict, setSwitchConflict] = useState<{
    currentTableLabel: string;
    targetTableLabel: string;
    assistedMode: boolean;
  } | null>(
    existingTableLabel && existingTableLabel !== tableLabel
      ? {
          currentTableLabel: existingTableLabel,
          targetTableLabel: tableLabel,
          assistedMode: false,
        }
      : null
  );

  async function submitJoin(assistedMode: boolean, confirmTableSwitch = false) {
    setError(null);
    const cleaned = phoneInput.replace(/\D/g, "");
    if (!assistedMode && !/^[6-9]\d{9}$/.test(cleaned)) {
      setError("Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, or 9).");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/customer/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restaurantSlug,
          tableToken,
          phoneNumber: assistedMode ? "" : cleaned,
          assistedMode,
          guestLabel: guestName.trim() || undefined,
          confirmTableSwitch,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.error?.code === "CONFIRM_TABLE_SWITCH") {
          setSwitchConflict({
            currentTableLabel: data.error.currentTableLabel,
            targetTableLabel: data.error.targetTableLabel,
            assistedMode,
          });
          return;
        }
        setError(data?.error?.message ?? "Unable to join this table right now.");
        return;
      }
      if (onJoined) {
        onJoined(data?.sessionData ?? null);
      } else {
        window.location.reload();
      }
    } catch {
      setError("Network error while connecting to the table. Check your connection and retry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-x-clip bg-[#09090B] px-4 py-4 sm:px-6 sm:py-8">
      <div className="polar-glow pointer-events-none fixed inset-x-0 top-0 h-96" />

      <div className="relative w-full max-w-md lg:max-w-4xl">
        <div className="grid items-stretch gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          {/* Laptop-only Architectural Brand Showcase Panel */}
          <aside className="polar-card hidden flex-col justify-between rounded-3xl p-8 lg:flex">
            <div>
              <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.14em]">
                <span className="inline-flex items-center gap-1.5 text-[#22C55E]">
                  <VegMark className="h-3.5 w-3.5" />
                  100% Pure Vegetarian
                </span>
                <span className="rounded-full border border-[#E5A93C]/30 bg-[#E5A93C]/10 px-2.5 py-0.5 font-mono text-[#E5A93C]">
                  {tableLabel}
                </span>
              </div>

              <p className="mt-8 font-mono text-xs uppercase tracking-[0.14em] text-[#E5A93C]">
                Vanakkam · Chennai
              </p>
              <h2 className="font-editorial mt-2 text-4xl font-semibold tracking-tight text-[#FAFAFA]">
                {restaurantName}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#A1A1AA]">{branchAddress}</p>

              <KolamDivider className="my-7" />

              <div className="space-y-4">
                {ENTRY_HIGHLIGHTS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.num}
                      className="polar-inset flex items-start gap-3.5 rounded-2xl p-3.5"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E5A93C]/25 bg-[#E5A93C]/10 text-[#E5A93C]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[10px] font-semibold text-[#E5A93C]">
                            {item.num}
                          </span>
                          <p className="text-sm font-semibold text-[#FAFAFA]">{item.title}</p>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#A1A1AA]">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="mt-6 border-t border-white/[0.06] pt-4 text-[11px] leading-relaxed text-[#71717A]">
              {priceDisclaimer}
            </p>
          </aside>

          {/* Primary Check-In Card (Phone + Laptop) */}
          <div className="polar-card flex flex-col justify-between rounded-3xl p-5 sm:p-7">
            <div>
              {/* Compact Mobile Masthead (hidden on lg where left panel displays brand) */}
              <header className="lg:hidden">
                <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.14em]">
                  <span className="inline-flex items-center gap-1.5 text-[#22C55E]">
                    <VegMark className="h-3.5 w-3.5" />
                    Pure Vegetarian
                  </span>
                  <span className="rounded-full border border-[#E5A93C]/30 bg-[#E5A93C]/10 px-2.5 py-0.5 font-mono text-[#E5A93C]">
                    {tableLabel}
                  </span>
                </div>

                <h1 className="font-editorial mt-2.5 text-2xl font-semibold tracking-tight text-[#FAFAFA] sm:text-3xl">
                  {restaurantName}
                </h1>
                <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">{branchAddress}</p>
                <KolamDivider className="my-3.5" />
              </header>

              {/* Laptop Card Top Bar */}
              <div className="hidden items-center justify-between border-b border-white/[0.07] pb-4 lg:flex">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5A93C]">
                  Table Check-In
                </span>
                <span className="rounded-full border border-white/10 bg-[#18181E] px-2.5 py-0.5 font-mono text-[11px] text-[#A1A1AA]">
                  {tableLabel}
                </span>
              </div>

              {/* Table switch confirmation if already seated elsewhere */}
              {switchConflict && (
                <section
                  className="polar-inset mb-4 mt-4 rounded-2xl border-[#E5A93C]/30 p-4"
                  role="alert"
                >
                  <h2 className="text-sm font-semibold text-[#FAFAFA]">
                    Switch to {switchConflict.targetTableLabel}?
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">
                    You are currently linked to{" "}
                    <strong className="text-[#FAFAFA]">{switchConflict.currentTableLabel}</strong>.
                    Switching connects this device to {switchConflict.targetTableLabel} instead.
                  </p>
                  <div className="mt-3 flex items-center gap-3">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitJoin(switchConflict.assistedMode, true)}
                      className="min-h-10 rounded-full bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#09090B] transition hover:bg-[#F0B94E] disabled:opacity-50"
                    >
                      {submitting ? "Switching..." : `Switch to ${switchConflict.targetTableLabel}`}
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => setSwitchConflict(null)}
                      className="min-h-10 px-2 text-xs font-medium text-[#A1A1AA] hover:text-[#FAFAFA]"
                    >
                      Cancel
                    </button>
                  </div>
                </section>
              )}

              {/* Check-in Form */}
              <section className="lg:mt-5">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5A93C]">
                    Vanakkam
                  </span>
                  <span className="text-white/20">·</span>
                  <span className="text-xs text-[#71717A]">No app or OTP needed</span>
                </div>

                <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl">
                  Welcome to {tableLabel}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA] sm:text-sm">
                  Enter your mobile number once to order, request assistance, and follow your shared
                  table bill.
                </p>

                <form
                  className="mt-4 space-y-3.5"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submitJoin(false, Boolean(switchConflict));
                  }}
                  noValidate
                >
                  <div>
                    <label
                      htmlFor="mobile-number"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]"
                    >
                      Mobile number <span className="text-[#E5A93C]">*</span>
                    </label>
                    <div className="mt-1.5 flex min-h-12 items-center rounded-xl border border-white/10 bg-[#09090B] px-3.5 transition focus-within:border-[#E5A93C]">
                      <span className="inline-flex items-center gap-1.5 border-r border-white/10 pr-3 text-sm font-semibold text-[#FAFAFA]">
                        <Phone className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
                        <span className="font-mono">+91</span>
                      </span>
                      <input
                        id="mobile-number"
                        name="phoneNumber"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        maxLength={10}
                        placeholder="98765 43210"
                        value={phoneInput}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                          setPhoneInput(digits);
                          if (error) setError(null);
                        }}
                        aria-describedby="mobile-helper"
                        className="w-full bg-transparent py-3 pl-3 font-mono text-base font-medium tracking-wide text-[#FAFAFA] placeholder:text-[#52525B] focus:outline-none"
                      />
                    </div>
                    <p
                      id="mobile-helper"
                      className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#71717A]"
                    >
                      <ShieldCheck
                        className="h-3.5 w-3.5 shrink-0 text-[#22C55E]"
                        aria-hidden="true"
                      />
                      <span>Unverified contact reference only — no OTP or SMS.</span>
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="guest-name"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#A1A1AA]"
                    >
                      First name{" "}
                      <span className="font-normal normal-case text-[#71717A]">(optional)</span>
                    </label>
                    <input
                      id="guest-name"
                      type="text"
                      maxLength={32}
                      placeholder="e.g. Ananya"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      className="mt-1.5 min-h-11 w-full rounded-xl border border-white/10 bg-[#09090B] px-3.5 py-2.5 text-base text-[#FAFAFA] placeholder:text-[#52525B] focus:border-[#E5A93C] focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-xl border border-[#E06D53]/30 bg-[#E06D53]/10 px-3 py-2.5 text-xs font-medium text-[#FCA5A5]"
                    >
                      <AlertCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#E06D53]"
                        aria-hidden="true"
                      />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#E5A93C] px-6 py-3 text-sm font-semibold tracking-wide text-[#09090B] transition hover:bg-[#F0B94E] disabled:opacity-60"
                    >
                      <span>{submitting ? "Opening table menu..." : "Continue to menu"}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </form>

                {allowAssistedOrdering && (
                  <div className="mt-2.5 text-center">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void submitJoin(true, Boolean(switchConflict))}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-white/10 bg-white/[0.03] px-4 text-xs font-medium text-[#A1A1AA] transition hover:border-white/20 hover:text-[#FAFAFA] disabled:opacity-60"
                    >
                      Continue without mobile number (Assisted guest)
                    </button>
                  </div>
                )}
              </section>
            </div>

            <div className="mt-4 flex items-center justify-center gap-2 border-t border-white/[0.06] pt-3 text-center text-[11px] text-[#71717A]">
              <Users className="h-3.5 w-3.5 shrink-0 text-[#E5A93C]" aria-hidden="true" />
              <span>Shared table cart · Cash, Card &amp; Counter UPI</span>
            </div>
          </div>
        </div>

        <footer className="mt-3 px-2 text-center text-[11px] leading-relaxed text-[#71717A]">
          <p className="lg:hidden">{priceDisclaimer}</p>
          <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#A1A1AA]">
            Powered by Table Assiisst
          </p>
        </footer>
      </div>
    </main>
  );
}
