const EventEmitter = require('events');

/**
 * Custom EventEmitter subclass for asynchronous, non-blocking parcel events.
 * Exported as a single shared instance across the backend process.
 */
class ParcelEventEmitter extends EventEmitter {
  constructor() {
    super();
    this.eventLog = [];
  }

  recordLog(entry) {
    this.eventLog.unshift(entry);
    if (this.eventLog.length > 50) {
      this.eventLog.length = 50;
    }
  }

  getRecentLogs() {
    return this.eventLog;
  }
}

const parcelEvents = new ParcelEventEmitter();

module.exports = parcelEvents;
