const EARTH_RADIUS_KM = 6371;
const toRadians = (deg) => (deg * Math.PI) / 180;

/**
 * Compute great-circle distance in kilometers between two WGS84/GCJ-02 coordinates.
 * Uses mean Earth radius 6371 km.
 */
export function haversineKm(lat1, lng1, lat2, lng2) {
  if (
    !Number.isFinite(lat1) ||
    !Number.isFinite(lng1) ||
    !Number.isFinite(lat2) ||
    !Number.isFinite(lng2)
  ) {
    return NaN;
  }
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const sinHalfLat = Math.sin(dLat / 2);
  const sinHalfLng = Math.sin(dLng / 2);
  const a =
    sinHalfLat * sinHalfLat +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * sinHalfLng * sinHalfLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(Math.max(0, a))));
}

/**
 * Format a distance in kilometers into user-friendly Chinese distance text.
 */
export function formatDistanceKm(km) {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    const meters = Math.max(100, Math.round((km * 1000) / 50) * 50);
    return `约 ${meters} 米`;
  }
  if (km < 10) {
    return `约 ${km.toFixed(1)} 公里`;
  }
  return `约 ${Math.round(km)} 公里`;
}

/**
 * Find the nearest historical events to { latitude, longitude }.
 * Event coordinates follow GeoJSON order: [longitude, latitude].
 */
export function findNearestEvents(events, origin, { limit = 3 } = {}) {
  if (!Array.isArray(events)) return [];
  if (!origin || !Number.isFinite(origin.latitude) || !Number.isFinite(origin.longitude)) {
    return [];
  }
  const safeLimit = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 3;
  if (safeLimit === 0) return [];

  const matches = [];
  for (let i = 0; i < events.length; i += 1) {
    const event = events[i];
    const coords = event && event.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) continue;
    const lng = coords[0];
    const lat = coords[1];
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) continue;

    const distanceKm = haversineKm(origin.latitude, origin.longitude, lat, lng);
    if (!Number.isFinite(distanceKm)) continue;

    matches.push({
      event,
      distanceKm,
      distanceLabel: formatDistanceKm(distanceKm),
    });
  }

  matches.sort((a, b) => a.distanceKm - b.distanceKm);
  return matches.slice(0, safeLimit);
}
