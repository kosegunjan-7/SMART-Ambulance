const Ambulance = require('../models/Ambulance');
const Driver = require('../models/Driver');
const EmergencyRequest = require('../models/EmergencyRequest');
const Hospital = require('../models/Hospital');
const MedicalHistory = require('../models/MedicalHistory');
const Trip = require('../models/Trip');
const TripStatusLog = require('../models/TripStatusLog');
const { haversineDistanceKm } = require('./pricingService');
const { sendNotification, getSocketIO } = require('./notificationService');
const { recommendHospitals } = require('./hospitalService');

const DRIVER_TRIP_STEPS = [
  'Driver Accepted',
  'Ambulance On the Way',
  'Driver Reached Pickup Location',
  'Patient Onboard',
  'Reached Hospital',
  'Trip Completed',
];

const PATIENT_STAGE_MESSAGES = {
  'Driver Accepted': 'Driver has accepted your booking and is preparing to depart.',
  'Ambulance On the Way': 'Ambulance is en route to your pickup location.',
  'Driver Reached Pickup Location': 'Ambulance has arrived at your pickup location.',
  'Patient Onboard': 'Patient is onboard the ambulance; heading to the hospital/destination.',
  'Reached Hospital': 'Ambulance has arrived at the hospital/destination.',
  'Trip Completed': 'Emergency trip completed safely.',
};

let stopSimFn = null;
function registerStopSimulation(fn) {
  stopSimFn = fn;
}

/**
 * Atomically advance a trip's status in strict forward sequence,
 * persist TripStatusLog + EmergencyRequest, auto-assign nearest hospital on pickup arrival,
 * restore driver/ambulance availability on completion, and synchronize all 4 portals via Socket.IO.
 */
async function advanceTripStatus({
  tripId,
  nextStatus,
  actorId,
  actorRole = 'driver',
  note = '',
  location = null,
  io: providedIo = null,
}) {
  if (!DRIVER_TRIP_STEPS.includes(nextStatus)) {
    const err = new Error('Invalid trip status step.');
    err.statusCode = 400;
    throw err;
  }

  const existingTrip = await Trip.findById(tripId);
  if (!existingTrip) {
    const err = new Error('Trip not found.');
    err.statusCode = 404;
    throw err;
  }

  if (existingTrip.currentStatus === nextStatus) {
    return { trip: existingTrip, log: null, alreadySynced: true };
  }

  if (['Trip Completed', 'Cancelled'].includes(existingTrip.currentStatus)) {
    const err = new Error('Trip is already finalized.');
    err.statusCode = 400;
    throw err;
  }

  const currentIdx = DRIVER_TRIP_STEPS.indexOf(existingTrip.currentStatus);
  const targetIdx = DRIVER_TRIP_STEPS.indexOf(nextStatus);
  if (targetIdx < currentIdx) {
    const err = new Error(`Cannot revert trip status backwards from "${existingTrip.currentStatus}" to "${nextStatus}".`);
    err.statusCode = 400;
    throw err;
  }

  const blockedStatuses = [...DRIVER_TRIP_STEPS.slice(targetIdx), 'Cancelled'];
  const updateSet = {
    currentStatus: nextStatus,
    ...(nextStatus === 'Trip Completed' ? { completedAt: new Date(), estimatedEtaMinutes: 0 } : {}),
  };

  // Atomic guard prevents duplicate or conflicting updates from concurrent GPS/simulation/clicks
  const trip = await Trip.findOneAndUpdate(
    { _id: tripId, currentStatus: { $nin: blockedStatuses } },
    { $set: updateSet },
    { new: true }
  );

  if (!trip) {
    const refreshed = await Trip.findById(tripId);
    return { trip: refreshed, log: null, alreadySynced: true };
  }

  const amb = await Ambulance.findById(trip.ambulanceId);
  const driver = await Driver.findById(trip.driverId);
  const sosReq = await EmergencyRequest.findById(trip.requestId);
  const patientMsg = note || PATIENT_STAGE_MESSAGES[nextStatus] || nextStatus;

  // Fast-assign nearest verified hospital within 20 km of pickup location when ambulance arrives at pickup
  if (nextStatus === 'Driver Reached Pickup Location' && sosReq) {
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
        const assignedHospital = await Hospital.findById(nearest.hospital._id);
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
          const ioNow = providedIo || getSocketIO();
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
    status: nextStatus,
    updatedById: actorId || trip.driverId,
    updatedByRole: actorRole,
    note: patientMsg,
    location: location || amb?.location || trip.currentAmbulanceLocation,
  });

  if (sosReq) {
    sosReq.currentTimelineStatus = nextStatus;
    sosReq.status = nextStatus === 'Trip Completed' ? 'Completed' : 'In Progress';
    await sosReq.save();
  }

  if (nextStatus === 'Trip Completed') {
    if (stopSimFn) stopSimFn(trip._id);
    const nextAvail = driver?.manualOffline ? 'Offline' : 'Available';
    if (driver) {
      driver.availabilityStatus = nextAvail;
      driver.completedTrips += 1;
      driver.totalEarnings += trip.finalFareBreakdown?.totalAmount || 0;
      await driver.save();
    }
    if (amb) {
      amb.status = nextAvail;
      await amb.save();
    }

    const PaymentAndFine = require('../models/PaymentAndFine');
    const existingInv = await PaymentAndFine.findOne({ tripId: trip._id, type: 'Trip Fare' });
    if (!existingInv) {
      await PaymentAndFine.create({
        invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
        requestId: trip.requestId,
        tripId: trip._id,
        userId: trip.userId,
        driverId: trip.driverId,
        type: 'Trip Fare',
        amount: trip.finalFareBreakdown?.totalAmount || 0,
        breakdown: trip.finalFareBreakdown,
        status: sosReq?.priority === 'Critical' ? 'Deferred (Critical)' : 'Paid',
        notes: sosReq?.priority === 'Critical'
          ? 'Critical emergency never blocked by payment; settled post-trip.'
          : 'Completed emergency trip invoice',
      });
    }
  }

  await sendNotification({
    recipientId: trip.userId,
    recipientRole: 'user',
    title: `Trip Update: ${nextStatus}`,
    message: patientMsg,
    type: 'trip',
    relatedTripId: trip._id,
    relatedRequestId: trip.requestId,
  });

  const io = providedIo || getSocketIO();
  if (io) {
    const eventPayload = {
      requestId: String(trip.requestId),
      tripId: String(trip._id),
      status: nextStatus,
      message: patientMsg,
      log,
      trip,
    };
    io.to(`trip:${trip._id}`).emit('trip:status_update', eventPayload);
    io.to(`user:${trip.userId}`).emit('trip:status_update', eventPayload);
    io.to(`driver:${trip.driverId}`).emit('trip:status_update', eventPayload);
    if (trip.hospitalId) {
      io.to(`hospital:${trip.hospitalId}`).emit('trip:status_update', eventPayload);
    }
    if (trip.shareToken) {
      io.to(`share:${trip.shareToken}`).emit('trip:status_update', eventPayload);
    }
    io.to('role:admin').emit('trip:status_update', eventPayload);
  }

  return { trip, log, alreadySynced: false };
}

