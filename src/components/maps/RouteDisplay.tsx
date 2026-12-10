// Source: Google Maps Platform Code Assist
import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';
import { dispatchGmpQuotaIfExceeded } from '../../utils/maps';

export interface RouteDetails {
  distanceMeters: number;
  durationMillis: number;
}

interface RouteDisplayProps {
  origin: string | google.maps.LatLngLiteral | null;
  destination: string | google.maps.LatLngLiteral | null;
  travelMode: google.maps.TravelModeString;
  intermediates?: Array<string | google.maps.LatLngLiteral>;
  strokeColor?: string;
  onRouteSummary?: (details: RouteDetails | null) => void;
  onRouteStateChange?: (state: { loading: boolean; error: string | null }) => void;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

function serializeRouteEndpoint(
  value: string | google.maps.LatLngLiteral | null | undefined
): string {
  if (!value) return '';
  if (typeof value === 'string') return value.trim();
  if (value.lat != null && value.lng != null) {
    return `${value.lat.toFixed(6)},${value.lng.toFixed(6)}`;
  }
  return '';
}

/**
 * Computes routes via modern promise-based Route.computeRoutes(), renders polylines
 * stored in useRef, and fits the map viewport cleanly without legacy DirectionsService.
 */
export function RouteDisplay({
  origin,
  destination,
  travelMode,
  intermediates,
  strokeColor = '#F5C518',
  onRouteSummary,
  onRouteStateChange,
}: RouteDisplayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const intermediatesRef = useRef(intermediates);
  const onRouteSummaryRef = useRef(onRouteSummary);
  const onRouteStateChangeRef = useRef(onRouteStateChange);
  const strokeColorRef = useRef(strokeColor);

  useEffect(() => {
    originRef.current = origin;
    destinationRef.current = destination;
    intermediatesRef.current = intermediates;
    onRouteSummaryRef.current = onRouteSummary;
    onRouteStateChangeRef.current = onRouteStateChange;
    strokeColorRef.current = strokeColor;
  });

  const originKey = serializeRouteEndpoint(origin);
  const destinationKey = serializeRouteEndpoint(destination);
  const intermediatesKey =
    intermediates?.map(serializeRouteEndpoint).filter(Boolean).join('|') ?? '';

  useEffect(() => {
    if (!originKey || !destinationKey || originKey === destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      inFlightRef.current = null;
      onRouteSummaryRef.current?.(null);
      onRouteStateChangeRef.current?.({ loading: false, error: null });
      return;
    }

    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      onRouteStateChangeRef.current?.({ loading: false, error: null });
      return;
    }

    const requestKey = `${originKey}->${intermediatesKey}->${destinationKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      onRouteStateChangeRef.current?.({ loading: false, error: null });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const waypointList = (intermediatesRef.current ?? []).filter(
        (wp) => serializeRouteEndpoint(wp) !== ''
      );

      if (!originRef.current || !destinationRef.current) return;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: originRef.current,
        destination: destinationRef.current,
        ...(intermediatesKey && waypointList.length > 0
          ? { intermediates: waypointList.map((location) => ({ location })) }
          : {}),
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onRouteStateChangeRef.current?.({ loading: true, error: null });

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          onRouteSummaryRef.current?.(null);
          onRouteStateChangeRef.current?.({
            loading: false,
            error: 'No road or walking route found between these points.',
          });
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: strokeColorRef.current,
            strokeWeight: 6,
            strokeOpacity: 0.9,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        const details: RouteDetails = {
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        };
        onRouteSummaryRef.current?.(details);
        onRouteStateChangeRef.current?.({ loading: false, error: null });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        dispatchGmpQuotaIfExceeded(err);
        onRouteSummaryRef.current?.(null);
        console.error('Error computing routes:', err);
        onRouteStateChangeRef.current?.({
          loading: false,
          error: 'Unable to load route data. Please check your network or API quota.',
        });
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey, intermediatesKey, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}
