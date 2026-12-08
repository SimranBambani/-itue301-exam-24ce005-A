const express = require('express');
const mongoose = require('mongoose');
const authGuard = require('../middleware/authGuard');
const { cache } = require('../services/cacheService');
const parcelEvents = require('../events/parcelEvents');

const router = express.Router();

// GET /api/v1/health
router.get('/health', (_req, res) => {
  const dbStates = ['disconnected', 'connected', 'connecting', 'disconnecting'];
  res.status(200).json({
    success: true,
    service: 'SwiftParcel API',
    database: dbStates[mongoose.connection.readyState] || 'unknown',
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// GET /api/v1/system/metrics (protected)
router.get('/system/metrics', authGuard, (_req, res) => {
  res.status(200).json({
    success: true,
    cacheStats: cache.getStats(),
    cacheKeys: cache.keys(),
    recentAsyncEvents: parcelEvents.getRecentLogs(),
  });
});

module.exports = router;
