const express = require('express');
const crypto = require('crypto');
const mongoose = require('mongoose');
const Parcel = require('../models/Parcel');
const Hub = require('../models/Hub');
const Customer = require('../models/Customer');
const authGuard = require('../middleware/authGuard');
const authorize = require('../middleware/authorize');
const validateParcel = require('../middleware/validateParcel');
const parcelEvents = require('../events/parcelEvents');
const {
  cache,
  CACHE_KEYS,
  invalidateParcelTrackCache,
} = require('../services/cacheService');

const router = express.Router();

const FLOW = ['booked', 'in-transit', 'out-for-delivery', 'delivered'];

function generateTrackingId() {
  const timePart = String(Date.now()).slice(-6);
  const randPart = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SP-${timePart}-${randPart}`;
}

function buildParcelLookupQuery(idParam) {
  const raw = String(idParam || '').trim();
  if (mongoose.isValidObjectId(raw)) {
    return { _id: raw };
  }
  return { trackingId: raw.toUpperCase() };
}

// POST /api/v1/parcels - Book a new parcel (Customer only, validated before DB call)
router.post('/', authGuard, authorize('customer'), validateParcel, async (req, res, next) => {
  try {
    const startNs = process.hrtime.bigint();
    const { originHubId, destinationCity, weightKg, serviceType } = req.body;

    if (!mongoose.isValidObjectId(originHubId)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid originHubId format.',
      });
    }

    const hub = await Hub.findById(originHubId);
    if (!hub || !hub.isOperational) {
      return res.status(400).json({
        success: false,
        message: !hub
          ? 'Selected origin hub does not exist.'
          : 'Selected origin hub is currently not operational.',
      });
    }

    const numericWeight = Number(weightKg);
    const charge = Parcel.calculateCharge(numericWeight, serviceType);
    const trackingId = generateTrackingId();

    const parcel = await Parcel.create({
      trackingId,
      customerId: req.user.id,
      originHubId: hub._id,
      destinationCity,
      weightKg: numericWeight,
      serviceType,
      charge,
      status: 'booked',
      lastUpdatedBy: req.user.id,
    });

    await parcel.populate('originHubId', 'name city pincode');

    const customer = await Customer.findById(req.user.id).select('email').lean();
    parcelEvents.emit('parcel-booked', {
      trackingId: parcel.trackingId,
      destinationCity: parcel.destinationCity,
      email: customer?.email || 'unknown@swiftparcel.in',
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

// GET /api/v1/parcels/my - List logged-in customer's parcels (Customer)
router.get('/my', authGuard, authorize('customer'), async (req, res, next) => {
  try {
    const parcels = await Parcel.find({ customerId: req.user.id })
      .populate('originHubId', 'name city')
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

// PATCH /api/v1/parcels/:id/cancel - Owner only (403 if not the owner)
router.patch('/:id/cancel', authGuard, async (req, res, next) => {
  try {
    const parcel = await Parcel.findOne(buildParcelLookupQuery(req.params.id));

    if (!parcel) {
      return res.status(404).json({
        success: false,
        message: 'Parcel not found.',
      });
    }

    if (String(parcel.customerId) !== String(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: you can only cancel your own parcels.',
      });
    }

    if (parcel.status !== 'booked') {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel parcel because its status is already "${parcel.status}".`,
      });
    }

    parcel.status = 'cancelled';
    parcel.lastUpdatedBy = req.user.id;
    await parcel.save();
    await parcel.populate('originHubId', 'name city pincode');

    invalidateParcelTrackCache(parcel.trackingId);

    parcelEvents.emit('parcel:cancelled', {
      trackingId: parcel.trackingId,
      customerId: req.user.id,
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

// GET /api/v1/parcels - List all parcels (Agent only)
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

// PATCH /api/v1/parcels/:id/status - Move parcel to next or specified status (Agent only)
router.patch('/:id/status', authGuard, authorize('agent'), async (req, res, next) => {
  try {
    const { status, version } = req.body || {};

    const parcel = await Parcel.findOne(buildParcelLookupQuery(req.params.id));
    if (!parcel) {
      return res.status(404).json({
        success: false,
        message: 'Parcel not found.',
      });
    }

    if (version !== undefined && Number(version) !== parcel.__v) {
      return res.status(409).json({
        success: false,
        message:
          'Conflict: this parcel was updated by another agent since you loaded it. Refreshing latest data.',
        currentStatus: parcel.status,
        currentVersion: parcel.__v,
      });
    }

    const currentIndex = FLOW.indexOf(parcel.status);
    if (currentIndex === -1 || currentIndex === FLOW.length - 1) {
      return res.status(400).json({
        success: false,
        message: `Parcel is already "${parcel.status}" and cannot be transitioned further.`,
      });
    }

    const nextStatus = status !== undefined ? status : FLOW[currentIndex + 1];
    const newIndex = FLOW.indexOf(nextStatus);
    if (newIndex !== currentIndex + 1) {
      return res.status(400).json({
        success: false,
        message: `Invalid status transition from "${parcel.status}" to "${nextStatus}". Allowed order: ${FLOW.join(' -> ')}.`,
      });
    }

    const previousStatus = parcel.status;
    parcel.status = nextStatus;
    parcel.lastUpdatedBy = req.user.id;
    await parcel.save();

    await parcel.populate('customerId', 'name email phone');
    await parcel.populate('originHubId', 'name city pincode');

    invalidateParcelTrackCache(parcel.trackingId);

    parcelEvents.emit('parcel:statusUpdated', {
      trackingId: parcel.trackingId,
      previousStatus,
      newStatus: parcel.status,
      agentId: req.user.id,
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
