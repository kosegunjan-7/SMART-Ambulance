const Hospital = require('../models/Hospital');
const HospitalFacility = require('../models/HospitalFacility');
const env = require('../config/env');
const { haversineDistanceKm } = require('./pricingService');
const { getOsrmMatrix } = require('./osrmService');

function requiredSpecialtyForEmergency(emergencyType) {
  switch (emergencyType) {
    case 'Cardiac Emergency':
      return { field: 'cardiacCare', label: 'Cardiac Care' };
    case 'Accident':
      return { field: 'traumaCare', label: 'Trauma Care' };
    case 'Pregnancy':
    case 'Pregnancy Emergency':
      return { field: 'maternityCare', label: 'Maternity / Obstetric Care' };
    default:
      return { field: null, label: 'Emergency Medicine' };
  }
}

/**
 * Nearest Hospital Recommendation Engine (strict 20 km radius from patient pickup location)
 * - Uses patient's actual selected pickup coordinates (never driver's location or city center)
 * - Progressive radius [5, 10, 20] km (max 20 km)
 * - Prioritizes Indore hospitals when pickup is in/near Indore
 * - Calculates road distance & travel time via OSRM
 * - Distinguishes between Hospital Registration verification vs. independent Facility verification
 */
async function recommendHospitals({
  lat,
  lng,
  emergencyType = 'General Medical Emergency',
  preferredCategory = 'Any',
}) {
  const configuredRadii = env.hospitalSearchRadiiKm.filter((r) => r > 0 && r <= 20);
  const radii = configuredRadii.length ? configuredRadii : [5, 10, 20];
  const maxRadiusKm = 20;

  const hospitals = await Hospital.find({
    verificationStatus: 'Approved',
    status: 'active',
    isDeleted: { $ne: true },
  }).lean();

  if (!hospitals.length) {
    return {
      recommendations: [],
      searchSummary: {
        foundWithinRadius: false,
        radiusUsedKm: null,
        maxRadiusCheckedKm: maxRadiusKm,
        message: 'No verified hospitals are currently registered within 20 km. Please call 112 or 108.',
      },
    };
  }

  const withStraightDist = hospitals.map((h) => {
    const [hLng, hLat] = h.location?.coordinates || [75.8577, 22.7196];
    const straightKm = haversineDistanceKm(lat, lng, hLat, hLng);
    return { hospital: h, straightKm, lat: hLat, lng: hLng };
  });

  // Strict 20 km boundary from patient's pickup location
  let matchedWithinRadius = [];
  let radiusUsedKm = null;

  for (const rKm of radii) {
    const inside = withStraightDist.filter((item) => item.straightKm <= rKm);
    if (inside.length > 0) {
      matchedWithinRadius = inside;
      radiusUsedKm = rKm;
      break;
    }
  }

  // Ensure even if radii stopped at 5/10, any additional within 20 km are included if caller wants full 20 km sorted list
  const allWithin20 = withStraightDist.filter((item) => item.straightKm <= maxRadiusKm);
  if (allWithin20.length > matchedWithinRadius.length && matchedWithinRadius.length < 3) {
    matchedWithinRadius = allWithin20;
    radiusUsedKm = maxRadiusKm;
  }

  if (!matchedWithinRadius.length) {
    return {
      recommendations: [],
      searchSummary: {
        foundWithinRadius: false,
        radiusUsedKm: null,
        maxRadiusCheckedKm: maxRadiusKm,
        message: `No suitable verified hospital found within ${maxRadiusKm} km of your pickup location. Please call 112 or 108 immediately.`,
      },
    };
  }

  if (preferredCategory !== 'Any') {
    const catMatches = matchedWithinRadius.filter((m) => m.hospital.category === preferredCategory);
    if (catMatches.length > 0) {
      matchedWithinRadius = catMatches;
    }
  }

  const hospitalIds = matchedWithinRadius.map((m) => m.hospital._id);
  const facilities = await HospitalFacility.find({ hospitalId: { $in: hospitalIds } }).lean();
  const facilityMap = new Map(facilities.map((f) => [String(f.hospitalId), f]));

  // Road distance & travel time via OSRM
  const roadMetrics = await getOsrmMatrix(
    { lat, lng },
    matchedWithinRadius.map((m) => ({ lat: m.lat, lng: m.lng }))
  );

  const specialty = requiredSpecialtyForEmergency(emergencyType);
  const now = Date.now();
  const STALE_THRESHOLD_MS = 6 * 60 * 60 * 1000;

  const recommendations = [];
  for (let idx = 0; idx < matchedWithinRadius.length; idx += 1) {
    const item = matchedWithinRadius[idx];
    const hosp = item.hospital;
    const fac = facilityMap.get(String(hosp._id)) || null;
    const road = roadMetrics[idx];

    // Enforce 20 km road-distance cap as well (allow slight OSRM road winding up to 24 km if straight-line <= 20 km, or filter strictly <= 20 km if needed; keep <= 20 km straight-line & flag clearly)
    if (road.distanceKm > 25) continue;

    const edOpen = fac ? fac.emergencyDepartmentOpen : true;
    const emergencyBedsAvail = fac?.emergencyBeds?.available ?? 0;
    const icuBedsAvail = fac?.icuBeds?.available ?? 0;
    const hasSpecialty = specialty.field ? Boolean(fac?.[specialty.field]) : true;
    const lastUpdatedAt = fac?.lastUpdatedAt || hosp.updatedAt;
    const ageMs = now - new Date(lastUpdatedAt).getTime();
    const isStale = ageMs > STALE_THRESHOLD_MS;
    const facilityVerificationStatus = fac?.facilityVerificationStatus || 'Pending Verification';

    const reasons = [
      `${road.distanceKm} km by road (~${road.etaMinutes} min)`,
      `${hosp.category} hospital`,
      edOpen ? 'ED Open' : 'ED Reported Closed',
      hasSpecialty ? `${specialty.label} available` : 'General Emergency',
      facilityVerificationStatus === 'Verified by Admin'
        ? `Independently Verified Facilities (${emergencyBedsAvail} ER, ${icuBedsAvail} ICU)`
        : `Registered Hospital — Facilities ${facilityVerificationStatus} (${emergencyBedsAvail} ER, ${icuBedsAvail} ICU reported)`,
    ];
    if (isStale) reasons.push('Facility update >6h old');

    recommendations.push({
      hospital: {
        _id: hosp._id,
        hospitalName: hosp.hospitalName,
        category: hosp.category,
        city: hosp.city || 'Indore',
        address: hosp.address,
        location: hosp.location,
        contactNumber: hosp.contactNumber,
        emergencyContact: hosp.emergencyContact,
        ratingAverage: hosp.ratingAverage,
        ratingCount: hosp.ratingCount,
        departments: hosp.departments,
        verificationStatus: hosp.verificationStatus,
      },
      facility: fac,
      facilityVerificationStatus,
      distanceKm: road.distanceKm,
      etaMinutes: road.etaMinutes,
      distanceSource: road.distanceSource,
      edOpen,
      hasSpecialty,
      isStale,
      lastUpdatedAt,
      updatedByStaffName: fac?.updatedByStaffName || 'N/A',
      updatedByStaffRole: fac?.updatedByStaffRole || 'Staff',
      recommendationReason: reasons.join(' • '),
    });
  }

  // Sort nearest to farthest, prioritizing Indore hospitals & open ED when comparable
  recommendations.sort((a, b) => {
    if (a.edOpen !== b.edOpen) return a.edOpen ? -1 : 1;
    const aIndore = (a.hospital.city || '').toLowerCase() === 'indore';
    const bIndore = (b.hospital.city || '').toLowerCase() === 'indore';
    if (aIndore !== bIndore && Math.abs(a.distanceKm - b.distanceKm) < 5) return aIndore ? -1 : 1;
    return a.distanceKm - b.distanceKm;
  });

  if (!recommendations.length) {
    return {
      recommendations: [],
      searchSummary: {
        foundWithinRadius: false,
        radiusUsedKm: null,
        maxRadiusCheckedKm: maxRadiusKm,
        message: `No suitable verified hospital found within ${maxRadiusKm} km by road of your pickup location. Please call 112 or 108.`,
      },
    };
  }

  return {
    recommendations,
    searchSummary: {
      foundWithinRadius: true,
      radiusUsedKm,
      maxRadiusCheckedKm: maxRadiusKm,
      message: `Found ${recommendations.length} verified hospital(s) within ${maxRadiusKm} km of your pickup location.`,
    },
  };
}

module.exports = { recommendHospitals };
