const parcelEvents = require('../events/parcelEvents');

/**
 * Registers event listeners once at server startup.
 * Simulates an asynchronous 2-second SMS notification without blocking HTTP responses.
 */
parcelEvents.on('parcel-booked', async ({ trackingId, destinationCity, email }) => {
  const startTime = Date.now();
  const startIso = new Date(startTime).toISOString();
  console.log(
    `[NOTIFY] start [${startIso}] trackingId=${trackingId} destinationCity=${destinationCity} email=${email}`
  );

  try {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const doneTime = Date.now();
    const doneIso = new Date(doneTime).toISOString();
    const durationMs = doneTime - startTime;

    console.log(
      `[NOTIFY] done [${doneIso}] trackingId=${trackingId} destinationCity=${destinationCity} email=${email} (${durationMs} ms)`
    );

    parcelEvents.recordLog({
      event: 'parcel-booked',
      trackingId,
      destinationCity,
      email,
      startedAt: startIso,
      processedAt: doneIso,
      backgroundDurationMs: durationMs,
      action: `Simulated SMS notification sent to ${email} for ${trackingId} (${destinationCity})`,
    });
  } catch (err) {
    console.error(`[NOTIFY] error [${new Date().toISOString()}] trackingId=${trackingId}:`, err.message);
  }
});

module.exports = parcelEvents;
