const Ambulance = require('../models/Ambulance');
require('../models/Driver');
const { haversineDistanceKm } = require('./pricingService');
const { getOsrmMatrix } = require('./osrmService');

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
 * Category-Aware Ambulance Allocation Engine
 * Case 1: ALS Request -> ONLY eligible, verified, available ALS drivers
 * Case 2: BLS Request -> ONLY eligible, verified, available BLS drivers (or ALS only if allowBlsFallback === true)
 * Case 3: No specific preference ('Auto') -> ALL eligible, verified, available ALS + BLS drivers
 */
async function findSuitableAmbulances({
  lat,
  lng,
  emergencyType = 'General Medical Emergency',
  priority = 'Normal',
  preferredAmbulanceType = 'Auto',
  excludeDriverIds = [],
  maxRadiusKm = 60,
}) {
  const { needsAls, requiredEquipment } = requiredCapabilitiesForEmergency(emergencyType, priority);

  const ambulances = await Ambulance.find({
    status: 'Available',
    isActive: true,
    isDeleted: { $ne: true },
    verificationStatus: 'Approved',
    driverId: { $ne: null },
  }).populate('driverId');

  const isCategoryMatch = (amb) => {
    if (preferredAmbulanceType === 'ALS') {
      return amb.type === 'ALS';
    }
    if (preferredAmbulanceType === 'BLS') {
      return amb.type === 'BLS' || (amb.type === 'ALS' && amb.allowBlsFallback === true);
    }
    return true; // 'Auto' / No preference -> both ALS and BLS
  };

  const eligible = [];
  for (const amb of ambulances) {
    const driver = amb.driverId;
    if (!driver) continue;
    if (driver.isDeleted) continue;
    if (driver.status !== 'active') continue;
    if (driver.verificationStatus !== 'Approved') continue;
    if (driver.availabilityStatus !== 'Available') continue;
    if (excludeDriverIds.some((id) => String(id) === String(driver._id))) continue;
    if (!isCategoryMatch(amb)) continue;

    const [ambLng, ambLat] = amb.location?.coordinates || [75.8577, 22.7196];
    const straightKm = haversineDistanceKm(lat, lng, ambLat, ambLng);
    if (straightKm <= maxRadiusKm) {
      eligible.push({ amb, driver, ambLat, ambLng, straightKm });
    }
  }

  let workingSet = eligible;
  if (!workingSet.length) {
    // Only widen distance radius while STILL strictly respecting category preference!
    for (const amb of ambulances) {
      const driver = amb.driverId;
      if (!driver || driver.isDeleted || driver.status !== 'active' || driver.verificationStatus !== 'Approved' || driver.availabilityStatus !== 'Available') {
        continue;
      }
      if (excludeDriverIds.some((id) => String(id) === String(driver._id))) continue;
      if (!isCategoryMatch(amb)) continue;
      const [ambLng, ambLat] = amb.location?.coordinates || [75.8577, 22.7196];
      workingSet.push({
        amb,
        driver,
        ambLat,
        ambLng,
        straightKm: haversineDistanceKm(lat, lng, ambLat, ambLng),
      });
    }
  }

  if (!workingSet.length) return [];

  const roadMetrics = await getOsrmMatrix(
    { lat, lng },
    workingSet.map((w) => ({ lat: w.ambLat, lng: w.ambLng }))
  );

  const candidates = workingSet.map((w, idx) => {
    const { amb, driver } = w;
    const road = roadMetrics[idx];

    let equipMatches = 0;
    const matchedEquipment = [];
    for (const eq of requiredEquipment) {
      if (amb.equipment && amb.equipment[eq]) {
        equipMatches += 1;
        matchedEquipment.push(eq);
      }
    }

    let score = 100 - road.distanceKm * 3.2 - road.etaMinutes * 0.5;
    if (needsAls && amb.type === 'ALS') score += 25;
    if (!needsAls && amb.type === 'BLS') score += 10;
    score += equipMatches * 6;
    score += (driver.ratingAverage || 4.0) * 2;

    const reasonParts = [
      `${amb.type} unit (${amb.registrationNumber})`,
      `${road.distanceKm} km by road (~${road.etaMinutes} min ETA)`,
      `Verified driver (${driver.ratingAverage?.toFixed(1) || 'New'}★)`,
    ];
    if (needsAls && amb.type === 'ALS') reasonParts.push('ALS critical-care equipped');
    if (matchedEquipment.length > 0) reasonParts.push(`Equipment: ${matchedEquipment.join(', ')}`);

    return {
      ambulance: amb,
      driver,
      distanceKm: road.distanceKm,
      etaMinutes: road.etaMinutes,
      distanceSource: road.distanceSource,
      score: Math.round(score * 10) / 10,
      allocationReason: reasonParts.join(' • '),
    };
  });

  candidates.sort((a, b) => b.score - a.score);
  return candidates;
}

module.exports = {
  requiredCapabilitiesForEmergency,
  findSuitableAmbulances,
};
