import type { DbRunner } from "@/lib/db";

export interface BillCalculationInput {
  billableLines: Array<{
    unitPricePaise: number;
    effectiveQuantity: number;
  }>;
  discountPaise?: number;
  taxRateBps: number;
  taxInclusive: boolean;
}

export interface BillCalculationResult {
  subtotalPaise: number;
  discountPaise: number;
  taxablePaise: number;
  taxPaise: number;
  totalPaise: number;
}

export function calculateBillAmounts(input: BillCalculationInput): BillCalculationResult {
  const subtotalPaise = input.billableLines.reduce((sum, line) => {
    const qty = Math.max(0, Math.floor(line.effectiveQuantity));
    return sum + line.unitPricePaise * qty;
  }, 0);

  const discountPaise = Math.min(subtotalPaise, Math.max(0, Math.floor(input.discountPaise ?? 0)));
  const netAmount = subtotalPaise - discountPaise;

  if (input.taxRateBps <= 0 || netAmount === 0) {
    return {
      subtotalPaise,
      discountPaise,
      taxablePaise: netAmount,
      taxPaise: 0,
      totalPaise: netAmount,
    };
  }

  if (input.taxInclusive) {
    const taxPaise = Math.round((netAmount * input.taxRateBps) / (10000 + input.taxRateBps));
    return {
      subtotalPaise,
      discountPaise,
      taxablePaise: netAmount - taxPaise,
      taxPaise,
      totalPaise: netAmount,
    };
  }

  const taxPaise = Math.round((netAmount * input.taxRateBps) / 10000);
  return {
    subtotalPaise,
    discountPaise,
    taxablePaise: netAmount,
    taxPaise,
    totalPaise: netAmount + taxPaise,
  };
}

export function formatPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

const BILLABLE_ORDER_STATUSES = new Set([
  "accepted",
  "preparing",
  "ready_to_serve",
  "served",
]);

export async function recalculateSessionBill(
  db: DbRunner,
  diningSessionId: string
): Promise<BillCalculationResult> {
  const bill = await db.queryOne<{
    id: string;
    restaurant_id: string;
    discount_paise: number;
    tax_rate_bps: number;
    tax_inclusive: number;
  }>(
    `SELECT id, restaurant_id, discount_paise, tax_rate_bps, tax_inclusive
     FROM bills WHERE dining_session_id = ?`,
    [diningSessionId]
  );

  if (!bill) {
    throw new Error(`Bill not found for session ${diningSessionId}`);
  }

  const settings = await db.queryOne<{ tax_rate_bps: number; tax_inclusive: number }>(
    `SELECT tax_rate_bps, tax_inclusive FROM restaurant_settings WHERE restaurant_id = ?`,
    [bill.restaurant_id]
  );

  const taxRateBps = settings ? settings.tax_rate_bps : bill.tax_rate_bps;
  const taxInclusive = settings ? settings.tax_inclusive === 1 : bill.tax_inclusive === 1;

  const items = await db.queryAll<{
    unit_price_paise: number;
    quantity: number;
    cancelled_quantity: number;
    status: string;
    order_status: string;
  }>(
    `SELECT oi.unit_price_paise, oi.quantity, oi.cancelled_quantity, oi.status, o.status AS order_status
     FROM order_items oi
     JOIN orders o ON o.id = oi.order_id
     WHERE o.dining_session_id = ?`,
    [diningSessionId]
  );

  const billableLines = items
    .filter(
      (item) =>
        BILLABLE_ORDER_STATUSES.has(item.order_status) &&
        BILLABLE_ORDER_STATUSES.has(item.status) &&
        item.quantity - item.cancelled_quantity > 0
    )
    .map((item) => ({
      unitPricePaise: item.unit_price_paise,
      effectiveQuantity: item.quantity - item.cancelled_quantity,
    }));

  const totals = calculateBillAmounts({
    billableLines,
    discountPaise: bill.discount_paise,
    taxRateBps,
    taxInclusive,
  });

  await db.execute(
    `UPDATE bills
     SET subtotal_paise = ?,
         tax_paise = ?,
         total_paise = ?,
         tax_rate_bps = ?,
         tax_inclusive = ?,
         updated_at = datetime('now')
     WHERE id = ?`,
    [
      totals.subtotalPaise,
      totals.taxPaise,
      totals.totalPaise,
      taxRateBps,
      taxInclusive ? 1 : 0,
      bill.id,
    ]
  );

  return totals;
}
