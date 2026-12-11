import { EventEmitter } from "events";

export type ClinicRealtimeEventType = "sync" | "chat" | "revoked";

export interface ClinicRealtimeEvent {
  type: ClinicRealtimeEventType;
  ts: number;
}

const globalForBus = globalThis as unknown as {
  __cabinetRealtimeBus?: EventEmitter;
};

function getBus(): EventEmitter {
  if (!globalForBus.__cabinetRealtimeBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(500);
    globalForBus.__cabinetRealtimeBus = emitter;
  }
  return globalForBus.__cabinetRealtimeBus;
}

export function emitClinicEvent(
  clinicId: number,
  type: ClinicRealtimeEventType = "sync"
) {
  if (!Number.isFinite(clinicId) || clinicId <= 0) return;
  const bus = getBus();
  const payload: ClinicRealtimeEvent = { type, ts: Date.now() };
  bus.emit(`clinic:${clinicId}`, payload);
}

export function subscribeClinicEvents(
  clinicId: number,
  listener: (event: ClinicRealtimeEvent) => void
): () => void {
  const bus = getBus();
  const channel = `clinic:${clinicId}`;
  bus.on(channel, listener);
  return () => {
    bus.off(channel, listener);
  };
}
