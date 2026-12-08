const NodeCache = require('node-cache');

const ttlSeconds = Number(process.env.CACHE_TTL_SECONDS) || 60;

/**
 * In-memory cache using node-cache for frequently read data (e.g. hubs, tracking lookups).
 */
const cache = new NodeCache({
  stdTTL: ttlSeconds,
  checkperiod: Math.max(10, Math.floor(ttlSeconds / 2)),
  useClones: true,
});

const CACHE_KEYS = {
  HUBS_ALL: 'hubs:all',
  HUBS_OPERATIONAL: 'hubs:operational',
  PARCEL_TRACK_PREFIX: 'parcel:track:',
};

function invalidateHubCache() {
  cache.del([CACHE_KEYS.HUBS_ALL, CACHE_KEYS.HUBS_OPERATIONAL]);
}

function invalidateParcelTrackCache(trackingId) {
  if (trackingId) {
    cache.del(`${CACHE_KEYS.PARCEL_TRACK_PREFIX}${trackingId.toUpperCase()}`);
  }
}

module.exports = {
  cache,
  CACHE_KEYS,
  invalidateHubCache,
  invalidateParcelTrackCache,
};
