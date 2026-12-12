const express = require('express');
const HospitalFacility = require('../models/HospitalFacility');
const Trip = require('../models/Trip');
const MedicalHistory = require('../models/MedicalHistory');
const Rating = require('../models/Rating');
const { authenticate, requireRole, requireVerifiedHospital } = require('../middleware/auth');
const { sendNotification, getSocketIO } = require('../services/notificationService');

const router = express.Router();
router.use(authenticate, requireRole('hospital'));

// GET /api/hospital/dashboard
router.get('/dashboard', async (req, res, next) => {
  try {
    let facility = await HospitalFacility.findOne({ hospitalId: req.user._id });
    if (!facility) {
      facility = await HospitalFacility.create({
        hospitalId: req.user._id,
        updatedByStaffName: req.user.authorisedRepresentative?.name || 'Staff',
        isSimulatedDemo: true,
      });
    }

    const incomingTrips = await Trip.find({
      hospitalId: req.user._id,
      currentStatus: { $nin: ['Trip Completed', 'Cancelled'] },
    })
      .sort({ createdAt: -1 })
      .populate('driverId', 'fullName phone ratingAverage')
      .populate('ambulanceId', 'registrationNumber type modelName equipment')
      .populate('userId', 'fullName phone bloodGroup age gender')
      .populate('requestId', 'requestCode emergencyType priority pickupAddress patientName patientPhone patientAge patientGender shareMedicalHistoryConsent');

    // Business Rule #7: Only expose MedicalHistory if user gave explicit consent for this trip
    const enrichedIncoming = await Promise.all(
      incomingTrips.map(async (trip) => {
        const obj = trip.toObject();
        if (trip.shareMedicalHistoryConsent) {
          obj.consentedMedicalHistory = await MedicalHistory.findOne({ userId: trip.userId?._id || trip.userId });
        } else {
          obj.consentedMedicalHistory = null;
        }
        return obj;
      })
    );

    const completedCount = await Trip.countDocuments({
      hospitalId: req.user._id,
      currentStatus: 'Trip Completed',
    });

    res.json({
      hospital: req.user,
      facility,
      incomingTrips: enrichedIncoming,
      stats: {
        totalIncoming: enrichedIncoming.length,
        pendingDecision: enrichedIncoming.filter((t) => t.hospitalDecision === 'Pending').length,
        acceptedIncoming: enrichedIncoming.filter((t) => t.hospitalDecision === 'Accepted').length,
        completedRecords: completedCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/hospital/profile
router.put('/profile', async (req, res, next) => {
  try {
    const {
      hospitalName, logoUrl, address, contactNumber, emergencyContact,
      category, departments, workingHours, lat, lng,
    } = req.body;

    if (hospitalName) req.user.hospitalName = hospitalName;
    if (logoUrl !== undefined) req.user.logoUrl = logoUrl;
    if (address) req.user.address = address;
    if (contactNumber) req.user.contactNumber = contactNumber;
    if (emergencyContact !== undefined) req.user.emergencyContact = emergencyContact;
    if (category) req.user.category = category;
    if (Array.isArray(departments)) req.user.departments = departments;
    if (workingHours) req.user.workingHours = workingHours;
    if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
      req.user.location = { type: 'Point', coordinates: [Number(lng), Number(lat)] };
    }
    await req.user.save();
    res.json({ message: 'Hospital profile updated.', hospital: req.user });
  } catch (err) {
    next(err);
  }
});

// PUT /api/hospital/facilities
router.put('/facilities', requireVerifiedHospital, async (req, res, next) => {
  try {
    const {
      emergencyDepartmentOpen,
      emergencyBeds,
      icuBeds,
      ventilators,
      traumaCare,
      cardiacCare,
      maternityCare,
      otherFacilities,
      staffName,
    } = req.body;

    let facility = await HospitalFacility.findOne({ hospitalId: req.user._id });
    if (!facility) {
      facility = new HospitalFacility({ hospitalId: req.user._id });
    }

    if (emergencyDepartmentOpen !== undefined) facility.emergencyDepartmentOpen = Boolean(emergencyDepartmentOpen);
    if (emergencyBeds) {
      facility.emergencyBeds = {
        total: Math.max(0, Number(emergencyBeds.total) || 0),
        available: Math.max(0, Number(emergencyBeds.available) || 0),
      };
    }
    if (icuBeds) {
      facility.icuBeds = {
        total: Math.max(0, Number(icuBeds.total) || 0),
        available: Math.max(0, Number(icuBeds.available) || 0),
      };
    }
    if (ventilators) {
      facility.ventilators = {
        total: Math.max(0, Number(ventilators.total) || 0),
        available: Math.max(0, Number(ventilators.available) || 0),
      };
    }
    if (traumaCare !== undefined) facility.traumaCare = Boolean(traumaCare);
    if (cardiacCare !== undefined) facility.cardiacCare = Boolean(cardiacCare);
    if (maternityCare !== undefined) facility.maternityCare = Boolean(maternityCare);
    if (Array.isArray(otherFacilities)) facility.otherFacilities = otherFacilities;

    const actor = staffName || req.user.authorisedRepresentative?.name || 'Hospital Staff';
    facility.updatedByStaffName = actor;
    facility.lastUpdatedAt = new Date();
    facility.updateHistory.unshift({
      staffName: actor,
      summary: `ED: ${facility.emergencyDepartmentOpen ? 'Open' : 'Closed'}, ER Beds: ${facility.emergencyBeds.available}/${facility.emergencyBeds.total}, ICU: ${facility.icuBeds.available}/${facility.icuBeds.total}, Vent: ${facility.ventilators.available}/${facility.ventilators.total}`,
      updatedAt: facility.lastUpdatedAt,
    });
    facility.updateHistory = facility.updateHistory.slice(0, 20);
    await facility.save();

    res.json({ message: 'Emergency facility availability updated with timestamp.', facility });
  } catch (err) {
    next(err);
  }
});

// POST /api/hospital/trips/:tripId/decision
router.post('/trips/:tripId/decision', requireVerifiedHospital, async (req, res, next) => {
  try {
    const { decision, note } = req.body;
    if (!['Accepted', 'Rejected'].includes(decision)) {
      return res.status(400).json({ message: 'Decision must be Accepted or Rejected.' });
    }

    const trip = await Trip.findOne({ _id: req.params.tripId, hospitalId: req.user._id });
    if (!trip) return res.status(404).json({ message: 'Incoming trip not found.' });

    trip.hospitalDecision = decision;
    trip.hospitalDecisionAt = new Date();
    trip.hospitalDecisionNote = note || '';
    await trip.save();

    await Promise.all([
      sendNotification({
        recipientId: trip.driverId,
        recipientRole: 'driver',
        title: `Hospital ${decision} Incoming Ambulance`,
        message: `${req.user.hospitalName} marked your incoming transfer as ${decision}. ${note || ''}`,
        type: 'hospital',
        relatedTripId: trip._id,
      }),
      sendNotification({
        recipientId: trip.userId,
        recipientRole: 'user',
        title: `Hospital Update: ${decision}`,
        message: `${req.user.hospitalName} has ${decision.toLowerCase()} the emergency transfer notification.`,
        type: 'hospital',
        relatedTripId: trip._id,
      }),
    ]);

    const io = getSocketIO();
    if (io) {
      io.to(`trip:${trip._id}`).emit('hospital:decision_update', {
        tripId: trip._id,
        hospitalDecision: decision,
        note: trip.hospitalDecisionNote,
      });
    }

    res.json({ message: `Incoming ambulance ${decision.toLowerCase()}.`, trip });
  } catch (err) {
    next(err);
  }
});

// GET /api/hospital/history
router.get('/history', async (req, res, next) => {
  try {
    const [trips, ratings] = await Promise.all([
      Trip.find({ hospitalId: req.user._id })
        .sort({ createdAt: -1 })
        .populate('driverId', 'fullName phone')
        .populate('ambulanceId', 'registrationNumber type')
        .populate('requestId', 'requestCode emergencyType priority patientName'),
      Rating.find({ hospitalId: req.user._id, isHiddenByAdmin: false })
        .sort({ createdAt: -1 })
        .populate('userId', 'fullName'),
    ]);

    res.json({ trips, ratings });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