/**
 * Spatial geofence & movement evaluation:
 * - Movement >= 50m after Driver Accepted -> Ambulance On the Way
 * - Distance <= 150m from pickup -> Driver Reached Pickup Location
 * - After Patient Onboard confirmation, distance <= 200m from hospital/destination -> Reached Hospital
 * Never transitions Patient Onboard or Trip Completed solely on elapsed time.
 */
async function evaluateGeofenceAndSync({ trip, driverId, lat, lng, movedKm = 0, io = null, notePrefix = '' }) {
  if (!trip || ['Trip Completed', 'Cancelled'].includes(trip.currentStatus)) return trip;

  const pointGeo = { type: 'Point', coordinates: [lng, lat] };

  if (['Driver Accepted', 'Ambulance On the Way'].includes(trip.currentStatus)) {
    const [pLng, pLat] = trip.pickupLocation?.coordinates || [];
    if (Number.isFinite(pLat) && Number.isFinite(pLng)) {
      const distToPickupKm = haversineDistanceKm(lat, lng, pLat, pLng);
      if (distToPickupKm <= 0.15) {
        const res = await advanceTripStatus({
          tripId: trip._id,
          nextStatus: 'Driver Reached Pickup Location',
          actorId: driverId || trip.driverId,
          actorRole: 'system',
          note: `${notePrefix}Ambulance arrived at pickup location (${Math.round(distToPickupKm * 1000)}m geofence).`,
          location: pointGeo,
          io,
        });
        return res.trip;
      }
    }

    if (trip.currentStatus === 'Driver Accepted' && movedKm >= 0.05) {
      const res = await advanceTripStatus({
        tripId: trip._id,
        nextStatus: 'Ambulance On the Way',
        actorId: driverId || trip.driverId,
        actorRole: 'system',
        note: `${notePrefix}Ambulance began moving toward pickup location.`,
        location: pointGeo,
        io,
      });
      return res.trip;
    }
  } else if (trip.currentStatus === 'Patient Onboard') {
    const [hLng, hLat] = trip.hospitalLocation?.coordinates || [];
    if (Number.isFinite(hLat) && Number.isFinite(hLng)) {
      const distToHospitalKm = haversineDistanceKm(lat, lng, hLat, hLng);
      if (distToHospitalKm <= 0.2) {
        const res = await advanceTripStatus({
          tripId: trip._id,
          nextStatus: 'Reached Hospital',
          actorId: driverId || trip.driverId,
          actorRole: 'system',
          note: `${notePrefix}Ambulance arrived at hospital (${Math.round(distToHospitalKm * 1000)}m geofence).`,
          location: pointGeo,
          io,
        });
        return res.trip;
      }
    }
  }

  return trip;
}

module.exports = {
  DRIVER_TRIP_STEPS,
  PATIENT_STAGE_MESSAGES,
  advanceTripStatus,
  evaluateGeofenceAndSync,
  registerStopSimulation,
};
