const express = require('express');
const Ambulance = require('../models/Ambulance');
const EmergencyRequest = require('../models/EmergencyRequest');
const Trip = require('../models/Trip');
const TripStatusLog = require('../models/TripStatusLog');
const Rating = require('../models/Rating');
const Warning = require('../models/Warning');
const Hospital = require('../models/Hospital');
const MedicalHistory = require('../models/MedicalHistory');
const { authenticate, requireRole, requireVerifiedDriver } = require('../middleware/auth');
const { haversineDistanceKm } = require('../services/pricingService');
const { sendNotification, getSocketIO } = require('../services/notificationService');
const { startSimulatedTripMovement, stopSimulatedTripMovement } = require('../services/simulationService');
const { clearDispatchRetry } = require('../services/dispatchService');
const { recommendHospitals } = require('../services/hospitalService');

const router = express.Router();
router.use(authenticate, requireRole('driver'));

const DRIVER_TRIP_STEPS = [
  'Driver Accepted',
  'Ambulance On the Way',
  'Driver Reached Pickup Location',
  'Patient Onboard',
  'Reached Hospital',
  'Trip Completed',
];

const PATIENT_STAGE_MESSAGES = {
  'Driver Accepted': 'Driver has accepted your emergency request and is preparing to depart.',
  'Ambulance On the Way': 'Ambulance is on the way to your pickup location.',
  'Driver Reached Pickup Location': 'Ambulance has reached your pickup location.',
  'Patient Onboard': 'Patient is onboard the ambulance; heading to the hospital.',
  'Reached Hospital': 'Ambulance has reached the hospital.',
  'Trip Completed': 'Emergency trip completed safely.',
};

