"use client";

import React, { useState } from "react";
import { AlertCircle, ArrowRight, Phone, Sparkles } from "lucide-react";
import {
  FloralRangoliDivider,
  HeritageSticker,
  JharokhaBorder,
  RangoliMandala,
} from "@/components/HeritageArt";
import { VegMark } from "@/components/VegMark";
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
    <main className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-x-clip px-4 py-5 sm:px-6">
      {/* Subtle rotating Rangoli background accent on laptop */}
      <div className="pointer-events-none fixed -left-24 top-12 hidden opacity-20 lg:block">
        <RangoliMandala className="h-64 w-64" />
      </div>
      <div className="pointer-events-none fixed -right-24 bottom-12 hidden opacity-20 lg:block">
        <RangoliMandala className="h-64 w-64" reverse />
      </div>

      <div className="relative w-full max-w-md space-y-3.5">
        <div className="heritage-frame animate-heritage-in overflow-hidden rounded-3xl">
          <JharokhaBorder className="h-4 w-full" />

          <div className="relative p-5 pt-3 sm:p-7 sm:pt-4">
            {/* Illustrated Tiffin & Filter Kaapi Sticker Accent */}
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1E3F2D]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#1E3F2D]">
                  <VegMark className="h-3 w-3" />
                  Pure Vegetarian
                </span>
                <span className="rounded-full border border-[#C2872B]/40 bg-[#5C151B] px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#FBF6EA]">
                  {tableLabel}
                </span>
              </div>

              <img
                src="/heritage/sticker-tiffin.jpg"
                alt=""
                aria-hidden="true"
                className="animate-sticker-float h-14 w-14 shrink-0 rounded-xl object-cover mix-blend-multiply sm:h-16 sm:w-16"
              />
            </div>

            <header className="mt-1">
              <h1 className="font-editorial text-3xl font-bold tracking-tight text-[#211613]">
                {restaurantName}
              </h1>
              <p className="mt-1 text-xs leading-relaxed text-[#5C473D]">{branchAddress}</p>
            </header>

            <FloralRangoliDivider className="my-3.5" />

            {switchConflict && (
              <section
                className="mb-4 rounded-2xl border border-[#C2872B]/50 bg-[#EADBC0]/65 p-4"
                role="alert"
              >
                <h2 className="font-editorial text-base font-semibold text-[#211613]">
                  Switch to {switchConflict.targetTableLabel}?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5C473D]">
                  You are currently linked to{" "}
                  <strong className="text-[#211613]">{switchConflict.currentTableLabel}</strong>.
                  Switching connects this device to {switchConflict.targetTableLabel} instead.
                </p>
                <div className="mt-3 flex items-center gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => submitJoin(switchConflict.assistedMode, true)}
                    className="min-h-10 rounded-full bg-[#5C151B] px-4 py-2 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12] disabled:opacity-50"
                  >
                    {submitting ? "Switching..." : `Switch to ${switchConflict.targetTableLabel}`}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => setSwitchConflict(null)}
                    className="min-h-10 px-2 text-xs font-medium text-[#5C473D] hover:text-[#211613]"
                  >
                    Cancel
                  </button>
                </div>
              </section>
            )}

            <section>
              <div className="flex items-center gap-2">
                <HeritageSticker
                  label="Vanakkam"
                  tone="gold"
                  rotate="-1.5deg"
                  icon={<Sparkles className="h-3 w-3" aria-hidden="true" />}
                />
                <span className="text-[11px] font-medium text-[#5C473D]">
                  No app or OTP needed
                </span>
              </div>

              <h2 className="font-editorial mt-2 text-2xl font-semibold tracking-tight text-[#211613]">
                Welcome to {tableLabel}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#5C473D] sm:text-sm">
                Enter your mobile number once to order, request water or table assistance, and
                follow your shared table bill.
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
                    className="block text-xs font-bold uppercase tracking-wider text-[#5C151B]"
                  >
                    Mobile number <span className="text-[#9B2C25]">*</span>
                  </label>
                  <div className="mt-1.5 flex min-h-12 items-center rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/55 px-3.5 transition focus-within:border-[#5C151B] focus-within:bg-[#FFFDF8]">
                    <span className="inline-flex items-center gap-1.5 border-r border-[#5C151B]/15 pr-3 text-sm font-semibold text-[#211613]">
                      <Phone className="h-3.5 w-3.5 text-[#5C151B]" aria-hidden="true" />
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
                      className="w-full bg-transparent py-3 pl-3 font-mono text-base font-semibold tracking-wide text-[#211613] placeholder:text-[#7A6255]/60 focus:outline-none"
                    />
                  </div>
                  <p id="mobile-helper" className="mt-1.5 text-[11px] text-[#5C473D]">
                    Unverified contact reference only — no OTP or SMS.
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="guest-name"
                    className="block text-xs font-bold uppercase tracking-wider text-[#5C151B]"
                  >
                    First name{" "}
                    <span className="font-normal normal-case text-[#7A6255]">(optional)</span>
                  </label>
                  <input
                    id="guest-name"
                    type="text"
                    maxLength={32}
                    placeholder="e.g. Ananya"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    className="mt-1.5 min-h-11 w-full rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/55 px-3.5 py-2.5 text-base text-[#211613] placeholder:text-[#7A6255]/60 focus:border-[#5C151B] focus:bg-[#FFFDF8] focus:outline-none"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[#9B2C25]/35 bg-[#9B2C25]/10 px-3 py-2.5 text-xs font-medium text-[#5C151B]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9B2C25]" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#5C151B] px-6 py-3 text-sm font-semibold tracking-wide text-[#FBF6EA] shadow-md transition hover:bg-[#3F0D12] disabled:opacity-60"
                  >
                    <span>{submitting ? "Opening table menu..." : "Continue to menu"}</span>
                    <ArrowRight className="h-4 w-4 text-[#DFA944]" aria-hidden="true" />
                  </button>
                </div>
              </form>

              {allowAssistedOrdering && (
                <div className="mt-2.5 text-center">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void submitJoin(true, Boolean(switchConflict))}
                    className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-[#5C151B]/20 bg-[#EADBC0]/55 px-4 text-xs font-semibold text-[#5C151B] transition hover:border-[#5C151B]/40 hover:bg-[#EADBC0] disabled:opacity-60"
                  >
                    Continue without mobile number (Assisted guest)
                  </button>
                </div>
              )}
            </section>

            <p className="mt-4 border-t border-[#C2872B]/25 pt-3 text-center text-[11px] font-medium text-[#5C473D]">
              Shared table cart &amp; combined bill · Cash, Card &amp; Counter UPI
            </p>
          </div>
        </div>

        <footer className="px-2 text-center text-[11px] leading-relaxed text-[#5C473D]">
          <p>{priceDisclaimer}</p>
          <p className="mt-1 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#5C151B]">
            Powered by Table Assiisst
          </p>
        </footer>
      </div>
    </main>
  );
}
