const express = require('express');
const Ambulance = require('../models/Ambulance');
const Hospital = require('../models/Hospital');
const HospitalFacility = require('../models/HospitalFacility');
const Trip = require('../models/Trip');
const TripStatusLog = require('../models/TripStatusLog');
const { getFareConfig } = require('../services/pricingService');
const { getDbMode } = require('../config/db');
const { searchIndiaLocations, reverseGeocodeIndia } = require('../services/geocodingService');
const { getOsrmRoute } = require('../services/osrmService');

const router = express.Router();

// GET /api/public/health
router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'Smart Ambulance System India API',
    dbMode: getDbMode(),
    demoNotice: 'Demo mode uses simulated GPS & bed availability where marked DEMO DATA.',
    timestamp: new Date().toISOString(),
  });
});

// GET /api/public/fare-config
router.get('/fare-config', async (_req, res, next) => {
  try {
    const config = await getFareConfig();
    res.json({ config });
  } catch (err) {
    next(err);
  }
});

// GET /api/public/geocode/search?q=Pune
router.get('/geocode/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ results: [] });
    const results = await searchIndiaLocations(q);
    res.json({ results });
  } catch (err) {
    next(err);
  }
});

// GET /api/public/geocode/reverse?lat=...&lng=...
router.get('/geocode/reverse', async (req, res, next) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ message: 'Valid lat and lng are required.' });
    }
    const address = await reverseGeocodeIndia(lat, lng);
    res.json({ address });
  } catch (err) {
    next(err);
  }
});

// GET /api/public/route?fromLat=...&fromLng=...&toLat=...&toLng=...
router.get('/route', async (req, res, next) => {
  try {
    const fromLat = Number(req.query.fromLat);
    const fromLng = Number(req.query.fromLng);
    const toLat = Number(req.query.toLat);
    const toLng = Number(req.query.toLng);
    if (![fromLat, fromLng, toLat, toLng].every(Number.isFinite)) {
      return res.status(400).json({ message: 'Valid origin and destination coordinates required.' });
    }
    const route = await getOsrmRoute({ lat: fromLat, lng: fromLng }, { lat: toLat, lng: toLng });
    res.json({ route });
  } catch (err) {
    next(err);
  }
});

// GET /api/public/map-preview
router.get('/map-preview', async (_req, res, next) => {
  try {
    const ambulances = await Ambulance.find({ isActive: true, status: { $ne: 'Maintenance' } })
      .populate('driverId', 'fullName ratingAverage verificationStatus availabilityStatus')
      .lean();
    const hospitals = await Hospital.find({ verificationStatus: 'Approved', status: 'active' }).lean();
    const facilities = await HospitalFacility.find({ hospitalId: { $in: hospitals.map((h) => h._id) } }).lean();
    const facMap = new Map(facilities.map((f) => [String(f.hospitalId), f]));

    res.json({
      ambulances: ambulances.filter((a) => a.driverId?.verificationStatus === 'Approved'),
      hospitals: hospitals.map((h) => ({ ...h, facility: facMap.get(String(h._id)) || null })),
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/public/track/:token (Expiring live tracking link for family members)
router.get('/track/:token', async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ shareToken: req.params.token })
      .populate('driverId', 'fullName phone ratingAverage profilePicture')
      .populate('ambulanceId', 'registrationNumber type modelName location')
      .populate('hospitalId', 'hospitalName address contactNumber category location')
      .populate('requestId', 'requestCode emergencyType priority pickupAddress patientName currentTimelineStatus');

    if (!trip) {
      return res.status(404).json({ message: 'Tracking link not found.' });
    }
    if (trip.shareTokenExpiresAt && new Date() > new Date(trip.shareTokenExpiresAt)) {
      return res.status(410).json({ message: 'This live tracking link has expired.' });
    }

    const timeline = await TripStatusLog.find({ requestId: trip.requestId?._id || trip.requestId }).sort({ timestamp: 1 });
    res.json({ trip, timeline });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