// GET /api/driver/dashboard
router.get('/dashboard', async (req, res, next) => {
  try {
    const ambulance = req.user.ambulanceId
      ? await Ambulance.findById(req.user.ambulanceId)
      : await Ambulance.findOne({ driverId: req.user._id });

    // Multi-driver broadcast: fetch all awaiting requests where this driver was notified & hasn't rejected
    const rawIncoming = await EmergencyRequest.find({
      status: 'Awaiting Driver',
      $or: [{ notifiedDriverIds: req.user._id }, { assignedDriverId: req.user._id }],
      rejectedByDriverIds: { $ne: req.user._id },
    })
      .sort({ createdAt: -1 })
      .populate('recommendedHospitalId', 'hospitalName address category location contactNumber')
      .lean();

    const [ambLng, ambLat] = ambulance?.location?.coordinates || [77.209, 28.6139];
    const incomingRequests = rawIncoming.map((r) => {
      const [pLng, pLat] = r.pickupLocation?.coordinates || [77.209, 28.6139];
      const distanceKm = haversineDistanceKm(ambLat, ambLng, pLat, pLng);
      const etaMinutes = Math.max(3, Math.round((distanceKm / 28) * 60));
      return { ...r, distanceKm, etaMinutes };
    });

    const activeTrip = await Trip.findOne({
      driverId: req.user._id,
      currentStatus: { $nin: ['Trip Completed', 'Cancelled'] },
    })
      .populate('userId', 'fullName phone')
      .populate('hospitalId', 'hospitalName address category contactNumber location')
      .populate('requestId', 'requestCode emergencyType priority pickupAddress patientName patientPhone shareMedicalHistoryConsent');

    let timeline = [];
    if (activeTrip) {
      timeline = await TripStatusLog.find({ requestId: activeTrip.requestId?._id || activeTrip.requestId }).sort({ timestamp: 1 });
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
    const { fullName, phone, address } = req.body;
    if (fullName) req.user.fullName = fullName;
    if (phone) req.user.phone = phone;
    if (address !== undefined) req.user.address = address;
    req.user.profilePicture = ''; // Driver profile photos disabled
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

// POST /api/driver/requests/:requestId/accept (Atomic First-Accept Win)
router.post('/requests/:requestId/accept', requireVerifiedDriver, async (req, res, next) => {
  try {
    const existingActive = await Trip.findOne({
      driverId: req.user._id,
      currentStatus: { $nin: ['Trip Completed', 'Cancelled'] },
    });
    if (existingActive) {
      return res.status(409).json({
        message: 'You already have an active trip in progress. Complete it before accepting another.',
      });
    }

    // Atomically lock this driver's ambulance from Available -> Busy
    const amb = await Ambulance.findOneAndUpdate(
      { driverId: req.user._id, status: 'Available', isActive: true, isDeleted: { $ne: true } },
      { $set: { status: 'Busy' } },
      { new: true }
    );
    if (!amb) {
      return res.status(409).json({ message: 'Assigned ambulance is not currently available.' });
    }

    const categoryAllowedFilter =
      amb.type === 'ALS'
        ? amb.allowBlsFallback
          ? ['ALS', 'BLS', 'Auto']
          : ['ALS', 'Auto']
        : ['BLS', 'Auto'];

    // Atomically claim the EmergencyRequest so two drivers cannot accept the same request
    const sosReq = await EmergencyRequest.findOneAndUpdate(
      {
        _id: req.params.requestId,
        status: 'Awaiting Driver',
        preferredAmbulanceType: { $in: categoryAllowedFilter },
        $or: [{ notifiedDriverIds: req.user._id }, { assignedDriverId: req.user._id }],
      },
      {
        $set: {
          status: 'Assigned',
          currentTimelineStatus: 'Driver Accepted',
          assignedDriverId: req.user._id,
          assignedAmbulanceId: amb._id,
          driverAcceptedAt: new Date(),
          allocationReason: `${amb.type} unit (${amb.registrationNumber}) accepted by ${req.user.fullName}`,
        },
      },
      { new: true }
    );

    if (!sosReq) {
      // Rollback ambulance status if another driver accepted milliseconds earlier
      await Ambulance.findByIdAndUpdate(amb._id, { status: 'Available' });
      return res.status(409).json({
        message: 'This request has already been assigned to another driver or was cancelled.',
      });
    }

    clearDispatchRetry(sosReq._id);
    req.user.availabilityStatus = 'Busy';
    req.user.totalTrips += 1;
    await req.user.save();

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
      currentStatus: 'Driver Accepted',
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

    // Save both Ambulance Assigned & Driver Accepted milestones in MongoDB
    await TripStatusLog.insertMany([
      {
        tripId: trip._id,
        requestId: sosReq._id,
        status: 'Ambulance Assigned',
        updatedById: req.user._id,
        updatedByRole: 'system',
        note: `Ambulance ${amb.registrationNumber} (${amb.type}) assigned to your SOS.`,
        location: amb.location,
      },
      {
        tripId: trip._id,
        requestId: sosReq._id,
        status: 'Driver Accepted',
        updatedById: req.user._id,
        updatedByRole: 'driver',
        note: `Accepted by ${req.user.fullName} (${amb.registrationNumber})`,
        location: amb.location,
      },
    ]);

    await sendNotification({
      recipientId: sosReq.userId,
      recipientRole: 'user',
      title: 'Ambulance Assigned & Driver Accepted',
      message: `${req.user.fullName} (${amb.registrationNumber}) accepted your SOS and is preparing to depart.`,
      type: 'trip',
      relatedTripId: trip._id,
      relatedRequestId: sosReq._id,
    });

    const io = getSocketIO();

    // Notify all other notified drivers that the request has already been assigned
    const otherDrivers = (sosReq.notifiedDriverIds || []).filter((id) => String(id) !== String(req.user._id));
    await Promise.all(
      otherDrivers.map(async (otherId) => {
        await sendNotification({
          recipientId: otherId,
          recipientRole: 'driver',
          title: 'Request Already Assigned',
          message: `SOS ${sosReq.requestCode} has been accepted by another nearby ambulance.`,
          type: 'trip',
          relatedRequestId: sosReq._id,
        });
        if (io) {
          io.to(`driver:${otherId}`).emit('driver:request_taken', {
            requestId: String(sosReq._id),
            requestCode: sosReq.requestCode,
            assignedDriverName: req.user.fullName,
          });
        }
      })
    );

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

      if (io) {
        io.to(`hospital:${hospital._id}`).emit('hospital:incoming_ambulance', {
          trip,
          request: sosReq,
          consentedMedicalHistory: consentedMed,
        });
      }
    }

    if (io) {
      io.to(`user:${sosReq.userId}`).emit('trip:status_update', {
        requestId: String(sosReq._id),
        tripId: String(trip._id),
        status: 'Driver Accepted',
        trip,
      });
      io.to('role:admin').emit('trip:status_update', { tripId: String(trip._id), status: 'Driver Accepted' });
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
    const sosReq = await EmergencyRequest.findOneAndUpdate(
      {
        _id: req.params.requestId,
        status: 'Awaiting Driver',
        $or: [{ notifiedDriverIds: req.user._id }, { assignedDriverId: req.user._id }],
      },
      {
        $addToSet: { rejectedByDriverIds: req.user._id },
        $pull: { notifiedDriverIds: req.user._id },
      },
      { new: true }
    );

    if (!sosReq) {
      return res.status(404).json({ message: 'Request not found or already handled.' });
    }

    req.user.rejectedRequestsCount += 1;
    await req.user.save();

    res.json({
      message: 'Request declined. Remaining eligible drivers can still accept.',
      remainingDrivers: sosReq.notifiedDriverIds.length,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/driver/trips/:tripId/status
router.post('/trips/:tripId/status', requireVerifiedDriver, async (req, res, next) => {
  try {
    const { status, note } = req.body;
    if (!DRIVER_TRIP_STEPS.includes(status)) {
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
    const sosReq = await EmergencyRequest.findById(trip.requestId);
    const patientMsg = note || PATIENT_STAGE_MESSAGES[status] || status;

    // Fastly assign the nearest verified hospital within 20 km of the pickup location when ambulance reaches pickup
    let assignedHospital = trip.hospitalId ? await Hospital.findById(trip.hospitalId) : null;
    if (status === 'Driver Reached Pickup Location' && sosReq) {
      const [pLng, pLat] = sosReq.pickupLocation?.coordinates || trip.pickupLocation?.coordinates || [];
      if (Number.isFinite(pLat) && Number.isFinite(pLng)) {
        const hospResult = await recommendHospitals({
          lat: pLat,
          lng: pLng,
          emergencyType: sosReq.emergencyType,
          preferredCategory: sosReq.preferredHospitalCategory,
        });
        const nearest = hospResult.recommendations[0];
        if (nearest?.hospital) {
          const prevHospitalId = trip.hospitalId ? String(trip.hospitalId) : null;
          assignedHospital = await Hospital.findById(nearest.hospital._id);
          trip.hospitalId = nearest.hospital._id;
          trip.hospitalLocation = nearest.hospital.location;
          await trip.save();

          sosReq.recommendedHospitalId = nearest.hospital._id;
          sosReq.hospitalRecommendationReason = nearest.recommendationReason;
          await sosReq.save();

          if (assignedHospital && prevHospitalId !== String(assignedHospital._id)) {
            let consentedMed = null;
            if (sosReq.shareMedicalHistoryConsent) {
              consentedMed = await MedicalHistory.findOne({ userId: sosReq.userId });
            }
            await sendNotification({
              recipientId: assignedHospital._id,
              recipientRole: 'hospital',
              title: 'Nearest Hospital Assigned — Incoming Ambulance',
              message: `${amb?.type || ''} Ambulance ${amb?.registrationNumber || ''} reached pickup and is routing to your hospital (${nearest.distanceKm} km away).`,
              type: 'hospital',
              relatedTripId: trip._id,
              relatedRequestId: sosReq._id,
            });
            const ioNow = getSocketIO();
            if (ioNow) {
              ioNow.to(`hospital:${assignedHospital._id}`).emit('hospital:incoming_ambulance', {
                trip,
                request: sosReq,
                consentedMedicalHistory: consentedMed,
              });
            }
          }
        }
      }
    }

    const log = await TripStatusLog.create({
      tripId: trip._id,
      requestId: trip.requestId,
      status,
      updatedById: req.user._id,
      updatedByRole: 'driver',
      note: patientMsg,
      location: amb?.location || trip.currentAmbulanceLocation,
    });

    if (sosReq) {
      sosReq.currentTimelineStatus = status;
      sosReq.status = status === 'Trip Completed' ? 'Completed' : 'In Progress';
      await sosReq.save();
    }

    if (status === 'Trip Completed') {
      stopSimulatedTripMovement(trip._id);
      const nextStatus = req.user.manualOffline ? 'Offline' : 'Available';
      req.user.availabilityStatus = nextStatus;
      req.user.completedTrips += 1;
      req.user.totalEarnings += trip.finalFareBreakdown?.totalAmount || 0;
      await req.user.save();

      if (amb) {
        amb.status = nextStatus;
        await amb.save();
      }

      const PaymentAndFine = require('../models/PaymentAndFine');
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
      message: patientMsg,
      type: 'trip',
      relatedTripId: trip._id,
      relatedRequestId: trip.requestId,
    });

    const io = getSocketIO();
    if (io) {
      const eventPayload = {
        requestId: String(trip.requestId),
        tripId: String(trip._id),
        status,
        message: patientMsg,
        log,
        trip,
      };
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
