const Ambulance = require('../models/Ambulance');
const Driver = require('../models/Driver');
const { haversineDistanceKm } = require('./pricingService');

function requiredCapabilitiesForEmergency(emergencyType, priority) {
  const needsAls =
    priority === 'Critical' ||
    emergencyType === 'Cardiac Emergency' ||
    emergencyType === 'Accident';

  const requiredEquipment = ['oxygenCylinder', 'stretcher', 'firstAid'];
  if (emergencyType === 'Cardiac Emergency') {
    requiredEquipment.push('defibrillator');
  }
  if (priority === 'Critical') {
    requiredEquipment.push('ventilator');
  }
  return { needsAls, requiredEquipment };
}

/**
 * Intelligent Ambulance Allocation Engine
 * Scores eligible verified & available ambulances based on:
 * - Distance & ETA
 * - Availability status (never assigns already busy/offline ambulance)
 * - Ambulance type (ALS vs BLS)
 * - Medical equipment match
 * - Driver rating
 */
async function findSuitableAmbulances({
  lat,
  lng,
  emergencyType,
  priority,
  preferredAmbulanceType = 'Auto',
  excludeDriverIds = [],
}) {
  const { needsAls, requiredEquipment } = requiredCapabilitiesForEmergency(emergencyType, priority);

  const ambulances = await Ambulance.find({
    status: 'Available',
    isActive: true,
    driverId: { $ne: null },
  }).populate('driverId');

  const candidates = [];

  for (const amb of ambulances) {
    const driver = amb.driverId;
    if (!driver) continue;
    if (driver.status !== 'active') continue;
    if (driver.verificationStatus !== 'Approved') continue;
    if (driver.availabilityStatus !== 'Available') continue;
    if (excludeDriverIds.some((id) => String(id) === String(driver._id))) continue;
    if (preferredAmbulanceType !== 'Auto' && amb.type !== preferredAmbulanceType) continue;

    const [ambLng, ambLat] = amb.location?.coordinates || [77.209, 28.6139];
    const distanceKm = haversineDistanceKm(lat, lng, ambLat, ambLng);
    const etaMinutes = Math.max(3, Math.round((distanceKm / 32) * 60));

    let equipMatches = 0;
    const matchedEquipment = [];
    for (const eq of requiredEquipment) {
      if (amb.equipment && amb.equipment[eq]) {
        equipMatches += 1;
        matchedEquipment.push(eq);
      }
    }

    let score = 100 - distanceKm * 3.5 - etaMinutes * 0.5;
    if (needsAls && amb.type === 'ALS') score += 25;
    if (!needsAls && amb.type === 'BLS') score += 10;
    score += equipMatches * 6;
    score += (driver.ratingAverage || 4.0) * 2;

    const reasonParts = [
      `${amb.type} unit (${amb.registrationNumber})`,
      `${distanceKm} km away (~${etaMinutes} min ETA)`,
      `Verified driver (${driver.ratingAverage?.toFixed(1) || 'New'}★)`,
    ];
    if (needsAls && amb.type === 'ALS') {
      reasonParts.push('ALS critical-care equipped');
    }
    if (matchedEquipment.length > 0) {
      reasonParts.push(`Equipment ready: ${matchedEquipment.join(', ')}`);
    }

    candidates.push({
      ambulance: amb,
      driver,
      distanceKm,
      etaMinutes,
      score: Math.round(score * 10) / 10,
      allocationReason: reasonParts.join(' • '),
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

module.exports = {
  requiredCapabilitiesForEmergency,
  findSuitableAmbulances,
};
