import type { DatabaseSync } from "node:sqlite";
import {
  CLASSIC_FOODS_BRANCH_ID,
  CLASSIC_FOODS_CATEGORIES,
  CLASSIC_FOODS_MENU_ITEMS,
  CLASSIC_FOODS_RESTAURANT_ID,
} from "@/data/classic-foods-menu";
import { CLASSIC_FOODS_ASSISTANCE_CATALOGUE } from "@/data/assistance-catalogue";
import { generateId, hashPassword } from "@/lib/crypto";

// Deterministic high-entropy QR tokens for the 15 seeded Classic Foods tables
// so printed demonstration QR links remain reproducible across restarts.
export const DEMO_TABLE_TOKENS = [
  "cf-t01-8k4m9p2x",
  "cf-t02-3v7n5q9r",
  "cf-t03-6w2h8c4z",
  "cf-t04-9j5d3f7m",
  "cf-t05-2b8y4t6n",
  "cf-t06-7p3r9x5k",
  "cf-t07-4c6w2v8j",
  "cf-t08-5m9t3n7b",
  "cf-t09-8f2k6y4p",
  "cf-t10-3x7q5d9w",
  "cf-t11-6n4v8m2c",
  "cf-t12-9t2j5k7r",
  "cf-t13-4h8p3x6f",
  "cf-t14-7w5c9b2n",
  "cf-t15-2y6m4q8v",
];

export const STAFF_SEED_ACCOUNTS = [
  {
    id: "staff_manager_01",
    roleId: "role_manager",
    username: "manager",
    displayName: "Karthik (Manager)",
    password: "classic-manager-demo",
  },
  {
    id: "staff_billing_01",
    roleId: "role_billing",
    username: "billing",
    displayName: "Priya (Billing Counter)",
    password: "classic-billing-demo",
  },
  {
    id: "staff_kitchen_01",
    roleId: "role_kitchen",
    username: "kitchen",
    displayName: "Senthil (Kitchen)",
    password: "classic-kitchen-demo",
  },
  {
    id: "staff_waiter_01",
    roleId: "role_waiter",
    username: "waiter",
    displayName: "Arun (Floor Waiter)",
    password: "classic-waiter-demo",
  },
];

const PERMISSIONS: Array<{ id: string; code: string; description: string }> = [
  { id: "perm_session_manage", code: "session:manage", description: "Open, reopen, and close dining sessions" },
  { id: "perm_order_approve", code: "order:approve", description: "Approve or reject submitted food orders" },
  { id: "perm_order_prepare", code: "order:prepare", description: "Move accepted orders to preparing and ready" },
  { id: "perm_order_serve", code: "order:serve", description: "Mark ready orders as served" },
  { id: "perm_order_assisted", code: "order:assisted", description: "Create assisted orders for customers" },
  { id: "perm_cancel_request", code: "cancellation:request", description: "Initiate item cancellation requests" },
  { id: "perm_cancel_decide", code: "cancellation:decide", description: "Approve or reject item cancellation requests" },
  { id: "perm_assist_handle", code: "assistance:handle", description: "Acknowledge and complete assistance requests" },
  { id: "perm_assist_config", code: "assistance:configure", description: "Enable/disable assistance options" },
  { id: "perm_menu_manage", code: "menu:manage", description: "Toggle menu availability and settings" },
  { id: "perm_qr_manage", code: "qr:manage", description: "View, generate, and rotate table QR codes" },
  { id: "perm_bill_view", code: "bill:view", description: "View table bills and print receipts" },
  { id: "perm_bill_settle", code: "bill:settle", description: "Finalise bills and record external settlements" },
];

const ROLES: Array<{ id: string; name: string; displayName: string; description: string; perms: string[] }> = [
  {
    id: "role_manager",
    name: "manager",
    displayName: "Manager",
    description: "Full operational control including order approvals, cancellation decisions, sessions, menu, and QR codes.",
    perms: PERMISSIONS.map((p) => p.code),
  },
  {
    id: "role_billing",
    name: "billing",
    displayName: "Billing Counter",
    description: "Views orders, requests cancellations, finalises bills, records offline payments, and closes settled sessions.",
    perms: ["order:assisted", "cancellation:request", "bill:view", "bill:settle", "session:manage"],
  },
  {
    id: "role_kitchen",
    name: "kitchen",
    displayName: "Kitchen",
    description: "Views accepted orders and updates preparation status.",
    perms: ["order:prepare"],
  },
  {
    id: "role_waiter",
    name: "waiter",
    displayName: "Waiter",
    description: "Acknowledges and completes table assistance requests, serves ready dishes, and assists guests.",
    perms: ["assistance:handle", "order:serve", "order:assisted"],
  },
];

