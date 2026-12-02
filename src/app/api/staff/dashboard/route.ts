import { getDb } from "@/lib/db";
import { requireStaffPermission } from "@/lib/auth";
import { handleApiError, jsonOk } from "@/lib/http";
import { getStaffDashboardSnapshot } from "@/lib/services/table-state";

export async function GET() {
  try {
    const staff = await requireStaffPermission();
    const db = await getDb();
    const snapshot = await getStaffDashboardSnapshot(db, staff.restaurantId);
    return jsonOk({
      staff: {
        id: staff.staffId,
        username: staff.username,
        displayName: staff.displayName,
        roleName: staff.roleName,
        roleDisplayName: staff.roleDisplayName,
        permissions: Array.from(staff.permissions),
      },
      ...snapshot,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
