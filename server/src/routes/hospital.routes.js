const express = require('express');
const HospitalFacility = require('../models/HospitalFacility');
const Trip = require('../models/Trip');
const MedicalHistory = require('../models/MedicalHistory');
const Rating = require('../models/Rating');
const Admin = require('../models/Admin');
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
        updatedByStaffName: req.user.authorisedRepresentative?.name || 'Hospital Admin',
        updatedByStaffRole: 'Hospital Admin',
        facilityVerificationStatus: 'Pending Verification',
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
      .populate('requestId', 'requestCode bookingType emergencyType priority pickupAddress patientName patientPhone patientAge patientGender shareMedicalHistoryConsent');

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

// GET /api/hospital/staff
router.get('/staff', async (req, res) => {
  res.json({
    representative: req.user.authorisedRepresentative,
    authorizedStaff: req.user.authorizedStaff || [],
  });
});

// POST /api/hospital/staff (Authorize a staff member / doctor)
router.post('/staff', requireVerifiedHospital, async (req, res, next) => {
  try {
    const { name, role = 'Duty Officer', staffCode = '', isAuthorized = true } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Staff member name is required.' });
    }
    const existingIdx = (req.user.authorizedStaff || []).findIndex(
      (s) => s.name.toLowerCase() === String(name).trim().toLowerCase()
    );
    if (existingIdx >= 0) {
      req.user.authorizedStaff[existingIdx].role = role;
      req.user.authorizedStaff[existingIdx].isAuthorized = Boolean(isAuthorized);
      if (staffCode) req.user.authorizedStaff[existingIdx].staffCode = staffCode;
    } else {
      req.user.authorizedStaff.push({
        name: String(name).trim(),
        role,
        staffCode: staffCode || `STF-${Date.now().toString().slice(-4)}`,
        isAuthorized: Boolean(isAuthorized),
      });
    }
    await req.user.save();
    res.status(201).json({ message: 'Authorized hospital staff list updated.', authorizedStaff: req.user.authorizedStaff });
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

// PUT /api/hospital/facilities (Authorized staff check + validation + anomaly flagging)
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
      staffRole,
    } = req.body;

    const actorName = String(staffName || '').trim();
    if (!actorName) {
      return res.status(400).json({ message: 'Updating staff member name is required for verification.' });
    }

    // Staff authorization check
    const repName = req.user.authorisedRepresentative?.name?.trim().toLowerCase();
    const staffEntry = (req.user.authorizedStaff || []).find(
      (s) => s.name.trim().toLowerCase() === actorName.toLowerCase()
    );
    const isAuthorizedActor =
      (repName && actorName.toLowerCase() === repName) ||
      (staffEntry && staffEntry.isAuthorized === true);

    if (!isAuthorizedActor) {
      return res.status(403).json({
        message: `Unauthorized update: "${actorName}" is not listed as an authorized hospital administrator or verified staff member.`,
      });
    }

    const effectiveRole = staffRole || staffEntry?.role || 'Hospital Admin';

    // Validate counts
    const validatePair = (pair, label) => {
      if (!pair) return null;
      const total = Number(pair.total);
      const avail = Number(pair.available);
      if (!Number.isInteger(total) || !Number.isInteger(avail) || total < 0 || avail < 0) {
        return `${label} counts must be non-negative whole numbers.`;
      }
      if (avail > total) {
        return `${label}: Available count (${avail}) cannot exceed Total capacity (${total}).`;
      }
      return null;
    };

    const errMsg =
      validatePair(emergencyBeds, 'Emergency Beds') ||
      validatePair(icuBeds, 'ICU Beds') ||
      validatePair(ventilators, 'Ventilators');
    if (errMsg) {
      return res.status(400).json({ message: errMsg });
    }

    let facility = await HospitalFacility.findOne({ hospitalId: req.user._id });
    if (!facility) {
      facility = new HospitalFacility({ hospitalId: req.user._id });
    }

    const prevErTotal = facility.emergencyBeds?.total ?? 0;
    const nextErTotal = emergencyBeds ? Number(emergencyBeds.total) : prevErTotal;
    const nextEdOpen = emergencyDepartmentOpen !== undefined ? Boolean(emergencyDepartmentOpen) : facility.emergencyDepartmentOpen;

    // Detect unusual / inconsistent facility updates for Admin & Hospital Admin review
    const flagReasons = [];
    if (prevErTotal > 0 && Math.abs(nextErTotal - prevErTotal) >= Math.max(15, prevErTotal * 0.5)) {
      flagReasons.push(`Large capacity change (${prevErTotal} → ${nextErTotal} ER beds)`);
    }
    if (nextEdOpen && nextErTotal === 0) {
      flagReasons.push('Emergency Department marked Open with 0 total ER beds');
    }

    if (emergencyDepartmentOpen !== undefined) facility.emergencyDepartmentOpen = Boolean(emergencyDepartmentOpen);
    if (emergencyBeds) {
      facility.emergencyBeds = { total: Number(emergencyBeds.total), available: Number(emergencyBeds.available) };
    }
    if (icuBeds) {
      facility.icuBeds = { total: Number(icuBeds.total), available: Number(icuBeds.available) };
    }
    if (ventilators) {
      facility.ventilators = { total: Number(ventilators.total), available: Number(ventilators.available) };
    }
    if (traumaCare !== undefined) facility.traumaCare = Boolean(traumaCare);
    if (cardiacCare !== undefined) facility.cardiacCare = Boolean(cardiacCare);
    if (maternityCare !== undefined) facility.maternityCare = Boolean(maternityCare);
    if (Array.isArray(otherFacilities)) facility.otherFacilities = otherFacilities;

    const isFlagged = flagReasons.length > 0;
    facility.updatedByStaffName = actorName;
    facility.updatedByStaffRole = effectiveRole;
    facility.lastUpdatedAt = new Date();
    facility.flaggedForReview = isFlagged;
    facility.flagReason = flagReasons.join('; ');
    // Never automatically mark submitted facility updates as independently verified!
    facility.facilityVerificationStatus = isFlagged ? 'Flagged for Review' : 'Pending Verification';

    facility.updateHistory.unshift({
      staffName: actorName,
      staffRole: effectiveRole,
      summary: `ED: ${facility.emergencyDepartmentOpen ? 'Open' : 'Closed'}, ER: ${facility.emergencyBeds.available}/${facility.emergencyBeds.total}, ICU: ${facility.icuBeds.available}/${facility.icuBeds.total}, Vent: ${facility.ventilators.available}/${facility.ventilators.total}`,
      flagged: isFlagged,
      flagReason: facility.flagReason,
      reviewStatus: isFlagged ? 'Flagged' : 'Pending Review',
      updatedAt: facility.lastUpdatedAt,
    });
    facility.updateHistory = facility.updateHistory.slice(0, 30);
    await facility.save();

    if (isFlagged) {
      const admins = await Admin.find().select('_id');
      await Promise.all(
        admins.map((a) =>
          sendNotification({
            recipientId: a._id,
            recipientRole: 'admin',
            title: 'Hospital Facility Update Flagged',
            message: `${req.user.hospitalName} update by ${actorName} flagged: ${facility.flagReason}`,
            type: 'hospital',
          })
        )
      );
    }

    res.json({
      message: isFlagged
        ? `Facility update saved and flagged for review (${facility.flagReason}).`
        : 'Facility update saved (Pending Admin verification).',
      facility,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/hospital/facilities/review/:logId (Hospital Administrator internal review of staff update)
router.post('/facilities/review/:logId', requireVerifiedHospital, async (req, res, next) => {
  try {
    const { decision, reviewerName } = req.body;
    if (!['Approved', 'Flagged'].includes(decision)) {
      return res.status(400).json({ message: 'Decision must be Approved or Flagged.' });
    }
    const facility = await HospitalFacility.findOne({ hospitalId: req.user._id });
    if (!facility) return res.status(404).json({ message: 'Facility record not found.' });

    const entry = facility.updateHistory.id(req.params.logId);
    if (!entry) return res.status(404).json({ message: 'Update log entry not found.' });

    entry.reviewStatus = decision;
    entry.reviewedBy = reviewerName || req.user.authorisedRepresentative?.name || 'Hospital Admin';
    if (decision === 'Flagged') {
      entry.flagged = true;
      facility.flaggedForReview = true;
      facility.facilityVerificationStatus = 'Flagged for Review';
    }
    await facility.save();
    res.json({ message: `Staff update marked as ${decision}.`, facility });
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
        message: `${req.user.hospitalName} updated emergency handover status to ${decision.toLowerCase()}.`,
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
        .populate('requestId', 'requestCode bookingType emergencyType priority patientName'),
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
