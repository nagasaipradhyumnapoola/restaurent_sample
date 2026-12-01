export type SessionStatus = "open" | "final_bill_requested" | "settled" | "closed";
export type OrderStatus =
  | "awaiting_approval"
  | "accepted"
  | "preparing"
  | "ready_to_serve"
  | "served"
  | "rejected"
  | "cancelled";
export type AssistanceStatus =
  | "requested"
  | "acknowledged"
  | "in_progress"
  | "completed"
  | "cancelled";

export interface MenuVariantDTO {
  id: string;
  name: string;
  portionSize: string | null;
  pricePaise: number;
  priceSource: "swiggy_indexed" | "demo" | "confirmed";
  isDefault: boolean;
  isAvailable: boolean;
}

export interface MenuItemDTO {
  id: string;
  categoryId: string;
  displayName: string;
  description: string | null;
  pricePaise: number;
  priceSource: "swiggy_indexed" | "demo" | "confirmed";
  sourceUrl: string | null;
  dietaryClass: "veg";
  portionSize: string | null;
  isAvailable: boolean;
  imageRef: string | null;
  displayOrder: number;
  variants: MenuVariantDTO[];
}

export interface MenuCategoryDTO {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  displayOrder: number;
}

export interface CartItemDTO {
  id: string;
  menuItemId: string;
  variantId: string | null;
  displayName: string;
  variantName: string | null;
  portionSize: string | null;
  unitPricePaise: number;
  priceSource: string;
  quantity: number;
  lineTotalPaise: number;
  specialInstructions: string;
  addedByMemberId: string | null;
  addedByLabel: string;
  isAvailable: boolean;
}

export interface CancellationDTO {
  id: string;
  requestedQuantity: number;
  reasonCode: string;
  reasonNote: string;
  status: "pending" | "approved" | "rejected";
  decisionNote: string | null;
  reviewerName: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface OrderItemDTO {
  id: string;
  orderId: string;
  menuItemId: string;
  variantId: string | null;
  displayName: string;
  variantName: string | null;
  portionSize: string | null;
  unitPricePaise: number;
  priceSource: string;
  quantity: number;
  cancelledQuantity: number;
  effectiveQuantity: number;
  specialInstructions: string;
  status: OrderStatus;
  cancellations: CancellationDTO[];
}

export interface OrderDTO {
  id: string;
  roundNumber: number;
  status: OrderStatus;
  submittedByLabel: string;
  rejectionReason: string | null;
  approvedAt: string | null;
  createdAt: string;
  items: OrderItemDTO[];
}

export interface AssistanceCatalogueItemDTO {
  id: string;
  code: string;
  label: string;
  category: string;
  iconName: string;
  supportsQuantity: boolean;
  maxQuantity: number;
  isPriority: boolean;
}

export interface ServiceRequestDTO {
  id: string;
  requestCode: string;
  requestLabel: string;
  quantity: number;
  customNote: string;
  status: AssistanceStatus;
  isEscalated: boolean;
  escalatedAt: string | null;
  acknowledgedByName: string | null;
  createdAt: string;
  acknowledgedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
}

export interface CustomerSessionData {
  restaurant: {
    id: string;
    slug: string;
    name: string;
    legalName: string;
    tagline: string | null;
    primaryColor: string;
    accentColor: string;
    isPureVeg: boolean;
    branch: {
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
      showManagerContact: boolean;
      managerContactPhone: string | null;
      showBillingContact: boolean;
      billingContactPhone: string | null;
      allowAssistedOrdering: boolean;
    };
  };
  session: {
    id: string;
    status: SessionStatus;
    tableId: string;
    tableNumber: number;
    tableLabel: string;
    openedAt: string;
    finalBillRequestedAt: string | null;
    settledAt: string | null;
    closedAt: string | null;
    activeMembersCount: number;
  };
  member: {
    id: string;
    guestLabel: string;
    isAssisted: boolean;
    maskedPhone: string | null;
  } | null;
  cart: {
    id: string | null;
    version: number;
    subtotalPaise: number;
    itemCount: number;
    items: CartItemDTO[];
  };
  orders: OrderDTO[];
  assistanceCatalogue: AssistanceCatalogueItemDTO[];
  serviceRequests: ServiceRequestDTO[];
  bill: {
    id: string;
    billNumber: string;
    status: "open" | "final_requested" | "finalised" | "settled";
    subtotalPaise: number;
    discountPaise: number;
    taxPaise: number;
    totalPaise: number;
    taxRateBps: number;
    taxInclusive: boolean;
    finalisedAt: string | null;
    confirmedLines: Array<{
      orderItemId: string;
      orderId: string;
      displayName: string;
      variantName: string | null;
      unitPricePaise: number;
      quantity: number;
      cancelledQuantity: number;
      effectiveQuantity: number;
      lineTotalPaise: number;
    }>;
    pendingLines: Array<{
      orderItemId: string;
      displayName: string;
      variantName: string | null;
      unitPricePaise: number;
      quantity: number;
      lineTotalPaise: number;
    }>;
    pendingSubtotalPaise: number;
    settlement: {
      id: string;
      paymentMethod: string;
      amountPaise: number;
      referenceNote: string | null;
      recordedByName: string | null;
      settledAt: string;
    } | null;
  };
  menu: {
    categories: MenuCategoryDTO[];
    items: MenuItemDTO[];
  };
}
