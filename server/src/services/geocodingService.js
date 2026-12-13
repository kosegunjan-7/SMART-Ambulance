const geoCache = new Map();
const GEO_CACHE_TTL_MS = 15 * 60 * 1000;
let lastNominatimCallAt = 0;

async function throttleNominatim() {
  const now = Date.now();
  const elapsed = now - lastNominatimCallAt;
  if (elapsed < 1050) {
    await new Promise((r) => setTimeout(r, 1050 - elapsed));
  }
  lastNominatimCallAt = Date.now();
}

const INDIA_CITIES_FALLBACK = [
  { display_name: 'Connaught Place, New Delhi, Delhi, 110001, India', lat: 28.6315, lon: 77.2167, city: 'New Delhi', state: 'Delhi' },
  { display_name: 'AIIMS Ansari Nagar, New Delhi, Delhi, 110029, India', lat: 28.5672, lon: 77.2100, city: 'New Delhi', state: 'Delhi' },
  { display_name: 'Bandra Kurla Complex, Mumbai, Maharashtra, 400051, India', lat: 19.0653, lon: 72.8682, city: 'Mumbai', state: 'Maharashtra' },
  { display_name: 'Shivajinagar, Pune, Maharashtra, 411005, India', lat: 18.5308, lon: 73.8475, city: 'Pune', state: 'Maharashtra' },
  { display_name: 'Indiranagar, Bengaluru, Karnataka, 560038, India', lat: 12.9784, lon: 77.6408, city: 'Bengaluru', state: 'Karnataka' },
  { display_name: 'Banjara Hills, Hyderabad, Telangana, 500034, India', lat: 17.4156, lon: 78.4347, city: 'Hyderabad', state: 'Telangana' },
  { display_name: 'T. Nagar, Chennai, Tamil Nadu, 600017, India', lat: 13.0418, lon: 80.2341, city: 'Chennai', state: 'Tamil Nadu' },
  { display_name: 'Park Street, Kolkata, West Bengal, 700016, India', lat: 22.5535, lon: 88.3526, city: 'Kolkata', state: 'West Bengal' },
  { display_name: 'Navrangpura, Ahmedabad, Gujarat, 380009, India', lat: 23.0373, lon: 72.5612, city: 'Ahmedabad', state: 'Gujarat' },
  { display_name: 'MI Road, Jaipur, Rajasthan, 302001, India', lat: 26.9154, lon: 75.8142, city: 'Jaipur', state: 'Rajasthan' },
];

/**
 * India-restricted OpenStreetMap Nominatim location search
 * Respects Nominatim usage policy (User-Agent, 1 req/s throttle, response caching)
 */
async function fetchWithTimeout(url, options = {}, timeoutMs = 4000) {
  const controller = new AbortController();
  let timer;
  try {
    return await Promise.race([
      fetch(url, { ...options, signal: controller.signal }),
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

async function searchIndiaLocations(query) {
  const q = String(query || '').trim();
  if (q.length < 2) return [];

  const key = `search:${q.toLowerCase()}`;
  const cached = geoCache.get(key);
  if (cached && Date.now() - cached.ts < GEO_CACHE_TTL_MS) {
    return cached.value;
  }

  try {
    await throttleNominatim();
    const params = new URLSearchParams({
      q,
      format: 'jsonv2',
      addressdetails: '1',
      countrycodes: 'in',
      viewbox: '68.1,37.1,97.4,6.5',
      limit: '7',
    });

    const res = await fetchWithTimeout(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: {
        'User-Agent': 'SmartAmbulanceSystem-India/1.0 (college-project)',
        'Accept-Language': 'en',
      },
    }, 4000);

    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    const data = await res.json();
    const results = (Array.isArray(data) ? data : []).map((item) => ({
      placeId: item.place_id,
      displayName: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
      city: item.address?.city || item.address?.town || item.address?.village || item.address?.county || '',
      state: item.address?.state || '',
      type: item.type || item.class || 'place',
      source: 'Nominatim (OpenStreetMap)',
    }));

    geoCache.set(key, { ts: Date.now(), value: results });
    return results;
  } catch {
    const lower = q.toLowerCase();
    return INDIA_CITIES_FALLBACK.filter((c) => c.display_name.toLowerCase().includes(lower)).map((c, idx) => ({
      placeId: `fallback-${idx}`,
      displayName: c.display_name,
      lat: c.lat,
      lng: c.lon,
      city: c.city,
      state: c.state,
      type: 'city',
      source: 'India Local Fallback',
    }));
  }
}

/**
 * Reverse geocode coordinates (India-focused) to human-readable address
 */
async function reverseGeocodeIndia(lat, lng) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) {
    return null;
  }

  const key = `rev:${numLat.toFixed(4)},${numLng.toFixed(4)}`;
  const cached = geoCache.get(key);
  if (cached && Date.now() - cached.ts < GEO_CACHE_TTL_MS) {
    return cached.value;
  }

  try {
    await throttleNominatim();
    const params = new URLSearchParams({
      lat: String(numLat),
      lon: String(numLng),
      format: 'jsonv2',
      addressdetails: '1',
      zoom: '18',
    });

    const res = await fetchWithTimeout(`https://nominatim.openstreetmap.org/reverse?${params.toString()}`, {
      headers: {
        'User-Agent': 'SmartAmbulanceSystem-India/1.0 (college-project)',
        'Accept-Language': 'en',
      },
    }, 4000);

    if (!res.ok) throw new Error(`Nominatim Reverse HTTP ${res.status}`);
    const data = await res.json();
    const value = {
      displayName: data.display_name || `GPS (${numLat.toFixed(5)}, ${numLng.toFixed(5)})`,
      city: data.address?.city || data.address?.town || data.address?.village || data.address?.state_district || '',
      state: data.address?.state || '',
      postcode: data.address?.postcode || '',
      countryCode: data.address?.country_code || 'in',
      source: 'Nominatim Reverse (OpenStreetMap)',
    };
    geoCache.set(key, { ts: Date.now(), value });
    return value;
  } catch {
    return {
      displayName: `GPS Location (${numLat.toFixed(5)}, ${numLng.toFixed(5)})`,
      city: '',
      state: 'India',
      postcode: '',
      countryCode: 'in',
      source: 'Coordinates Fallback',
    };
  }
}

module.exports = {
  searchIndiaLocations,
  reverseGeocodeIndia,
};
