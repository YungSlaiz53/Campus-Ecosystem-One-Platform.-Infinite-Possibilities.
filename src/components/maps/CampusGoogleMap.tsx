import React, { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { ExternalLink, MapPin, Navigation, WifiOff } from 'lucide-react';
import type { CampusLocation, CampusPlaceCategory } from '../../types';
import { buildGoogleMapsDirectionsUrl } from '../../utils/maps';
import { RouteDisplay, type RouteDetails } from './RouteDisplay';
import {
  CampusPlaceAutocomplete,
  type SelectedGooglePlace,
} from './CampusPlaceAutocomplete';

export interface CustomMapPin {
  id: string;
  label: string;
  subtitle?: string;
  lat: number;
  lng: number;
  background?: string;
  borderColor?: string;
  glyphColor?: string;
  glyphText?: string;
}

interface CampusGoogleMapProps {
  centerLat: number;
  centerLng: number;
  defaultZoom?: number;
  locations?: CampusLocation[];
  selectedPlaceId?: string;
  onSelectLocation?: (place: CampusLocation) => void;
  customPins?: CustomMapPin[];
  searchedPlace?: SelectedGooglePlace | null;
  onSelectGooglePlace?: (place: SelectedGooglePlace | null) => void;
  showPlacesSearch?: boolean;
  routeOrigin?: string | google.maps.LatLngLiteral | null;
  routeDestination?: string | google.maps.LatLngLiteral | null;
  routeTravelMode?: google.maps.TravelModeString;
  onRouteSummary?: (details: RouteDetails | null) => void;
  onRouteStateChange?: (state: { loading: boolean; error: string | null }) => void;
  focusCoords?: { lat: number; lng: number } | null;
  heightClassName?: string;
}

const CATEGORY_PIN_COLORS: Record<
  CampusPlaceCategory,
  { background: string; borderColor: string; glyphColor: string }
> = {
  Lecture: { background: '#2563EB', borderColor: '#1E40AF', glyphColor: '#FFFFFF' },
  Hostel: { background: '#059669', borderColor: '#065F46', glyphColor: '#FFFFFF' },
  Library: { background: '#7C3AED', borderColor: '#5B21B6', glyphColor: '#FFFFFF' },
  Department: { background: '#0891B2', borderColor: '#155E75', glyphColor: '#FFFFFF' },
  Laboratory: { background: '#0D9488', borderColor: '#115E59', glyphColor: '#FFFFFF' },
  Admin: { background: '#DC2626', borderColor: '#991B1B', glyphColor: '#FFFFFF' },
  Food: { background: '#EA580C', borderColor: '#9A3412', glyphColor: '#FFFFFF' },
  Clinic: { background: '#E11D48', borderColor: '#9F1239', glyphColor: '#FFFFFF' },
  Recreation: { background: '#16A34A', borderColor: '#166534', glyphColor: '#FFFFFF' },
  Gate: { background: '#4B5563', borderColor: '#1F2937', glyphColor: '#FFFFFF' },
};

const CameraFocusController: React.FC<{
  focusLat?: number;
  focusLng?: number;
  hasRoute: boolean;
}> = ({ focusLat, focusLng, hasRoute }) => {
  const map = useMap();
  const lastFocusRef = useRef<string>('');

  useEffect(() => {
    if (!map || hasRoute || focusLat == null || focusLng == null) return;
    const key = `${focusLat.toFixed(6)},${focusLng.toFixed(6)}`;
    if (lastFocusRef.current === key) return;
    lastFocusRef.current = key;
    map.panTo({ lat: focusLat, lng: focusLng });
    const currentZoom = map.getZoom();
    if (typeof currentZoom === 'number' && currentZoom < 16) {
      map.setZoom(16);
    }
  }, [map, focusLat, focusLng, hasRoute]);

  return null;
};

const CampusLocationMarker: React.FC<{
  location: CampusLocation;
  isSelected: boolean;
  onSelect: (loc: CampusLocation) => void;
}> = ({ location, isSelected, onSelect }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [infoOpen, setInfoOpen] = useState(false);

  useEffect(() => {
    if (!isSelected) setInfoOpen(false);
  }, [isSelected]);

  const colors = isSelected
    ? { background: '#F5C518', borderColor: '#0B0D11', glyphColor: '#0B0D11' }
    : CATEGORY_PIN_COLORS[location.category] || {
        background: '#1E293B',
        borderColor: '#0F172A',
        glyphColor: '#FFFFFF',
      };

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: location.latitude, lng: location.longitude }}
        title={`${location.name} (${location.code})`}
        zIndex={isSelected ? 50 : 10}
        onClick={() => {
          onSelect(location);
          setInfoOpen(true);
        }}
      >
        <Pin
          background={colors.background}
          borderColor={colors.borderColor}
          glyphColor={colors.glyphColor}
          scale={isSelected ? 1.25 : 0.95}
          glyphText={location.code.slice(0, 3)}
        />
      </AdvancedMarker>

      {isSelected && infoOpen && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={250}
          onCloseClick={() => setInfoOpen(false)}
        >
          <div className="text-[#0B0D11] space-y-1.5 p-0.5">
            <div className="text-[10px] font-mono font-bold uppercase text-amber-700">
              {location.code} • {location.category}
            </div>
            <p className="text-xs font-bold leading-snug">{location.name}</p>
            <p className="text-[11px] text-slate-600">{location.openingHours}</p>
            <a
              href={buildGoogleMapsDirectionsUrl({
                destination: { latitude: location.latitude, longitude: location.longitude },
                travelMode: 'walking',
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline pt-0.5"
            >
              <Navigation className="w-3 h-3" /> Open Directions <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const CustomPinMarker: React.FC<{ pin: CustomMapPin }> = ({ pin }) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(true);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: pin.lat, lng: pin.lng }}
        title={pin.label}
        zIndex={60}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Pin
          background={pin.background || '#F5C518'}
          borderColor={pin.borderColor || '#0B0D11'}
          glyphColor={pin.glyphColor || '#0B0D11'}
          glyphText={pin.glyphText}
          scale={1.15}
        />
      </AdvancedMarker>

      {open && marker && (
        <InfoWindow anchor={marker} maxWidth={230} onCloseClick={() => setOpen(false)}>
          <div className="text-[#0B0D11] space-y-1 p-0.5">
            <p className="text-xs font-bold">{pin.label}</p>
            {pin.subtitle && <p className="text-[11px] text-slate-600">{pin.subtitle}</p>}
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const ApiStatusBannerOverlay: React.FC = () => {
  const status = useApiLoadingStatus();
  if (status === APILoadingStatus.LOADED) return null;

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div className="absolute inset-x-3 bottom-3 z-20 p-3 rounded-xl bg-[#0B0D11]/95 border border-amber-500/40 text-xs text-amber-200 flex items-center gap-2">
        <WifiOff className="w-4 h-4 text-amber-400 shrink-0" />
        <span>
          Google Map tiles unavailable offline or blocked by API key restrictions. Campus directory & Google Maps links remain active.
        </span>
      </div>
    );
  }

  return (
    <div className="absolute inset-x-3 bottom-3 z-20 px-3 py-2 rounded-xl bg-[#0B0D11]/90 border border-[#2A2E35] text-[11px] text-[#9CA3AF]">
      Loading interactive Google Map...
    </div>
  );
};

export const CampusGoogleMap: React.FC<CampusGoogleMapProps> = ({
  centerLat,
  centerLng,
  defaultZoom = 15,
  locations = [],
  selectedPlaceId,
  onSelectLocation,
  customPins = [],
  searchedPlace,
  onSelectGooglePlace,
  showPlacesSearch = false,
  routeOrigin = null,
  routeDestination = null,
  routeTravelMode = 'WALKING' as google.maps.TravelModeString,
  onRouteSummary,
  onRouteStateChange,
  focusCoords = null,
  heightClassName = 'h-[360px] md:h-[420px]',
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || '';
  const hasRoute = Boolean(routeOrigin && routeDestination);

  if (!apiKey) {
    return (
      <div
        className={`w-full ${heightClassName} rounded-2xl bg-[#141821] border border-[#2A2E35] flex flex-col items-center justify-center p-6 text-center space-y-2`}
      >
        <MapPin className="w-7 h-7 text-[#F5C518]" />
        <p className="text-sm font-bold text-white">Interactive Google Map Ready When Configured</p>
        <p className="text-xs text-[#9CA3AF] max-w-md">
          Set <code className="text-[#F5C518]">VITE_GOOGLE_MAPS_API_KEY</code> to render live map tiles and turn-by-turn routes. All campus building directories and Google Maps handoff links continue working below.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={apiKey} libraries={['places', 'routes', 'marker']}>
      <div className="space-y-2.5">
        {showPlacesSearch && onSelectGooglePlace && (
          <CampusPlaceAutocomplete
            centerLat={centerLat}
            centerLng={centerLng}
            onPlaceSelect={(place) => onSelectGooglePlace(place)}
            onClear={() => onSelectGooglePlace(null)}
          />
        )}

        <div className={`relative w-full ${heightClassName} rounded-2xl overflow-hidden border border-[#2A2E35] bg-[#0B0D11]`}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={{ lat: centerLat, lng: centerLng }}
            defaultZoom={defaultZoom}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={true}
            fullscreenControl={true}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            <CameraFocusController
              focusLat={focusCoords?.lat}
              focusLng={focusCoords?.lng}
              hasRoute={hasRoute}
            />

            {locations.map((loc) => (
              <CampusLocationMarker
                key={loc.id}
                location={loc}
                isSelected={selectedPlaceId === loc.id}
                onSelect={(place) => onSelectLocation?.(place)}
              />
            ))}

            {searchedPlace && (
              <CustomPinMarker
                pin={{
                  id: searchedPlace.placeId || 'google-place-result',
                  label: searchedPlace.name,
                  subtitle: searchedPlace.formattedAddress,
                  lat: searchedPlace.location.lat,
                  lng: searchedPlace.location.lng,
                  background: '#3B82F6',
                  borderColor: '#1E3A8A',
                  glyphColor: '#FFFFFF',
                  glyphText: 'G',
                }}
              />
            )}

            {customPins.map((pin) => (
              <CustomPinMarker key={pin.id} pin={pin} />
            ))}

            <RouteDisplay
              origin={routeOrigin}
              destination={routeDestination}
              travelMode={routeTravelMode}
              onRouteSummary={onRouteSummary}
              onRouteStateChange={onRouteStateChange}
            />
          </GoogleMap>

          <ApiStatusBannerOverlay />
        </div>
      </div>
    </APIProvider>
  );
};
