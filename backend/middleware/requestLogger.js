/**
 * Global request logger middleware applied to every incoming HTTP request.
 * Logs [METHOD] [PATH] [STATUS] [RESPONSE-TIME ms] on response finish.
 */
function requestLogger(req, res, next) {
  const startNs = process.hrtime.bigint();

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    console.log(
      `[${req.method}] [${req.originalUrl}] [${res.statusCode}] [${durationMs.toFixed(2)} ms]`
    );
  });

  next();
}

module.exports = requestLogger;
