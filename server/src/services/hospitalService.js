const Hospital = require('../models/Hospital');
const HospitalFacility = require('../models/HospitalFacility');
const { haversineDistanceKm } = require('./pricingService');

function requiredSpecialtyForEmergency(emergencyType) {
  switch (emergencyType) {
    case 'Cardiac Emergency':
      return { field: 'cardiacCare', label: 'Cardiac Care' };
    case 'Accident':
      return { field: 'traumaCare', label: 'Trauma Care' };
    case 'Pregnancy Emergency':
      return { field: 'maternityCare', label: 'Maternity / Obstetric Care' };
    default:
      return { field: null, label: 'Emergency Medicine' };
  }
}

/**
 * Smart Hospital Recommendation Engine
 * Evaluates verified hospitals using:
 * - Emergency department open status
 * - Required specialty & ICU/emergency bed availability
 * - Freshness of facility update timestamp (explicitly flags stale data > 6h)
 * - Distance & estimated travel time
 * - Government/Private preference
 * - Hospital ratings
 */
async function recommendHospitals({
  lat,
  lng,
  emergencyType = 'General Medical Emergency',
  preferredCategory = 'Any',
}) {
  const hospitals = await Hospital.find({
    verificationStatus: 'Approved',
    status: 'active',
  });

  const hospitalIds = hospitals.map((h) => h._id);
  const facilities = await HospitalFacility.find({ hospitalId: { $in: hospitalIds } });
  const facilityMap = new Map(facilities.map((f) => [String(f.hospitalId), f]));

  const specialty = requiredSpecialtyForEmergency(emergencyType);
  const now = Date.now();
  const STALE_THRESHOLD_MS = 6 * 60 * 60 * 1000; // 6 hours

  const recommendations = [];

  for (const hosp of hospitals) {
    const fac = facilityMap.get(String(hosp._id));
    const [hLng, hLat] = hosp.location?.coordinates || [77.21, 28.62];
    const distanceKm = haversineDistanceKm(lat, lng, hLat, hLng);
    const etaMinutes = Math.max(4, Math.round((distanceKm / 30) * 60));

    const edOpen = fac ? fac.emergencyDepartmentOpen : true;
    const emergencyBedsAvail = fac?.emergencyBeds?.available ?? 0;
    const icuBedsAvail = fac?.icuBeds?.available ?? 0;
    const hasSpecialty = specialty.field ? Boolean(fac?.[specialty.field]) : true;
    const lastUpdatedAt = fac?.lastUpdatedAt || hosp.updatedAt;
    const ageMs = now - new Date(lastUpdatedAt).getTime();
    const isStale = ageMs > STALE_THRESHOLD_MS;

    let score = 100 - distanceKm * 3.2;
    if (edOpen) score += 25;
    else score -= 60;

    if (hasSpecialty) score += 22;
    if (emergencyBedsAvail > 0) score += 15;
    else score -= 20;

    if (icuBedsAvail > 0) score += 10;
    if (preferredCategory !== 'Any' && hosp.category === preferredCategory) score += 15;
    score += (hosp.ratingAverage || 4.0) * 3;
    if (isStale) score -= 12;

    const reasons = [];
    reasons.push(`${distanceKm} km away (~${etaMinutes} min)`);
    reasons.push(`${hosp.category} hospital`);
    if (edOpen) reasons.push('ED Open');
    else reasons.push('ED Currently Closed');
    if (hasSpecialty) reasons.push(`${specialty.label} available`);
    if (emergencyBedsAvail > 0) reasons.push(`${emergencyBedsAvail} ER beds, ${icuBedsAvail} ICU beds (DEMO)`);
    else reasons.push('Limited/0 ER beds reported (DEMO)');
    if (isStale) reasons.push('Availability data is stale (>6h old)');

    recommendations.push({
      hospital: {
        _id: hosp._id,
        hospitalName: hosp.hospitalName,
        category: hosp.category,
        address: hosp.address,
        location: hosp.location,
        contactNumber: hosp.contactNumber,
        emergencyContact: hosp.emergencyContact,
        ratingAverage: hosp.ratingAverage,
        ratingCount: hosp.ratingCount,
        departments: hosp.departments,
      },
      facility: fac || null,
      distanceKm,
      etaMinutes,
      score: Math.round(score * 10) / 10,
      isStale,
      lastUpdatedAt,
      updatedByStaffName: fac?.updatedByStaffName || 'N/A',
      recommendationReason: reasons.join(' • '),
    });
  }

  recommendations.sort((a, b) => b.score - a.score);
  return recommendations;
}

module.exports = { recommendHospitals };
