import { beforeEach, describe, expect, it } from "vitest";
import { calculateBillAmounts, recalculateSessionBill } from "@/lib/billing";
import { resetDbForTesting } from "@/lib/db";
import { generateId } from "@/lib/crypto";
import { isValidIndianMobile, normalizeIndianMobile } from "@/lib/validation";

describe("Indian mobile validation", () => {
  it("normalizes +91 and leading 0 formats", () => {
    expect(normalizeIndianMobile("+91 98765 43210")).toBe("9876543210");
    expect(normalizeIndianMobile("09876543210")).toBe("9876543210");
    expect(isValidIndianMobile("9876543210")).toBe(true);
    expect(isValidIndianMobile("6000012345")).toBe(true);
  });

  it("rejects invalid Indian mobile numbers", () => {
    expect(isValidIndianMobile("1234567890")).toBe(false);
    expect(isValidIndianMobile("98765")).toBe(false);
    expect(isValidIndianMobile("5876543210")).toBe(false);
  });
});

describe("Monetary calculations in integer paise", () => {
  it("calculates tax-exclusive GST accurately", () => {
    const res = calculateBillAmounts({
      billableLines: [
        { unitPricePaise: 13500, effectiveQuantity: 2 },
        { unitPricePaise: 25500, effectiveQuantity: 1 },
      ],
      discountPaise: 0,
      taxRateBps: 500,
      taxInclusive: false,
    });
    expect(res.subtotalPaise).toBe(52500);
    expect(res.taxPaise).toBe(2625);
    expect(res.totalPaise).toBe(55125);
  });

  it("extracts tax share cleanly when taxInclusive is true", () => {
    const res = calculateBillAmounts({
      billableLines: [{ unitPricePaise: 21000, effectiveQuantity: 1 }],
      discountPaise: 0,
      taxRateBps: 500,
      taxInclusive: true,
    });
    expect(res.subtotalPaise).toBe(21000);
    expect(res.totalPaise).toBe(21000);
    expect(res.taxPaise).toBe(1000);
    expect(res.taxablePaise).toBe(20000);
  });
});

describe("Database seeding, price locking, and billing isolation", () => {
  beforeEach(async () => {
    await resetDbForTesting(":memory:");
  });

  it("seeds Classic Foods menu, 15 tables, variants, and RBAC accounts", async () => {
    const db = await resetDbForTesting(":memory:");
    const tablesCount = (await db.queryOne<{ c: number }>("SELECT COUNT(*) AS c FROM tables"))?.c;
    const itemCount = (await db.queryOne<{ c: number }>("SELECT COUNT(*) AS c FROM menu_items"))?.c;
    const fries = await db.queryOne<{ price_paise: number; price_source: string }>(
      "SELECT price_paise, price_source FROM menu_items WHERE id = 'item_french_fries'"
    );
    const gobiVariants = (
      await db.queryOne<{ c: number }>(
        "SELECT COUNT(*) AS c FROM menu_item_variants WHERE menu_item_id = 'item_gobi_65'"
      )
    )?.c;

    expect(tablesCount).toBe(15);
    expect(itemCount).toBe(92);
    expect(fries?.price_paise).toBe(13500);
    expect(fries?.price_source).toBe("swiggy_indexed");
    expect(gobiVariants).toBe(2);
  });

  it("excludes rejected and cancelled items from confirmed bill", async () => {
    const db = await resetDbForTesting(":memory:");
    const sessionId = "sess_demo_01";
    const orderAccepted = generateId("ord");
    const orderRejected = generateId("ord");

    await db.execute(
      `INSERT INTO orders (id, restaurant_id, dining_session_id, round_number, status)
       VALUES (?, 'rest_classic_foods_pallavaram', ?, 1, 'accepted')`,
      [orderAccepted, sessionId]
    );

    await db.execute(
      `INSERT INTO order_items (
        id, restaurant_id, order_id, menu_item_id, item_name_snapshot,
        unit_price_paise, price_source_snapshot, quantity, cancelled_quantity, status
      ) VALUES ('oi_1', 'rest_classic_foods_pallavaram', ?, 'item_french_fries', 'French Fries', 13500, 'swiggy_indexed', 2, 1, 'accepted')`,
      [orderAccepted]
    );

    await db.execute(
      `INSERT INTO orders (id, restaurant_id, dining_session_id, round_number, status, rejection_reason)
       VALUES (?, 'rest_classic_foods_pallavaram', ?, 2, 'rejected', 'Kitchen closing')`,
      [orderRejected, sessionId]
    );

    await db.execute(
      `INSERT INTO order_items (
        id, restaurant_id, order_id, menu_item_id, item_name_snapshot,
        unit_price_paise, price_source_snapshot, quantity, cancelled_quantity, status
      ) VALUES ('oi_2', 'rest_classic_foods_pallavaram', ?, 'item_veg_fried_rice', 'Veg Fried Rice', 25500, 'swiggy_indexed', 1, 0, 'rejected')`,
      [orderRejected]
    );

    const totals = await recalculateSessionBill(db, sessionId);
    expect(totals.subtotalPaise).toBe(13500);
    expect(totals.taxPaise).toBe(675);
    expect(totals.totalPaise).toBe(14175);
  });
});
