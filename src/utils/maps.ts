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

/**
 * Maps lowercase app travel modes to Google Maps Routes JS SDK uppercase TravelModeString constants.
 */
export function toRoutesTravelMode(mode: TravelMode): google.maps.TravelModeString {
  switch (mode) {
    case 'driving':
      return 'DRIVING';
    case 'bicycling':
      return 'BICYCLING';
    case 'transit':
      return 'TRANSIT';
    case 'walking':
    default:
      return 'WALKING';
  }
}

/**
 * Tier 2 Google Maps Platform quota exhaustion detector for async SDK & REST errors.
 * Ignores normal empty results (ZERO_RESULTS / NOT_FOUND) to avoid false positives.
 */
export function dispatchGmpQuotaIfExceeded(err: unknown): boolean {
  if (typeof window === 'undefined' || !err) return false;
  const text =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'status' in err
      ? `${String((err as { status?: unknown }).status)} ${JSON.stringify(err)}`
      : String(err);

  const isQuotaError =
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('OverQuotaMapError') ||
    text.includes('QuotaExceededError') ||
    /\b429\b/.test(text);

  if (isQuotaError) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return true;
  }
  return false;
}

