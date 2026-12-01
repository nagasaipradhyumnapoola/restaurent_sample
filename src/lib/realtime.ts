import { EventEmitter } from "node:events";

export type RealtimeEventType =
  | "cart_updated"
  | "order_updated"
  | "assistance_updated"
  | "cancellation_updated"
  | "bill_updated"
  | "session_updated"
  | "menu_updated"
  | "settings_updated";

export interface RealtimeMessage {
  type: RealtimeEventType;
  restaurantId: string;
  diningSessionId?: string;
  timestamp: string;
  detail?: Record<string, unknown>;
}

const globalForBus = globalThis as unknown as {
  __taEventBus?: EventEmitter;
};

function getBus(): EventEmitter {
  if (!globalForBus.__taEventBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(200);
    globalForBus.__taEventBus = emitter;
  }
  return globalForBus.__taEventBus;
}

export function publishRealtimeEvent(event: Omit<RealtimeMessage, "timestamp">): void {
  const payload: RealtimeMessage = {
    ...event,
    timestamp: new Date().toISOString(),
  };
  const bus = getBus();
  bus.emit(`restaurant:${event.restaurantId}`, payload);
  if (event.diningSessionId) {
    bus.emit(`session:${event.diningSessionId}`, payload);
  }
}

export function subscribeSessionEvents(
  diningSessionId: string,
  handler: (msg: RealtimeMessage) => void
): () => void {
  const bus = getBus();
  const channel = `session:${diningSessionId}`;
  bus.on(channel, handler);
  return () => bus.off(channel, handler);
}

export function subscribeRestaurantEvents(
  restaurantId: string,
  handler: (msg: RealtimeMessage) => void
): () => void {
  const bus = getBus();
  const channel = `restaurant:${restaurantId}`;
  bus.on(channel, handler);
  return () => bus.off(channel, handler);
}
