const express = require('express');
const Driver = require('../models/Driver');
const Ambulance = require('../models/Ambulance');
const EmergencyRequest = require('../models/EmergencyRequest');
const Trip = require('../models/Trip');
const TripStatusLog = require('../models/TripStatusLog');
const Rating = require('../models/Rating');
const Warning = require('../models/Warning');
const PaymentAndFine = require('../models/PaymentAndFine');
const Hospital = require('../models/Hospital');
const MedicalHistory = require('../models/MedicalHistory');
const { authenticate, requireRole, requireVerifiedDriver } = require('../middleware/auth');
const { findSuitableAmbulances } = require('../services/allocationService');
const { sendNotification, getSocketIO } = require('../services/notificationService');
const { startSimulatedTripMovement, stopSimulatedTripMovement } = require('../services/simulationService');
const env = require('../config/env');

const router = express.Router();
router.use(authenticate, requireRole('driver'));

// GET /api/driver/dashboard
router.get('/dashboard', async (req, res, next) => {
  try {
    const ambulance = req.user.ambulanceId
      ? await Ambulance.findById(req.user.ambulanceId)
      : await Ambulance.findOne({ driverId: req.user._id });

    const incomingRequests = await EmergencyRequest.find({
      assignedDriverId: req.user._id,
      status: 'Awaiting Driver',
    })
      .sort({ createdAt: -1 })
      .populate('recommendedHospitalId', 'hospitalName address category location contactNumber');

    const activeTrip = await Trip.findOne({
      driverId: req.user._id,
      currentStatus: { $nin: ['Trip Completed', 'Cancelled'] },
    })
      .populate('userId', 'fullName phone')
      .populate('hospitalId', 'hospitalName address category contactNumber location')
      .populate('requestId', 'requestCode emergencyType priority pickupAddress patientName patientPhone shareMedicalHistoryConsent');

    let timeline = [];
    if (activeTrip) {
      timeline = await TripStatusLog.find({ tripId: activeTrip._id }).sort({ timestamp: 1 });
    }

    res.json({
      driver: req.user,
      ambulance,
      incomingRequests,
      activeTrip,
      timeline,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/driver/profile
router.put('/profile', async (req, res, next) => {
  try {
    const { fullName, phone, address, profilePicture } = req.body;
    if (fullName) req.user.fullName = fullName;
    if (phone) req.user.phone = phone;
    if (address !== undefined) req.user.address = address;
    if (profilePicture !== undefined) req.user.profilePicture = profilePicture;
    await req.user.save();
    res.json({ message: 'Driver profile updated.', driver: req.user });
  } catch (err) {
    next(err);
  }
});

// PUT /api/driver/ambulance
router.put('/ambulance', async (req, res, next) => {
  try {
    const { registrationNumber, type, modelName, equipment } = req.body;
    let amb = req.user.ambulanceId
      ? await Ambulance.findById(req.user.ambulanceId)
      : await Ambulance.findOne({ driverId: req.user._id });

    if (!amb) {
      if (!registrationNumber) {
        return res.status(400).json({ message: 'Ambulance registration number is required.' });
      }
      amb = await Ambulance.create({
        registrationNumber: registrationNumber.toUpperCase(),
        type: type === 'ALS' ? 'ALS' : 'BLS',
        modelName: modelName || 'Emergency Ambulance',
        driverId: req.user._id,
        status: 'Offline',
      });
      req.user.ambulanceId = amb._id;
      await req.user.save();
    } else {
      if (registrationNumber) amb.registrationNumber = registrationNumber.toUpperCase();
      if (type) amb.type = type === 'ALS' ? 'ALS' : 'BLS';
      if (modelName) amb.modelName = modelName;
      if (equipment) {
        amb.equipment = {
          oxygenCylinder: Boolean(equipment.oxygenCylinder),
          defibrillator: Boolean(equipment.defibrillator),
          stretcher: Boolean(equipment.stretcher),
          ventilator: Boolean(equipment.ventilator),
          firstAid: Boolean(equipment.firstAid),
          otherEquipment: Array.isArray(equipment.otherEquipment) ? equipment.otherEquipment : [],
        };
      }
      await amb.save();
    }

    res.json({ message: 'Ambulance & equipment updated.', ambulance: amb });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/driver/availability
router.patch('/availability', requireVerifiedDriver, async (req, res, next) => {
  try {
    const { online } = req.body;
    const amb = req.user.ambulanceId
      ? await Ambulance.findById(req.user.ambulanceId)
      : await Ambulance.findOne({ driverId: req.user._id });

    if (!amb) {
      return res.status(400).json({ message: 'No approved ambulance is assigned to your profile.' });
    }

    const activeTrip = await Trip.findOne({
      driverId: req.user._id,
      currentStatus: { $nin: ['Trip Completed', 'Cancelled'] },
    });
    if (activeTrip && !online) {
      return res.status(400).json({ message: 'Cannot go offline while an active trip is in progress.' });
    }
    if (activeTrip) {
      return res.json({ availabilityStatus: 'Busy', ambulanceStatus: amb.status });
    }

    req.user.manualOffline = !online;
    req.user.availabilityStatus = online ? 'Available' : 'Offline';
    await req.user.save();

    amb.status = online ? 'Available' : 'Offline';
    await amb.save();

    res.json({
      message: online ? 'You are now Online & Available for SOS requests.' : 'You are now Offline.',
      availabilityStatus: req.user.availabilityStatus,
      ambulanceStatus: amb.status,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/driver/location
router.post('/location', async (req, res, next) => {
  try {
    const lat = Number(req.body.lat);
    const lng = Number(req.body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ message: 'Valid lat and lng coordinates required.' });
    }

    const amb = await Ambulance.findOneAndUpdate(
      { driverId: req.user._id },
      {
        location: { type: 'Point', coordinates: [lng, lat] },
        locationUpdatedAt: new Date(),
        isSimulatedDemo: Boolean(req.body.isSimulatedDemo),
      },
      { new: true }
    );

    const activeTrip = await Trip.findOne({
      driverId: req.user._id,
      currentStatus: { $nin: ['Trip Completed', 'Cancelled'] },
    });

    if (activeTrip) {
      activeTrip.currentAmbulanceLocation = { type: 'Point', coordinates: [lng, lat] };
      await activeTrip.save();
      const io = getSocketIO();
      if (io) {
        const payload = {
          tripId: String(activeTrip._id),
          ambulanceId: String(amb?._id || ''),
          location: activeTrip.currentAmbulanceLocation,
          isSimulatedDemo: Boolean(req.body.isSimulatedDemo),
          timestamp: new Date().toISOString(),
        };
        io.to(`trip:${activeTrip._id}`).emit('trip:location_update', payload);
        io.to(`user:${activeTrip.userId}`).emit('trip:location_update', payload);
        if (activeTrip.hospitalId) {
          io.to(`hospital:${activeTrip.hospitalId}`).emit('trip:location_update', payload);
        }
        io.to('role:admin').emit('ambulance:location_update', payload);
      }
    }

    res.json({ location: amb?.location || null });
  } catch (err) {
    next(err);
  }
});

// POST /api/driver/requests/:requestId/accept
router.post('/requests/:requestId/accept', requireVerifiedDriver, async (req, res, next) => {
  try {
    // Business Rule #3: An ambulance cannot accept multiple active trips simultaneously.
    const existingActive = await Trip.findOne({
      driverId: req.user._id,
      currentStatus: { $nin: ['Trip Completed', 'Cancelled'] },
    });
    if (existingActive) {
      return res.status(409).json({
        message: 'You already have an active trip in progress. Complete it before accepting another.',
      });
    }

    const sosReq = await EmergencyRequest.findOne({
      _id: req.params.requestId,
      assignedDriverId: req.user._id,
      status: 'Awaiting Driver',
    });
    if (!sosReq) {
      return res.status(404).json({ message: 'Request not found or no longer awaiting your response.' });
    }

    const amb = await Ambulance.findOne({ driverId: req.user._id, isActive: true });
    if (!amb || amb.status !== 'Available') {
      return res.status(409).json({ message: 'Assigned ambulance is not currently available.' });
    }

    // Lock driver and ambulance atomically as Busy
    amb.status = 'Busy';
    await amb.save();
    req.user.availabilityStatus = 'Busy';
    req.user.totalTrips += 1;
    await req.user.save();

    sosReq.status = 'Assigned';
    await sosReq.save();

    const hospital = sosReq.recommendedHospitalId
      ? await Hospital.findById(sosReq.recommendedHospitalId)
      : null;

    const trip = await Trip.create({
      tripCode: `TRP-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
      requestId: sosReq._id,
      userId: sosReq.userId,
      driverId: req.user._id,
      ambulanceId: amb._id,
      hospitalId: hospital?._id || null,
      currentStatus: 'Request Accepted',
      pickupLocation: sosReq.pickupLocation,
      hospitalLocation: hospital?.location || null,
      currentAmbulanceLocation: amb.location,
      estimatedDistanceKm: sosReq.estimatedFareBreakdown?.estimatedDistanceKm || 5,
      estimatedEtaMinutes: 8,
      finalFareBreakdown: {
        baseFare: sosReq.estimatedFareBreakdown?.baseFare || 250,
        distanceCharge: sosReq.estimatedFareBreakdown?.distanceCharge || 125,
        prioritySurcharge: sosReq.estimatedFareBreakdown?.prioritySurcharge || 0,
        equipmentCharge: sosReq.estimatedFareBreakdown?.equipmentCharge || 0,
        cancellationFee: 0,
        totalAmount: sosReq.estimatedFareBreakdown?.totalEstimatedFare || 375,
      },
      shareMedicalHistoryConsent: sosReq.shareMedicalHistoryConsent,
    });

    await TripStatusLog.create({
      tripId: trip._id,
      requestId: sosReq._id,
      status: 'Request Accepted',
      updatedById: req.user._id,
      updatedByRole: 'driver',
      note: `Accepted by ${req.user.fullName} (${amb.registrationNumber})`,
      location: amb.location,
    });

    await sendNotification({
      recipientId: sosReq.userId,
      recipientRole: 'user',
      title: 'Driver Assigned & Accepted',
      message: `${req.user.fullName} (${amb.registrationNumber}) accepted your SOS and is preparing to depart.`,
      type: 'trip',
      relatedTripId: trip._id,
      relatedRequestId: sosReq._id,
    });

    if (hospital) {
      let consentedMed = null;
      if (sosReq.shareMedicalHistoryConsent) {
        consentedMed = await MedicalHistory.findOne({ userId: sosReq.userId });
      }
      await sendNotification({
        recipientId: hospital._id,
        recipientRole: 'hospital',
        title: 'Incoming Ambulance Notification',
        message: `${amb.type} Ambulance ${amb.registrationNumber} assigned (${sosReq.emergencyType} - ${sosReq.priority}). ETA ~${trip.estimatedEtaMinutes} min.`,
        type: 'hospital',
        relatedTripId: trip._id,
        relatedRequestId: sosReq._id,
      });

      const io = getSocketIO();
      if (io) {
        io.to(`hospital:${hospital._id}`).emit('hospital:incoming_ambulance', {
          trip,
          request: sosReq,
          consentedMedicalHistory: consentedMed,
        });
      }
    }

    const io = getSocketIO();
    if (io) {
      io.to(`user:${sosReq.userId}`).emit('trip:status_update', {
        tripId: trip._id,
        status: 'Request Accepted',
        trip,
      });
      io.to('role:admin').emit('trip:status_update', { tripId: trip._id, status: 'Request Accepted' });
      // Start live simulated GPS progression along route for seamless demonstration
      startSimulatedTripMovement({ tripId: trip._id, io });
    }

    res.json({ message: 'Emergency request accepted.', trip });
  } catch (err) {
    next(err);
  }
});

// POST /api/driver/requests/:requestId/reject
router.post('/requests/:requestId/reject', requireVerifiedDriver, async (req, res, next) => {
  try {
    const sosReq = await EmergencyRequest.findOne({
      _id: req.params.requestId,
      assignedDriverId: req.user._id,
      status: 'Awaiting Driver',
    });
    if (!sosReq) {
      return res.status(404).json({ message: 'Request not found or already handled.' });
    }

    req.user.rejectedRequestsCount += 1;
    await req.user.save();

    sosReq.rejectedByDriverIds.push(req.user._id);

    // Reallocate to next suitable ambulance
    const [lng, lat] = sosReq.pickupLocation.coordinates;
    const candidates = await findSuitableAmbulances({
      lat,
      lng,
      emergencyType: sosReq.emergencyType,
      priority: sosReq.priority,
      preferredAmbulanceType: sosReq.preferredAmbulanceType,
      excludeDriverIds: sosReq.rejectedByDriverIds,
    });

    const nextCandidate = candidates[0] || null;
    if (nextCandidate) {
      sosReq.assignedDriverId = nextCandidate.driver._id;
      sosReq.assignedAmbulanceId = nextCandidate.ambulance._id;
      sosReq.allocationReason = nextCandidate.allocationReason;
      sosReq.driverOfferExpiresAt = new Date(Date.now() + env.driverAcceptTimeoutSeconds * 1000);
      await sosReq.save();

      await sendNotification({
        recipientId: nextCandidate.driver._id,
        recipientRole: 'driver',
        title: `Reassigned ${sosReq.priority} SOS Request`,
        message: `${sosReq.emergencyType} at ${sosReq.pickupAddress} (${nextCandidate.distanceKm} km away).`,
        type: 'sos',
        relatedRequestId: sosReq._id,
      });

      const io = getSocketIO();
      if (io) {
        io.to(`driver:${nextCandidate.driver._id}`).emit('driver:incoming_request', {
          request: sosReq,
          distanceKm: nextCandidate.distanceKm,
          etaMinutes: nextCandidate.etaMinutes,
          countdownSeconds: env.driverAcceptTimeoutSeconds,
          expiresAt: sosReq.driverOfferExpiresAt.toISOString(),
        });
      }
    } else {
      sosReq.assignedDriverId = null;
      sosReq.assignedAmbulanceId = null;
      sosReq.status = 'No Driver Available';
      await sosReq.save();

      await sendNotification({
        recipientId: sosReq.userId,
        recipientRole: 'user',
        title: 'Reassignment Update',
        message: 'No alternate verified drivers are currently available. Please call 112 / 108 immediately.',
        type: 'sos',
        relatedRequestId: sosReq._id,
      });
    }

    res.json({ message: 'Request rejected and handled by allocation engine.', reassigned: Boolean(nextCandidate) });
  } catch (err) {
    next(err);
  }
});

// POST /api/driver/trips/:tripId/status
router.post('/trips/:tripId/status', requireVerifiedDriver, async (req, res, next) => {
  try {
    const { status, note } = req.body;
    const validTransitions = [
      'Request Accepted',
      'On the Way',
      'Reached Pickup Location',
      'Patient Onboard',
      'Reached Hospital',
      'Trip Completed',
    ];
    if (!validTransitions.includes(status)) {
      return res.status(400).json({ message: 'Invalid trip status step.' });
    }

    const trip = await Trip.findOne({ _id: req.params.tripId, driverId: req.user._id });
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });
    if (['Trip Completed', 'Cancelled'].includes(trip.currentStatus)) {
      return res.status(400).json({ message: 'Trip is already finalized.' });
    }

    trip.currentStatus = status;
    if (status === 'Trip Completed') {
      trip.completedAt = new Date();
      trip.estimatedEtaMinutes = 0;
    }
    await trip.save();

    const amb = await Ambulance.findById(trip.ambulanceId);
    const log = await TripStatusLog.create({
      tripId: trip._id,
      requestId: trip.requestId,
      status,
      updatedById: req.user._id,
      updatedByRole: 'driver',
      note: note || '',
      location: amb?.location || trip.currentAmbulanceLocation,
    });

    const sosReq = await EmergencyRequest.findById(trip.requestId);
    if (sosReq) {
      if (status === 'Trip Completed') {
        sosReq.status = 'Completed';
      } else {
        sosReq.status = 'In Progress';
      }
      await sosReq.save();
    }

    if (status === 'Trip Completed') {
      stopSimulatedTripMovement(trip._id);
      // Business Rule #4: Automatically restore Available status unless driver manually chose Offline
      const nextStatus = req.user.manualOffline ? 'Offline' : 'Available';
      req.user.availabilityStatus = nextStatus;
      req.user.completedTrips += 1;
      req.user.totalEarnings += trip.finalFareBreakdown?.totalAmount || 0;
      await req.user.save();

      if (amb) {
        amb.status = nextStatus;
        await amb.save();
      }

      await PaymentAndFine.create({
        invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
        requestId: trip.requestId,
        tripId: trip._id,
        userId: trip.userId,
        driverId: req.user._id,
        type: 'Trip Fare',
        amount: trip.finalFareBreakdown?.totalAmount || 0,
        breakdown: trip.finalFareBreakdown,
        status: sosReq?.priority === 'Critical' ? 'Deferred (Critical)' : 'Paid (Demo)',
        notes: sosReq?.priority === 'Critical'
          ? 'Critical emergency never blocked by payment; settled post-trip.'
          : 'Completed emergency trip invoice (Demo)',
      });
    }

    await sendNotification({
      recipientId: trip.userId,
      recipientRole: 'user',
      title: `Trip Update: ${status}`,
      message: `Ambulance ${amb?.registrationNumber || ''} status updated to "${status}".`,
      type: 'trip',
      relatedTripId: trip._id,
      relatedRequestId: trip.requestId,
    });

    const io = getSocketIO();
    if (io) {
      const eventPayload = { tripId: String(trip._id), status, log, trip };
      io.to(`trip:${trip._id}`).emit('trip:status_update', eventPayload);
      io.to(`user:${trip.userId}`).emit('trip:status_update', eventPayload);
      if (trip.hospitalId) {
        io.to(`hospital:${trip.hospitalId}`).emit('trip:status_update', eventPayload);
      }
      if (trip.shareToken) {
        io.to(`share:${trip.shareToken}`).emit('trip:status_update', eventPayload);
      }
      io.to('role:admin').emit('trip:status_update', eventPayload);
    }

    res.json({ message: `Trip status updated to ${status}.`, trip, log });
  } catch (err) {
    next(err);
  }
});

// GET /api/driver/history
router.get('/history', async (req, res, next) => {
  try {
    const [trips, ratings, warnings, rejectedRequests] = await Promise.all([
      Trip.find({ driverId: req.user._id })
        .sort({ createdAt: -1 })
        .populate('userId', 'fullName phone')
        .populate('hospitalId', 'hospitalName address')
        .populate('requestId', 'requestCode emergencyType priority pickupAddress'),
      Rating.find({ driverId: req.user._id, isHiddenByAdmin: false })
        .sort({ createdAt: -1 })
        .populate('userId', 'fullName'),
      Warning.find({ targetId: req.user._id, targetRole: 'driver' }).sort({ createdAt: -1 }),
      EmergencyRequest.find({ rejectedByDriverIds: req.user._id })
        .sort({ createdAt: -1 })
        .select('requestCode emergencyType priority pickupAddress createdAt'),
    ]);

    res.json({
      trips,
      ratings,
      warnings,
      rejectedRequests,
      summary: {
        totalTrips: req.user.totalTrips,
        completedTrips: req.user.completedTrips,
        rejectedRequestsCount: req.user.rejectedRequestsCount,
        totalEarnings: req.user.totalEarnings,
        ratingAverage: req.user.ratingAverage,
        warningsCount: req.user.warningsCount,
        finesTotal: req.user.finesTotal,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
