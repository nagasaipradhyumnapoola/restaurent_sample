import {
  handleAssistanceCreate,
  handleAssistanceWithdraw,
  handleBillRequestFinal,
  handleCartClear,
  handleCartUpsert,
  handleCustomerCancellationCreate,
  handleCustomerJoin,
  handleCustomerSessionDelete,
  handleCustomerSessionGet,
  handleOrderSubmit,
} from "@/lib/api/customer";
import { handlePublicOverview, handlePublicTableLookup } from "@/lib/api/public";
import {
  handleStaffAssistanceAction,
  handleStaffAssistedOrder,
  handleStaffBillAction,
  handleStaffCancellationDecision,
  handleStaffCancellationRequest,
  handleStaffConfig,
  handleStaffDashboard,
  handleStaffLogin,
  handleStaffLogout,
  handleStaffOrderAction,
  handleStaffQr,
  handleStaffSessions,
} from "@/lib/api/staff";
import { handleSessionStream, handleStaffStream } from "@/lib/api/stream";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const route = slug.join("/");

  if (route === "public/overview") return handlePublicOverview();
  if (route === "public/table") return handlePublicTableLookup(request);
  if (route === "customer/session") return handleCustomerSessionGet();
  if (route === "staff/dashboard") return handleStaffDashboard();
  if (route === "staff/qr") return handleStaffQr(request);
  if (route === "stream/session") return handleSessionStream(request);
  if (route === "stream/staff") return handleStaffStream(request);

  return jsonError(404, "NOT_FOUND", `Unknown GET route: /api/${route}`);
}

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const route = slug.join("/");

  if (route === "customer/join") return handleCustomerJoin(request);
  if (route === "cart/items") return handleCartUpsert(request);
  if (route === "orders") return handleOrderSubmit(request);
  if (route === "cancellations") return handleCustomerCancellationCreate(request);
  if (route === "assistance") return handleAssistanceCreate(request);
  if (route === "bill/request-final") return handleBillRequestFinal(request);

  if (route === "staff/login") return handleStaffLogin(request);
  if (route === "staff/logout") return handleStaffLogout();
  if (route === "staff/sessions") return handleStaffSessions(request);
  if (route === "staff/orders/assisted") return handleStaffAssistedOrder(request);
  if (route === "staff/cancellations") return handleStaffCancellationRequest(request);
  if (route === "staff/config") return handleStaffConfig(request);

  // Parameterized POST routes
  if (slug.length === 4 && slug[0] === "staff" && slug[1] === "orders" && slug[3] === "action") {
    return handleStaffOrderAction(request, slug[2]);
  }
  if (
    slug.length === 4 &&
    slug[0] === "staff" &&
    slug[1] === "cancellations" &&
    slug[3] === "decision"
  ) {
    return handleStaffCancellationDecision(request, slug[2]);
  }
  if (
    slug.length === 4 &&
    slug[0] === "staff" &&
    slug[1] === "assistance" &&
    slug[3] === "action"
  ) {
    return handleStaffAssistanceAction(request, slug[2]);
  }
  if (slug.length === 4 && slug[0] === "staff" && slug[1] === "bill" && slug[3] === "action") {
    return handleStaffBillAction(request, slug[2]);
  }

  return jsonError(404, "NOT_FOUND", `Unknown POST route: /api/${route}`);
}

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  if (slug.length === 2 && slug[0] === "assistance") {
    return handleAssistanceWithdraw(slug[1]);
  }
  return jsonError(404, "NOT_FOUND", `Unknown PATCH route: /api/${slug.join("/")}`);
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const route = slug.join("/");
  if (route === "customer/session") return handleCustomerSessionDelete();
  if (route === "cart/items") return handleCartClear();
  return jsonError(404, "NOT_FOUND", `Unknown DELETE route: /api/${route}`);
}
