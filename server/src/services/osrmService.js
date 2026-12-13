const { haversineDistanceKm } = require('./pricingService');

const osrmCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function cacheKey(prefix, coords) {
  return `${prefix}:${coords.map((c) => `${Number(c.lat).toFixed(4)},${Number(c.lng).toFixed(4)}`).join('|')}`;
}

/**
 * Calculate road-based distance and duration between one origin and multiple destinations
 * using OSRM Table API, with graceful Haversine fallback.
 */
async function fetchWithTimeout(url, timeoutMs = 4000) {
  const controller = new AbortController();
  let timer;
  try {
    return await Promise.race([
      fetch(url, { signal: controller.signal }),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(new Error(`Timeout after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

async function getOsrmMatrix(origin, destinations) {
  if (!destinations.length) return [];

  const key = cacheKey('table', [origin, ...destinations]);
  const cached = osrmCache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.value;
  }

  const allPoints = [origin, ...destinations];
  const coordStr = allPoints.map((p) => `${p.lng},${p.lat}`).join(';');
  const destIndices = destinations.map((_, i) => i + 1).join(';');
  const url = `https://router.project-osrm.org/table/v1/driving/${coordStr}?sources=0&destinations=${destIndices}&annotations=distance,duration`;

  try {
    const res = await fetchWithTimeout(url, 4000);

    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    if (data.code !== 'Ok' || !data.distances?.[0] || !data.durations?.[0]) {
      throw new Error('OSRM returned invalid matrix');
    }

    const result = destinations.map((dest, idx) => {
      const distMeters = data.distances[0][idx];
      const durSec = data.durations[0][idx];
      if (typeof distMeters === 'number' && typeof durSec === 'number') {
        return {
          distanceKm: Math.round((distMeters / 1000) * 100) / 100,
          etaMinutes: Math.max(2, Math.round(durSec / 60)),
          distanceSource: 'OSRM',
        };
      }
      const straight = haversineDistanceKm(origin.lat, origin.lng, dest.lat, dest.lng);
      const roadApprox = Math.round(straight * 1.25 * 100) / 100;
      return {
        distanceKm: roadApprox,
        etaMinutes: Math.max(3, Math.round((roadApprox / 28) * 60)),
        distanceSource: 'Estimated Fallback',
      };
    });

    osrmCache.set(key, { ts: Date.now(), value: result });
    return result;
  } catch {
    return destinations.map((dest) => {
      const straight = haversineDistanceKm(origin.lat, origin.lng, dest.lat, dest.lng);
      const roadApprox = Math.round(straight * 1.25 * 100) / 100;
      return {
        distanceKm: roadApprox,
        etaMinutes: Math.max(3, Math.round((roadApprox / 28) * 60)),
        distanceSource: 'Estimated Fallback',
      };
    });
  }
}

/**
 * Single route distance, duration, and GeoJSON coordinates using OSRM Route API
 */
async function getOsrmRoute(origin, destination) {
  const key = cacheKey('route', [origin, destination]);
  const cached = osrmCache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.value;
  }

  const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson`;
  try {
    const res = await fetchWithTimeout(url, 4000);

    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const route = data.routes?.[0];
    if (!route) throw new Error('No OSRM route');

    const value = {
      distanceKm: Math.round((route.distance / 1000) * 100) / 100,
      etaMinutes: Math.max(2, Math.round(route.duration / 60)),
      coordinates: route.geometry?.coordinates || [],
      distanceSource: 'OSRM',
    };
    osrmCache.set(key, { ts: Date.now(), value });
    return value;
  } catch {
    const straight = haversineDistanceKm(origin.lat, origin.lng, destination.lat, destination.lng);
    const roadApprox = Math.round(straight * 1.25 * 100) / 100;
    return {
      distanceKm: roadApprox,
      etaMinutes: Math.max(3, Math.round((roadApprox / 28) * 60)),
      coordinates: [
        [origin.lng, origin.lat],
        [destination.lng, destination.lat],
      ],
      distanceSource: 'Estimated Fallback',
    };
  }
}

module.exports = {
  getOsrmMatrix,
  getOsrmRoute,
};
