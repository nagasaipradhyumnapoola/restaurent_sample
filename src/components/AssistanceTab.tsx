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
import type { AssistanceCatalogueItemDTO, AssistanceStatus, ServiceRequestDTO } from "@/types/dining";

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

function RequestStatusPill({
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
      <span className="inline-flex items-center gap-1 rounded-full border border-[#B45309]/35 bg-[#FEF3C7] px-2.5 py-0.5 text-xs font-semibold text-[#92400E]">
        <Clock className="h-3 w-3" aria-hidden="true" />
        <span>{isEscalated ? "Sent to staff · Escalated" : "Sent · Waiting for staff"}</span>
      </span>
    );
  }
  if (status === "acknowledged") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#2E6B47]/35 bg-[#2E6B47]/10 px-2.5 py-0.5 text-xs font-semibold text-[#2E6B47]">
        <UserCheck className="h-3 w-3" aria-hidden="true" />
        <span>Acknowledged{acknowledgedByName ? ` by ${acknowledgedByName}` : ""}</span>
      </span>
    );
  }
  if (status === "in_progress") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#A33D27]/35 bg-[#A33D27]/10 px-2.5 py-0.5 text-xs font-semibold text-[#A33D27]">
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        <span>On the way</span>
      </span>
    );
  }
  if (status === "completed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[#CFC5AA] bg-[#F3EFE6] px-2.5 py-0.5 text-xs font-semibold text-[#24231F]">
        <CheckCircle2 className="h-3 w-3 text-[#2E6B47]" aria-hidden="true" />
        <span>Completed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[#CFC5AA] bg-[#F3EFE6] px-2.5 py-0.5 text-xs font-medium text-[#5C5850]">
      <XCircle className="h-3 w-3" aria-hidden="true" />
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
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#24231F]">How can we help?</h2>
        <p className="mt-0.5 text-xs text-[#5C5850]">
          Tap once to alert floor staff without raising your hand.
        </p>
      </div>

      {feedback && (
        <div
          role={feedback.type === "err" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${
            feedback.type === "err"
              ? "border-[#A33D27]/40 bg-[#A33D27]/8 text-[#8C3320]"
              : "border-[#2E6B47]/35 bg-[#2E6B47]/10 text-[#2E6B47]"
          }`}
        >
          {feedback.type === "err" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Priority Quick Actions */}
      <section aria-labelledby="priority-assist-heading">
        <h3
          id="priority-assist-heading"
          className="text-xs font-semibold uppercase tracking-wider text-[#5C5850]"
        >
          Most Requested
        </h3>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5">
          {priorityItems.map((item) => {
            const qty = getQty(item.code);
            const busy = busyCode === item.code;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-xl border border-[#E5DEC9] bg-[#FFFFFF] p-3"
              >
                <div className="flex items-start gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#F3EFE6] text-[#A33D27]">
                    <AssistIcon name={item.iconName} className="h-5 w-5" />
                  </span>
                  <span className="text-sm font-semibold leading-snug text-[#24231F]">
                    {item.label}
                  </span>
                </div>

                <div className="mt-3 flex items-center gap-1.5">
                  {item.supportsQuantity && (
                    <div className="inline-flex shrink-0 items-center rounded-md border border-[#CFC5AA] bg-[#FAF8F3]">
                      <button
                        type="button"
                        aria-label={`Decrease ${item.label} quantity`}
                        onClick={() => stepQty(item.code, -1, item.maxQuantity)}
                        className="flex h-9 w-7 items-center justify-center text-[#24231F]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="tabular-nums min-w-4 text-center text-xs font-semibold">
                        {qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase ${item.label} quantity`}
                        onClick={() => stepQty(item.code, 1, item.maxQuantity)}
                        className="flex h-9 w-7 items-center justify-center text-[#24231F]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void sendQuick(item)}
                    className="min-h-10 min-w-0 flex-1 rounded-lg bg-[#A33D27] px-2 py-2 text-xs font-semibold text-white transition hover:bg-[#8C3320] disabled:opacity-50"
                  >
                    {busy ? "..." : "Request"}
                  </button>
                </div>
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
            className="text-xs font-semibold uppercase tracking-wider text-[#5C5850]"
          >
            Active Requests ({activeRequests.length})
          </h3>
          <ul className="space-y-2">
            {activeRequests.map((req) => (
              <li
                key={req.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-[#E5DEC9] bg-[#FFFFFF] p-3.5"
              >
                <div>
                  <p className="text-sm font-semibold text-[#24231F]">
                    {req.requestLabel}
                    {req.quantity > 1 ? ` × ${req.quantity}` : ""}
                  </p>
                  {req.customNote && (
                    <p className="mt-0.5 text-xs text-[#5C5850]">{req.customNote}</p>
                  )}
                  <div className="mt-1.5">
                    <RequestStatusPill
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
                    className="min-h-10 shrink-0 rounded-lg border border-[#CFC5AA] px-3 text-xs font-medium text-[#5C5850] hover:border-[#A33D27] hover:text-[#A33D27]"
                  >
                    Withdraw
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Full Categorized Catalogue */}
      <section className="space-y-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C5850]">
          All Table Services
        </h3>
        {categorized.map((group) => (
          <div key={group.key} className="rounded-xl border border-[#E5DEC9] bg-[#FFFFFF] p-3.5">
            <h4 className="font-display text-base font-semibold text-[#24231F]">{group.title}</h4>
            <ul className="mt-2 divide-y divide-[#E5DEC9]">
              {group.items.map((item) => {
                const qty = getQty(item.code);
                const busy = busyCode === item.code;
                return (
                  <li key={item.id} className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-0">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <AssistIcon name={item.iconName} className="h-4 w-4 shrink-0 text-[#5C5850]" />
                      <span className="text-sm font-medium text-[#24231F]">{item.label}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {item.supportsQuantity && (
                        <div className="inline-flex items-center rounded-md border border-[#CFC5AA] bg-[#FAF8F3]">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.label}`}
                            onClick={() => stepQty(item.code, -1, item.maxQuantity)}
                            className="flex h-9 w-8 items-center justify-center"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="tabular-nums min-w-4 text-center text-xs font-semibold">
                            {qty}
                          </span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.label}`}
                            onClick={() => stepQty(item.code, 1, item.maxQuantity)}
                            className="flex h-9 w-8 items-center justify-center"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void sendQuick(item)}
                        className="min-h-9 rounded-lg border border-[#A33D27] px-3 py-1.5 text-xs font-semibold text-[#A33D27] hover:bg-[#A33D27] hover:text-white disabled:opacity-50"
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
      <section className="rounded-xl border border-[#E5DEC9] bg-[#FFFFFF] p-4">
        <h3 className="font-display text-base font-semibold text-[#24231F]">
          Something else?
        </h3>
        <p className="mt-0.5 text-xs text-[#5C5850]">
          Send a short note to our floor team.
        </p>
        <form className="mt-3 flex gap-2" onSubmit={sendCustom}>
          <input
            type="text"
            maxLength={200}
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="e.g. Baby spoon, extra tissue box..."
            aria-label="Custom assistance request"
            className="min-h-11 flex-1 rounded-lg border border-[#CFC5AA] bg-[#FAF8F3] px-3 text-sm text-[#24231F] focus:border-[#A33D27] focus:outline-none"
          />
          <button
            type="submit"
            disabled={busyCode === "something_else"}
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg bg-[#24231F] px-4 text-xs font-semibold text-white hover:bg-[#3A3832] disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Send</span>
          </button>
        </form>
      </section>

      {/* Optional restaurant business contacts (only shown if explicitly enabled by restaurant) */}
      {(managerContactPhone || billingContactPhone) && (
        <section className="rounded-xl border border-[#E5DEC9] bg-[#F3EFE6] p-3.5 text-xs text-[#24231F]">
          <p className="font-semibold">Restaurant Business Contacts</p>
          {managerContactPhone && (
            <p className="mt-1">Manager desk: {managerContactPhone}</p>
          )}
          {billingContactPhone && (
            <p className="mt-0.5">Billing counter: {billingContactPhone}</p>
          )}
        </section>
      )}

      {/* Completed / Withdrawn History */}
      {pastRequests.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5C5850]">
            Completed &amp; Earlier Requests
          </h3>
          <ul className="divide-y divide-[#E5DEC9] rounded-xl border border-[#E5DEC9] bg-[#FFFFFF] px-3.5">
            {pastRequests.map((req) => (
              <li key={req.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <span className="font-medium text-[#24231F]">
                  {req.requestLabel}
                  {req.quantity > 1 ? ` × ${req.quantity}` : ""}
                </span>
                <RequestStatusPill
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
