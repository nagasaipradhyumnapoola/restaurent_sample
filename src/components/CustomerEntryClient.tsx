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
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between px-6 py-8">
      <div>
        {/* Minimal Editorial Restaurant Masthead */}
        <header className="border-b border-[#E8E2D5] pb-6">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C5850]">
            <span className="inline-flex items-center gap-1.5 text-[#2E6B47]">
              <VegMark className="h-3 w-3" />
              Pure Vegetarian
            </span>
            <span className="text-[#A33D27]">{tableLabel}</span>
          </div>
          <h1 className="font-display mt-4 text-4xl font-semibold tracking-tight text-[#24231F]">
            {restaurantName}
          </h1>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5C5850]">{branchAddress}</p>
        </header>

        {/* Table switch confirmation if already seated elsewhere */}
        {switchConflict && (
          <section className="mt-6 border-b border-[#E8E2D5] pb-5" role="alert">
            <h2 className="font-display text-lg font-semibold text-[#24231F]">
              Switch to {switchConflict.targetTableLabel}?
            </h2>
            <p className="mt-1 text-sm text-[#5C5850]">
              You are currently linked to{" "}
              <strong className="text-[#24231F]">{switchConflict.currentTableLabel}</strong>.
              Switching connects this device to {switchConflict.targetTableLabel} instead.
            </p>
            <div className="mt-4 flex items-center gap-4">
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitJoin(switchConflict.assistedMode, true)}
                className="min-h-11 rounded-full bg-[#A33D27] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#8C3320] disabled:opacity-50"
              >
                {submitting ? "Switching..." : `Switch to ${switchConflict.targetTableLabel}`}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setSwitchConflict(null)}
                className="min-h-11 px-2 text-sm font-medium text-[#5C5850] hover:text-[#24231F]"
              >
                Cancel
              </button>
            </div>
          </section>
        )}

        {/* Borderless Editorial Entry Form */}
        <section className="mt-7">
          <h2 className="font-display text-2xl font-medium text-[#24231F]">
            Welcome to {tableLabel}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#5C5850]">
            Enter your mobile number once to order, request water or table assistance, and follow
            your shared table bill.
          </p>

          <form
            className="mt-6 space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              void submitJoin(false, Boolean(switchConflict));
            }}
            noValidate
          >
            <div>
              <label
                htmlFor="mobile-number"
                className="block text-xs font-semibold uppercase tracking-wider text-[#5C5850]"
              >
                Mobile number <span className="text-[#A33D27]">*</span>
              </label>
              <div className="mt-1 flex min-h-12 items-center border-b border-[#CFC5AA] bg-transparent transition focus-within:border-[#A33D27]">
                <span className="inline-flex items-center gap-1.5 pr-3 text-sm font-semibold text-[#24231F]">
                  <Phone className="h-3.5 w-3.5 text-[#5C5850]" aria-hidden="true" />
                  +91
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
                  className="w-full bg-transparent py-3 text-lg font-medium tracking-wide text-[#24231F] placeholder:text-[#5C5850]/45 focus:outline-none"
                />
              </div>
              <p id="mobile-helper" className="mt-2 text-xs text-[#5C5850]">
                Unverified contact reference only — no OTP or SMS.
              </p>
            </div>

            <div>
              <label
                htmlFor="guest-name"
                className="block text-xs font-semibold uppercase tracking-wider text-[#5C5850]"
              >
                First name <span className="font-normal normal-case">(optional)</span>
              </label>
              <input
                id="guest-name"
                type="text"
                maxLength={32}
                placeholder="e.g. Ananya"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="mt-1 min-h-11 w-full border-b border-[#CFC5AA] bg-transparent py-2.5 text-base text-[#24231F] placeholder:text-[#5C5850]/45 focus:border-[#A33D27] focus:outline-none"
              />
            </div>

            {error && (
              <div role="alert" className="flex items-start gap-2 pt-1 text-sm text-[#A33D27]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#A33D27] px-6 py-3 text-sm font-semibold tracking-wide text-white transition hover:bg-[#8C3320] disabled:opacity-60"
              >
                <span>{submitting ? "Opening table menu..." : "Continue to menu"}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>

          {allowAssistedOrdering && (
            <div className="mt-3 text-center">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitJoin(true, Boolean(switchConflict))}
                className="inline-flex min-h-11 items-center justify-center px-3 text-xs font-semibold text-[#5C5850] underline decoration-[#CFC5AA] underline-offset-4 transition hover:text-[#24231F] disabled:opacity-60"
              >
                Continue without mobile number (Assisted guest)
              </button>
            </div>
          )}
        </section>

        <p className="mt-7 text-xs leading-relaxed text-[#5C5850]">
          Shared table cart &amp; combined bill · Settle at the counter by cash, card, or counter
          UPI.
        </p>
      </div>

      <footer className="mt-10 border-t border-[#E8E2D5] pt-4 text-[11px] leading-relaxed text-[#5C5850]">
        <p>{priceDisclaimer}</p>
        <p className="mt-2 font-semibold tracking-wide text-[#24231F]">
          Powered by Table Assiisst
        </p>
      </footer>
    </main>
  );
}
