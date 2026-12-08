/**
 * Validates POST /api/v1/parcels request body before any database call.
 */
function validateParcel(req, res, next) {
  const { originHubId, destinationCity, weightKg, serviceType } = req.body || {};

  if (!originHubId || typeof originHubId !== 'string' || originHubId.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'originHubId is required.',
    });
  }

  if (typeof destinationCity !== 'string' || destinationCity.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: 'destinationCity must be a non-empty string.',
    });
  }

  const parsedWeight = typeof weightKg === 'number' ? weightKg : Number(weightKg);
  if (
    weightKg === undefined ||
    weightKg === null ||
    weightKg === '' ||
    typeof weightKg === 'boolean' ||
    Number.isNaN(parsedWeight) ||
    !Number.isFinite(parsedWeight) ||
    parsedWeight <= 0
  ) {
    return res.status(400).json({
      success: false,
      message: 'weightKg must be a valid positive number.',
    });
  }

  const allowedServiceTypes = ['standard', 'express'];
  if (!allowedServiceTypes.includes(serviceType)) {
    return res.status(400).json({
      success: false,
      message: 'serviceType must be either "standard" or "express".',
    });
  }

  return next();
}

module.exports = validateParcel;
