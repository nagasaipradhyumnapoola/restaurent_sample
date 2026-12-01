"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ArrowRight, CheckCircle2, Info, Phone, UserCheck } from "lucide-react";
import { VegMark } from "@/components/VegMark";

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
}: Props) {
  const router = useRouter();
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
      router.refresh();
    } catch {
      setError("Network error while connecting to the table. Check your connection and retry.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-between px-4 py-6 sm:px-6">
      <div>
        {/* Restaurant Header */}
        <header className="border-b border-[#E5DEC9] pb-5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2E6B47]/30 bg-[#2E6B47]/8 px-2.5 py-1 text-xs font-semibold text-[#2E6B47]">
              <VegMark className="h-3.5 w-3.5" />
              Pure Vegetarian
            </span>
            <span className="rounded-full bg-[#A33D27] px-3 py-1 text-xs font-semibold tracking-wide text-white">
              {tableLabel}
            </span>
          </div>
          <h1 className="font-display mt-3 text-3xl font-semibold tracking-tight text-[#24231F]">
            {restaurantName}
          </h1>
          <p className="mt-1 text-sm text-[#5C5850]">{branchAddress}</p>
        </header>

        {/* Table switch confirmation if already seated elsewhere */}
        {switchConflict && (
          <section
            className="mt-5 rounded-xl border border-[#A33D27]/35 bg-[#FFFFFF] p-4"
            role="alert"
          >
            <h2 className="font-display text-lg font-semibold text-[#24231F]">
              Switch to {switchConflict.targetTableLabel}?
            </h2>
            <p className="mt-1 text-sm text-[#5C5850]">
              This browser is currently linked to{" "}
              <strong className="text-[#24231F]">{switchConflict.currentTableLabel}</strong>. Moving
              to {switchConflict.targetTableLabel} will disconnect you from your previous table
              view.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => submitJoin(switchConflict.assistedMode, true)}
                className="min-h-11 flex-1 rounded-lg bg-[#A33D27] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#8C3320] disabled:opacity-50"
              >
                {submitting ? "Switching..." : `Switch to ${switchConflict.targetTableLabel}`}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setSwitchConflict(null)}
                className="min-h-11 rounded-lg border border-[#CFC5AA] bg-[#FAF8F3] px-4 py-2.5 text-sm font-medium text-[#24231F]"
              >
                Cancel
              </button>
            </div>
          </section>
        )}

        {/* Entry Form */}
        <section className="mt-6 rounded-xl border border-[#E5DEC9] bg-[#FFFFFF] p-5">
          <h2 className="font-display text-xl font-semibold text-[#24231F]">
            Welcome to {tableLabel}
          </h2>
          <p className="mt-1 text-sm leading-relaxed text-[#5C5850]">
            Enter your mobile number once to order food, request drinking water or table help, and
            view your shared table bill.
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
                className="block text-sm font-semibold text-[#24231F]"
              >
                Mobile number <span className="text-[#A33D27]">*</span>
              </label>
              <div className="mt-1.5 flex min-h-12 items-stretch overflow-hidden rounded-lg border border-[#CFC5AA] bg-[#FAF8F3] focus-within:border-[#A33D27] focus-within:ring-2 focus-within:ring-[#A33D27]/20">
                <span className="inline-flex items-center gap-1.5 border-r border-[#E5DEC9] bg-[#F3EFE6] px-3 text-sm font-semibold text-[#24231F]">
                  <Phone className="h-4 w-4 text-[#5C5850]" aria-hidden="true" />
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
                  className="w-full bg-transparent px-3.5 py-3 text-base font-medium tracking-wide text-[#24231F] placeholder:text-[#5C5850]/60 focus:outline-none"
                />
              </div>
              <p id="mobile-helper" className="mt-1.5 flex items-start gap-1.5 text-xs text-[#5C5850]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#5C5850]" aria-hidden="true" />
                <span>
                  Unverified contact reference only — no OTP, SMS, or account required.
                </span>
              </p>
            </div>

            <div>
              <label
                htmlFor="guest-name"
                className="block text-sm font-medium text-[#24231F]"
              >
                Your first name <span className="text-xs font-normal text-[#5C5850]">(optional, helps tablemates)</span>
              </label>
              <input
                id="guest-name"
                type="text"
                maxLength={32}
                placeholder="e.g. Ananya"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="mt-1.5 min-h-11 w-full rounded-lg border border-[#CFC5AA] bg-[#FAF8F3] px-3.5 py-2.5 text-base text-[#24231F] placeholder:text-[#5C5850]/60 focus:border-[#A33D27] focus:outline-none focus:ring-2 focus:ring-[#A33D27]/20"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[#A33D27]/35 bg-[#A33D27]/8 p-3 text-sm text-[#8C3320]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#A33D27] px-5 py-3 text-base font-semibold text-white transition hover:bg-[#8C3320] disabled:opacity-60"
            >
              <span>{submitting ? "Opening table menu..." : "Continue to menu"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          {allowAssistedOrdering && (
            <div className="mt-4 border-t border-[#E5DEC9] pt-4">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submitJoin(true, Boolean(switchConflict))}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#CFC5AA] bg-[#FAF8F3] px-4 py-2.5 text-sm font-medium text-[#24231F] transition hover:bg-[#F3EFE6] disabled:opacity-60"
              >
                <UserCheck className="h-4 w-4 text-[#5C5850]" aria-hidden="true" />
                <span>Continue without mobile number (Assisted guest)</span>
              </button>
            </div>
          )}
        </section>

        {/* Honest expectations */}
        <ul className="mt-4 space-y-2 px-1 text-xs text-[#5C5850]">
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2E6B47]" aria-hidden="true" />
            <span>Everyone at {tableLabel} shares one live cart and combined bill.</span>
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2E6B47]" aria-hidden="true" />
            <span>Pay at the billing counter by cash, card, or counter UPI after dining.</span>
          </li>
        </ul>
      </div>

      <footer className="mt-8 border-t border-[#E5DEC9] pt-4 text-xs leading-relaxed text-[#5C5850]">
        <p>{priceDisclaimer}</p>
        <p className="mt-2 font-medium text-[#24231F]">Powered by Table Assiisst</p>
      </footer>
    </main>
  );
}
