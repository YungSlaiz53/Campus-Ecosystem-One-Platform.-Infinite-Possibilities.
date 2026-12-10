export type TravelMode = 'walking' | 'driving' | 'bicycling' | 'transit';

export interface Coordinates {
  latitude: number;
  longitude: number;
}

/**
 * Constructs an official Google Maps Directions URL.
 * Works directly without a Google Maps API key and hands off cleanly to mobile apps or browser.
 */
export function buildGoogleMapsDirectionsUrl(params: {
  destination: string | Coordinates;
  origin?: string | Coordinates | null;
  travelMode?: TravelMode;
}): string {
  const destStr =
    typeof params.destination === 'string'
      ? params.destination.trim()
      : `${params.destination.latitude},${params.destination.longitude}`;

  const query = new URLSearchParams({
    api: '1',
    destination: destStr,
    travelmode: params.travelMode || 'walking',
  });

  if (params.origin) {
    const originStr =
      typeof params.origin === 'string'
        ? params.origin.trim()
        : `${params.origin.latitude},${params.origin.longitude}`;
    if (originStr) {
      query.set('origin', originStr);
    }
  }

  return `https://www.google.com/maps/dir/?${query.toString()}`;
}

/**
 * Constructs an official Google Maps Place Search URL.
 */
export function buildGoogleMapsSearchUrl(queryOrCoords: string | Coordinates): string {
  const q =
    typeof queryOrCoords === 'string'
      ? queryOrCoords.trim()
      : `${queryOrCoords.latitude},${queryOrCoords.longitude}`;
  const params = new URLSearchParams({
    api: '1',
    query: q,
  });
  return `https://www.google.com/maps/search/?${params.toString()}`;
}

/**
 * Calculates great-circle distance in meters using the Haversine formula.
 */
export function calculateHaversineMeters(a: Coordinates, b: Coordinates): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return Math.round(R * c);
}

/**
 * Rounds coordinates to ~150m grid when user selects 'approximate' privacy precision.
 */
export function applyLocationPrecision(
  coords: Coordinates,
  precision: 'precise' | 'approximate'
): Coordinates {
  if (precision === 'precise') {
    return {
      latitude: Number(coords.latitude.toFixed(6)),
      longitude: Number(coords.longitude.toFixed(6)),
    };
  }
  return {
    latitude: Number(coords.latitude.toFixed(3)),
    longitude: Number(coords.longitude.toFixed(3)),
  };
}
