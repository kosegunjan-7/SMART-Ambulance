const express = require('express');
const crypto = require('crypto');
const MedicalHistory = require('../models/MedicalHistory');
const EmergencyRequest = require('../models/EmergencyRequest');
const Trip = require('../models/Trip');
const TripStatusLog = require('../models/TripStatusLog');
const Ambulance = require('../models/Ambulance');
const Driver = require('../models/Driver');
const Admin = require('../models/Admin');
const PaymentAndFine = require('../models/PaymentAndFine');
const Rating = require('../models/Rating');
const { authenticate, requireRole } = require('../middleware/auth');
const { sosLimiter } = require('../middleware/rateLimit');
const { findSuitableAmbulances } = require('../services/allocationService');
const { recommendHospitals } = require('../services/hospitalService');
const { calculateEstimatedFare, getFareConfig } = require('../services/pricingService');
const { getOsrmRoute } = require('../services/osrmService');
const { evaluateSuspiciousPatterns } = require('../services/fraudService');
const { sendNotification, getSocketIO } = require('../services/notificationService');
const { stopSimulatedTripMovement } = require('../services/simulationService');
const { broadcastRequestToEligibleDrivers, clearDispatchRetry } = require('../services/dispatchService');
const { reverseGeocodeIndia } = require('../services/geocodingService');

const router = express.Router();
router.use(authenticate, requireRole('user'));

// GET /api/user/profile
router.get('/profile', async (req, res, next) => {
  try {
    const medicalHistory = await MedicalHistory.findOne({ userId: req.user._id });
    res.json({ profile: req.user, medicalHistory });
  } catch (err) {
    next(err);
  }
});

// PUT /api/user/profile
router.put('/profile', async (req, res, next) => {
  try {
    const {
      fullName, profilePicture, phone, dateOfBirth, gender, address,
      bloodGroup, emergencyContacts, medicalHistory,
    } = req.body;

    if (fullName) req.user.fullName = fullName;
    if (profilePicture !== undefined) req.user.profilePicture = profilePicture;
    if (phone) req.user.phone = phone;
    if (dateOfBirth) {
      req.user.dateOfBirth = new Date(dateOfBirth);
      req.user.age = Math.max(0, Math.floor((Date.now() - new Date(dateOfBirth).getTime()) / (365.25 * 24 * 60 * 60 * 1000)));
    }
    if (gender) req.user.gender = gender;
    if (address !== undefined) req.user.address = address;
    if (bloodGroup) req.user.bloodGroup = bloodGroup;
    if (Array.isArray(emergencyContacts)) req.user.emergencyContacts = emergencyContacts;
    await req.user.save();

    let med = await MedicalHistory.findOne({ userId: req.user._id });
    if (!med) med = new MedicalHistory({ userId: req.user._id });
    if (bloodGroup) med.bloodGroup = bloodGroup;
    if (medicalHistory) {
      if (Array.isArray(medicalHistory.allergies)) med.allergies = medicalHistory.allergies;
      if (Array.isArray(medicalHistory.chronicConditions)) med.chronicConditions = medicalHistory.chronicConditions;
      if (Array.isArray(medicalHistory.currentMedications)) med.currentMedications = medicalHistory.currentMedications;
      if (medicalHistory.notes !== undefined) med.notes = medicalHistory.notes;
    }
    await med.save();

    res.json({ message: 'Profile and medical details updated.', profile: req.user, medicalHistory: med });
  } catch (err) {
    next(err);
  }
});

