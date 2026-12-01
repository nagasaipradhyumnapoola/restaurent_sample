import type { DatabaseSync } from "node:sqlite";

export interface RestaurantPublicConfig {
  id: string;
  slug: string;
  name: string;
  legalName: string;
  tagline: string | null;
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  headingFont: string;
  bodyFont: string;
  isPureVeg: boolean;
  branch: {
    id: string;
    name: string;
    addressLine: string;
    city: string;
    state: string;
    postalCode: string;
    openingHours: Record<string, string>;
  };
  settings: {
    currencyCode: string;
    taxRateBps: number;
    taxInclusive: boolean;
    taxLabel: string;
    priceDisclaimer: string;
    orderApprovalRequired: boolean;
    requestEscalationMinutes: number;
    showManagerContact: boolean;
    managerContactPhone: string | null;
    showBillingContact: boolean;
    billingContactPhone: string | null;
    allowAssistedOrdering: boolean;
  };
}

export function getRestaurantPublicConfig(
  db: DatabaseSync,
  restaurantIdOrSlug: string
): RestaurantPublicConfig | null {
  const restaurant = db
    .prepare(
      `SELECT * FROM restaurants WHERE id = ? OR slug = ? LIMIT 1`
    )
    .get(restaurantIdOrSlug, restaurantIdOrSlug) as
    | {
        id: string;
        slug: string;
        name: string;
        legal_name: string;
        tagline: string | null;
        primary_color: string;
        accent_color: string;
        background_color: string;
        surface_color: string;
        text_color: string;
        heading_font: string;
        body_font: string;
        is_pure_veg: number;
      }
    | undefined;

  if (!restaurant) return null;

  const branch = db
    .prepare(`SELECT * FROM branches WHERE restaurant_id = ? AND is_active = 1 LIMIT 1`)
    .get(restaurant.id) as {
    id: string;
    name: string;
    address_line: string;
    city: string;
    state: string;
    postal_code: string;
    opening_hours_json: string;
  };

  const settings = db
    .prepare(`SELECT * FROM restaurant_settings WHERE restaurant_id = ?`)
    .get(restaurant.id) as {
    currency_code: string;
    tax_rate_bps: number;
    tax_inclusive: number;
    tax_label: string;
    price_disclaimer: string;
    order_approval_required: number;
    request_escalation_minutes: number;
    show_manager_contact: number;
    manager_contact_phone: string | null;
    show_billing_contact: number;
    billing_contact_phone: string | null;
    allow_assisted_ordering: number;
  };

  let openingHours: Record<string, string> = {};
  try {
    openingHours = JSON.parse(branch.opening_hours_json);
  } catch {
    openingHours = {};
  }

  return {
    id: restaurant.id,
    slug: restaurant.slug,
    name: restaurant.name,
    legalName: restaurant.legal_name,
    tagline: restaurant.tagline,
    primaryColor: restaurant.primary_color,
    accentColor: restaurant.accent_color,
    backgroundColor: restaurant.background_color,
    surfaceColor: restaurant.surface_color,
    textColor: restaurant.text_color,
    headingFont: restaurant.heading_font,
    bodyFont: restaurant.body_font,
    isPureVeg: restaurant.is_pure_veg === 1,
    branch: {
      id: branch.id,
      name: branch.name,
      addressLine: branch.address_line,
      city: branch.city,
      state: branch.state,
      postalCode: branch.postal_code,
      openingHours,
    },
    settings: {
      currencyCode: settings.currency_code,
      taxRateBps: settings.tax_rate_bps,
      taxInclusive: settings.tax_inclusive === 1,
      taxLabel: settings.tax_label,
      priceDisclaimer: settings.price_disclaimer,
      orderApprovalRequired: settings.order_approval_required === 1,
      requestEscalationMinutes: settings.request_escalation_minutes,
      showManagerContact: settings.show_manager_contact === 1,
      managerContactPhone: settings.show_manager_contact === 1 ? settings.manager_contact_phone : null,
      showBillingContact: settings.show_billing_contact === 1 ? true : false,
      billingContactPhone: settings.show_billing_contact === 1 ? settings.billing_contact_phone : null,
      allowAssistedOrdering: settings.allow_assisted_ordering === 1,
    },
  };
}

