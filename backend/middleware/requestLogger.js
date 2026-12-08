/**
 * Global request logger middleware applied to every incoming HTTP request.
 * Logs timestamp, HTTP method, URL, status code, and execution duration in ms.
 */
function requestLogger(req, res, next) {
  const startNs = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    const timestamp = new Date().toISOString();
    console.log(
      `[${timestamp}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs.toFixed(2)} ms)`
    );
  });

  next();
}

module.exports = requestLogger;
