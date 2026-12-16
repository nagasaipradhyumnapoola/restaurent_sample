"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  Armchair,
  BellRing,
  CheckCircle2,
  CircleDot,
  Clock,
  CupSoda,
  Droplet,
  Droplets,
  Flame,
  GlassWater,
  Layers,
  MessageSquarePlus,
  MessageSquareWarning,
  Minus,
  Package,
  Plus,
  PlusCircle,
  Receipt,
  ScrollText,
  Send,
  Soup,
  Sparkles,
  Trash2,
  UserCheck,
  Utensils,
  UtensilsCrossed,
  Wind,
  XCircle,
} from "lucide-react";
import { FloralRangoliDivider, HeritageSticker } from "@/components/HeritageArt";
import type {
  AssistanceCatalogueItemDTO,
  AssistanceStatus,
  ServiceRequestDTO,
} from "@/types/dining";

interface Props {
  catalogue: AssistanceCatalogueItemDTO[];
  requests: ServiceRequestDTO[];
  managerContactPhone: string | null;
  billingContactPhone: string | null;
  onCreateRequest: (payload: {
    catalogueItemId?: string;
    requestCode: string;
    quantity: number;
    customNote: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onWithdrawRequest: (requestId: string) => Promise<{ ok: boolean; error?: string }>;
}

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  GlassWater,
  Layers,
  ScrollText,
  BellRing,
  Trash2,
  Sparkles,
  CircleDot,
  Soup,
  CupSoda,
  Utensils,
  UtensilsCrossed,
  Droplets,
  Flame,
  Droplet,
  PlusCircle,
  Package,
  Receipt,
  UserCheck,
  MessageSquareWarning,
  Armchair,
  Wind,
  MessageSquarePlus,
};

function AssistIcon({ name, className }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? BellRing;
  return <Icon className={className} aria-hidden="true" />;
}

function RequestStatusLabel({
  status,
  acknowledgedByName,
  isEscalated,
}: {
  status: AssistanceStatus;
  acknowledgedByName: string | null;
  isEscalated: boolean;
}) {
  if (status === "requested") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9B2C25]">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{isEscalated ? "Sent · Escalated to staff" : "Sent · Waiting for staff"}</span>
      </span>
    );
  }
  if (status === "acknowledged") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3F2D]">
        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Acknowledged{acknowledgedByName ? ` by ${acknowledgedByName}` : ""}</span>
      </span>
    );
  }
  if (status === "in_progress") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C151B]">
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        <span>On the way</span>
      </span>
    );
  }
  if (status === "completed") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3F2D]">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Completed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#7A6255]">
      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Withdrawn</span>
    </span>
  );
}

const CATEGORY_LABELS: Record<string, string> = {
  hydration_tableware: "Water, Napkins & Tableware",
  condiments: "Condiments & Extras",
  housekeeping: "Table Clearing & Cleaning",
  service: "Staff & Table Comfort",
  billing: "Bill Assistance",
};

const TILE_PALETTES = [
  "bg-[#1B4D66] text-[#FBF6EA]",
  "bg-[#5C151B] text-[#DFA944]",
  "bg-[#1E3F2D] text-[#FBF6EA]",
  "bg-[#C2872B] text-[#211613]",
  "bg-[#9B2C25] text-[#FBF6EA]",
  "bg-[#3F0D12] text-[#DFA944]",
];

const INDIAN_QUICK_NOTES = [
  "Hot drinking water",
  "Extra sambar & chutney",
  "Saunf & mishri",
  "Baby spoon",
];

