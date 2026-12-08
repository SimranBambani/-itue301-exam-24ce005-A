const express = require('express');
const crypto = require('crypto');
const Parcel = require('../models/Parcel');
const Hub = require('../models/Hub');
const authGuard = require('../middleware/authGuard');
const authorize = require('../middleware/authorize');
const parcelEvents = require('../events/parcelEvents');
const {
  cache,
  CACHE_KEYS,
  invalidateParcelTrackCache,
} = require('../services/cacheService');

const router = express.Router();

function generateTrackingId() {
  const timePart = String(Date.now()).slice(-6);
  const randPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SP-${timePart}-${randPart}`;
}

// POST /api/v1/parcels - Book a new parcel (protected)
router.post('/', authGuard, async (req, res, next) => {
  try {
    const startNs = process.hrtime.bigint();
    const { originHubId, destinationCity, weightKg, serviceType } = req.body;

    if (!originHubId) {
      return res.status(400).json({
        success: false,
        message: 'Origin hub is required.',
      });
    }

    const hub = await Hub.findById(originHubId);
    if (!hub) {
      return res.status(404).json({
        success: false,
        message: 'Selected origin hub was not found.',
      });
    }

    if (!hub.isOperational) {
      return res.status(400).json({
        success: false,
        message: 'Selected origin hub is currently not operational.',
      });
    }

    const numericWeight = Number(weightKg);
    if (Number.isNaN(numericWeight)) {
      return res.status(400).json({
        success: false,
        message: 'Weight must be a valid number.',
      });
    }

    const charge = Parcel.calculateCharge(numericWeight, serviceType);
    const trackingId = generateTrackingId();

    const parcel = await Parcel.create({
      trackingId,
      customerId: req.user._id,
      originHubId: hub._id,
      destinationCity,
      weightKg: numericWeight,
      serviceType,
      charge,
      status: 'booked',
      lastUpdatedBy: req.user._id,
    });

    await parcel.populate('originHubId', 'name city pincode');

    // Emit asynchronous background event without blocking HTTP response
    parcelEvents.emit('parcel:booked', {
      trackingId: parcel.trackingId,
      customerEmail: req.user.email,
      charge: parcel.charge,
      serviceType: parcel.serviceType,
      queuedAt: new Date().toISOString(),
    });

    const responseMs = Number(process.hrtime.bigint() - startNs) / 1e6;

    return res.status(201).json({
      success: true,
      message: 'Parcel booked successfully',
      responseMs: Number(responseMs.toFixed(3)),
      data: parcel,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/parcels/my - Get logged-in customer's parcels (protected)
router.get('/my', authGuard, async (req, res, next) => {
  try {
    const parcels = await Parcel.find({ customerId: req.user._id })
      .populate('originHubId', 'name city pincode')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: parcels.length,
      data: parcels,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/parcels/track/:trackingId - Public tracking lookup (cached)
router.get('/track/:trackingId', async (req, res, next) => {
  try {
    const startNs = process.hrtime.bigint();
    const trackingId = req.params.trackingId.toUpperCase().trim();
    const cacheKey = `${CACHE_KEYS.PARCEL_TRACK_PREFIX}${trackingId}`;

    const cached = cache.get(cacheKey);
    if (cached) {
      const lookupMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      res.set('X-Cache', 'HIT');
      return res.status(200).json({
        success: true,
        cacheStatus: 'HIT',
        lookupMs: Number(lookupMs.toFixed(3)),
        data: cached,
      });
    }

    const parcel = await Parcel.findOne({ trackingId })
      .populate('originHubId', 'name city pincode')
      .select('trackingId destinationCity weightKg serviceType charge status originHubId updatedAt createdAt')
      .lean();

    if (!parcel) {
      return res.status(404).json({
        success: false,
        message: `No parcel found with tracking ID ${trackingId}.`,
      });
    }

    cache.set(cacheKey, parcel, 30);
    const lookupMs = Number(process.hrtime.bigint() - startNs) / 1e6;
    res.set('X-Cache', 'MISS');

    return res.status(200).json({
      success: true,
      cacheStatus: 'MISS',
      lookupMs: Number(lookupMs.toFixed(3)),
      data: parcel,
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/parcels/:trackingId/cancel - Customer cancels own booked parcel (protected)
router.patch('/:trackingId/cancel', authGuard, async (req, res, next) => {
  try {
    const trackingId = req.params.trackingId.toUpperCase().trim();
    const parcel = await Parcel.findOne({ trackingId });

    if (!parcel) {
      return res.status(404).json({
        success: false,
        message: 'Parcel not found.',
      });
    }

    if (String(parcel.customerId) !== String(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'You can only cancel your own parcels.',
      });
    }

    if (parcel.status !== 'booked') {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel parcel because its status is already "${parcel.status}".`,
      });
    }

    parcel.status = 'cancelled';
    parcel.lastUpdatedBy = req.user._id;
    await parcel.save();
    await parcel.populate('originHubId', 'name city pincode');

    invalidateParcelTrackCache(trackingId);

    parcelEvents.emit('parcel:cancelled', {
      trackingId: parcel.trackingId,
      customerEmail: req.user.email,
      queuedAt: new Date().toISOString(),
    });

    return res.status(200).json({
      success: true,
      message: 'Parcel cancelled successfully',
      data: parcel,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/parcels - List all parcels (agent role required)
router.get('/', authGuard, authorize('agent'), async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.status && req.query.status !== 'all') {
      filter.status = req.query.status;
    }
    if (req.query.search) {
      const q = req.query.search.trim();
      filter.$or = [
        { trackingId: { $regex: q, $options: 'i' } },
        { destinationCity: { $regex: q, $options: 'i' } },
      ];
    }

    const parcels = await Parcel.find(filter)
      .populate('customerId', 'name email phone')
      .populate('originHubId', 'name city pincode')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: parcels.length,
      data: parcels,
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/parcels/:trackingId/status - Update parcel status (agent role required)
router.patch('/:trackingId/status', authGuard, authorize('agent'), async (req, res, next) => {
  try {
    const trackingId = req.params.trackingId.toUpperCase().trim();
    const { status, version } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'New status is required.',
      });
    }

    const parcel = await Parcel.findOne({ trackingId });
    if (!parcel) {
      return res.status(404).json({
        success: false,
        message: 'Parcel not found.',
      });
    }

    // Optimistic concurrency guard: prevents agents from silently overwriting each other's updates
    if (version !== undefined && Number(version) !== parcel.__v) {
      return res.status(409).json({
        success: false,
        message:
          'Conflict: this parcel was updated by another agent since you loaded it. Refreshing latest data.',
        currentStatus: parcel.status,
        currentVersion: parcel.__v,
      });
    }

    if (parcel.status === 'cancelled' || parcel.status === 'delivered') {
      return res.status(400).json({
        success: false,
        message: `Parcel is already "${parcel.status}" and cannot be transitioned further.`,
      });
    }

    const previousStatus = parcel.status;
    parcel.status = status;
    parcel.lastUpdatedBy = req.user._id;
    await parcel.save();

    await parcel.populate('customerId', 'name email phone');
    await parcel.populate('originHubId', 'name city pincode');

    invalidateParcelTrackCache(trackingId);

    parcelEvents.emit('parcel:statusUpdated', {
      trackingId: parcel.trackingId,
      previousStatus,
      newStatus: parcel.status,
      agentEmail: req.user.email,
      queuedAt: new Date().toISOString(),
    });

    return res.status(200).json({
      success: true,
      message: `Parcel status updated to ${parcel.status}`,
      data: parcel,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
