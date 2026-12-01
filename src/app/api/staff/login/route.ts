import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  cookieOptions,
  createStaffCookieValue,
  STAFF_COOKIE_NAME,
} from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";
import { getClientIp, handleApiError, jsonError } from "@/lib/http";
import { checkRateLimit } from "@/lib/rate-limit";
import { StaffLoginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`staff-login:${ip}`, 15, 60_000);
    if (!rate.allowed) {
      return jsonError(429, "RATE_LIMITED", "Too many login attempts. Please wait a minute.");
    }

    const body = await request.json().catch(() => null);
    const parsed = StaffLoginSchema.safeParse(body);
    if (!parsed.success) {
      return jsonError(400, "VALIDATION_ERROR", "Username and password are required.");
    }

    const db = getDb();
    const staff = db
      .prepare(
        `SELECT sa.id, sa.restaurant_id, sa.username, sa.display_name, sa.password_hash, sa.is_active,
                r.name AS role_name, r.display_name AS role_display_name
         FROM staff_accounts sa
         JOIN roles r ON r.id = sa.role_id
         WHERE sa.username = ?`
      )
      .get(parsed.data.username) as
      | {
          id: string;
          restaurant_id: string;
          username: string;
          display_name: string;
          password_hash: string;
          is_active: number;
          role_name: string;
          role_display_name: string;
        }
      | undefined;

    if (!staff || staff.is_active !== 1 || !verifyPassword(parsed.data.password, staff.password_hash)) {
      return jsonError(401, "INVALID_CREDENTIALS", "Invalid staff username or password.");
    }

    const cookieVal = createStaffCookieValue({
      staffId: staff.id,
      restaurantId: staff.restaurant_id,
      roleName: staff.role_name,
      issuedAt: new Date().toISOString(),
    });

    const response = NextResponse.json({
      authenticated: true,
      staff: {
        id: staff.id,
        username: staff.username,
        displayName: staff.display_name,
        roleName: staff.role_name,
        roleDisplayName: staff.role_display_name,
      },
    });
    response.cookies.set(STAFF_COOKIE_NAME, cookieVal, cookieOptions());
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
