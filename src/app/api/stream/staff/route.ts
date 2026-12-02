import { getStaffContextFromCookie } from "@/lib/auth";
import { subscribeRestaurantEvents } from "@/lib/realtime";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request: Request) {
  const staff = await getStaffContextFromCookie();
  if (!staff) {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream({
    start(controller) {
      const send = (event: string, data: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
          );
        } catch {
          // stream closed
        }
      };

      send("connected", { restaurantId: staff.restaurantId, role: staff.roleName });

      const unsub = subscribeRestaurantEvents(staff.restaurantId, (msg) => {
        send("update", msg);
      });

      const heartbeat = setInterval(() => {
        send("ping", { t: Date.now() });
      }, 20_000);

      cleanup = () => {
        clearInterval(heartbeat);
        unsub();
      };

      request.signal.addEventListener("abort", () => {
        cleanup?.();
        try {
          controller.close();
        } catch {
          // ignore
        }
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
