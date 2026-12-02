import { cookies } from "next/headers";
import { getDb } from "@/lib/db";
import { sha256, signPayload, verifySignedPayload } from "@/lib/crypto";

export const CUSTOMER_COOKIE_NAME = "ta_customer_session";
export const STAFF_COOKIE_NAME = "ta_staff_session";

export interface CustomerCookiePayload {
  memberId: string;
  diningSessionId: string;
  restaurantId: string;
  memberToken: string;
  issuedAt: string;
}

export interface StaffCookiePayload {
  staffId: string;
  restaurantId: string;
  roleName: string;
  issuedAt: string;
}

export interface CustomerAuthContext {
  memberId: string;
  diningSessionId: string;
  restaurantId: string;
  restaurantSlug: string;
  tableId: string;
  tableNumber: number;
  tableLabel: string;
  sessionStatus: "open" | "final_bill_requested" | "settled" | "closed";
  guestLabel: string;
  maskedPhone: string | null;
  isAssisted: boolean;
}

export interface StaffAuthContext {
  staffId: string;
  restaurantId: string;
  username: string;
  displayName: string;
  roleName: "manager" | "billing" | "kitchen" | "waiter";
  roleDisplayName: string;
  permissions: Set<string>;
}

export class ApiAuthError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function createCustomerCookieValue(payload: CustomerCookiePayload): string {
  return signPayload(payload);
}

export function createStaffCookieValue(payload: StaffCookiePayload): string {
  return signPayload(payload);
}

export function cookieOptions(request?: Request, maxAgeSeconds = 60 * 60 * 12) {
  let isHttps = false;
  if (request) {
    const proto = request.headers.get("x-forwarded-proto");
    isHttps = proto ? proto.split(",")[0].trim() === "https" : request.url.startsWith("https://");
  } else {
    isHttps = process.env.VERCEL === "1";
  }
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: maxAgeSeconds,
    secure: isHttps && process.env.ALLOW_HTTP_COOKIES !== "1",
  };
}

export async function getCustomerContextFromCookie(
  rawCookie?: string
): Promise<CustomerAuthContext | null> {
  const tokenValue = rawCookie ?? (await cookies()).get(CUSTOMER_COOKIE_NAME)?.value;
  const payload = verifySignedPayload<CustomerCookiePayload>(tokenValue);
  if (!payload) return null;

  const db = await getDb();
  const tokenHash = sha256(payload.memberToken);
  const row = await db.queryOne<{
    member_id: string;
    dining_session_id: string;
    restaurant_id: string;
    guest_label: string;
    is_assisted: number;
    revoked_at: string | null;
    phone_number: string | null;
    session_status: "open" | "final_bill_requested" | "settled" | "closed";
    table_id: string;
    table_number: number;
    table_label: string;
    restaurant_slug: string;
  }>(
    `SELECT
      m.id AS member_id,
      m.dining_session_id,
      m.restaurant_id,
      m.guest_label,
      m.is_assisted,
      m.revoked_at,
      c.phone_number,
      ds.status AS session_status,
      ds.table_id,
      t.table_number,
      t.display_label AS table_label,
      r.slug AS restaurant_slug
    FROM dining_session_members m
    JOIN customer_contact_records c ON c.id = m.contact_record_id
    JOIN dining_sessions ds ON ds.id = m.dining_session_id
    JOIN tables t ON t.id = ds.table_id
    JOIN restaurants r ON r.id = m.restaurant_id
    WHERE m.id = ? AND m.dining_session_id = ? AND m.member_token_hash = ?`,
    [payload.memberId, payload.diningSessionId, tokenHash]
  );

  if (!row) return null;
  if (row.revoked_at && row.session_status !== "closed") return null;

  await db.execute(
    `UPDATE dining_session_members SET last_seen_at = datetime('now') WHERE id = ?`,
    [row.member_id]
  );

  const maskedPhone =
    row.phone_number && row.phone_number.length >= 4
      ? `+91 ••••••${row.phone_number.slice(-4)}`
      : null;

  return {
    memberId: row.member_id,
    diningSessionId: row.dining_session_id,
    restaurantId: row.restaurant_id,
    restaurantSlug: row.restaurant_slug,
    tableId: row.table_id,
    tableNumber: row.table_number,
    tableLabel: row.table_label,
    sessionStatus: row.session_status,
    guestLabel: row.guest_label,
    maskedPhone,
    isAssisted: row.is_assisted === 1,
  };
}

export async function requireActiveCustomer(
  allowSettledRead = false
): Promise<CustomerAuthContext> {
  const ctx = await getCustomerContextFromCookie();
  if (!ctx) {
    throw new ApiAuthError(401, "SESSION_REQUIRED", "Please scan your table QR code to continue.");
  }
  if (ctx.sessionStatus === "closed") {
    throw new ApiAuthError(
      403,
      "SESSION_CLOSED",
      "Your dining session has been closed. Scan the table QR again if you are starting a new visit."
    );
  }
  if (!allowSettledRead && ctx.sessionStatus === "settled") {
    throw new ApiAuthError(
      409,
      "SESSION_SETTLED",
      "This bill has already been settled. Please ask staff to reopen the table if you wish to order more."
    );
  }
  return ctx;
}

export async function getStaffContextFromCookie(
  rawCookie?: string
): Promise<StaffAuthContext | null> {
  const tokenValue = rawCookie ?? (await cookies()).get(STAFF_COOKIE_NAME)?.value;
  const payload = verifySignedPayload<StaffCookiePayload>(tokenValue);
  if (!payload) return null;

  const db = await getDb();
  const staff = await db.queryOne<{
    id: string;
    restaurant_id: string;
    username: string;
    display_name: string;
    is_active: number;
    role_id: string;
    role_name: "manager" | "billing" | "kitchen" | "waiter";
    role_display_name: string;
  }>(
    `SELECT sa.id, sa.restaurant_id, sa.username, sa.display_name, sa.is_active,
            r.id AS role_id, r.name AS role_name, r.display_name AS role_display_name
     FROM staff_accounts sa
     JOIN roles r ON r.id = sa.role_id
     WHERE sa.id = ? AND sa.restaurant_id = ?`,
    [payload.staffId, payload.restaurantId]
  );

  if (!staff || staff.is_active !== 1) return null;

  const perms = await db.queryAll<{ code: string }>(
    `SELECT p.code
     FROM role_permissions rp
     JOIN permissions p ON p.id = rp.permission_id
     WHERE rp.role_id = ?`,
    [staff.role_id]
  );

  return {
    staffId: staff.id,
    restaurantId: staff.restaurant_id,
    username: staff.username,
    displayName: staff.display_name,
    roleName: staff.role_name,
    roleDisplayName: staff.role_display_name,
    permissions: new Set(perms.map((p) => p.code)),
  };
}

export async function requireStaffPermission(permissionCode?: string): Promise<StaffAuthContext> {
  const staff = await getStaffContextFromCookie();
  if (!staff) {
    throw new ApiAuthError(401, "STAFF_AUTH_REQUIRED", "Staff authentication is required.");
  }
  if (permissionCode && !staff.permissions.has(permissionCode)) {
    throw new ApiAuthError(
      403,
      "FORBIDDEN",
      `Your role (${staff.roleDisplayName}) is not authorised for this action (${permissionCode}).`
    );
  }
  return staff;
}