export function seedDatabase(db: DatabaseSync): void {
  const existing = db
    .prepare("SELECT id FROM restaurants WHERE id = ?")
    .get(CLASSIC_FOODS_RESTAURANT_ID) as { id: string } | undefined;

  if (existing) {
    return;
  }

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare(
      `INSERT INTO restaurants (
        id, slug, name, legal_name, tagline, logo_url,
        primary_color, accent_color, background_color, surface_color, text_color,
        heading_font, body_font, is_pure_veg
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      CLASSIC_FOODS_RESTAURANT_ID,
      "classic-foods",
      "Classic Foods",
      "Classic Foods — Dharga Road, Pallavaram",
      "Pure Vegetarian Neighbourhood Kitchen",
      null,
      "#A33D27",
      "#2E6B47",
      "#FAF8F3",
      "#FFFFFF",
      "#24231F",
      "Fraunces",
      "Manrope",
      1
    );

    db.prepare(
      `INSERT INTO branches (
        id, restaurant_id, name, address_line, city, state, postal_code, country, opening_hours_json, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      CLASSIC_FOODS_BRANCH_ID,
      CLASSIC_FOODS_RESTAURANT_ID,
      "Dharga Road, Zamin Pallavaram",
      "No. 91, Dharga Road, Near Nilgiris Super Market, Zamin Pallavaram",
      "Chennai",
      "Tamil Nadu",
      "600043",
      "India",
      JSON.stringify({ mon_sun: "11:00 – 23:00" }),
      1
    );

    db.prepare(
      `INSERT INTO restaurant_settings (
        restaurant_id, currency_code, tax_rate_bps, tax_inclusive, tax_label,
        price_disclaimer, order_approval_required, request_escalation_minutes,
        show_manager_contact, manager_contact_phone, show_billing_contact, billing_contact_phone,
        table_count, allow_assisted_ordering
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      CLASSIC_FOODS_RESTAURANT_ID,
      "INR",
      500,
      0,
      "GST (5%)",
      "Demonstration pilot menu for Classic Foods, Dharga Road. Items marked Swiggy-indexed reflect publicly indexed delivery prices; items marked Indicative use demonstration estimates.",
      1,
      5,
      0,
      "+91 44 0000 0001",
      0,
      "+91 44 0000 0002",
      15,
      1
    );

    // 15 tables + QR identifiers; seed Tables 1-5 with active open sessions for immediate testing,
    // and Tables 6-15 closed so staff opening/closing flows & closed-table state can be tested directly.
    const insertTable = db.prepare(
      `INSERT INTO tables (id, restaurant_id, branch_id, table_number, display_label, seating_capacity, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    );
    const insertQr = db.prepare(
      `INSERT INTO qr_identifiers (id, restaurant_id, table_id, token, is_active)
       VALUES (?, ?, ?, ?, 1)`
    );
    const insertSession = db.prepare(
      `INSERT INTO dining_sessions (id, restaurant_id, branch_id, table_id, status, join_secret, require_join_pin, join_pin)
       VALUES (?, ?, ?, ?, 'open', ?, 0, NULL)`
    );
    const insertCart = db.prepare(
      `INSERT INTO shared_carts (id, restaurant_id, dining_session_id, version) VALUES (?, ?, ?, 1)`
    );
    const insertBill = db.prepare(
      `INSERT INTO bills (id, restaurant_id, dining_session_id, bill_number, status, tax_rate_bps, tax_inclusive)
       VALUES (?, ?, ?, ?, 'open', 500, 0)`
    );

    for (let i = 1; i <= 15; i++) {
      const tableId = `table_${String(i).padStart(2, "0")}`;
      const seating = i <= 4 ? 4 : i <= 10 ? 4 : i <= 13 ? 6 : 2;
      insertTable.run(
        tableId,
        CLASSIC_FOODS_RESTAURANT_ID,
        CLASSIC_FOODS_BRANCH_ID,
        i,
        `Table ${i}`,
        seating
      );
      insertQr.run(
        `qr_${String(i).padStart(2, "0")}`,
        CLASSIC_FOODS_RESTAURANT_ID,
        tableId,
        DEMO_TABLE_TOKENS[i - 1]
      );

      if (i <= 5) {
        const sessionId = `sess_demo_${String(i).padStart(2, "0")}`;
        insertSession.run(
          sessionId,
          CLASSIC_FOODS_RESTAURANT_ID,
          CLASSIC_FOODS_BRANCH_ID,
          tableId,
          generateId("sec")
        );
        insertCart.run(`cart_demo_${String(i).padStart(2, "0")}`, CLASSIC_FOODS_RESTAURANT_ID, sessionId);
        insertBill.run(
          `bill_demo_${String(i).padStart(2, "0")}`,
          CLASSIC_FOODS_RESTAURANT_ID,
          sessionId,
          `CF-${String(1000 + i)}`
        );
      }
    }

    // Categories
    const insertCategory = db.prepare(
      `INSERT INTO menu_categories (id, restaurant_id, name, slug, description, display_order, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    );
    for (const cat of CLASSIC_FOODS_CATEGORIES) {
      insertCategory.run(cat.id, cat.restaurantId, cat.name, cat.slug, cat.description, cat.displayOrder);
    }

    // Menu Items & Variants
    const insertItem = db.prepare(
      `INSERT INTO menu_items (
        id, restaurant_id, category_id, display_name, description,
        price_paise, price_source, source_url, dietary_class, portion_size,
        is_available, image_ref, display_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertVariant = db.prepare(
      `INSERT INTO menu_item_variants (
        id, restaurant_id, menu_item_id, name, portion_size,
        price_paise, price_source, is_default, is_available, display_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`
    );

    for (const item of CLASSIC_FOODS_MENU_ITEMS) {
      insertItem.run(
        item.id,
        item.restaurantId,
        item.categoryId,
        item.displayName,
        item.description,
        item.pricePaise,
        item.priceSource,
        item.sourceUrl,
        item.dietaryClass,
        item.portionSize,
        item.isAvailable ? 1 : 0,
        item.imageRef,
        item.displayOrder
      );
      for (const variant of item.variants) {
        insertVariant.run(
          variant.id,
          item.restaurantId,
          item.id,
          variant.name,
          variant.portionSize,
          variant.pricePaise,
          variant.priceSource,
          variant.isDefault ? 1 : 0,
          variant.displayOrder
        );
      }
    }

    // Assistance Catalogue
    const insertAssist = db.prepare(
      `INSERT INTO assistance_catalogue (
        id, restaurant_id, code, label, category, icon_name,
        supports_quantity, max_quantity, is_priority, is_enabled, display_order
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of CLASSIC_FOODS_ASSISTANCE_CATALOGUE) {
      insertAssist.run(
        item.id,
        CLASSIC_FOODS_RESTAURANT_ID,
        item.code,
        item.label,
        item.category,
        item.iconName,
        item.supportsQuantity ? 1 : 0,
        item.maxQuantity,
        item.isPriority ? 1 : 0,
        item.isEnabled ? 1 : 0,
        item.displayOrder
      );
    }

    // Roles, Permissions, and Staff Demo Accounts
    const insertPerm = db.prepare(`INSERT INTO permissions (id, code, description) VALUES (?, ?, ?)`);
    for (const perm of PERMISSIONS) {
      insertPerm.run(perm.id, perm.code, perm.description);
    }
    const permCodeToId = new Map(PERMISSIONS.map((p) => [p.code, p.id]));

    const insertRole = db.prepare(`INSERT INTO roles (id, name, display_name, description) VALUES (?, ?, ?, ?)`);
    const insertRolePerm = db.prepare(`INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)`);
    for (const role of ROLES) {
      insertRole.run(role.id, role.name, role.displayName, role.description);
      for (const permCode of role.perms) {
        const permId = permCodeToId.get(permCode);
        if (permId) insertRolePerm.run(role.id, permId);
      }
    }

    const insertStaff = db.prepare(
      `INSERT INTO staff_accounts (id, restaurant_id, role_id, username, display_name, password_hash, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    );
    for (const staff of STAFF_SEED_ACCOUNTS) {
      insertStaff.run(
        staff.id,
        CLASSIC_FOODS_RESTAURANT_ID,
        staff.roleId,
        staff.username,
        staff.displayName,
        hashPassword(staff.password)
      );
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
