const EventEmitter = require('events');

/**
 * Custom EventEmitter for asynchronous, non-blocking parcel background tasks
 * (dispatch notifications, audit logging, and analytics recording).
 */
class ParcelEventEmitter extends EventEmitter {
  constructor() {
    super();
    this.eventLog = [];
    this.registerListeners();
  }

  recordLog(entry) {
    this.eventLog.unshift(entry);
    if (this.eventLog.length > 50) {
      this.eventLog.length = 50;
    }
  }

  registerListeners() {
    this.on('parcel:booked', (payload) => {
      // Defer background simulation onto next event-loop tick so HTTP response is never blocked
      setImmediate(async () => {
        const startMs = Date.now();
        await new Promise((resolve) => setTimeout(resolve, 40));
        const entry = {
          event: 'parcel:booked',
          trackingId: payload.trackingId,
          customerId: payload.customerId,
          charge: payload.charge,
          serviceType: payload.serviceType,
          queuedAt: payload.queuedAt,
          processedAt: new Date().toISOString(),
          backgroundDurationMs: Date.now() - startMs,
          action: `Dispatched booking confirmation & SMS alert for ${payload.trackingId}`,
        };
        this.recordLog(entry);
        console.log(`[EventEmitter] ${entry.action} (async ${entry.backgroundDurationMs}ms)`);
      });
    });

    this.on('parcel:statusUpdated', (payload) => {
      setImmediate(async () => {
        const startMs = Date.now();
        await new Promise((resolve) => setTimeout(resolve, 35));
        const entry = {
          event: 'parcel:statusUpdated',
          trackingId: payload.trackingId,
          previousStatus: payload.previousStatus,
          newStatus: payload.newStatus,
          updatedBy: payload.agentId || payload.agentEmail,
          queuedAt: payload.queuedAt,
          processedAt: new Date().toISOString(),
          backgroundDurationMs: Date.now() - startMs,
          action: `Notified customer of ${payload.trackingId}: ${payload.previousStatus} -> ${payload.newStatus}`,
        };
        this.recordLog(entry);
        console.log(`[EventEmitter] ${entry.action} (async ${entry.backgroundDurationMs}ms)`);
      });
    });

    this.on('parcel:cancelled', (payload) => {
      setImmediate(async () => {
        const startMs = Date.now();
        await new Promise((resolve) => setTimeout(resolve, 30));
        const entry = {
          event: 'parcel:cancelled',
          trackingId: payload.trackingId,
          customerId: payload.customerId,
          queuedAt: payload.queuedAt,
          processedAt: new Date().toISOString(),
          backgroundDurationMs: Date.now() - startMs,
          action: `Initiated refund & cancellation notice for ${payload.trackingId}`,
        };
        this.recordLog(entry);
        console.log(`[EventEmitter] ${entry.action} (async ${entry.backgroundDurationMs}ms)`);
      });
    });
  }

  getRecentLogs() {
    return this.eventLog;
  }
}

const parcelEvents = new ParcelEventEmitter();

module.exports = parcelEvents;
