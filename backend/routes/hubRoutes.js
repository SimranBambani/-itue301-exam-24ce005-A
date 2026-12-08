const express = require('express');
const Hub = require('../models/Hub');
const authGuard = require('../middleware/authGuard');
const authorize = require('../middleware/authorize');
const { cache, CACHE_KEYS, invalidateHubCache } = require('../services/cacheService');

const router = express.Router();

// GET /api/v1/hubs (Public, cached with node-cache)
router.get('/', async (req, res, next) => {
  try {
    const startNs = process.hrtime.bigint();
    const operationalOnly = req.query.operational === 'true';
    const cacheKey = operationalOnly ? CACHE_KEYS.HUBS_OPERATIONAL : CACHE_KEYS.HUBS_ALL;

    const cachedHubs = cache.get(cacheKey);
    if (cachedHubs) {
      const lookupMs = Number(process.hrtime.bigint() - startNs) / 1e6;
      res.set('X-Cache', 'HIT');
      res.set('X-Lookup-Ms', lookupMs.toFixed(3));
      return res.status(200).json({
        success: true,
        cacheStatus: 'HIT',
        lookupMs: Number(lookupMs.toFixed(3)),
        count: cachedHubs.length,
        data: cachedHubs,
      });
    }

    const filter = operationalOnly ? { isOperational: true } : {};
    const hubs = await Hub.find(filter).sort({ city: 1, name: 1 }).lean();

    cache.set(cacheKey, hubs);
    const lookupMs = Number(process.hrtime.bigint() - startNs) / 1e6;

    res.set('X-Cache', 'MISS');
    res.set('X-Lookup-Ms', lookupMs.toFixed(3));
    return res.status(200).json({
      success: true,
      cacheStatus: 'MISS',
      lookupMs: Number(lookupMs.toFixed(3)),
      count: hubs.length,
      data: hubs,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/hubs (admin only)
router.post('/', authGuard, authorize('admin'), async (req, res, next) => {
  try {
    const { name, city, pincode, isOperational } = req.body;
    const hub = await Hub.create({
      name,
      city,
      pincode,
      isOperational: isOperational !== undefined ? isOperational : true,
    });

    invalidateHubCache();

    return res.status(201).json({
      success: true,
      message: 'Hub created successfully',
      data: hub,
    });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/v1/hubs/:id (Agent toggles isOperational; invalidates cache)
router.patch('/:id', authGuard, authorize('agent', 'admin'), async (req, res, next) => {
  try {
    const hub = await Hub.findById(req.params.id);
    if (!hub) {
      return res.status(404).json({
        success: false,
        message: 'Hub not found.',
      });
    }

    if (req.body.name !== undefined) hub.name = req.body.name;
    if (req.body.city !== undefined) hub.city = req.body.city;
    if (req.body.pincode !== undefined) hub.pincode = req.body.pincode;

    if (req.body.isOperational !== undefined) {
      hub.isOperational = Boolean(req.body.isOperational);
    } else if (
      req.body.name === undefined &&
      req.body.city === undefined &&
      req.body.pincode === undefined
    ) {
      hub.isOperational = !hub.isOperational;
    }

    await hub.save();
    invalidateHubCache();

    return res.status(200).json({
      success: true,
      message: `Hub "${hub.name}" isOperational set to ${hub.isOperational}`,
      data: hub,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
