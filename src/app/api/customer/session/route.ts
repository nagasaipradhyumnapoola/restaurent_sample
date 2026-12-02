import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  CUSTOMER_COOKIE_NAME,
  getCustomerContextFromCookie,
} from "@/lib/auth";
import { handleApiError, jsonError, jsonOk } from "@/lib/http";
import {
  getCustomerSessionSnapshot,
  getMenuForRestaurant,
} from "@/lib/services/table-state";

export async function GET() {
  try {
    const ctx = await getCustomerContextFromCookie();
    if (!ctx) {
      return jsonError(401, "SESSION_REQUIRED", "No active table session found.");
    }
    if (ctx.sessionStatus === "closed") {
      return jsonError(403, "SESSION_CLOSED", "This dining session has been closed.");
    }

    const db = await getDb();
    const snapshot = await getCustomerSessionSnapshot(db, ctx.diningSessionId, ctx.memberId);
    if (!snapshot) {
      return jsonError(404, "SESSION_NOT_FOUND", "Dining session no longer exists.");
    }

    const menu = await getMenuForRestaurant(db, ctx.restaurantId);
    return jsonOk({
      ...snapshot,
      menu,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  const response = NextResponse.json({ left: true });
  response.cookies.delete(CUSTOMER_COOKIE_NAME);
  return response;
}