export function AssistanceTab({
  catalogue,
  requests,
  managerContactPhone,
  billingContactPhone,
  onCreateRequest,
  onWithdrawRequest,
}: Props) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [customNote, setCustomNote] = useState("");
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);

  const priorityItems = catalogue.filter((c) => c.isPriority);
  const categorized = Object.entries(CATEGORY_LABELS)
    .map(([key, title]) => ({
      key,
      title,
      items: catalogue.filter((c) => c.category === key && c.code !== "something_else"),
    }))
    .filter((g) => g.items.length > 0);

  function getQty(code: string) {
    return quantities[code] ?? 1;
  }

  function stepQty(code: string, delta: number, max: number) {
    setQuantities((prev) => ({
      ...prev,
      [code]: Math.max(1, Math.min(max, (prev[code] ?? 1) + delta)),
    }));
  }

  async function sendQuick(item: AssistanceCatalogueItemDTO) {
    setFeedback(null);
    setBusyCode(item.code);
    try {
      const qty = item.supportsQuantity ? getQty(item.code) : 1;
      const res = await onCreateRequest({
        catalogueItemId: item.id,
        requestCode: item.code,
        quantity: qty,
        customNote: "",
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Could not send request." });
        return;
      }
      setFeedback({
        type: "ok",
        text: `Sent to staff: ${item.label}${item.supportsQuantity ? ` (${qty})` : ""}.`,
      });
    } finally {
      setBusyCode(null);
    }
  }

  async function sendCustom(e: React.FormEvent) {
    e.preventDefault();
    if (!customNote.trim()) {
      setFeedback({ type: "err", text: "Please describe what you need at your table." });
      return;
    }
    setFeedback(null);
    setBusyCode("something_else");
    try {
      const somethingElse = catalogue.find((c) => c.code === "something_else");
      const res = await onCreateRequest({
        catalogueItemId: somethingElse?.id,
        requestCode: somethingElse ? "something_else" : "custom",
        quantity: 1,
        customNote: customNote.trim(),
      });
      if (!res.ok) {
        setFeedback({ type: "err", text: res.error ?? "Could not send request." });
        return;
      }
      setCustomNote("");
      setFeedback({ type: "ok", text: "Custom request sent to restaurant staff." });
    } finally {
      setBusyCode(null);
    }
  }

  const activeRequests = requests.filter((r) =>
    ["requested", "acknowledged", "in_progress"].includes(r.status)
  );
  const pastRequests = requests.filter((r) => ["completed", "cancelled"].includes(r.status));

  return (
    <div className="space-y-6 pb-6">
      <div className="flex flex-wrap items-end justify-between gap-2 border-b border-[#C2872B]/30 pb-3.5">
        <div>
          <h2 className="font-editorial text-2xl font-bold tracking-tight text-[#211613]">
            How can we help?
          </h2>
          <p className="mt-0.5 text-xs text-[#5C473D]">
            Tap once to alert floor staff quietly without raising your hand.
          </p>
        </div>
        <HeritageSticker label="Atithi Devo Bhava" tone="peacock" rotate="1deg" />
      </div>

      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            feedback.type === "err"
              ? "border-[#9B2C25]/35 bg-[#9B2C25]/10 text-[#5C151B]"
              : "border-[#1E3F2D]/30 bg-[#1E3F2D]/10 text-[#1E3F2D]"
          }`}
        >
          {feedback.type === "err" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#9B2C25]" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3F2D]" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Priority Quick Actions */}
      <section aria-labelledby="priority-assist-heading">
        <h3
          id="priority-assist-heading"
          className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C151B]"
        >
          Most Requested
        </h3>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {priorityItems.map((item, idx) => {
            const qty = getQty(item.code);
            const busy = busyCode === item.code;
            const iconBadge = TILE_PALETTES[idx % TILE_PALETTES.length];
            return (
              <div
                key={item.id}
                className="heritage-card animate-heritage-in flex flex-col justify-between gap-3 rounded-2xl p-3.5 sm:p-4"
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl shadow-xs ${iconBadge}`}
                  >
                    <AssistIcon name={item.iconName} className="h-4 w-4" />
                  </span>
                  <span className="pt-0.5 text-sm font-semibold leading-snug text-[#211613]">
                    {item.label}
                  </span>
                </div>

                {item.supportsQuantity ? (
                  <div className="flex flex-col gap-2">
                    <div className="flex w-full items-center justify-between rounded-full border border-[#5C151B]/20 bg-[#EADBC0]/75 px-1">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.label} quantity`}
                        onClick={() => stepQty(item.code, -1, item.maxQuantity)}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-[#5C151B] hover:bg-[#EADBC0]"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="tabular-nums text-xs font-bold text-[#211613]">{qty}</span>
                      <button
                        type="button"
                        aria-label={`Increase ${item.label} quantity`}
                        onClick={() => stepQty(item.code, 1, item.maxQuantity)}
                        className="flex h-8 w-8 items-center justify-center rounded-full text-[#5C151B] hover:bg-[#EADBC0]"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void sendQuick(item)}
                      className="flex min-h-9 w-full items-center justify-center rounded-full bg-[#5C151B] px-3 py-1.5 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12] disabled:opacity-50"
                    >
                      {busy ? "..." : "Request"}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sendQuick(item)}
                    className="flex min-h-9 w-full items-center justify-center rounded-full border border-[#5C151B]/25 bg-[#EADBC0]/65 px-3 py-1.5 text-xs font-semibold text-[#5C151B] transition hover:bg-[#5C151B] hover:text-[#FBF6EA] disabled:opacity-50"
                  >
                    {busy ? "..." : "Request"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Active Requests */}
      {activeRequests.length > 0 && (
        <section aria-labelledby="active-requests-heading" className="space-y-2.5">
          <h3
            id="active-requests-heading"
            className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C151B]"
          >
            Active Requests ({activeRequests.length})
          </h3>
          <ul className="heritage-frame divide-y divide-[#5C151B]/12 rounded-2xl px-4">
            {activeRequests.map((req) => (
              <li key={req.id} className="flex items-center justify-between gap-3 py-3.5">
                <div>
                  <p className="text-sm font-semibold text-[#211613]">
                    {req.requestLabel}
                    {req.quantity > 1 ? ` × ${req.quantity}` : ""}
                  </p>
                  {req.customNote && (
                    <p className="mt-0.5 text-xs text-[#5C473D]">{req.customNote}</p>
                  )}
                  <div className="mt-1.5">
                    <RequestStatusLabel
                      status={req.status}
                      acknowledgedByName={req.acknowledgedByName}
                      isEscalated={req.isEscalated}
                    />
                  </div>
                </div>
                {req.status === "requested" && (
                  <button
                    type="button"
                    onClick={() => void onWithdrawRequest(req.id)}
                    className="min-h-9 shrink-0 rounded-full border border-[#5C151B]/25 bg-[#F4EAD5] px-3 text-xs font-semibold text-[#5C151B] transition hover:bg-[#EADBC0]"
                  >
                    Withdraw
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <FloralRangoliDivider />

      {/* Full Categorized Catalogue */}
      <section className="space-y-5">
        <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#5C151B]">
          All Table Services
        </h3>
        {categorized.map((group) => (
          <div key={group.key} className="heritage-card overflow-hidden rounded-2xl">
            <div className="border-b border-[#C2872B]/25 bg-[#EADBC0]/55 px-4 py-3">
              <h4 className="font-editorial text-base font-bold text-[#211613]">{group.title}</h4>
            </div>
            <ul className="divide-y divide-[#5C151B]/10">
              {group.items.map((item) => {
                const qty = getQty(item.code);
                const busy = busyCode === item.code;
                return (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-2 px-4 py-3 transition hover:bg-[#FFFDF8]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AssistIcon
                        name={item.iconName}
                        className="h-4 w-4 shrink-0 text-[#5C151B]"
                      />
                      <span className="text-sm font-medium text-[#211613]">{item.label}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {item.supportsQuantity && (
                        <div className="inline-flex items-center rounded-full border border-[#5C151B]/20 bg-[#EADBC0]/75">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.label}`}
                            onClick={() => stepQty(item.code, -1, item.maxQuantity)}
                            className="flex h-8 w-7 items-center justify-center rounded-l-full text-[#5C151B] hover:bg-[#EADBC0]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="tabular-nums min-w-4 text-center text-xs font-bold text-[#211613]">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.label}`}
                            onClick={() => stepQty(item.code, 1, item.maxQuantity)}
                            className="flex h-8 w-7 items-center justify-center rounded-r-full text-[#5C151B] hover:bg-[#EADBC0]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void sendQuick(item)}
                        className="min-h-9 rounded-full border border-[#5C151B]/25 bg-[#F4EAD5] px-3.5 py-1.5 text-xs font-semibold text-[#5C151B] transition hover:bg-[#5C151B] hover:text-[#FBF6EA] disabled:opacity-50"
                      >
                        {busy ? "..." : "Request"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      {/* Custom Written Request */}
      <section className="heritage-card rounded-2xl p-4 sm:p-5">
        <h3 className="font-editorial text-lg font-bold text-[#211613]">Something else?</h3>
        <p className="mt-0.5 text-xs text-[#5C473D]">Send a brief note to our floor team.</p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {INDIAN_QUICK_NOTES.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setCustomNote(preset)}
              className="min-h-8 rounded-full border border-[#C2872B]/40 bg-[#EADBC0]/55 px-3 text-[11px] font-semibold text-[#5C151B] transition hover:border-[#5C151B] hover:bg-[#EADBC0]"
            >
              {preset}
            </button>
          ))}
        </div>

        <form className="mt-3 flex items-center gap-2.5" onSubmit={sendCustom}>
          <input
            type="text"
            maxLength={200}
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="e.g. Baby spoon, extra tissue box..."
            aria-label="Custom assistance request"
            className="min-h-11 flex-1 rounded-xl border border-[#5C151B]/25 bg-[#F4EAD5]/60 px-3.5 py-2 text-sm text-[#211613] placeholder:text-[#7A6255]/65 focus:border-[#5C151B] focus:bg-[#FFFDF8] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busyCode === "something_else"}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-[#5C151B] px-5 text-xs font-semibold text-[#FBF6EA] transition hover:bg-[#3F0D12] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5 text-[#DFA944]" aria-hidden="true" />
            <span>Send</span>
          </button>
        </form>
      </section>

      {(managerContactPhone || billingContactPhone) && (
        <section className="heritage-card rounded-2xl p-4 text-xs text-[#5C473D]">
          <p className="font-semibold text-[#211613]">Restaurant Business Contacts</p>
          {managerContactPhone && <p className="mt-1">Manager desk: {managerContactPhone}</p>}
          {billingContactPhone && <p className="mt-0.5">Billing counter: {billingContactPhone}</p>}
        </section>
      )}

      {pastRequests.length > 0 && (
        <section className="heritage-card rounded-2xl p-4">
          <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A6255]">
            Earlier Requests
          </h3>
          <ul className="mt-2 divide-y divide-[#5C151B]/10">
            {pastRequests.map((req) => (
              <li key={req.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <span className="font-medium text-[#211613]">
                  {req.requestLabel}
                  {req.quantity > 1 ? ` × ${req.quantity}` : ""}
                </span>
                <RequestStatusLabel
                  status={req.status}
                  acknowledgedByName={req.acknowledgedByName}
                  isEscalated={req.isEscalated}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
