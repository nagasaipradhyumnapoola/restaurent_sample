"use client";

import React, { useState } from "react";
import { AlertCircle, ArrowRight, Phone } from "lucide-react";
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
    <main className="relative flex min-h-dvh w-full flex-col items-center justify-center overflow-x-clip bg-[#09090B] px-4 py-6 sm:px-6">
      <div className="polar-glow pointer-events-none fixed inset-x-0 top-0 h-80" />

      <div className="relative w-full max-w-md space-y-4">
        <div className="polar-card rounded-2xl p-6 sm:p-7">
          <header className="border-b border-white/[0.08] pb-5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.14em]">
              <span className="inline-flex items-center gap-1.5 text-[#D4D4D8]">
                <VegMark className="h-3.5 w-3.5" />
                Pure Vegetarian
              </span>
              <span className="rounded-full border border-white/15 bg-[#18181B] px-2.5 py-0.5 font-mono text-[#FAFAFA]">
                {tableLabel}
              </span>
            </div>

            <h1 className="font-editorial mt-3.5 text-3xl font-semibold tracking-tight text-[#FAFAFA]">
              {restaurantName}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA]">{branchAddress}</p>
          </header>

          {switchConflict && (
            <section
              className="polar-inset mt-5 rounded-xl border-white/15 p-4"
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
                  className="min-h-10 rounded-full bg-[#FAFAFA] px-4 py-2 text-xs font-semibold text-[#09090B] transition hover:bg-[#E4E4E7] disabled:opacity-50"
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

          <section className="mt-5">
            <h2 className="text-xl font-semibold tracking-tight text-[#FAFAFA] sm:text-2xl">
              Welcome to {tableLabel}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#A1A1AA] sm:text-sm">
              Enter your mobile number once to order, request water or table assistance, and follow
              your shared table bill.
            </p>

            <form
              className="mt-5 space-y-4"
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
                  Mobile number <span className="text-[#FAFAFA]">*</span>
                </label>
                <div className="mt-1.5 flex min-h-12 items-center rounded-xl border border-white/10 bg-[#09090B] px-3.5 transition focus-within:border-white/35">
                  <span className="inline-flex items-center gap-1.5 border-r border-white/10 pr-3 text-sm font-semibold text-[#FAFAFA]">
                    <Phone className="h-3.5 w-3.5 text-[#A1A1AA]" aria-hidden="true" />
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
                <p id="mobile-helper" className="mt-1.5 text-[11px] text-[#71717A]">
                  Unverified contact reference only — no OTP or SMS.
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
                  className="mt-1.5 min-h-11 w-full rounded-xl border border-white/10 bg-[#09090B] px-3.5 py-2.5 text-base text-[#FAFAFA] placeholder:text-[#52525B] focus:border-white/35 focus:outline-none"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-white/20 bg-[#18181B] px-3 py-2.5 text-xs font-medium text-[#FAFAFA]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#A1A1AA]" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#FAFAFA] px-6 py-3 text-sm font-semibold tracking-wide text-[#09090B] transition hover:bg-[#E4E4E7] disabled:opacity-60"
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
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-white/10 bg-[#18181B] px-4 text-xs font-medium text-[#D4D4D8] transition hover:border-white/25 hover:text-[#FAFAFA] disabled:opacity-60"
                >
                  Continue without mobile number (Assisted guest)
                </button>
              </div>
            )}
          </section>

          <p className="mt-5 border-t border-white/[0.06] pt-3.5 text-center text-[11px] text-[#71717A]">
            Shared table cart &amp; combined bill · Cash, Card &amp; Counter UPI
          </p>
        </div>

        <footer className="px-2 text-center text-[11px] leading-relaxed text-[#71717A]">
          <p>{priceDisclaimer}</p>
          <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-[#A1A1AA]">
            Powered by Table Assiisst
          </p>
        </footer>
      </div>
    </main>
  );
}
