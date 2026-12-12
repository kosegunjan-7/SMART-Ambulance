const SystemConfig = require('../models/SystemConfig');

async function getFareConfig() {
  let config = await SystemConfig.findOne({ key: 'fare_rules' });
  if (!config) {
    config = await SystemConfig.create({ key: 'fare_rules' });
  }
  return config;
}

function haversineDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

async function calculateEstimatedFare({ distanceKm = 5, priority = 'Normal', ambulanceType = 'BLS' }) {
  const cfg = await getFareConfig();
  const safeDistance = Math.max(1, Number(distanceKm) || 1);

  const baseFare = cfg.baseFare;
  const distanceCharge = Math.round(safeDistance * cfg.perKmRate);

  let prioritySurcharge = 0;
  if (priority === 'High') prioritySurcharge = cfg.highPrioritySurcharge;
  if (priority === 'Critical') prioritySurcharge = cfg.criticalPrioritySurcharge;

  const equipmentCharge = ambulanceType === 'ALS' ? cfg.alsEquipmentCharge : 0;
  const totalEstimatedFare = baseFare + distanceCharge + prioritySurcharge + equipmentCharge;

  return {
    baseFare,
    distanceCharge,
    prioritySurcharge,
    equipmentCharge,
    totalEstimatedFare,
    estimatedDistanceKm: safeDistance,
    ambulanceType,
    cancellationFee: cfg.cancellationFee,
    paymentBlocked: false, // Critical requests are NEVER blocked by payment
    ratesSnapshot: {
      perKmRate: cfg.perKmRate,
      highPrioritySurcharge: cfg.highPrioritySurcharge,
      criticalPrioritySurcharge: cfg.criticalPrioritySurcharge,
      alsEquipmentCharge: cfg.alsEquipmentCharge,
    },
  };
}

module.exports = {
  getFareConfig,
  haversineDistanceKm,
  calculateEstimatedFare,
};