// POST /api/user/sos/preview
router.post('/sos/preview', async (req, res, next) => {
  try {
    const lat = Number(req.body.lat) || 28.6139;
    const lng = Number(req.body.lng) || 77.209;
    const emergencyType = req.body.emergencyType || 'General Medical Emergency';
    const priority = req.body.priority || 'High';
    const preferredHospitalCategory = req.body.preferredHospitalCategory || 'Any';
    const preferredAmbulanceType = req.body.preferredAmbulanceType || 'Auto';

    const [candidates, hospResult] = await Promise.all([
      findSuitableAmbulances({ lat, lng, emergencyType, priority, preferredAmbulanceType }),
      recommendHospitals({ lat, lng, emergencyType, preferredCategory: preferredHospitalCategory }),
    ]);

    const bestAmb = candidates[0] || null;
    const bestHosp = hospResult.recommendations[0] || null;
    const estDist = bestAmb ? bestAmb.distanceKm + (bestHosp?.distanceKm || 4) : 5;
    const ambType = bestAmb ? bestAmb.ambulance.type : (preferredAmbulanceType === 'ALS' || priority === 'Critical' ? 'ALS' : 'BLS');
    const fareEstimate = await calculateEstimatedFare({
      distanceKm: estDist,
      priority,
      ambulanceType: ambType,
    });

    res.json({
      availableAmbulances: candidates.slice(0, 8).map((c) => ({
        ambulanceId: c.ambulance._id,
        registrationNumber: c.ambulance.registrationNumber,
        type: c.ambulance.type,
        modelName: c.ambulance.modelName,
        equipment: c.ambulance.equipment,
        location: c.ambulance.location,
        driverName: c.driver.fullName,
        driverPhone: c.driver.phone,
        driverRating: c.driver.ratingAverage,
        distanceKm: c.distanceKm,
        etaMinutes: c.etaMinutes,
        distanceSource: c.distanceSource,
        allocationReason: c.allocationReason,
        isRecommended: bestAmb && String(bestAmb.ambulance._id) === String(c.ambulance._id),
      })),
      recommendedHospitals: hospResult.recommendations.slice(0, 6),
      hospitalSearchSummary: hospResult.searchSummary,
      fareEstimate,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/user/bookings/normal/preview (Separate Normal Booking preview with pickup & destination)
router.post('/bookings/normal/preview', async (req, res, next) => {
  try {
    const pickupLat = Number(req.body.pickupLat) || 22.7196;
    const pickupLng = Number(req.body.pickupLng) || 75.8577;
    const destLat = Number(req.body.destLat);
    const destLng = Number(req.body.destLng);
    const preferredAmbulanceType = req.body.preferredAmbulanceType || 'Auto';

    const [candidates, routeInfo] = await Promise.all([
      findSuitableAmbulances({
        lat: pickupLat,
        lng: pickupLng,
        emergencyType: 'General Medical Emergency',
        priority: 'Normal',
        preferredAmbulanceType,
      }),
      Number.isFinite(destLat) && Number.isFinite(destLng)
        ? getOsrmRoute({ lat: pickupLat, lng: pickupLng }, { lat: destLat, lng: destLng })
        : Promise.resolve({ distanceKm: 5, etaMinutes: 12, distanceSource: 'Estimated' }),
    ]);

    const bestAmb = candidates[0] || null;
    const ambType = preferredAmbulanceType === 'ALS' ? 'ALS' : preferredAmbulanceType === 'BLS' ? 'BLS' : (bestAmb?.ambulance?.type || 'BLS');
    const fareEstimate = await calculateEstimatedFare({
      distanceKm: routeInfo.distanceKm,
      priority: 'Normal',
      ambulanceType: ambType,
    });

    res.json({
      availableAmbulances: candidates.map((c) => ({
        ambulanceId: c.ambulance._id,
        registrationNumber: c.ambulance.registrationNumber,
        type: c.ambulance.type,
        modelName: c.ambulance.modelName,
        equipment: c.ambulance.equipment,
        location: c.ambulance.location,
        driverName: c.driver.fullName,
        driverPhone: c.driver.phone,
        driverRating: c.driver.ratingAverage,
        distanceKm: c.distanceKm,
        etaMinutes: c.etaMinutes,
        distanceSource: c.distanceSource,
      })),
      tripRoute: routeInfo,
      fareEstimate,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/user/bookings/normal (Separate Normal Ambulance Booking workflow)
router.post('/bookings/normal', async (req, res, next) => {
  try {
    const {
      pickupLat,
      pickupLng,
      pickupAddress,
      destLat,
      destLng,
      destinationAddress,
      preferredAmbulanceType = 'Auto',
      scheduledFor,
      bookingForSelf = true,
      patientName,
      patientPhone,
      notes,
    } = req.body;

    const pLat = Number(pickupLat);
    const pLng = Number(pickupLng);
    const dLat = Number(destLat);
    const dLng = Number(destLng);

    if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) {
      return res.status(400).json({ message: 'Valid pickup coordinates are required.' });
    }
    if (!Number.isFinite(dLat) || !Number.isFinite(dLng)) {
      return res.status(400).json({ message: 'Valid destination coordinates are required for Normal Booking.' });
    }

    let resolvedPickup = pickupAddress;
    if (!resolvedPickup || !String(resolvedPickup).trim()) {
      const rev = await reverseGeocodeIndia(pLat, pLng);
      resolvedPickup = rev?.displayName || `Pickup (${pLat.toFixed(4)}, ${pLng.toFixed(4)})`;
    }

    let resolvedDest = destinationAddress;
    if (!resolvedDest || !String(resolvedDest).trim()) {
      const revD = await reverseGeocodeIndia(dLat, dLng);
      resolvedDest = revD?.displayName || `Destination (${dLat.toFixed(4)}, ${dLng.toFixed(4)})`;
    }

    const [candidates, routeInfo] = await Promise.all([
      findSuitableAmbulances({
        lat: pLat,
        lng: pLng,
        emergencyType: 'General Medical Emergency',
        priority: 'Normal',
        preferredAmbulanceType,
      }),
      getOsrmRoute({ lat: pLat, lng: pLng }, { lat: dLat, lng: dLng }),
    ]);

    const ambType = preferredAmbulanceType === 'ALS' ? 'ALS' : preferredAmbulanceType === 'BLS' ? 'BLS' : (candidates[0]?.ambulance?.type || 'BLS');
    const fareBreakdown = await calculateEstimatedFare({
      distanceKm: routeInfo.distanceKm,
      priority: 'Normal',
      ambulanceType: ambType,
    });

    const requestCode = `NRM-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    const booking = await EmergencyRequest.create({
      requestCode,
      bookingType: 'Normal',
      userId: req.user._id,
      bookingForSelf: Boolean(bookingForSelf),
      patientName: bookingForSelf ? req.user.fullName : (patientName || req.user.fullName),
      patientPhone: bookingForSelf ? req.user.phone : (patientPhone || req.user.phone),
      emergencyType: 'General Medical Emergency',
      otherDescription: notes || '',
      priority: 'Normal',
      pickupAddress: resolvedPickup,
      pickupLocation: { type: 'Point', coordinates: [pLng, pLat] },
      destinationAddress: resolvedDest,
      destinationLocation: { type: 'Point', coordinates: [dLng, dLat] },
      scheduledFor: scheduledFor ? new Date(scheduledFor) : null,
      preferredAmbulanceType,
      estimatedFareBreakdown: fareBreakdown,
      paymentDeferredForCritical: false,
      status: candidates.length ? 'Awaiting Driver' : 'No Driver Available',
      currentTimelineStatus: 'Finding Available Ambulance',
      notifiedDriverIds: candidates.map((c) => c.driver._id),
      allocationReason: candidates.length
        ? `Normal booking (${preferredAmbulanceType}) sent to ${candidates.length} eligible driver(s).`
        : `No verified ${preferredAmbulanceType === 'Auto' ? '' : preferredAmbulanceType + ' '}ambulance currently available.`,
    });

    await TripStatusLog.insertMany([
      {
        requestId: booking._id,
        status: 'Request Submitted',
        updatedById: req.user._id,
        updatedByRole: 'user',
        note: `Normal Booking ${requestCode}: ${resolvedPickup} → ${resolvedDest}`,
        location: booking.pickupLocation,
      },
      {
        requestId: booking._id,
        status: 'Finding Available Ambulance',
        updatedById: req.user._id,
        updatedByRole: 'system',
        note: candidates.length
          ? `Notifying ${candidates.length} eligible ${preferredAmbulanceType === 'Auto' ? 'ALS/BLS' : preferredAmbulanceType} driver(s).`
          : 'No matching drivers currently online.',
        location: booking.pickupLocation,
      },
    ]);

    if (candidates.length > 0) {
      await broadcastRequestToEligibleDrivers({
        sosRequest: booking,
        candidates,
        recommendedHospital: null,
      });
    }

    await sendNotification({
      recipientId: req.user._id,
      recipientRole: 'user',
      title: 'Normal Ambulance Booking Confirmed',
      message: `Booking ${requestCode} created (${resolvedPickup} → ${resolvedDest}).`,
      type: 'trip',
      relatedRequestId: booking._id,
    });

    res.status(201).json({
      message: candidates.length
        ? `Normal booking ${requestCode} sent to ${candidates.length} eligible driver(s).`
        : 'Booking saved, but no matching ambulance is currently online.',
      request: booking,
      notifiedDriversCount: candidates.length,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/user/sos
router.post('/sos', sosLimiter, async (req, res, next) => {
  try {
    const {
      lat, lng, pickupAddress, emergencyType, otherDescription,
      priority = 'High', bookingForSelf = true, patientName, patientPhone,
      patientAge, patientGender, shareMedicalHistoryConsent = false,
      preferredHospitalCategory = 'Any', preferredAmbulanceType = 'Auto',
    } = req.body;

    const safeLat = Number(lat);
    const safeLng = Number(lng);
    if (!Number.isFinite(safeLat) || !Number.isFinite(safeLng)) {
      return res.status(400).json({ message: 'Valid pickup GPS coordinates (lat, lng) are required.' });
    }
    if (!emergencyType) {
      return res.status(400).json({ message: 'Emergency type is required.' });
    }

    // Prevent accidental duplicate SOS submission from double-clicks within 15 seconds
    const fifteenSecAgo = new Date(Date.now() - 15000);
    const duplicateRecent = await EmergencyRequest.findOne({
      userId: req.user._id,
      status: { $in: ['Pending Allocation', 'Awaiting Driver', 'Assigned', 'In Progress'] },
      createdAt: { $gte: fifteenSecAgo },
    });
    if (duplicateRecent) {
      return res.status(200).json({
        message: 'Active SOS request already submitted moments ago.',
        request: duplicateRecent,
        duplicatePrevented: true,
      });
    }

    let resolvedAddress = pickupAddress;
    if (!resolvedAddress || !String(resolvedAddress).trim()) {
      const rev = await reverseGeocodeIndia(safeLat, safeLng);
      resolvedAddress = rev?.displayName || `GPS (${safeLat.toFixed(5)}, ${safeLng.toFixed(5)})`;
    }

    const [fraudCheck, candidates, hospResult] = await Promise.all([
      evaluateSuspiciousPatterns({ userId: req.user._id, lat: safeLat, lng: safeLng }),
      findSuitableAmbulances({
        lat: safeLat,
        lng: safeLng,
        emergencyType,
        priority,
        preferredAmbulanceType,
      }),
      recommendHospitals({
        lat: safeLat,
        lng: safeLng,
        emergencyType,
        preferredCategory: preferredHospitalCategory,
      }),
    ]);

    const bestCandidate = candidates[0] || null;
    const bestHospital = hospResult.recommendations[0] || null;

    const estDistance = (bestCandidate?.distanceKm || 3) + (bestHospital?.distanceKm || 4);
    const ambType = bestCandidate?.ambulance?.type || (priority === 'Critical' ? 'ALS' : 'BLS');
    const fareBreakdown = await calculateEstimatedFare({
      distanceKm: estDistance,
      priority,
      ambulanceType: ambType,
    });

    const requestCode = `SOS-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

    const sosRequest = await EmergencyRequest.create({
      requestCode,
      userId: req.user._id,
      bookingForSelf: Boolean(bookingForSelf),
      patientName: bookingForSelf ? req.user.fullName : (patientName || 'Emergency Patient'),
      patientPhone: bookingForSelf ? req.user.phone : (patientPhone || req.user.phone),
      patientAge: bookingForSelf ? req.user.age : patientAge,
      patientGender: bookingForSelf ? req.user.gender : (patientGender || 'Prefer not to say'),
      emergencyType,
      otherDescription: emergencyType === 'Other' ? (otherDescription || '') : '',
      priority,
      pickupAddress: resolvedAddress,
      pickupLocation: { type: 'Point', coordinates: [safeLng, safeLat] },
      shareMedicalHistoryConsent: Boolean(shareMedicalHistoryConsent),
      preferredHospitalCategory,
      preferredAmbulanceType,
      estimatedFareBreakdown: fareBreakdown,
      paymentDeferredForCritical: priority === 'Critical',
      status: candidates.length ? 'Awaiting Driver' : 'No Driver Available',
      currentTimelineStatus: 'Finding Available Ambulance',
      notifiedDriverIds: candidates.map((c) => c.driver._id),
      assignedAmbulanceId: null,
      assignedDriverId: null,
      recommendedHospitalId: bestHospital ? bestHospital.hospital._id : null,
      hospitalRecommendationReason: bestHospital?.recommendationReason || hospResult.searchSummary?.message || '',
      allocationReason: candidates.length
        ? `Broadcasted to ${candidates.length} eligible verified driver(s). Nearest: ${bestCandidate.allocationReason}`
        : 'No verified available ambulance online right now.',
      suspiciousFlags: fraudCheck.flags,
      isSuspiciousFlagged: fraudCheck.isSuspiciousFlagged,
      fraudReviewStatus: fraudCheck.fraudReviewStatus,
    });

    // Save initial two timeline stages in MongoDB
    await TripStatusLog.insertMany([
      {
        requestId: sosRequest._id,
        status: 'Request Submitted',
        updatedById: req.user._id,
        updatedByRole: 'user',
        note: `Emergency SOS ${requestCode} submitted at ${resolvedAddress}`,
        location: sosRequest.pickupLocation,
      },
      {
        requestId: sosRequest._id,
        status: 'Finding Available Ambulance',
        updatedById: req.user._id,
        updatedByRole: 'system',
        note: candidates.length
          ? `Broadcasted to ${candidates.length} verified online ambulance driver(s).`
          : 'No verified online ambulance drivers currently available.',
        location: sosRequest.pickupLocation,
      },
    ]);

    await sendNotification({
      recipientId: req.user._id,
      recipientRole: 'user',
      title: 'Emergency SOS Submitted',
      message: candidates.length
        ? `SOS ${requestCode} submitted. Notifying ${candidates.length} verified available ambulance driver(s) nearby.`
        : `SOS ${requestCode} submitted, but no verified online drivers are available right now. Please call 112 / 108 immediately.`,
      type: 'sos',
      relatedRequestId: sosRequest._id,
    });

    if (candidates.length > 0) {
      await broadcastRequestToEligibleDrivers({
        sosRequest,
        candidates,
        recommendedHospital: bestHospital?.hospital || null,
      });
    }

    const io = getSocketIO();
    const admins = await Admin.find().select('_id');
    await Promise.all(
      admins.map((a) =>
        sendNotification({
          recipientId: a._id,
          recipientRole: 'admin',
          title: fraudCheck.isSuspiciousFlagged ? 'Suspicious SOS Pattern Flagged' : 'Active Emergency Request',
          message: `${requestCode} (${emergencyType} - ${priority}) by ${req.user.fullName}. Notified ${candidates.length} driver(s).${
            fraudCheck.isSuspiciousFlagged ? ' Flagged for admin review (no auto-penalty).' : ''
          }`,
          type: fraudCheck.isSuspiciousFlagged ? 'fraud' : 'sos',
          relatedRequestId: sosRequest._id,
        })
      )
    );

    if (io) {
      io.to('role:admin').emit('admin:sos_created', sosRequest);
    }

    res.status(201).json({
      message: candidates.length
        ? `SOS broadcast to ${candidates.length} eligible verified driver(s). First driver to accept will be assigned.`
        : 'SOS logged, but no verified online ambulance is currently available. Please call 112 / 108.',
      request: sosRequest,
      notifiedDriversCount: candidates.length,
      hospitalRecommendations: hospResult.recommendations.slice(0, 6),
      hospitalSearchSummary: hospResult.searchSummary,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/user/active
router.get('/active', async (req, res, next) => {
  try {
    const activeRequest = await EmergencyRequest.findOne({
      userId: req.user._id,
      status: { $in: ['Pending Allocation', 'Awaiting Driver', 'Assigned', 'In Progress', 'No Driver Available'] },
    })
      .sort({ createdAt: -1 })
      .populate('assignedDriverId', 'fullName phone ratingAverage profilePicture')
      .populate('assignedAmbulanceId', 'registrationNumber type modelName equipment location')
      .populate('recommendedHospitalId', 'hospitalName address category contactNumber location ratingAverage');

    let activeTrip = null;
    let timeline = [];
    let hospitalRecommendations = [];
    let hospitalSearchSummary = null;

    if (activeRequest) {
      activeTrip = await Trip.findOne({ requestId: activeRequest._id })
        .populate('driverId', 'fullName phone ratingAverage profilePicture')
        .populate('ambulanceId', 'registrationNumber type modelName equipment location')
        .populate('hospitalId', 'hospitalName address category contactNumber location ratingAverage');

      timeline = await TripStatusLog.find({ requestId: activeRequest._id }).sort({ timestamp: 1 });

      const [lng, lat] = activeRequest.pickupLocation.coordinates;
      const hospResult = await recommendHospitals({
        lat,
        lng,
        emergencyType: activeRequest.emergencyType,
        preferredCategory: activeRequest.preferredHospitalCategory,
      });
      hospitalRecommendations = hospResult.recommendations.slice(0, 6);
      hospitalSearchSummary = hospResult.searchSummary;
    }

    res.json({
      activeRequest,
      activeTrip,
      timeline,
      hospitalRecommendations,
      hospitalSearchSummary,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/user/sos/:requestId/cancel-preview
router.get('/sos/:requestId/cancel-preview', async (req, res, next) => {
  try {
    const sosReq = await EmergencyRequest.findOne({ _id: req.params.requestId, userId: req.user._id });
    if (!sosReq) return res.status(404).json({ message: 'Emergency request not found.' });

    const cfg = await getFareConfig();
    const trip = await Trip.findOne({ requestId: sosReq._id });
    const cannotCancelStatuses = ['Patient Onboard', 'Reached Hospital', 'Trip Completed'];
    if (trip && cannotCancelStatuses.includes(trip.currentStatus)) {
      return res.json({
        canCancel: false,
        reason: 'Trip cannot be cancelled once the patient is onboard.',
        cancellationFee: 0,
      });
    }

    const appliesFee = ['Assigned', 'In Progress'].includes(sosReq.status);
    res.json({
      canCancel: !['Completed', 'Cancelled'].includes(sosReq.status),
      cancellationFee: appliesFee ? cfg.cancellationFee : 0,
      notice: appliesFee
        ? `A cancellation fee of ₹${cfg.cancellationFee} applies because an ambulance has already been dispatched.`
        : 'No cancellation fee applies prior to driver dispatch.',
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/user/sos/:requestId/cancel
router.post('/sos/:requestId/cancel', async (req, res, next) => {
  try {
    const sosReq = await EmergencyRequest.findOne({ _id: req.params.requestId, userId: req.user._id });
    if (!sosReq) return res.status(404).json({ message: 'Emergency request not found.' });
    if (['Completed', 'Cancelled'].includes(sosReq.status)) {
      return res.status(400).json({ message: `Request is already ${sosReq.status}.` });
    }

    const trip = await Trip.findOne({ requestId: sosReq._id });
    if (trip && ['Patient Onboard', 'Reached Hospital', 'Trip Completed'].includes(trip.currentStatus)) {
      return res.status(400).json({ message: 'Cannot cancel after patient is onboard.' });
    }

    clearDispatchRetry(sosReq._id);
    const cfg = await getFareConfig();
    const cancellationFee = ['Assigned', 'In Progress'].includes(sosReq.status) ? cfg.cancellationFee : 0;

    sosReq.status = 'Cancelled';
    sosReq.currentTimelineStatus = 'Cancelled';
    sosReq.cancellationDetails = {
      cancelledByRole: 'user',
      reason: req.body?.reason || 'Cancelled by requester',
      cancellationFee,
      cancelledAt: new Date(),
    };
    await sosReq.save();

    await TripStatusLog.create({
      tripId: trip?._id || null,
      requestId: sosReq._id,
      status: 'Cancelled',
      updatedById: req.user._id,
      updatedByRole: 'user',
      note: sosReq.cancellationDetails.reason,
    });

    if (trip) {
      trip.currentStatus = 'Cancelled';
      trip.finalFareBreakdown.cancellationFee = cancellationFee;
      trip.finalFareBreakdown.totalAmount = cancellationFee;
      await trip.save();
      stopSimulatedTripMovement(trip._id);

      const driver = await Driver.findById(trip.driverId);
      if (driver) {
        driver.availabilityStatus = driver.manualOffline ? 'Offline' : 'Available';
        await driver.save();
        await Ambulance.findByIdAndUpdate(trip.ambulanceId, {
          status: driver.manualOffline ? 'Offline' : 'Available',
        });
      }
    }

    const io = getSocketIO();
    const driversToClear = new Set([
      ...(sosReq.notifiedDriverIds || []).map(String),
      ...(sosReq.assignedDriverId ? [String(sosReq.assignedDriverId)] : []),
    ]);

    for (const dId of driversToClear) {
      if (io) {
        io.to(`driver:${dId}`).emit('trip:cancelled', { requestId: String(sosReq._id) });
        io.to(`driver:${dId}`).emit('driver:request_taken', { requestId: String(sosReq._id), reason: 'Cancelled by user' });
      }
    }

    if (sosReq.assignedDriverId) {
      await sendNotification({
        recipientId: sosReq.assignedDriverId,
        recipientRole: 'driver',
        title: 'Emergency Request Cancelled',
        message: `Request ${sosReq.requestCode} was cancelled by the user.`,
        type: 'trip',
        relatedRequestId: sosReq._id,
      });
    }

    if (cancellationFee > 0) {
      await PaymentAndFine.create({
        invoiceNumber: `INV-CAN-${Date.now().toString().slice(-6)}`,
        requestId: sosReq._id,
        tripId: trip?._id || null,
        userId: req.user._id,
        type: 'Cancellation Fee',
        amount: cancellationFee,
        breakdown: { cancellationFee },
        status: 'Pending',
        notes: 'Cancellation fee after ambulance dispatch',
      });
    }

    res.json({ message: 'Emergency request cancelled.', request: sosReq, cancellationFee });
  } catch (err) {
    next(err);
  }
});

// POST /api/user/trips/:tripId/share
router.post('/trips/:tripId/share', async (req, res, next) => {
  try {
    const trip = await Trip.findOne({ _id: req.params.tripId, userId: req.user._id });
    if (!trip) return res.status(404).json({ message: 'Trip not found.' });

    const hours = Math.min(24, Math.max(1, Number(req.body.hours) || 4));
    trip.shareToken = crypto.randomBytes(16).toString('hex');
    trip.shareTokenExpiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
    await trip.save();

    res.json({
      shareToken: trip.shareToken,
      expiresAt: trip.shareTokenExpiresAt,
      sharePath: `/track/${trip.shareToken}`,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/user/history
router.get('/history', async (req, res, next) => {
  try {
    const requests = await EmergencyRequest.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('assignedDriverId', 'fullName phone ratingAverage')
      .populate('assignedAmbulanceId', 'registrationNumber type modelName')
      .populate('recommendedHospitalId', 'hospitalName category address');

    const trips = await Trip.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('driverId', 'fullName phone ratingAverage')
      .populate('ambulanceId', 'registrationNumber type modelName')
      .populate('hospitalId', 'hospitalName category address');

    const ratings = await Rating.find({ userId: req.user._id });
    const ratedTripIds = new Set(ratings.map((r) => String(r.tripId)));

    const invoices = await PaymentAndFine.find({ userId: req.user._id }).sort({ createdAt: -1 });

    res.json({
      requests,
      trips: trips.map((t) => ({ ...t.toObject(), hasRated: ratedTripIds.has(String(t._id)) })),
      invoices,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
