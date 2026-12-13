const Ambulance = require('../models/Ambulance');
const Trip = require('../models/Trip');
const { haversineDistanceKm } = require('./pricingService');
const { evaluateGeofenceAndSync, registerStopSimulation } = require('./tripSyncService');

const activeSimulations = new Map();

function interpolatePoint(startLngLat, endLngLat, fraction) {
  const [lng1, lat1] = startLngLat;
  const [lng2, lat2] = endLngLat;
  return [
    lng1 + (lng2 - lng1) * fraction,
    lat1 + (lat2 - lat1) * fraction,
  ];
}

function stopSimulatedTripMovement(tripId) {
  const key = String(tripId);
  const existing = activeSimulations.get(key);
  if (existing) {
    clearInterval(existing);
    activeSimulations.delete(key);
  }
}

registerStopSimulation(stopSimulatedTripMovement);

function startSimulatedTripMovement({ tripId, io }) {
  stopSimulatedTripMovement(tripId);

  const timer = setInterval(async () => {
    try {
      const trip = await Trip.findById(tripId);
      if (!trip || ['Trip Completed', 'Cancelled'].includes(trip.currentStatus)) {
        stopSimulatedTripMovement(tripId);
        return;
      }

      const amb = await Ambulance.findById(trip.ambulanceId);
      if (!amb) {
        stopSimulatedTripMovement(tripId);
        return;
      }

      let targetCoords = trip.pickupLocation?.coordinates;
      if (['Patient Onboard', 'Reached Hospital'].includes(trip.currentStatus) && trip.hospitalLocation?.coordinates) {
        targetCoords = trip.hospitalLocation.coordinates;
      }

      if (!targetCoords) return;

      const currentCoords = amb.location?.coordinates || [75.8577, 22.7196];
      const distKm = haversineDistanceKm(currentCoords[1], currentCoords[0], targetCoords[1], targetCoords[0]);
      if (distKm < 0.08) {
        await evaluateGeofenceAndSync({
          trip,
          driverId: trip.driverId,
          lat: currentCoords[1],
          lng: currentCoords[0],
          movedKm: 0,
          io,
        });
        return;
      }

      const nextCoords = interpolatePoint(currentCoords, targetCoords, 0.25);
      const movedKm = haversineDistanceKm(currentCoords[1], currentCoords[0], nextCoords[1], nextCoords[0]);

      amb.location = { type: 'Point', coordinates: nextCoords };
      amb.locationUpdatedAt = new Date();
      amb.isSimulatedDemo = true;
      await amb.save();

      const nextDist = haversineDistanceKm(nextCoords[1], nextCoords[0], targetCoords[1], targetCoords[0]);
      const etaMinutes = Math.max(1, Math.round((nextDist / 32) * 60));

      trip.currentAmbulanceLocation = { type: 'Point', coordinates: nextCoords };
      trip.estimatedEtaMinutes = etaMinutes;
      await trip.save();

      if (io) {
        const payload = {
          tripId: String(trip._id),
          ambulanceId: String(amb._id),
          location: trip.currentAmbulanceLocation,
          etaMinutes,
          distanceRemainingKm: nextDist,
          isSimulatedDemo: true,
          timestamp: new Date().toISOString(),
        };
        io.to(`trip:${trip._id}`).emit('trip:location_update', payload);
        io.to(`user:${trip.userId}`).emit('trip:location_update', payload);
        io.to(`driver:${trip.driverId}`).emit('trip:location_update', payload);
        if (trip.hospitalId) {
          io.to(`hospital:${trip.hospitalId}`).emit('trip:location_update', payload);
        }
        io.to('role:admin').emit('ambulance:location_update', payload);
      }

      await evaluateGeofenceAndSync({
        trip,
        driverId: trip.driverId,
        lat: nextCoords[1],
        lng: nextCoords[0],
        movedKm,
        io,
      });
    } catch (err) {
      console.error('[Simulation] Error:', err.message);
    }
  }, 4000);

  activeSimulations.set(String(tripId), timer);
}

module.exports = {
  startSimulatedTripMovement,
  stopSimulatedTripMovement,
};
