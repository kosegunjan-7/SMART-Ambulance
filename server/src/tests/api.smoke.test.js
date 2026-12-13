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

describe('Smart Ambulance System (Indore & India) — Comprehensive API Tests', () => {
  let userToken;
  let driver1Token; // ALS (MP-09-202601)
  let driver2Token; // BLS (MP-09-202602)
  let hospitalToken;
  let adminToken;
  let createdSosId;
  let createdTripId;
  let normalReqId;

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

  it('GET /public/health and Indore geocoding/route endpoints work', async () => {
    const health = await reqJson('/public/health');
    assert.equal(health.status, 200);
    assert.equal(health.data.status, 'ok');

    const geo = await reqJson('/public/geocode/search?q=Indore');
    assert.equal(geo.status, 200);
    assert.ok(Array.isArray(geo.data.results));
    assert.ok(geo.data.results.length >= 1);

    const rev = await reqJson('/public/geocode/reverse?lat=22.7196&lng=75.8577');
    assert.equal(rev.status, 200);
    assert.ok(rev.data.address?.displayName);

    const rt = await reqJson('/public/route?fromLat=22.7533&fromLng=75.8937&toLat=22.7129&toLng=75.8801');
    assert.equal(rt.status, 200);
    assert.ok(rt.data.route.distanceKm >= 0);
  });

  it('Blocks public admin setup without valid setupKey', async () => {
    const { status } = await reqJson('/auth/admin/setup', {
      method: 'POST',
      body: { setupKey: 'WRONG', fullName: 'Fake', email: 'x@y.com', phone: '123', password: 'Password123' },
    });
    assert.equal(status, 403);
  });

  it('Aadhaar validation & privacy: rejects invalid format, masks valid 12-digit number, never stores full Aadhaar', async () => {
    const validReg = await reqJson('/auth/register/user', {
      method: 'POST',
      body: {
        fullName: 'Privacy Verification User',
        phone: '+91-9111111111',
        email: 'privacy.test@patient.in',
        password: 'Password123',
        aadhaarNumber: '987654321234',
        aadhaarConsent: true,
        aadhaarAction: 'verify',
        preferredLanguage: 'hi',
      },
    });
    assert.equal(validReg.status, 201);
    assert.equal(validReg.data.account.aadhaar.maskedNumber, 'XXXX-XXXX-1234');
    assert.equal(validReg.data.account.aadhaar.verificationStatus, 'Verified');
    assert.equal(validReg.data.account.preferredLanguage, 'hi');

    const dbUser = await User.findById(validReg.data.account._id).lean();
    assert.equal(JSON.stringify(dbUser).includes('987654321234'), false);

    // Format fail test (starts with 0)
    const badFormat = await reqJson('/auth/aadhaar-demo-verify', {
      method: 'POST',
      token: validReg.data.token,
      body: { aadhaarNumber: '012345678912', consentGiven: true },
    });
    assert.equal(badFormat.status, 200);
    assert.equal(badFormat.data.aadhaar.verificationStatus, 'Verification Failed');
  });

  it('Logs in Indore User, ALS Driver, BLS Driver (no photos), Hospital, and Admin', async () => {
    const u = await reqJson('/auth/login/user', {
      method: 'POST',
      body: { identifier: 'aarav.sharma@patient.in', password: 'Pass@1234' },
    });
    assert.equal(u.status, 200);
    userToken = u.data.token;

    const d1 = await reqJson('/auth/login/driver', {
      method: 'POST',
      body: { identifier: 'MP-09-202601', password: 'Pass@1234' },
    });
    assert.equal(d1.status, 200);
    assert.equal(d1.data.account.profilePicture || '', '');
    driver1Token = d1.data.token;

    const d2 = await reqJson('/auth/login/driver', {
      method: 'POST',
      body: { identifier: 'MP-09-202602', password: 'Pass@1234' },
    });
    assert.equal(d2.status, 200);
    assert.equal(d2.data.account.profilePicture || '', '');
    driver2Token = d2.data.token;

    const h = await reqJson('/auth/login/hospital', {
      method: 'POST',
      body: { identifier: 'myhospital.indore@hospital.in', password: 'Pass@1234' },
    });
    assert.equal(h.status, 200);
    hospitalToken = h.data.token;

    const a = await reqJson('/auth/login/admin', {
      method: 'POST',
      body: { identifier: 'admin@smartambulance.in', password: 'Admin@1234' },
    });
    assert.equal(a.status, 200);
    adminToken = a.data.token;
  });

  it('Enforces strict 20 km Indore hospital radius from pickup location (never shows 100-600 km hospitals)', async () => {
    const indorePreview = await reqJson('/user/sos/preview', {
      method: 'POST',
      token: userToken,
      body: { lat: 22.7196, lng: 75.8577, emergencyType: 'Cardiac Emergency', priority: 'High' },
    });
    assert.equal(indorePreview.status, 200);
    assert.equal(indorePreview.data.hospitalSearchSummary.foundWithinRadius, true);
    assert.ok(indorePreview.data.recommendedHospitals.length >= 1);
    assert.ok(indorePreview.data.recommendedHospitals.every((r) => r.distanceKm <= 20));
    assert.ok(indorePreview.data.recommendedHospitals[0].facilityVerificationStatus);

    // Remote location (Ladakh) >20 km away should return empty list cleanly
    const remotePreview = await reqJson('/user/sos/preview', {
      method: 'POST',
      token: userToken,
      body: { lat: 34.1526, lng: 77.5771, emergencyType: 'Accident', priority: 'High' },
    });
    assert.equal(remotePreview.status, 200);
    assert.equal(remotePreview.data.hospitalSearchSummary.foundWithinRadius, false);
    assert.equal(remotePreview.data.recommendedHospitals.length, 0);
  });

  it('Supports Normal Ambulance Booking with category-specific dispatch (ALS only reaches ALS drivers, not BLS-only)', async () => {
    const preview = await reqJson('/user/bookings/normal/preview', {
      method: 'POST',
      token: userToken,
      body: {
        pickupLat: 22.7533,
        pickupLng: 75.8937,
        destLat: 22.7546,
        destLng: 75.9034,
        preferredAmbulanceType: 'ALS',
      },
    });
    assert.equal(preview.status, 200);
    assert.ok(preview.data.availableAmbulances.length >= 1);
    assert.ok(preview.data.availableAmbulances.every((a) => a.type === 'ALS'));

    const normal = await reqJson('/user/bookings/normal', {
      method: 'POST',
      token: userToken,
      body: {
        pickupLat: 22.7533,
        pickupLng: 75.8937,
        pickupAddress: 'Vijay Nagar Square, Indore, MP',
        destLat: 22.7546,
        destLng: 75.9034,
        destinationAddress: 'Bombay Hospital Indore',
        preferredAmbulanceType: 'ALS',
      },
    });
    assert.equal(normal.status, 201);
    assert.equal(normal.data.request.bookingType, 'Normal');
    normalReqId = normal.data.request._id;

    // ALS driver sees it; BLS-only driver does NOT see ALS request
    const d1Dash = await reqJson('/driver/dashboard', { token: driver1Token });
    const d2Dash = await reqJson('/driver/dashboard', { token: driver2Token });
    assert.ok(d1Dash.data.incomingRequests.some((r) => String(r._id) === String(normalReqId)));
    assert.equal(
      d2Dash.data.incomingRequests.some((r) => String(r._id) === String(normalReqId)),
      false
    );

    // Cleanly cancel Normal booking before starting SOS flow
    const cancel = await reqJson(`/user/sos/${normalReqId}/cancel`, {
      method: 'POST',
      token: userToken,
      body: { reason: 'Test cleanup' },
    });
    assert.equal(cancel.status, 200);
  });

  it('Broadcasts SOS to both ALS & BLS drivers, enforces atomic accept, auto-assigns nearest hospital on pickup arrival, and completes 9-stage timeline', async () => {
    const sos = await reqJson('/user/sos', {
      method: 'POST',
      token: userToken,
      body: {
        lat: 22.7196,
        lng: 75.8577,
        pickupAddress: 'Rajwada Circle, Indore, Madhya Pradesh',
        emergencyType: 'Pregnancy',
        priority: 'Critical',
        ambulancePreference: 'Auto',
        shareMedicalHistoryConsent: true,
      },
    });
    assert.equal(sos.status, 201);
    assert.equal(sos.data.request.paymentDeferredForCritical, true);
    assert.ok(sos.data.notifiedDriversCount >= 2);
    createdSosId = sos.data.request._id;

    // Both drivers see incoming Auto request
    const d1Dash = await reqJson('/driver/dashboard', { token: driver1Token });
    const d2Dash = await reqJson('/driver/dashboard', { token: driver2Token });
    assert.ok(d1Dash.data.incomingRequests.some((r) => String(r._id) === String(createdSosId)));
    assert.ok(d2Dash.data.incomingRequests.some((r) => String(r._id) === String(createdSosId)));

    // Driver 1 accepts -> 200; Driver 2 accepts -> 409 conflict
    const accept1 = await reqJson(`/driver/requests/${createdSosId}/accept`, {
      method: 'POST',
      token: driver1Token,
    });
    assert.equal(accept1.status, 200);
    createdTripId = accept1.data.trip._id;

    const accept2 = await reqJson(`/driver/requests/${createdSosId}/accept`, {
      method: 'POST',
      token: driver2Token,
    });
    assert.equal(accept2.status, 409);

    // Automatic geofence sync: moving toward pickup -> 'Ambulance On the Way'
    const moveRes = await reqJson('/driver/location', {
      method: 'POST',
      token: driver1Token,
      body: { lat: 22.742, lng: 75.88 },
    });
    assert.equal(moveRes.status, 200);
    assert.equal(moveRes.data.trip.currentStatus, 'Ambulance On the Way');

    // Entering pickup geofence (<= 150m) -> auto 'Driver Reached Pickup Location' & fast nearest hospital assign
    const arrivePickup = await reqJson('/driver/location', {
      method: 'POST',
      token: driver1Token,
      body: { lat: 22.7196, lng: 75.8578 },
    });
    assert.equal(arrivePickup.status, 200);
    assert.equal(arrivePickup.data.trip.currentStatus, 'Driver Reached Pickup Location');
    assert.ok(arrivePickup.data.trip.hospitalId);

    // Prevent backwards status transitions
    const revertTry = await reqJson(`/driver/trips/${createdTripId}/status`, {
      method: 'POST',
      token: driver1Token,
      body: { status: 'Ambulance On the Way' },
    });
    assert.equal(revertTry.status, 400);

    // Explicit pickup confirmation -> 'Patient Onboard'
    const onboard = await reqJson(`/driver/trips/${createdTripId}/status`, {
      method: 'POST',
      token: driver1Token,
      body: { status: 'Patient Onboard' },
    });
    assert.equal(onboard.status, 200);

    // Entering hospital geofence (<= 200m) -> auto 'Reached Hospital'
    const [hLng, hLat] = arrivePickup.data.trip.hospitalLocation.coordinates;
    const arriveHosp = await reqJson('/driver/location', {
      method: 'POST',
      token: driver1Token,
      body: { lat: hLat, lng: hLng },
    });
    assert.equal(arriveHosp.status, 200);
    assert.equal(arriveHosp.data.trip.currentStatus, 'Reached Hospital');

    // Explicit completion -> 'Trip Completed'
    const comp = await reqJson(`/driver/trips/${createdTripId}/status`, {
      method: 'POST',
      token: driver1Token,
      body: { status: 'Trip Completed' },
    });
    assert.equal(comp.status, 200);

    const history = await reqJson('/user/history', { token: userToken });
    const completedTrip = history.data.trips.find((t) => String(t._id) === String(createdTripId));
    assert.equal(completedTrip.currentStatus, 'Trip Completed');

    const d1After = await reqJson('/driver/dashboard', { token: driver1Token });
    assert.equal(d1After.data.driver.availabilityStatus, 'Available');

    const rate = await reqJson('/ratings', {
      method: 'POST',
      token: userToken,
      body: { tripId: createdTripId, driverRating: 5, ambulanceRating: 5, hospitalRating: 5, comment: 'Fast Indore response!' },
    });
    assert.equal(rate.status, 201);
  });

  it('Enforces hospital staff authorization & validates facility updates', async () => {
    const unauthorized = await reqJson('/hospital/facilities', {
      method: 'PUT',
      token: hospitalToken,
      body: {
        staffName: 'Unknown Intruder',
        emergencyBeds: { available: 10, total: 20 },
      },
    });
    assert.equal(unauthorized.status, 403);

    const authorized = await reqJson('/hospital/facilities', {
      method: 'PUT',
      token: hospitalToken,
      body: {
        staffName: 'Dr. Duty Medical Officer',
        emergencyDepartmentOpen: true,
        emergencyBeds: { available: 15, total: 60 },
        icuBeds: { available: 5, total: 22 },
        ventilators: { available: 4, total: 14 },
      },
    });
    assert.equal(authorized.status, 200);
    assert.equal(authorized.data.facility.updatedByStaffName, 'Dr. Duty Medical Officer');
  });

  it('Admin CRUD, facility verification, real response-time stats, and RBAC work cleanly', async () => {
    const blocked = await reqJson('/admin/dashboard', { token: userToken });
    assert.equal(blocked.status, 403);

    const dash = await reqJson('/admin/dashboard', { token: adminToken });
    assert.equal(dash.status, 200);
    assert.ok(dash.data.stats.completedTrips >= 2);
    assert.ok(dash.data.stats.measuredResponseCount >= 1);
    assert.notEqual(dash.data.stats.avgResponseMinutes, null);

    // Create, edit, and soft-delete a user via Admin CRUD
    const newUser = await reqJson('/admin/users', {
      method: 'POST',
      token: adminToken,
      body: { fullName: 'Indore Admin Added Patient', phone: '+91-9826099999', email: 'crud.user@patient.in' },
    });
    assert.equal(newUser.status, 201);

    const editUser = await reqJson(`/admin/users/${newUser.data.user._id}`, {
      method: 'PUT',
      token: adminToken,
      body: { fullName: 'Indore Admin Edited Patient' },
    });
    assert.equal(editUser.status, 200);

    const delUser = await reqJson(`/admin/users/${newUser.data.user._id}`, {
      method: 'DELETE',
      token: adminToken,
    });
    assert.equal(delUser.status, 200);
  });
});
