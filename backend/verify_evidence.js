const http = require('http');
const assert = require('assert');
const mongoose = require('mongoose');
const app = require('./app');
const Customer = require('./models/Customer');
const Hub = require('./models/Hub');
const Parcel = require('./models/Parcel');
const parcelEvents = require('./events/parcelEvents');
require('./listeners/notificationListener');

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/swiftparcel_verify';

async function request(baseUrl, path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json();
  return { status: res.status, headers: res.headers, data };
}

async function runVerification() {
  await mongoose.connect(TEST_MONGO_URI);
  await Promise.all([
    Customer.deleteMany({}),
    Hub.deleteMany({}),
    Parcel.deleteMany({}),
  ]);

  // Seed test users and hubs
  const [customer, agent, admin] = await Customer.create([
    { name: 'Aarav Patel', email: 'customer@swiftparcel.in', password: 'Password123', phone: '9876543210', role: 'customer' },
    { name: 'Riya Sharma', email: 'agent@swiftparcel.in', password: 'Password123', phone: '9876543211', role: 'agent' },
    { name: 'Vikram Mehta', email: 'admin@swiftparcel.in', password: 'Password123', phone: '9876543212', role: 'admin' },
  ]);

  const hubs = await Hub.create([
    { name: 'Ahmedabad Central Hub', city: 'Ahmedabad', pincode: '380001', isOperational: true },
    { name: 'Vadodara Express Hub', city: 'Vadodara', pincode: '390001', isOperational: true },
    { name: 'Surat Textile Hub', city: 'Surat', pincode: '395003', isOperational: true },
  ]);

  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  console.log('\n=== 1. Collection Name & Schema Validation Checks ===');
  assert.strictEqual(Customer.collection.collectionName, 'Customer');
  assert.strictEqual(Hub.collection.collectionName, 'Hub');
  assert.strictEqual(Parcel.collection.collectionName, 'Parcel');
  const hasCompoundIndex = Parcel.schema
    .indexes()
    .some(([spec]) => spec.customerId === 1 && spec.createdAt === -1);
  assert.strictEqual(hasCompoundIndex, true);
  const custWithoutPass = await Customer.findById(customer._id);
  assert.strictEqual(custWithoutPass.password, undefined);
  console.log('Verified exact MongoDB collection names, Parcel compound index, and password select: false');

  // Verify schema validations (min, enum, match)
  let validationCaught = false;
  try {
    await Parcel.create({
      trackingId: 'INVALID',
      customerId: customer._id,
      originHubId: hubs[0]._id,
      destinationCity: 'Mumbai',
      weightKg: 0.01,
      serviceType: 'rocket',
      charge: 10,
    });
  } catch (err) {
    validationCaught = err.name === 'ValidationError';
    console.log('Verified schema validation errors caught:', Object.keys(err.errors).join(', '));
  }
  assert.strictEqual(validationCaught, true);

  console.log('\n=== 2. Auth, JWT & RBAC (authGuard + authorize) ===');
  const unauthRes = await request(baseUrl, '/parcels/my');
  assert.strictEqual(unauthRes.status, 401);

  const custLogin = await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'customer@swiftparcel.in', password: 'Password123' },
  });
  assert.strictEqual(custLogin.status, 200);
  const custToken = custLogin.data.token;

  const agentLogin = await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'agent@swiftparcel.in', password: 'Password123' },
  });
  const agentToken = agentLogin.data.token;

  const adminLogin = await request(baseUrl, '/auth/login', {
    method: 'POST',
    body: { email: 'admin@swiftparcel.in', password: 'Password123' },
  });
  const adminToken = adminLogin.data.token;

  const jwt = require('jsonwebtoken');
  const regRes = await request(baseUrl, '/auth/register', {
    method: 'POST',
    body: {
      name: 'Neha Shah',
      email: 'neha@swiftparcel.in',
      password: 'Password123',
      phone: '9876543299',
      role: 'agent', // Must be ignored!
    },
  });
  assert.strictEqual(regRes.status, 201);
  assert.strictEqual(regRes.data.customer.role, 'customer');
  assert.strictEqual(regRes.data.customer.password, undefined);
  const decoded = jwt.decode(regRes.data.token);
  assert.strictEqual(decoded.role, 'customer');
  assert.strictEqual(decoded.exp - decoded.iat, 3600); // 1h expiry
  const nehaToken = regRes.data.token;

  const forbiddenAgent = await request(baseUrl, '/parcels', { token: custToken });
  assert.strictEqual(forbiddenAgent.status, 403);
  console.log('Verified authGuard (401), register ignores client role, JWT 1h expiry, and authorize("agent") (403)');

  console.log('\n=== 3. Node-Cache Measured Evidence (3 MISS vs 3 HIT on GET /api/v1/hubs) ===');
  const missTimes = [];
  const hitTimes = [];
  for (let i = 0; i < 3; i += 1) {
    // Ensure cache miss by invalidating via PATCH /hubs/:id on iterations > 0
    if (i > 0) {
      await request(baseUrl, `/hubs/${hubs[0]._id}`, {
        method: 'PATCH',
        token: agentToken,
        body: { isOperational: true },
      });
    }
    const t0 = performance.now();
    const missRes = await request(baseUrl, '/hubs');
    const missHttpMs = Number((performance.now() - t0).toFixed(2));
    assert.strictEqual(missRes.headers.get('x-cache'), 'MISS');
    missTimes.push(missHttpMs);

    const t1 = performance.now();
    const hitRes = await request(baseUrl, '/hubs');
    const hitHttpMs = Number((performance.now() - t1).toFixed(2));
    assert.strictEqual(hitRes.headers.get('x-cache'), 'HIT');
    hitTimes.push(hitHttpMs);
  }
  const avgMissMs = (missTimes.reduce((a, b) => a + b, 0) / missTimes.length).toFixed(2);
  const avgHitMs = (hitTimes.reduce((a, b) => a + b, 0) / hitTimes.length).toFixed(2);
  console.log(`3 MISS HTTP times (ms): ${missTimes.join(', ')} | Avg: ${avgMissMs} ms`);
  console.log(`3 HIT  HTTP times (ms): ${hitTimes.join(', ')} | Avg: ${avgHitMs} ms`);

  // Verify cache invalidation on admin hub create
  const newHubRes = await request(baseUrl, '/hubs', {
    method: 'POST',
    token: adminToken,
    body: { name: 'Anand Smart Hub', city: 'Anand', pincode: '388001' },
  });
  assert.strictEqual(newHubRes.status, 201);
  const afterInvalidate = await request(baseUrl, '/hubs');
  assert.strictEqual(afterInvalidate.data.cacheStatus, 'MISS');
  assert.strictEqual(afterInvalidate.data.count, 4);
  console.log('Verified cache invalidation after POST /hubs (next GET is MISS with 4 hubs)');

  // Verify agent can toggle hub isOperational and invalidate cache
  const toggleHubRes = await request(baseUrl, `/hubs/${hubs[0]._id}`, {
    method: 'PATCH',
    token: agentToken,
  });
  assert.strictEqual(toggleHubRes.status, 200);
  assert.strictEqual(toggleHubRes.data.data.isOperational, false);
  // Verify non-operational hub returns 400 on POST /parcels
  const inactiveHubBook = await request(baseUrl, '/parcels', {
    method: 'POST',
    token: custToken,
    body: {
      originHubId: hubs[0]._id,
      destinationCity: 'Mumbai',
      weightKg: 2,
      serviceType: 'express',
    },
  });
  assert.strictEqual(inactiveHubBook.status, 400);

  // Restore operational status for parcel booking test
  await request(baseUrl, `/hubs/${hubs[0]._id}`, {
    method: 'PATCH',
    token: agentToken,
    body: { isOperational: true },
  });

  // Verify non-existent originHubId returns 400
  const missingHubBook = await request(baseUrl, '/parcels', {
    method: 'POST',
    token: custToken,
    body: {
      originHubId: new mongoose.Types.ObjectId().toString(),
      destinationCity: 'Mumbai',
      weightKg: 2,
      serviceType: 'express',
    },
  });
  assert.strictEqual(missingHubBook.status, 400);

  // Verify Mongoose ValidationError (> max 30 kg) returns 400 with errors list
  const overweightRes = await request(baseUrl, '/parcels', {
    method: 'POST',
    token: custToken,
    body: {
      originHubId: hubs[0]._id,
      destinationCity: 'Mumbai',
      weightKg: 35,
      serviceType: 'standard',
    },
  });
  assert.strictEqual(overweightRes.status, 400);
  assert(Array.isArray(overweightRes.data.errors) && overweightRes.data.errors.length >= 1);

  // Verify CastError (invalid ObjectId) returns 400 & duplicate email returns 409
  const castErrRes = await request(baseUrl, '/hubs/not-a-valid-id', {
    method: 'PATCH',
    token: agentToken,
  });
  assert.strictEqual(castErrRes.status, 400);

  const dupEmailRes = await request(baseUrl, '/auth/register', {
    method: 'POST',
    body: {
      name: 'Duplicate User',
      email: 'customer@swiftparcel.in',
      password: 'Password123',
      phone: '9876543210',
    },
  });
  assert.strictEqual(dupEmailRes.status, 409);

  // Verify validateParcel returns 400 on invalid POST body before DB call
  const invalidParcelRes = await request(baseUrl, '/parcels', {
    method: 'POST',
    token: custToken,
    body: {
      originHubId: hubs[0]._id,
      destinationCity: '   ',
      weightKg: 'not-a-number',
      serviceType: 'express',
    },
  });
  assert.strictEqual(invalidParcelRes.status, 400);

  console.log('\n=== 4. Charge Rule, Booking & EventEmitter Non-Blocking Evidence ===');
  const bookRes = await request(baseUrl, '/parcels', {
    method: 'POST',
    token: custToken,
    body: {
      originHubId: hubs[0]._id,
      destinationCity: 'Mumbai',
      weightKg: 2,
      serviceType: 'express',
      charge: 1, // Must be ignored by server!
    },
  });
  assert.strictEqual(bookRes.status, 201);
  assert.strictEqual(bookRes.data.data.charge, 135); // (50 + 20*2) * 1.5 = 135
  const trackingId = bookRes.data.data.trackingId;
  console.log(`Booked ${trackingId} (2kg express -> ₹${bookRes.data.data.charge}); HTTP handler time: ${bookRes.data.responseMs} ms`);

  // Wait for 2-second async notification listener to finish
  await new Promise((r) => setTimeout(r, 2150));
  const eventLogs = parcelEvents.getRecentLogs();
  assert(eventLogs.length >= 1);
  assert.strictEqual(eventLogs[0].event, 'parcel-booked');
  console.log(
    `Async EventEmitter processed "${eventLogs[0].event}" in background (${eventLogs[0].backgroundDurationMs} ms) without blocking HTTP response`
  );

  console.log('\n=== 5. Agent Status Update & Optimistic Concurrency Conflict (409) ===');
  const v0 = bookRes.data.data.__v;
  const update1 = await request(baseUrl, `/parcels/${trackingId}/status`, {
    method: 'PATCH',
    token: agentToken,
    body: { status: 'in-transit', version: v0 },
  });
  assert.strictEqual(update1.status, 200);

  // Second agent attempts update with stale version v0 -> 409 Conflict
  const updateStale = await request(baseUrl, `/parcels/${trackingId}/status`, {
    method: 'PATCH',
    token: agentToken,
    body: { status: 'out-for-delivery', version: v0 },
  });
  assert.strictEqual(updateStale.status, 409);

  // Skipped move (in-transit -> delivered) and backward move (in-transit -> booked) -> 400
  const skippedMove = await request(baseUrl, `/parcels/${trackingId}/status`, {
    method: 'PATCH',
    token: agentToken,
    body: { status: 'delivered' },
  });
  assert.strictEqual(skippedMove.status, 400);
  const backwardMove = await request(baseUrl, `/parcels/${trackingId}/status`, {
    method: 'PATCH',
    token: agentToken,
    body: { status: 'booked' },
  });
  assert.strictEqual(backwardMove.status, 400);
  console.log('Verified optimistic concurrency conflict (409) & forward-only FLOW enforcement (400)');

  // Non-owner attempts cancel -> 403 Forbidden
  const nonOwnerCancel = await request(baseUrl, `/parcels/${bookRes.data.data._id}/cancel`, {
    method: 'PATCH',
    token: nehaToken,
  });
  assert.strictEqual(nonOwnerCancel.status, 403);

  // Unknown route -> 404 structured JSON without stack trace
  const notFoundRes = await request(baseUrl, '/unknown-endpoint');
  assert.strictEqual(notFoundRes.status, 404);
  assert.strictEqual(notFoundRes.data.success, false);
  assert.strictEqual(notFoundRes.data.stack, undefined);

  console.log('\nAll backend verification assertions passed!');

  server.close();
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

runVerification().catch((err) => {
  console.error('Verification failed:', err);
  process.exit(1);
});