export function escalateOverdueServiceRequests(db: DatabaseSync, restaurantId: string): number {
  const settings = db
    .prepare(`SELECT request_escalation_minutes FROM restaurant_settings WHERE restaurant_id = ?`)
    .get(restaurantId) as { request_escalation_minutes: number } | undefined;

  const mins = Math.max(1, settings?.request_escalation_minutes ?? 5);
  const res = db
    .prepare(
      `UPDATE service_requests
       SET escalated_at = datetime('now')
       WHERE restaurant_id = ?
         AND status = 'requested'
         AND escalated_at IS NULL
         AND datetime(created_at, '+' || ? || ' minutes') <= datetime('now')`
    )
    .run(restaurantId, mins);

  return Number(res.changes ?? 0);
}

export function getMenuForRestaurant(db: DatabaseSync, restaurantId: string) {
  const categories = db
    .prepare(
      `SELECT id, name, slug, description, display_order
       FROM menu_categories
       WHERE restaurant_id = ? AND is_active = 1
       ORDER BY display_order ASC`
    )
    .all(restaurantId) as Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    display_order: number;
  }>;

  const items = db
    .prepare(
      `SELECT id, category_id, display_name, description, price_paise, price_source,
              source_url, dietary_class, portion_size, is_available, image_ref, display_order
       FROM menu_items
       WHERE restaurant_id = ?
       ORDER BY display_order ASC`
    )
    .all(restaurantId) as Array<{
    id: string;
    category_id: string;
    display_name: string;
    description: string | null;
    price_paise: number;
    price_source: string;
    source_url: string | null;
    dietary_class: string;
    portion_size: string | null;
    is_available: number;
    image_ref: string | null;
    display_order: number;
  }>;

  const variants = db
    .prepare(
      `SELECT id, menu_item_id, name, portion_size, price_paise, price_source, is_default, is_available, display_order
       FROM menu_item_variants
       WHERE restaurant_id = ?
       ORDER BY display_order ASC`
    )
    .all(restaurantId) as Array<{
    id: string;
    menu_item_id: string;
    name: string;
    portion_size: string | null;
    price_paise: number;
    price_source: string;
    is_default: number;
    is_available: number;
    display_order: number;
  }>;

  const variantsByItem = new Map<string, typeof variants>();
  for (const v of variants) {
    const list = variantsByItem.get(v.menu_item_id) ?? [];
    list.push(v);
    variantsByItem.set(v.menu_item_id, list);
  }

  return {
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      displayOrder: c.display_order,
    })),
    items: items.map((item) => ({
      id: item.id,
      categoryId: item.category_id,
      displayName: item.display_name,
      description: item.description,
      pricePaise: item.price_paise,
      priceSource: item.price_source,
      sourceUrl: item.source_url,
      dietaryClass: item.dietary_class,
      portionSize: item.portion_size,
      isAvailable: item.is_available === 1,
      imageRef: item.image_ref,
      displayOrder: item.display_order,
      variants: (variantsByItem.get(item.id) ?? []).map((v) => ({
        id: v.id,
        name: v.name,
        portionSize: v.portion_size,
        pricePaise: v.price_paise,
        priceSource: v.price_source,
        isDefault: v.is_default === 1,
        isAvailable: v.is_available === 1,
      })),
    })),
  };
}

