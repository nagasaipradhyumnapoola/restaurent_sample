import { z } from "zod";

export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(raw: string): boolean {
  const normalized = normalizeIndianMobile(raw);
  return /^[6-9]\d{9}$/.test(normalized);
}

export const CustomerJoinSchema = z.object({
  restaurantSlug: z.string().min(1).max(100),
  tableToken: z.string().min(4).max(128),
  phoneNumber: z.string().optional().default(""),
  assistedMode: z.boolean().optional().default(false),
  guestLabel: z.string().trim().max(40).optional(),
  confirmTableSwitch: z.boolean().optional().default(false),
  joinPin: z.string().trim().max(12).optional(),
});

export const CartUpsertSchema = z.object({
  menuItemId: z.string().min(1),
  variantId: z.string().nullable().optional(),
  quantityDelta: z.number().int().min(-20).max(20).optional(),
  quantity: z.number().int().min(0).max(50).optional(),
  specialInstructions: z.string().trim().max(180).optional(),
  cartItemId: z.string().optional(),
});

export const OrderSubmitSchema = z.object({
  idempotencyKey: z.string().min(8).max(128),
  expectedCartVersion: z.number().int().positive().optional(),
});

export const AssistanceCreateSchema = z.object({
  catalogueItemId: z.string().optional(),
  requestCode: z.string().min(1).max(64),
  quantity: z.number().int().min(1).max(20).optional().default(1),
  customNote: z.string().trim().max(240).optional().default(""),
});

export const CANCELLATION_REASONS = [
  { code: "ordered_by_mistake", label: "Ordered by mistake" },
  { code: "duplicate_order", label: "Duplicate order" },
  { code: "wrong_dish", label: "Wrong dish" },
  { code: "change_of_preference", label: "Change of preference" },
  { code: "excessive_waiting_time", label: "Excessive waiting time" },
  { code: "other", label: "Other" },
] as const;

export const CancellationRequestCreateSchema = z.object({
  orderItemId: z.string().min(1),
  requestedQuantity: z.number().int().min(1).max(50),
  reasonCode: z.enum([
    "ordered_by_mistake",
    "duplicate_order",
    "wrong_dish",
    "change_of_preference",
    "excessive_waiting_time",
    "other",
  ]),
  reasonNote: z.string().trim().max(240).optional().default(""),
});

export const StaffLoginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(128),
});
