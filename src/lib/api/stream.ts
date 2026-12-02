import { getCustomerContextFromCookie, getStaffContextFromCookie } from "@/lib/auth";
import { subscribeRestaurantEvents, subscribeSessionEvents } from "@/lib/realtime";

export async function handleSessionStream(request: Request) {
  const ctx = await getCustomerContextFromCookie();
  if (!ctx) {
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

      send("connected", { diningSessionId: ctx.diningSessionId });

      const unsub = subscribeSessionEvents(ctx.diningSessionId, (msg) => {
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

export async function handleStaffStream(request: Request) {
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