export function getCustomerSessionSnapshot(
  db: DatabaseSync,
  diningSessionId: string,
  memberId: string
) {
  const session = db
    .prepare(
      `SELECT ds.*, t.table_number, t.display_label AS table_label
       FROM dining_sessions ds
       JOIN tables t ON t.id = ds.table_id
       WHERE ds.id = ?`
    )
    .get(diningSessionId) as
    | {
        id: string;
        restaurant_id: string;
        table_id: string;
        status: string;
        opened_at: string;
        final_bill_requested_at: string | null;
        settled_at: string | null;
        closed_at: string | null;
        table_number: number;
        table_label: string;
      }
    | undefined;

  if (!session) return null;

  escalateOverdueServiceRequests(db, session.restaurant_id);

  const restaurant = getRestaurantPublicConfig(db, session.restaurant_id);
  const member = db
    .prepare(
      `SELECT m.id, m.guest_label, m.is_assisted, c.phone_number
       FROM dining_session_members m
       JOIN customer_contact_records c ON c.id = m.contact_record_id
       WHERE m.id = ? AND m.dining_session_id = ?`
    )
    .get(memberId, diningSessionId) as
    | { id: string; guest_label: string; is_assisted: number; phone_number: string | null }
    | undefined;

  const membersCount = (
    db
      .prepare(
        `SELECT COUNT(*) AS c FROM dining_session_members WHERE dining_session_id = ? AND revoked_at IS NULL`
      )
      .get(diningSessionId) as { c: number }
  ).c;

  const cart = db
    .prepare(`SELECT id, version, updated_at FROM shared_carts WHERE dining_session_id = ?`)
    .get(diningSessionId) as { id: string; version: number; updated_at: string } | undefined;

  const rawCartItems = cart
    ? (db
        .prepare(
          `SELECT ci.id, ci.menu_item_id, ci.variant_id, ci.quantity, ci.special_instructions,
                  ci.added_by_member_id, ci.updated_at,
                  mi.display_name, mi.price_paise AS item_price_paise, mi.price_source AS item_price_source,
                  mi.portion_size AS item_portion, mi.is_available AS item_available,
                  mv.name AS variant_name, mv.portion_size AS variant_portion,
                  mv.price_paise AS variant_price_paise, mv.price_source AS variant_price_source,
                  mv.is_available AS variant_available,
                  dsm.guest_label AS added_by_label
           FROM cart_items ci
           JOIN menu_items mi ON mi.id = ci.menu_item_id
           LEFT JOIN menu_item_variants mv ON mv.id = ci.variant_id
           LEFT JOIN dining_session_members dsm ON dsm.id = ci.added_by_member_id
           WHERE ci.cart_id = ?
           ORDER BY ci.updated_at ASC`
        )
        .all(cart.id) as Array<{
        id: string;
        menu_item_id: string;
        variant_id: string | null;
        quantity: number;
        special_instructions: string;
        added_by_member_id: string | null;
        updated_at: string;
        display_name: string;
        item_price_paise: number;
        item_price_source: string;
        item_portion: string | null;
        item_available: number;
        variant_name: string | null;
        variant_portion: string | null;
        variant_price_paise: number | null;
        variant_price_source: string | null;
        variant_available: number | null;
        added_by_label: string | null;
      }>)
    : [];

  const cartItems = rawCartItems.map((ci) => {
    const unitPricePaise = ci.variant_id && ci.variant_price_paise != null ? ci.variant_price_paise : ci.item_price_paise;
    const isAvailable =
      ci.item_available === 1 && (ci.variant_id ? ci.variant_available === 1 : true);
    return {
      id: ci.id,
      menuItemId: ci.menu_item_id,
      variantId: ci.variant_id,
      displayName: ci.display_name,
      variantName: ci.variant_name,
      portionSize: ci.variant_portion ?? ci.item_portion,
      unitPricePaise,
      priceSource: ci.variant_price_source ?? ci.item_price_source,
      quantity: ci.quantity,
      lineTotalPaise: unitPricePaise * ci.quantity,
      specialInstructions: ci.special_instructions,
      addedByMemberId: ci.added_by_member_id,
      addedByLabel: ci.added_by_label ?? "Guest",
      isAvailable,
    };
  });

  const cartSubtotalPaise = cartItems.reduce((sum, item) => sum + item.lineTotalPaise, 0);

  // Orders & Order Items & Cancellation Requests
  const orders = db
    .prepare(
      `SELECT o.*, dsm.guest_label AS submitted_by_guest
       FROM orders o
       LEFT JOIN dining_session_members dsm ON dsm.id = o.submitted_by_member_id
       WHERE o.dining_session_id = ?
       ORDER BY o.round_number DESC`
    )
    .all(diningSessionId) as Array<{
    id: string;
    round_number: number;
    status: string;
    submitted_by_member_id: string | null;
    submitted_by_staff_id: string | null;
    submitted_by_guest: string | null;
    rejection_reason: string | null;
    approved_at: string | null;
    created_at: string;
    updated_at: string;
  }>;

  const orderItems = db
    .prepare(
      `SELECT oi.*
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.dining_session_id = ?
       ORDER BY oi.created_at ASC`
    )
    .all(diningSessionId) as Array<{
    id: string;
    order_id: string;
    menu_item_id: string;
    variant_id: string | null;
    item_name_snapshot: string;
    variant_name_snapshot: string | null;
    portion_snapshot: string | null;
    unit_price_paise: number;
    price_source_snapshot: string;
    quantity: number;
    cancelled_quantity: number;
    special_instructions: string;
    status: string;
    created_at: string;
  }>;

  const cancellations = db
    .prepare(
      `SELECT cr.*, sa.display_name AS reviewer_name
       FROM cancellation_requests cr
       LEFT JOIN staff_accounts sa ON sa.id = cr.reviewed_by_staff_id
       WHERE cr.dining_session_id = ?
       ORDER BY cr.created_at DESC`
    )
    .all(diningSessionId) as Array<{
    id: string;
    order_id: string;
    order_item_id: string;
    requested_quantity: number;
    reason_code: string;
    reason_note: string;
    status: "pending" | "approved" | "rejected";
    initiated_by_type: string;
    decision_note: string | null;
    reviewer_name: string | null;
    created_at: string;
    reviewed_at: string | null;
  }>;

  const cancellationsByItem = new Map<string, typeof cancellations>();
  for (const cr of cancellations) {
    const arr = cancellationsByItem.get(cr.order_item_id) ?? [];
    arr.push(cr);
    cancellationsByItem.set(cr.order_item_id, arr);
  }

  const itemsByOrder = new Map<string, typeof orderItems>();
  for (const oi of orderItems) {
    const arr = itemsByOrder.get(oi.order_id) ?? [];
    arr.push(oi);
    itemsByOrder.set(oi.order_id, arr);
  }

  const formattedOrders = orders.map((ord) => ({
    id: ord.id,
    roundNumber: ord.round_number,
    status: ord.status,
    submittedByLabel: ord.submitted_by_staff_id
      ? "Staff (Assisted)"
      : ord.submitted_by_guest ?? "Table guest",
    rejectionReason: ord.rejection_reason,
    approvedAt: ord.approved_at,
    createdAt: ord.created_at,
    items: (itemsByOrder.get(ord.id) ?? []).map((oi) => ({
      id: oi.id,
      orderId: oi.order_id,
      menuItemId: oi.menu_item_id,
      variantId: oi.variant_id,
      displayName: oi.item_name_snapshot,
      variantName: oi.variant_name_snapshot,
      portionSize: oi.portion_snapshot,
      unitPricePaise: oi.unit_price_paise,
      priceSource: oi.price_source_snapshot,
      quantity: oi.quantity,
      cancelledQuantity: oi.cancelled_quantity,
      effectiveQuantity: Math.max(0, oi.quantity - oi.cancelled_quantity),
      specialInstructions: oi.special_instructions,
      status: oi.status,
      cancellations: (cancellationsByItem.get(oi.id) ?? []).map((c) => ({
        id: c.id,
        requestedQuantity: c.requested_quantity,
        reasonCode: c.reason_code,
        reasonNote: c.reason_note,
        status: c.status,
        decisionNote: c.decision_note,
        reviewerName: c.reviewer_name,
        createdAt: c.created_at,
        reviewedAt: c.reviewed_at,
      })),
    })),
  }));

  // Assistance catalogue & requests
  const assistanceCatalogue = db
    .prepare(
      `SELECT id, code, label, category, icon_name, supports_quantity, max_quantity, is_priority
       FROM assistance_catalogue
       WHERE restaurant_id = ? AND is_enabled = 1
       ORDER BY display_order ASC`
    )
    .all(session.restaurant_id) as Array<{
    id: string;
    code: string;
    label: string;
    category: string;
    icon_name: string;
    supports_quantity: number;
    max_quantity: number;
    is_priority: number;
  }>;

  const serviceRequests = db
    .prepare(
      `SELECT sr.*, sa.display_name AS acknowledged_by_name
       FROM service_requests sr
       LEFT JOIN staff_accounts sa ON sa.id = sr.acknowledged_by_staff_id
       WHERE sr.dining_session_id = ?
       ORDER BY sr.created_at DESC`
    )
    .all(diningSessionId) as Array<{
    id: string;
    request_code: string;
    request_label: string;
    quantity: number;
    custom_note: string;
    status: string;
    escalated_at: string | null;
    created_at: string;
    acknowledged_at: string | null;
    completed_at: string | null;
    cancelled_at: string | null;
    acknowledged_by_name: string | null;
  }>;

  // Bill & Settlement
  const bill = db
    .prepare(`SELECT * FROM bills WHERE dining_session_id = ?`)
    .get(diningSessionId) as {
    id: string;
    bill_number: string;
    status: string;
    subtotal_paise: number;
    discount_paise: number;
    tax_paise: number;
    total_paise: number;
    tax_rate_bps: number;
    tax_inclusive: number;
    finalised_at: string | null;
    updated_at: string;
  };

  const settlement = db
    .prepare(
      `SELECT sr.*, sa.display_name AS recorded_by_name
       FROM settlement_records sr
       LEFT JOIN staff_accounts sa ON sa.id = sr.recorded_by_staff_id
       WHERE sr.dining_session_id = ?
       ORDER BY sr.settled_at DESC LIMIT 1`
    )
    .get(diningSessionId) as
    | {
        id: string;
        payment_method: string;
        amount_paise: number;
        reference_note: string | null;
        recorded_by_name: string | null;
        settled_at: string;
      }
    | undefined;

  const billableStatuses = new Set(["accepted", "preparing", "ready_to_serve", "served"]);
  const confirmedLines = orderItems
    .filter((oi) => billableStatuses.has(oi.status) && oi.quantity - oi.cancelled_quantity > 0)
    .map((oi) => {
      const effectiveQty = oi.quantity - oi.cancelled_quantity;
      return {
        orderItemId: oi.id,
        orderId: oi.order_id,
        displayName: oi.item_name_snapshot,
        variantName: oi.variant_name_snapshot,
        unitPricePaise: oi.unit_price_paise,
        quantity: oi.quantity,
        cancelledQuantity: oi.cancelled_quantity,
        effectiveQuantity: effectiveQty,
        lineTotalPaise: oi.unit_price_paise * effectiveQty,
      };
    });

  const pendingLines = orderItems
    .filter((oi) => oi.status === "awaiting_approval")
    .map((oi) => ({
      orderItemId: oi.id,
      displayName: oi.item_name_snapshot,
      variantName: oi.variant_name_snapshot,
      unitPricePaise: oi.unit_price_paise,
      quantity: oi.quantity,
      lineTotalPaise: oi.unit_price_paise * oi.quantity,
    }));

  return {
    restaurant,
    session: {
      id: session.id,
      status: session.status,
      tableId: session.table_id,
      tableNumber: session.table_number,
      tableLabel: session.table_label,
      openedAt: session.opened_at,
      finalBillRequestedAt: session.final_bill_requested_at,
      settledAt: session.settled_at,
      closedAt: session.closed_at,
      activeMembersCount: membersCount,
    },
    member: member
      ? {
          id: member.id,
          guestLabel: member.guest_label,
          isAssisted: member.is_assisted === 1,
          maskedPhone:
            member.phone_number && member.phone_number.length >= 4
              ? `+91 ••••••${member.phone_number.slice(-4)}`
              : null,
        }
      : null,
    cart: {
      id: cart?.id ?? null,
      version: cart?.version ?? 1,
      subtotalPaise: cartSubtotalPaise,
      itemCount: cartItems.reduce((sum, i) => sum + i.quantity, 0),
      items: cartItems,
    },
    orders: formattedOrders,
    assistanceCatalogue: assistanceCatalogue.map((a) => ({
      id: a.id,
      code: a.code,
      label: a.label,
      category: a.category,
      iconName: a.icon_name,
      supportsQuantity: a.supports_quantity === 1,
      maxQuantity: a.max_quantity,
      isPriority: a.is_priority === 1,
    })),
    serviceRequests: serviceRequests.map((sr) => ({
      id: sr.id,
      requestCode: sr.request_code,
      requestLabel: sr.request_label,
      quantity: sr.quantity,
      customNote: sr.custom_note,
      status: sr.status,
      isEscalated: Boolean(sr.escalated_at),
      escalatedAt: sr.escalated_at,
      acknowledgedByName: sr.acknowledged_by_name,
      createdAt: sr.created_at,
      acknowledgedAt: sr.acknowledged_at,
      completedAt: sr.completed_at,
      cancelledAt: sr.cancelled_at,
    })),
    bill: {
      id: bill.id,
      billNumber: bill.bill_number,
      status: bill.status,
      subtotalPaise: bill.subtotal_paise,
      discountPaise: bill.discount_paise,
      taxPaise: bill.tax_paise,
      totalPaise: bill.total_paise,
      taxRateBps: bill.tax_rate_bps,
      taxInclusive: bill.tax_inclusive === 1,
      finalisedAt: bill.finalised_at,
      confirmedLines,
      pendingLines,
      pendingSubtotalPaise: pendingLines.reduce((sum, l) => sum + l.lineTotalPaise, 0),
      settlement: settlement
        ? {
            id: settlement.id,
            paymentMethod: settlement.payment_method,
            amountPaise: settlement.amount_paise,
            referenceNote: settlement.reference_note,
            recordedByName: settlement.recorded_by_name,
            settledAt: settlement.settled_at,
          }
        : null,
    },
  };
}

