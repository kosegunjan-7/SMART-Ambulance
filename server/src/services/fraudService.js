const EmergencyRequest = require('../models/EmergencyRequest');
const { haversineDistanceKm } = require('./pricingService');

/**
 * Suspicious & Fake SOS Detection Engine
 * Flags suspicious patterns for Admin review ONLY.
 * Business Rule #10: NEVER automatically punish users based solely on these flags.
 */
async function evaluateSuspiciousPatterns({ userId, lat, lng }) {
  const flags = [];
  const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const recentUserRequests = await EmergencyRequest.find({
    userId,
    createdAt: { $gte: oneHourAgo },
  });

  // 1. Duplicate active request check
  const activeSameUser = recentUserRequests.filter((r) =>
    ['Pending Allocation', 'Awaiting Driver', 'Assigned', 'In Progress'].includes(r.status)
  );
  if (activeSameUser.length >= 1) {
    flags.push({
      rule: 'DUPLICATE_ACTIVE_REQUEST',
      description: `User already has ${activeSameUser.length} active emergency request(s) within the last hour.`,
    });
  }

  // 2. Repeated requests from same account in short window
  if (recentUserRequests.length >= 3) {
    flags.push({
      rule: 'REPEATED_ACCOUNT_REQUESTS',
      description: `${recentUserRequests.length + 1} SOS requests submitted from the same account within 60 minutes.`,
    });
  }

  // 3. Multiple cancellations in last 24h
  const cancelledLast24h = await EmergencyRequest.countDocuments({
    userId,
    status: 'Cancelled',
    createdAt: { $gte: twentyFourHoursAgo },
  });
  if (cancelledLast24h >= 2) {
    flags.push({
      rule: 'MULTIPLE_CANCELLATIONS',
      description: `Account has ${cancelledLast24h} cancelled SOS requests in the last 24 hours.`,
    });
  }

  // 4. Repeated requests from same geographic location within 30 minutes
  const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
  const nearbyRecent = await EmergencyRequest.find({
    createdAt: { $gte: thirtyMinsAgo },
  }).limit(50);

  const sameSpotCount = nearbyRecent.filter((req) => {
    const [rLng, rLat] = req.pickupLocation?.coordinates || [];
    if (rLat === undefined || rLng === undefined) return false;
    return haversineDistanceKm(lat, lng, rLat, rLng) <= 0.15; // within 150 meters
  }).length;

  if (sameSpotCount >= 2) {
    flags.push({
      rule: 'REPEATED_LOCATION_BURST',
      description: `${sameSpotCount + 1} SOS requests triggered within 150m of this location in the past 30 minutes.`,
    });
  }

  return {
    flags,
    isSuspiciousFlagged: flags.length > 0,
    fraudReviewStatus: flags.length > 0 ? 'Pending Review' : 'None',
  };
}

module.exports = { evaluateSuspiciousPatterns };
