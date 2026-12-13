const EmergencyRequest = require('../models/EmergencyRequest');
const TripStatusLog = require('../models/TripStatusLog');
const { findSuitableAmbulances } = require('./allocationService');
const { sendNotification, getSocketIO } = require('./notificationService');
const env = require('../config/env');

const activeRetryTimers = new Map();

function clearDispatchRetry(requestId) {
  const key = String(requestId);
  const t = activeRetryTimers.get(key);
  if (t) {
    clearTimeout(t);
    activeRetryTimers.delete(key);
  }
}

/**
 * Broadcasts an SOS emergency request to ALL eligible verified online drivers simultaneously.
 * Schedules an automatic retry round if no driver accepts within DRIVER_ACCEPT_TIMEOUT_SECONDS.
 */
async function broadcastRequestToEligibleDrivers({
  sosRequest,
  candidates,
  recommendedHospital = null,
}) {
  const io = getSocketIO();
  const timeoutMs = env.driverAcceptTimeoutSeconds * 1000;
  const expiresAt = new Date(Date.now() + timeoutMs);

  const driverIds = candidates.map((c) => c.driver._id);
  sosRequest.notifiedDriverIds = driverIds;
  sosRequest.driverOfferExpiresAt = expiresAt;
  sosRequest.status = driverIds.length ? 'Awaiting Driver' : 'No Driver Available';
  sosRequest.currentTimelineStatus = driverIds.length ? 'Finding Available Ambulance' : 'Finding Available Ambulance';
  await sosRequest.save();

  await Promise.all(
    candidates.map(async (c) => {
      await sendNotification({
        recipientId: c.driver._id,
        recipientRole: 'driver',
        title: `New ${sosRequest.bookingType === 'Normal' ? 'Normal Booking' : `${sosRequest.priority} SOS`} (${sosRequest.preferredAmbulanceType === 'Auto' ? 'Any Category' : `${sosRequest.preferredAmbulanceType} Required`})`,
        message: `${sosRequest.emergencyType} for ${sosRequest.patientName} at ${sosRequest.pickupAddress} (${c.distanceKm} km away).`,
        type: 'sos',
        relatedRequestId: sosRequest._id,
      });

      if (io) {
        io.to(`driver:${c.driver._id}`).emit('driver:incoming_request', {
          request: sosRequest,
          distanceKm: c.distanceKm,
          etaMinutes: c.etaMinutes,
          recommendedHospital,
          countdownSeconds: env.driverAcceptTimeoutSeconds,
          expiresAt: expiresAt.toISOString(),
          dispatchRound: sosRequest.dispatchRound,
        });
      }
    })
  );

  scheduleDispatchRetry(sosRequest._id, recommendedHospital);
  return { notifiedCount: driverIds.length, expiresAt };
}

function scheduleDispatchRetry(requestId, recommendedHospital = null) {
  clearDispatchRetry(requestId);
  const timeoutMs = env.driverAcceptTimeoutSeconds * 1000;

  const timer = setTimeout(async () => {
    try {
      const reqDoc = await EmergencyRequest.findById(requestId);
      if (!reqDoc || reqDoc.status !== 'Awaiting Driver') {
        return;
      }

      if (reqDoc.dispatchRound >= 3) {
        reqDoc.status = 'No Driver Available';
        await reqDoc.save();
        await sendNotification({
          recipientId: reqDoc.userId,
          recipientRole: 'user',
          title: 'No Driver Accepted Yet',
          message: `No ambulance driver accepted SOS ${reqDoc.requestCode} after ${reqDoc.dispatchRound} dispatch rounds. Please call 112 / 108 immediately.`,
          type: 'sos',
          relatedRequestId: reqDoc._id,
        });
        const io = getSocketIO();
        if (io) {
          io.to(`user:${reqDoc.userId}`).emit('trip:status_update', {
            requestId: String(reqDoc._id),
            status: 'Finding Available Ambulance',
            requestStatus: 'No Driver Available',
          });
        }
        return;
      }

      reqDoc.dispatchRound += 1;
      const [lng, lat] = reqDoc.pickupLocation.coordinates;
      const nextCandidates = await findSuitableAmbulances({
        lat,
        lng,
        emergencyType: reqDoc.emergencyType,
        priority: reqDoc.priority,
        preferredAmbulanceType: reqDoc.preferredAmbulanceType,
        excludeDriverIds: reqDoc.rejectedByDriverIds,
      });

      await TripStatusLog.create({
        requestId: reqDoc._id,
        status: 'Finding Available Ambulance',
        updatedById: reqDoc.userId,
        updatedByRole: 'system',
        note: `Retry dispatch round #${reqDoc.dispatchRound}: notifying ${nextCandidates.length} eligible driver(s).`,
        location: reqDoc.pickupLocation,
      });

      await sendNotification({
        recipientId: reqDoc.userId,
        recipientRole: 'user',
        title: `Retrying Ambulance Dispatch (Round ${reqDoc.dispatchRound})`,
        message: `Searching and re-notifying ${nextCandidates.length} eligible ambulance driver(s) nearby.`,
        type: 'sos',
        relatedRequestId: reqDoc._id,
      });

      if (nextCandidates.length > 0) {
        await broadcastRequestToEligibleDrivers({
          sosRequest: reqDoc,
          candidates: nextCandidates,
          recommendedHospital,
        });
      } else {
        reqDoc.status = 'No Driver Available';
        await reqDoc.save();
      }
    } catch (err) {
      console.error('[DispatchRetry] Error:', err.message);
    }
  }, timeoutMs);

  // Prevent timer from keeping Node test runner alive unnecessarily
  if (typeof timer.unref === 'function') timer.unref();
  activeRetryTimers.set(String(requestId), timer);
}

module.exports = {
  broadcastRequestToEligibleDrivers,
  clearDispatchRetry,
};