export function getStaffDashboardSnapshot(db: DatabaseSync, restaurantId: string) {
  escalateOverdueServiceRequests(db, restaurantId);

  const restaurant = getRestaurantPublicConfig(db, restaurantId);

  const tables = db
    .prepare(
      `SELECT t.id, t.table_number, t.display_label, t.seating_capacity,
              qi.token AS qr_token, qi.rotated_at,
              ds.id AS active_session_id, ds.status AS session_status, ds.opened_at,
              ds.final_bill_requested_at, ds.settled_at,
              b.id AS bill_id, b.bill_number, b.status AS bill_status, b.total_paise
       FROM tables t
       LEFT JOIN qr_identifiers qi ON qi.table_id = t.id AND qi.is_active = 1
       LEFT JOIN dining_sessions ds ON ds.table_id = t.id AND ds.status IN ('open', 'final_bill_requested', 'settled')
       LEFT JOIN bills b ON b.dining_session_id = ds.id
       WHERE t.restaurant_id = ? AND t.is_active = 1
       ORDER BY t.table_number ASC`
    )
    .all(restaurantId) as Array<{
    id: string;
    table_number: number;
    display_label: string;
    seating_capacity: number;
    qr_token: string | null;
    rotated_at: string | null;
    active_session_id: string | null;
    session_status: string | null;
    opened_at: string | null;
    final_bill_requested_at: string | null;
    settled_at: string | null;
    bill_id: string | null;
    bill_number: string | null;
    bill_status: string | null;
    total_paise: number | null;
  }>;

  const activeOrders = db
    .prepare(
      `SELECT o.*, t.table_number, t.display_label AS table_label,
              dsm.guest_label AS submitted_by_guest
       FROM orders o
       JOIN dining_sessions ds ON ds.id = o.dining_session_id
       JOIN tables t ON t.id = ds.table_id
       LEFT JOIN dining_session_members dsm ON dsm.id = o.submitted_by_member_id
       WHERE o.restaurant_id = ? AND ds.status != 'closed'
       ORDER BY CASE o.status
         WHEN 'awaiting_approval' THEN 1
         WHEN 'accepted' THEN 2
         WHEN 'preparing' THEN 3
         WHEN 'ready_to_serve' THEN 4
         ELSE 5
       END, o.created_at DESC`
    )
    .all(restaurantId) as Array<{
    id: string;
    dining_session_id: string;
    round_number: number;
    status: string;
    table_number: number;
    table_label: string;
    submitted_by_guest: string | null;
    submitted_by_staff_id: string | null;
    rejection_reason: string | null;
    created_at: string;
  }>;

  const orderItems = db
    .prepare(
      `SELECT oi.*
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN dining_sessions ds ON ds.id = o.dining_session_id
       WHERE o.restaurant_id = ? AND ds.status != 'closed'
       ORDER BY oi.created_at ASC`
    )
    .all(restaurantId) as Array<{
    id: string;
    order_id: string;
    item_name_snapshot: string;
    variant_name_snapshot: string | null;
    unit_price_paise: number;
    quantity: number;
    cancelled_quantity: number;
    special_instructions: string;
    status: string;
  }>;

  const itemsByOrder = new Map<string, typeof orderItems>();
  for (const oi of orderItems) {
    const arr = itemsByOrder.get(oi.order_id) ?? [];
    arr.push(oi);
    itemsByOrder.set(oi.order_id, arr);
  }

  const serviceRequests = db
    .prepare(
      `SELECT sr.*, t.table_number, t.display_label AS table_label,
              sa.display_name AS acknowledged_by_name
       FROM service_requests sr
       JOIN dining_sessions ds ON ds.id = sr.dining_session_id
       JOIN tables t ON t.id = sr.table_id
       LEFT JOIN staff_accounts sa ON sa.id = sr.acknowledged_by_staff_id
       WHERE sr.restaurant_id = ? AND ds.status != 'closed'
       ORDER BY CASE sr.status
         WHEN 'requested' THEN 1
         WHEN 'acknowledged' THEN 2
         WHEN 'in_progress' THEN 3
         ELSE 4
       END, sr.created_at DESC`
    )
    .all(restaurantId) as Array<{
    id: string;
    dining_session_id: string;
    table_id: string;
    table_number: number;
    table_label: string;
    request_code: string;
    request_label: string;
    quantity: number;
    custom_note: string;
    status: string;
    escalated_at: string | null;
    acknowledged_by_name: string | null;
    created_at: string;
  }>;

  const cancellationRequests = db
    .prepare(
      `SELECT cr.*, o.round_number, t.table_number, t.display_label AS table_label,
              oi.item_name_snapshot, oi.variant_name_snapshot, oi.unit_price_paise,
              sa.display_name AS reviewer_name
       FROM cancellation_requests cr
       JOIN orders o ON o.id = cr.order_id
       JOIN order_items oi ON oi.id = cr.order_item_id
       JOIN dining_sessions ds ON ds.id = cr.dining_session_id
       JOIN tables t ON t.id = ds.table_id
       LEFT JOIN staff_accounts sa ON sa.id = cr.reviewed_by_staff_id
       WHERE cr.restaurant_id = ? AND ds.status != 'closed'
       ORDER BY CASE cr.status WHEN 'pending' THEN 1 ELSE 2 END, cr.created_at DESC`
    )
    .all(restaurantId) as Array<{
    id: string;
    dining_session_id: string;
    order_id: string;
    order_item_id: string;
    round_number: number;
    table_number: number;
    table_label: string;
    item_name_snapshot: string;
    variant_name_snapshot: string | null;
    unit_price_paise: number;
    requested_quantity: number;
    reason_code: string;
    reason_note: string;
    status: string;
    initiated_by_type: string;
    decision_note: string | null;
    reviewer_name: string | null;
    created_at: string;
  }>;

  const menu = getMenuForRestaurant(db, restaurantId);

  const assistanceCatalogue = db
    .prepare(
      `SELECT id, code, label, category, supports_quantity, max_quantity, is_priority, is_enabled
       FROM assistance_catalogue
       WHERE restaurant_id = ?
       ORDER BY display_order ASC`
    )
    .all(restaurantId) as Array<{
    id: string;
    code: string;
    label: string;
    category: string;
    supports_quantity: number;
    max_quantity: number;
    is_priority: number;
    is_enabled: number;
  }>;

  const recentAuditLogs = db
    .prepare(
      `SELECT * FROM audit_logs WHERE restaurant_id = ? ORDER BY created_at DESC LIMIT 30`
    )
    .all(restaurantId) as Array<{
    id: string;
    actor_type: string;
    actor_id: string;
    action: string;
    entity_type: string;
    entity_id: string;
    metadata_json: string;
    created_at: string;
  }>;

  return {
    restaurant,
    tables: tables.map((t) => ({
      id: t.id,
      tableNumber: t.table_number,
      displayLabel: t.display_label,
      seatingCapacity: t.seating_capacity,
      qrToken: t.qr_token,
      rotatedAt: t.rotated_at,
      activeSessionId: t.active_session_id,
      sessionStatus: t.session_status ?? "closed",
      openedAt: t.opened_at,
      finalBillRequestedAt: t.final_bill_requested_at,
      settledAt: t.settled_at,
      billId: t.bill_id,
      billNumber: t.bill_number,
      billStatus: t.bill_status,
      totalPaise: t.total_paise ?? 0,
    })),
    orders: activeOrders.map((o) => ({
      id: o.id,
      diningSessionId: o.dining_session_id,
      roundNumber: o.round_number,
      status: o.status,
      tableNumber: o.table_number,
      tableLabel: o.table_label,
      submittedByLabel: o.submitted_by_staff_id
        ? "Staff (Assisted)"
        : o.submitted_by_guest ?? "Guest",
      rejectionReason: o.rejection_reason,
      createdAt: o.created_at,
      items: (itemsByOrder.get(o.id) ?? []).map((oi) => ({
        id: oi.id,
        displayName: oi.item_name_snapshot,
        variantName: oi.variant_name_snapshot,
        unitPricePaise: oi.unit_price_paise,
        quantity: oi.quantity,
        cancelledQuantity: oi.cancelled_quantity,
        effectiveQuantity: Math.max(0, oi.quantity - oi.cancelled_quantity),
        specialInstructions: oi.special_instructions,
        status: oi.status,
      })),
    })),
    serviceRequests: serviceRequests.map((sr) => ({
      id: sr.id,
      diningSessionId: sr.dining_session_id,
      tableNumber: sr.table_number,
      tableLabel: sr.table_label,
      requestCode: sr.request_code,
      requestLabel: sr.request_label,
      quantity: sr.quantity,
      customNote: sr.custom_note,
      status: sr.status,
      isEscalated: Boolean(sr.escalated_at),
      acknowledgedByName: sr.acknowledged_by_name,
      createdAt: sr.created_at,
    })),
    cancellationRequests: cancellationRequests.map((cr) => ({
      id: cr.id,
      diningSessionId: cr.dining_session_id,
      orderId: cr.order_id,
      orderItemId: cr.order_item_id,
      roundNumber: cr.round_number,
      tableNumber: cr.table_number,
      tableLabel: sr.tableLabelSafe(cr.table_label),
      itemName: cr.item_name_snapshot,
      variantName: cr.variant_name_snapshot,
      unitPricePaise: cr.unit_price_paise,
      requestedQuantity: cr.requested_quantity,
      reasonCode: cr.reason_code,
      reasonNote: cr.reason_note,
      status: cr.status,
      initiatedByType: cr.initiated_by_type,
      decisionNote: cr.decision_note,
      reviewerName: cr.reviewer_name,
      createdAt: cr.created_at,
    })),
    menu,
    assistanceCatalogue: assistanceCatalogue.map((a) => ({
      id: a.id,
      code: a.code,
      label: a.label,
      category: a.category,
      supportsQuantity: a.supports_quantity === 1,
      maxQuantity: a.max_quantity,
      isPriority: a.is_priority === 1,
      isEnabled: a.is_enabled === 1,
    })),
    auditLogs: recentAuditLogs.map((al) => ({
      id: al.id,
      actorType: al.actor_type,
      actorId: al.actor_id,
      action: al.action,
      entityType: al.entity_type,
      entityId: al.entity_id,
      metadataJson: al.metadata_json,
      createdAt: al.created_at,
    })),
  };
}

const sr = {
  tableLabelSafe(val: string) {
    return val;
  },
};
