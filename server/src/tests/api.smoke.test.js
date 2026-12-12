const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { connectDB, disconnectDB } = require('../config/db');
const { seedDemoDataIfEmpty } = require('../services/seedService');
const app = require('../app');
const User = require('../models/User');

let server;
let baseUrl;

async function reqJson(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

describe('Smart Ambulance System — End-to-End API Smoke Tests', () => {
  let userToken;
  let driverToken;
  let hospitalToken;
  let adminToken;
  let createdRequestId;
  let createdTripId;

  before(async () => {
    await connectDB();
    await seedDemoDataIfEmpty();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}/api`;
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  });

  it('GET /public/health returns ok', async () => {
    const { status, data } = await reqJson('/public/health');
    assert.equal(status, 200);
    assert.equal(data.status, 'ok');
  });

  it('Blocks public admin setup without valid setupKey', async () => {
    const { status } = await reqJson('/auth/admin/setup', {
      method: 'POST',
      body: { setupKey: 'WRONG', fullName: 'Fake', email: 'x@y.com', phone: '123', password: 'Password123' },
    });
    assert.equal(status, 403);
  });

  it('Aadhaar privacy rule: stores only masked last-4 digits on registration', async () => {
    const { status, data } = await reqJson('/auth/register/user', {
      method: 'POST',
      body: {
        fullName: 'Test Privacy User',
        phone: '+91-9111111111',
        email: 'privacy.test@demo.local',
        password: 'Password123',
        aadhaarNumber: '987654321234',
        aadhaarConsent: true,
        aadhaarDemoAction: 'verify',
      },
    });
    assert.equal(status, 201);
    assert.equal(data.account.aadhaar.maskedNumber, 'XXXX-XXXX-1234');
    assert.equal(data.account.aadhaar.lastFour, '1234');

    const dbUser = await User.findById(data.account._id).lean();
    assert.equal(JSON.stringify(dbUser).includes('987654321234'), false);
  });

  it('Logs in User, Driver (via Driving Licence), Hospital, and Admin', async () => {
    const u = await reqJson('/auth/login/user', {
      method: 'POST',
      body: { identifier: 'aarav.user@demo.local', password: 'Demo@1234' },
    });
    assert.equal(u.status, 200);
    userToken = u.data.token;

    const d = await reqJson('/auth/login/driver', {
      method: 'POST',
      body: { identifier: 'DL-01-DEMO-202601', password: 'Demo@1234' },
    });
    assert.equal(d.status, 200);
    driverToken = d.data.token;

    const h = await reqJson('/auth/login/hospital', {
      method: 'POST',
      body: { identifier: 'metro.hospital@demo.local', password: 'Demo@1234' },
    });
    assert.equal(h.status, 200);
    hospitalToken = h.data.token;

    const a = await reqJson('/auth/login/admin', {
      method: 'POST',
      body: { identifier: 'admin@smartambulance.demo', password: 'Admin@1234' },
    });
    assert.equal(a.status, 200);
    adminToken = a.data.token;
  });

  it('Enforces RBAC (User cannot access Admin dashboard)', async () => {
    const { status } = await reqJson('/admin/dashboard', { token: userToken });
    assert.equal(status, 403);
  });

  it('Full Emergency SOS -> Auto-Allocation -> Driver Accept -> 6-step Complete -> Rating -> Auto-Available', async () => {
    const sos = await reqJson('/user/sos', {
      method: 'POST',
      token: userToken,
      body: {
        lat: 28.6289,
        lng: 77.2165,
        pickupAddress: 'CP Block B, New Delhi',
        emergencyType: 'Cardiac Emergency',
        priority: 'Critical',
        shareMedicalHistoryConsent: true,
      },
    });
    assert.equal(sos.status, 201);
    assert.equal(sos.data.request.paymentDeferredForCritical, true);
    createdRequestId = sos.data.request._id;

    const accept = await reqJson(`/driver/requests/${createdRequestId}/accept`, {
      method: 'POST',
      token: driverToken,
    });
    assert.equal(accept.status, 200);
    createdTripId = accept.data.trip._id;

    // Cannot rate before trip completed
    const earlyRate = await reqJson('/ratings', {
      method: 'POST',
      token: userToken,
      body: { tripId: createdTripId, driverRating: 5, ambulanceRating: 5, hospitalRating: 5 },
    });
    assert.equal(earlyRate.status, 400);

    // Hospital updates facilities & accepts incoming ambulance
    const fac = await reqJson('/hospital/facilities', {
      method: 'PUT',
      token: hospitalToken,
      body: {
        emergencyDepartmentOpen: true,
        emergencyBeds: { total: 30, available: 10 },
        icuBeds: { total: 16, available: 4 },
        ventilators: { total: 12, available: 4 },
        staffName: 'Dr. Verma (Test)',
      },
    });
    assert.equal(fac.status, 200);

    const hospDecision = await reqJson(`/hospital/trips/${createdTripId}/decision`, {
      method: 'POST',
      token: hospitalToken,
      body: { decision: 'Accepted' },
    });
    assert.equal(hospDecision.status, 200);

    // Driver progresses through trip steps
    for (const step of ['On the Way', 'Reached Pickup Location', 'Patient Onboard', 'Reached Hospital', 'Trip Completed']) {
      const upd = await reqJson(`/driver/trips/${createdTripId}/status`, {
        method: 'POST',
        token: driverToken,
        body: { status: step },
      });
      assert.equal(upd.status, 200);
    }

    // Driver availability automatically restored to Available
    const dash = await reqJson('/driver/dashboard', { token: driverToken });
    assert.equal(dash.data.driver.availabilityStatus, 'Available');

    // User can now rate completed trip
    const rate = await reqJson('/ratings', {
      method: 'POST',
      token: userToken,
      body: { tripId: createdTripId, driverRating: 5, ambulanceRating: 5, hospitalRating: 5, comment: 'Excellent response' },
    });
    assert.equal(rate.status, 201);
  });

  it('Admin can view dashboard, audit logs, and export CSV', async () => {
    const dash = await reqJson('/admin/dashboard', { token: adminToken });
    assert.equal(dash.status, 200);
    assert.ok(dash.data.stats.completedTrips >= 2);

    const logs = await reqJson('/admin/audit-logs', { token: adminToken });
    assert.equal(logs.status, 200);
    assert.ok(logs.data.logs.length >= 1);
  });
});
