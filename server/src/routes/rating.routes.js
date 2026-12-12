const express = require('express');
const Rating = require('../models/Rating');
const Trip = require('../models/Trip');
const Driver = require('../models/Driver');
const Ambulance = require('../models/Ambulance');
const Hospital = require('../models/Hospital');
const { authenticate, requireRole } = require('../middleware/auth');

const router = express.Router();

async function recomputeEntityRatings({ driverId, ambulanceId, hospitalId }) {
  if (driverId) {
    const dRatings = await Rating.find({ driverId, isHiddenByAdmin: false });
    const count = dRatings.length;
    const avg = count ? dRatings.reduce((acc, r) => acc + r.driverRating, 0) / count : 0;
    await Driver.findByIdAndUpdate(driverId, {
      ratingAverage: Math.round(avg * 10) / 10,
      ratingCount: count,
    });
  }
  if (ambulanceId) {
    const aRatings = await Rating.find({ ambulanceId, isHiddenByAdmin: false });
    const count = aRatings.length;
    const avg = count ? aRatings.reduce((acc, r) => acc + r.ambulanceRating, 0) / count : 0;
    await Ambulance.findByIdAndUpdate(ambulanceId, {
      ratingAverage: Math.round(avg * 10) / 10,
      ratingCount: count,
    });
  }
  if (hospitalId) {
    const hRatings = await Rating.find({ hospitalId, hospitalRating: { $gte: 1 }, isHiddenByAdmin: false });
    const count = hRatings.length;
    const avg = count ? hRatings.reduce((acc, r) => acc + (r.hospitalRating || 0), 0) / count : 0;
    await Hospital.findByIdAndUpdate(hospitalId, {
      ratingAverage: Math.round(avg * 10) / 10,
      ratingCount: count,
    });
  }
}

// POST /api/ratings (Business Rule #9: Only users associated with a completed trip can rate)
router.post('/', authenticate, requireRole('user'), async (req, res, next) => {
  try {
    const { tripId, driverRating, ambulanceRating, hospitalRating, comment } = req.body;
    const trip = await Trip.findOne({ _id: tripId, userId: req.user._id });
    if (!trip) return res.status(404).json({ message: 'Trip not found for your account.' });
    if (trip.currentStatus !== 'Trip Completed') {
      return res.status(400).json({ message: 'Ratings can only be submitted after the trip is completed.' });
    }

    const existing = await Rating.findOne({ tripId: trip._id });
    if (existing) {
      return res.status(409).json({ message: 'You have already rated this completed trip.' });
    }

    const rating = await Rating.create({
      tripId: trip._id,
      userId: req.user._id,
      driverId: trip.driverId,
      ambulanceId: trip.ambulanceId,
      hospitalId: trip.hospitalId,
      driverRating: Number(driverRating),
      ambulanceRating: Number(ambulanceRating),
      hospitalRating: hospitalRating ? Number(hospitalRating) : undefined,
      comment: comment || '',
    });

    await recomputeEntityRatings({
      driverId: trip.driverId,
      ambulanceId: trip.ambulanceId,
      hospitalId: trip.hospitalId,
    });

    res.status(201).json({ message: 'Thank you for your feedback!', rating });
  } catch (err) {
    next(err);
  }
});

// GET /api/ratings/summary?driverId=...&hospitalId=...
router.get('/summary', authenticate, async (req, res, next) => {
  try {
    const filter = { isHiddenByAdmin: false };
    if (req.query.driverId) filter.driverId = req.query.driverId;
    if (req.query.hospitalId) filter.hospitalId = req.query.hospitalId;

    const reviews = await Rating.find(filter)
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('userId', 'fullName')
      .populate('driverId', 'fullName')
      .populate('hospitalId', 'hospitalName');

    const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const r of reviews) {
      const val = req.query.hospitalId ? (r.hospitalRating || r.driverRating) : r.driverRating;
      const bucket = Math.min(5, Math.max(1, Math.round(val)));
      dist[bucket] += 1;
    }

    res.json({ reviews, total: reviews.length, distribution: dist });
  } catch (err) {
    next(err);
  }
});

// POST /api/ratings/:id/report
router.post('/:id/report', authenticate, async (req, res, next) => {
  try {
    const rating = await Rating.findByIdAndUpdate(
      req.params.id,
      { reportedInappropriate: true, reportReason: req.body.reason || 'Reported by portal user' },
      { new: true }
    );
    if (!rating) return res.status(404).json({ message: 'Rating not found.' });
    res.json({ message: 'Review flagged for admin moderation.', rating });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
module.exports.recomputeEntityRatings = recomputeEntityRatings;
