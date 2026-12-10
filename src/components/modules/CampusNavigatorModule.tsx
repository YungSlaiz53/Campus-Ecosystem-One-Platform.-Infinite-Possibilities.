import React, { useEffect, useMemo, useState } from 'react';
import {
  Map as MapIcon,
  Search,
  Navigation,
  Clock,
  Star,
  ExternalLink,
  MapPin,
  Users,
  Accessibility,
  Copy,
  Compass,
  Shield,
  History,
  LocateFixed,
  Building2,
} from 'lucide-react';
import type {
  CampusLocation,
  CampusPlaceCategory,
  University,
  UserProfile,
} from '../../types';
import {
  getCampusLocations,
  getSavedPlaceMeta,
  toggleFavouritePlace,
  recordRecentPlace,
  recordUserActivity,
} from '../../services/db';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
  calculateHaversineMeters,
  toRoutesTravelMode,
  type TravelMode,
} from '../../utils/maps';
import { LocateFriendPanel } from './LocateFriendPanel';
import { AdminCampusMapManager } from './AdminCampusMapManager';
import { CampusGoogleMap, type CustomMapPin } from '../maps/CampusGoogleMap';
import type { SelectedGooglePlace } from '../maps/CampusPlaceAutocomplete';
import type { RouteDetails } from '../maps/RouteDisplay';

interface CampusNavigatorModuleProps {
  user: UserProfile;
  university?: University | null;
  onUserUpdate: (updated: UserProfile) => void;
}

const CATEGORIES: Array<'All' | CampusPlaceCategory> = [
  'All',
  'Lecture',
  'Hostel',
  'Library',
  'Department',
  'Admin',
  'Food',
  'Clinic',
  'Recreation',
  'Gate',
];

export const CampusNavigatorModule: React.FC<CampusNavigatorModuleProps> = ({
  user,
  university,
  onUserUpdate,
}) => {
  const [subTab, setSubTab] = useState<'directory' | 'directions' | 'friends' | 'admin-map'>('directory');
  const [locations, setLocations] = useState<CampusLocation[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | CampusPlaceCategory>('All');
  const [filterMode, setFilterMode] = useState<'all' | 'favourites' | 'recent' | 'nearby'>('all');
  const [favourites, setFavourites] = useState<string[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<CampusLocation | null>(null);

  // Google Maps Directions state
  const [userGps, setUserGps] = useState<{ latitude: number; longitude: number } | null>(null);
  const [gpsNotice, setGpsNotice] = useState<string>('');
  const [originPlaceId, setOriginPlaceId] = useState<string>('gps');
  const [manualOriginText, setManualOriginText] = useState<string>('');
  const [destPlaceId, setDestPlaceId] = useState<string>('');
  const [customDestQuery, setCustomDestQuery] = useState<string>('');
  const [travelMode, setTravelMode] = useState<TravelMode>('walking');
  const [copiedMsg, setCopiedMsg] = useState<string>('');
  const [searchedPlace, setSearchedPlace] = useState<SelectedGooglePlace | null>(null);
  const [liveRouteDetails, setLiveRouteDetails] = useState<RouteDetails | null>(null);
  const [liveRouteState, setLiveRouteState] = useState<{ loading: boolean; error: string | null }>({
    loading: false,
    error: null,
  });

  const loadLocations = async () => {
    const list = await getCampusLocations(university?.id || user.universityId);
    setLocations(list);
    if (list.length > 0 && !selectedPlace) setSelectedPlace(list[0]);
    if (list.length > 0 && !destPlaceId) setDestPlaceId(list[0].id);

    const saved = await getSavedPlaceMeta(user.id);
    setFavourites(saved.favourites);
    setRecentIds(saved.recentIds);
  };

  useEffect(() => {
    loadLocations();
  }, [user.id, university?.id]);

  const requestDeviceGps = () => {
    if (!navigator.geolocation) {
      setGpsNotice('Browser geolocation unavailable. Select any campus building below as your starting point.');
      setOriginPlaceId(locations[0]?.id || 'manual');
      return;
    }
    setGpsNotice('Requesting device GPS only for distance & route starting point...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserGps({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setOriginPlaceId('gps');
        setGpsNotice(
          `Using current device GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`
        );
      },
      () => {
        setGpsNotice('Location permission declined. Choose a starting building or enter an origin address manually.');
        if (locations.length > 0) setOriginPlaceId(locations[0].id);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const referenceCoords = useMemo(() => {
    if (originPlaceId === 'gps' && userGps) return userGps;
    const found = locations.find((l) => l.id === originPlaceId);
    if (found) return { latitude: found.latitude, longitude: found.longitude };
    if (university?.mapConfig) {
      return { latitude: university.mapConfig.centerLat, longitude: university.mapConfig.centerLng };
    }
    return null;
  }, [originPlaceId, userGps, locations, university]);

  const filteredLocations = useMemo(() => {
    let list = locations.filter((loc) => {
      if (selectedCategory !== 'All' && loc.category !== selectedCategory) return false;
      if (filterMode === 'favourites' && !favourites.includes(loc.id)) return false;
      if (filterMode === 'recent' && !recentIds.includes(loc.id)) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        loc.name.toLowerCase().includes(q) ||
        loc.code.toLowerCase().includes(q) ||
        loc.description.toLowerCase().includes(q) ||
        loc.departments.some((d) => d.toLowerCase().includes(q)) ||
        loc.facilities.some((f) => f.toLowerCase().includes(q))
      );
    });

    if (filterMode === 'nearby' && referenceCoords) {
      list = [...list].sort((a, b) => {
        const da = calculateHaversineMeters(referenceCoords, { latitude: a.latitude, longitude: a.longitude });
        const db = calculateHaversineMeters(referenceCoords, { latitude: b.latitude, longitude: b.longitude });
        return da - db;
      });
    }
    return list;
  }, [locations, selectedCategory, filterMode, favourites, recentIds, searchQuery, referenceCoords]);

  const handleSelectPlace = async (place: CampusLocation) => {
    setSelectedPlace(place);
    setDestPlaceId(place.id);
    const meta = await recordRecentPlace(user.id, place.id);
    setRecentIds(meta.recentIds);
    const updated = await recordUserActivity(
      user.id,
      'Campus Place Viewed',
      `Inspected ${place.name} (${place.code})`,
      {
        navigatorSearches: (user.navigatorSearches || 0) + 1,
        buildingsVisitedCount: (user.buildingsVisitedCount || 0) + 1,
      },
      0,
      5
    );
    if (updated) onUserUpdate(updated);
  };

  const handleToggleFavourite = async (placeId: string) => {
    const meta = await toggleFavouritePlace(user.id, placeId);
    setFavourites(meta.favourites);
  };

  const selectedDestinationPlace = locations.find((l) => l.id === destPlaceId) || selectedPlace;

  const activeOriginForUrl = useMemo(() => {
    if (originPlaceId === 'gps' && userGps) return userGps;
    if (originPlaceId === 'manual' && manualOriginText.trim()) return manualOriginText.trim();
    const orig = locations.find((l) => l.id === originPlaceId);
    if (orig) return { latitude: orig.latitude, longitude: orig.longitude };
    return null;
  }, [originPlaceId, userGps, manualOriginText, locations]);

  const activeDestinationForUrl = useMemo(() => {
    if (customDestQuery.trim()) {
      return `${customDestQuery.trim()}, ${university?.name || ''}`;
    }
    if (selectedDestinationPlace) {
      return {
        latitude: selectedDestinationPlace.latitude,
        longitude: selectedDestinationPlace.longitude,
      };
    }
    return university?.address || university?.name || 'Campus';
  }, [customDestQuery, selectedDestinationPlace, university]);

  const googleDirectionsUrl = buildGoogleMapsDirectionsUrl({
    origin: activeOriginForUrl,
    destination: activeDestinationForUrl,
    travelMode,
  });

  const routeMetrics = useMemo(() => {
    if (!referenceCoords || !selectedDestinationPlace || customDestQuery.trim()) return null;
    const meters = calculateHaversineMeters(referenceCoords, {
      latitude: selectedDestinationPlace.latitude,
      longitude: selectedDestinationPlace.longitude,
    });
    const speedMpm =
      travelMode === 'driving' ? 500 : travelMode === 'bicycling' ? 220 : travelMode === 'transit' ? 350 : 75;
    return {
      meters,
      minutes: Math.max(1, Math.round(meters / speedMpm)),
    };
  }, [referenceCoords, selectedDestinationPlace, travelMode, customDestQuery]);

  const handleTrackDirectionsOpen = async () => {
    const updated = await recordUserActivity(
      user.id,
      'Google Maps Directions Opened',
      `Requested ${travelMode} directions to ${customDestQuery || selectedDestinationPlace?.name || 'Campus'}`,
      {
        directionsRequestedCount: (user.directionsRequestedCount || 0) + 1,
        mapInteractionsCount: (user.mapInteractionsCount || 0) + 1,
      },
      0,
      10
    );
    if (updated) onUserUpdate(updated);
  };

  const mapCenterLat = university?.mapConfig?.centerLat ?? locations[0]?.latitude ?? 11.1512;
  const mapCenterLng = university?.mapConfig?.centerLng ?? locations[0]?.longitude ?? 7.6485;
  const mapDefaultZoom = university?.mapConfig?.defaultZoom ?? 15;

  const routeOriginForMap = useMemo<string | google.maps.LatLngLiteral | null>(() => {
    if (!activeOriginForUrl) {
      return { lat: mapCenterLat, lng: mapCenterLng };
    }
    if (typeof activeOriginForUrl === 'string') return activeOriginForUrl;
    return { lat: activeOriginForUrl.latitude, lng: activeOriginForUrl.longitude };
  }, [activeOriginForUrl, mapCenterLat, mapCenterLng]);

  const routeDestForMap = useMemo<string | google.maps.LatLngLiteral | null>(() => {
    if (customDestQuery.trim()) {
      return `${customDestQuery.trim()}, ${university?.name || ''}`;
    }
    if (selectedDestinationPlace) {
      return {
        lat: selectedDestinationPlace.latitude,
        lng: selectedDestinationPlace.longitude,
      };
    }
    return null;
  }, [customDestQuery, selectedDestinationPlace, university?.name]);

  const directionsPins = useMemo<CustomMapPin[]>(() => {
    const pins: CustomMapPin[] = [];
    if (routeOriginForMap && typeof routeOriginForMap !== 'string') {
      const originLoc = locations.find((l) => l.id === originPlaceId);
      pins.push({
        id: 'route-origin',
        label: originPlaceId === 'gps' ? 'Your GPS Start' : originLoc?.name || 'Origin',
        subtitle: 'Starting Point',
        lat: routeOriginForMap.lat,
        lng: routeOriginForMap.lng,
        background: '#10B981',
        borderColor: '#065F46',
        glyphColor: '#FFFFFF',
        glyphText: 'A',
      });
    }
    if (routeDestForMap && typeof routeDestForMap !== 'string') {
      pins.push({
        id: 'route-dest',
        label: selectedDestinationPlace?.name || 'Destination',
        subtitle: selectedDestinationPlace?.code || 'Target Spot',
        lat: routeDestForMap.lat,
        lng: routeDestForMap.lng,
        background: '#F5C518',
        borderColor: '#0B0D11',
        glyphColor: '#0B0D11',
        glyphText: 'B',
      });
    }
    return pins;
  }, [routeOriginForMap, routeDestForMap, originPlaceId, locations, selectedDestinationPlace]);

  const handleCopyPlace = (place: CampusLocation) => {
    const url = buildGoogleMapsSearchUrl({ latitude: place.latitude, longitude: place.longitude });
    navigator.clipboard?.writeText(`${place.name} (${place.code})\n${url}`);
    setCopiedMsg(`Copied ${place.name} Google Maps link.`);
    setTimeout(() => setCopiedMsg(''), 2500);
  };

  return (
    <div id="campus-navigator-module" className="p-6 md:p-8 max-w-7xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-white flex items-center gap-2.5">
            <MapIcon className="w-6 h-6 text-[#F5C518]" />
            Campus Navigator & Locate a Friend
          </h2>
          <p className="text-xs text-[#9CA3AF] mt-1">
            {university?.name || 'University Campus'} • Real Google Maps handoff, accessible places & mutual consent friend meetup
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 bg-[#141821] p-1.5 rounded-xl border border-[#2A2E35]">
          <button
            type="button"
            onClick={() => setSubTab('directory')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'directory' ? 'bg-[#F5C518] text-[#0B0D11]' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" /> Campus Places
          </button>
          <button
            type="button"
            onClick={() => setSubTab('directions')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'directions' ? 'bg-[#F5C518] text-[#0B0D11]' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" /> Google Maps Directions
          </button>
          <button
            type="button"
            onClick={() => setSubTab('friends')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              subTab === 'friends' ? 'bg-[#F5C518] text-[#0B0D11]' : 'text-[#9CA3AF] hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" /> Locate a Friend
          </button>
          {user.role === 'admin' && (
            <button
              type="button"
              onClick={() => setSubTab('admin-map')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                subTab === 'admin-map' ? 'bg-purple-500 text-white' : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Shield className="w-3.5 h-3.5" /> Manage Places
            </button>
          )}
        </div>
      </div>

      {copiedMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
          {copiedMsg}
        </div>
      )}

      {/* TAB 1: CAMPUS PLACES DIRECTORY */}
      {subTab === 'directory' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {/* Search & Filters */}
            <div className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
              <div className="flex flex-wrap gap-2">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-2.5" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${university?.abbreviation || 'campus'} hostels, lecture halls, libraries...`}
                    className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl pl-10 pr-3 py-2 text-xs text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={requestDeviceGps}
                  className="px-3 py-2 rounded-xl bg-[#0B0D11] border border-[#2A2E35] hover:border-[#F5C518] text-xs font-semibold text-[#F5C518] flex items-center gap-1.5 cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5" /> Use GPS for Distance
                </button>
              </div>

              {gpsNotice ? (
                <p className="text-[11px] text-[#9CA3AF]">{gpsNotice}</p>
              ) : (
                <p className="text-[11px] text-[#9CA3AF]">
                  Works with or without GPS — choose any campus building or landmark directly for distance estimates and directions.
                </p>
              )}

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    ['all', 'All Places'],
                    ['favourites', `Favourites (${favourites.length})`],
                    ['recent', `Recent (${recentIds.length})`],
                    ['nearby', 'Nearest First'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    type="button"
                    key={mode}
                    onClick={() => setFilterMode(mode)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      filterMode === mode
                        ? 'bg-[#F5C518] text-[#0B0D11]'
                        : 'bg-[#0B0D11] text-[#9CA3AF] border border-[#2A2E35]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    type="button"
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-[#2A2E35] text-white border border-[#F5C518]/40'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Google Map + Places (New) Search */}
            <div className="p-3 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-2.5">
              <CampusGoogleMap
                centerLat={mapCenterLat}
                centerLng={mapCenterLng}
                defaultZoom={mapDefaultZoom}
                locations={filteredLocations}
                selectedPlaceId={selectedPlace?.id}
                onSelectLocation={handleSelectPlace}
                searchedPlace={searchedPlace}
                onSelectGooglePlace={setSearchedPlace}
                showPlacesSearch={true}
                focusCoords={
                  searchedPlace
                    ? searchedPlace.location
                    : selectedPlace
                    ? { lat: selectedPlace.latitude, lng: selectedPlace.longitude }
                    : null
                }
                heightClassName="h-[340px] md:h-[380px]"
              />
              {searchedPlace && (
                <div className="p-3 rounded-xl bg-[#0B0D11] border border-blue-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-bold text-white">{searchedPlace.name}</p>
                    <p className="text-[11px] text-[#9CA3AF]">{searchedPlace.formattedAddress}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={buildGoogleMapsDirectionsUrl({
                        origin: activeOriginForUrl,
                        destination: {
                          latitude: searchedPlace.location.lat,
                          longitude: searchedPlace.location.lng,
                        },
                        travelMode,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={handleTrackDirectionsOpen}
                      className="px-3 py-1.5 rounded-lg bg-[#F5C518] text-[#0B0D11] font-bold text-[11px] flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3" /> Directions <ExternalLink className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setSearchedPlace(null)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#2A2E35] text-[#9CA3AF] hover:text-white text-[11px] cursor-pointer"
                    >
                      Clear Pin
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Places Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[600px] overflow-y-auto pr-1">
              {filteredLocations.map((loc) => {
                const isFav = favourites.includes(loc.id);
                const isSelected = selectedPlace?.id === loc.id;
                const dist = referenceCoords
                  ? calculateHaversineMeters(referenceCoords, { latitude: loc.latitude, longitude: loc.longitude })
                  : null;
                return (
                  <div
                    key={loc.id}
                    onClick={() => handleSelectPlace(loc)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#141821] border-[#F5C518]'
                        : 'bg-[#141821] border-[#2A2E35] hover:border-[#F5C518]/40'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-[#0B0D11] text-[#F5C518] border border-[#2A2E35]">
                          {loc.code} • {loc.category}
                        </span>
                        <h4 className="text-sm font-bold text-white mt-1.5">{loc.name}</h4>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleToggleFavourite(loc.id);
                        }}
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          isFav ? 'text-[#F5C518]' : 'text-[#6B7280] hover:text-white'
                        }`}
                        title="Toggle favourite"
                      >
                        <Star className={`w-4 h-4 ${isFav ? 'fill-[#F5C518]' : ''}`} />
                      </button>
                    </div>
                    <p className="text-xs text-[#9CA3AF] mt-1 line-clamp-2">{loc.description}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 mt-3 text-[11px] text-[#9CA3AF]">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#F5C518]" /> {loc.openingHours}
                      </span>
                      {dist !== null && (
                        <span className="font-mono text-emerald-400">
                          {dist < 1000 ? `${dist} m` : `${(dist / 1000).toFixed(2)} km`}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Selected Place Detail & Google Maps Handoff */}
          <div className="space-y-4">
            {selectedPlace ? (
              <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4 sticky top-24">
                <div>
                  <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-[#F5C518]/15 text-[#F5C518] font-bold">
                    {selectedPlace.code} • {selectedPlace.category}
                  </span>
                  <h3 className="text-lg font-black text-white mt-2">{selectedPlace.name}</h3>
                  <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">{selectedPlace.description}</p>
                </div>

                <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[#D1D5DB]">
                      <strong className="text-white">Coordinates:</strong>{' '}
                      <span className="font-mono text-[#F5C518]">
                        {selectedPlace.latitude.toFixed(5)}, {selectedPlace.longitude.toFixed(5)}
                      </span>
                    </p>
                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-semibold border ${
                        selectedPlace.coordinateAccuracy === 'verified-coordinates'
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : selectedPlace.coordinateAccuracy === 'unverified'
                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                          : 'bg-[#141821] text-[#9CA3AF] border-[#2A2E35]'
                      }`}
                    >
                      {selectedPlace.coordinateAccuracy === 'verified-coordinates'
                        ? 'Verified Coordinates'
                        : selectedPlace.coordinateAccuracy === 'unverified'
                        ? 'Directory Only (Unverified)'
                        : 'Campus Centroid (Approx.)'}
                    </span>
                  </div>
                  <p className="text-[#D1D5DB]">
                    <strong className="text-white">Hours:</strong> {selectedPlace.openingHours}
                  </p>
                  {selectedPlace.accessibility && (
                    <p className="text-emerald-300 flex items-center gap-1.5">
                      <Accessibility className="w-3.5 h-3.5 shrink-0" /> {selectedPlace.accessibility}
                    </p>
                  )}
                </div>

                {selectedPlace.facilities.length > 0 && (
                  <div>
                    <p className="text-[11px] font-bold uppercase text-[#9CA3AF] mb-1.5">Facilities</p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedPlace.facilities.map((f) => (
                        <span key={f} className="px-2 py-0.5 rounded bg-[#0B0D11] border border-[#2A2E35] text-[11px] text-[#D1D5DB]">
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-2 pt-2">
                  <a
                    href={buildGoogleMapsDirectionsUrl({
                      origin: activeOriginForUrl,
                      destination: { latitude: selectedPlace.latitude, longitude: selectedPlace.longitude },
                      travelMode,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleTrackDirectionsOpen}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-xs flex items-center justify-center gap-2"
                  >
                    <Navigation className="w-4 h-4" />
                    Get Directions in Google Maps
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={buildGoogleMapsSearchUrl(`${selectedPlace.name}, ${university?.name || ''}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="py-2 px-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#F5C518]" /> Open Place
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopyPlace(selectedPlace)}
                      className="py-2 px-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-[#D1D5DB] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" /> Share Place
                    </button>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* TAB 2: DEDICATED GOOGLE MAPS DIRECTIONS PLANNER */}
      {subTab === 'directions' && (
        <div className="p-6 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-5">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Compass className="w-5 h-5 text-[#F5C518]" /> Real Google Maps Route Builder
            </h3>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Build an official Google Maps route using live device GPS (with permission) or any manual campus origin, and launch directly in Google Maps on mobile or desktop.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <label className="font-bold text-[#D1D5DB]">Starting Point (Origin)</label>
              <select
                value={originPlaceId}
                onChange={(e) => setOriginPlaceId(e.target.value)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2.5 text-white"
              >
                <option value="gps">Current Device GPS Location</option>
                <option value="manual">Enter Manual Origin / Address</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.code})
                  </option>
                ))}
              </select>
              {originPlaceId === 'gps' && (
                <button
                  type="button"
                  onClick={requestDeviceGps}
                  className="px-3 py-1.5 rounded-lg bg-[#0B0D11] border border-[#F5C518]/30 text-[#F5C518] font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5" /> Refresh Device GPS
                </button>
              )}
              {originPlaceId === 'manual' && (
                <input
                  value={manualOriginText}
                  onChange={(e) => setManualOriginText(e.target.value)}
                  placeholder="Enter street, gate, or landmark..."
                  className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
                />
              )}
              {gpsNotice && <p className="text-[11px] text-[#9CA3AF]">{gpsNotice}</p>}
            </div>

            <div className="space-y-2">
              <label className="font-bold text-[#D1D5DB]">Destination</label>
              <select
                value={destPlaceId}
                onChange={(e) => {
                  setDestPlaceId(e.target.value);
                  setCustomDestQuery('');
                }}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2.5 text-white"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.code}) — {l.category}
                  </option>
                ))}
              </select>
              <input
                value={customDestQuery}
                onChange={(e) => setCustomDestQuery(e.target.value)}
                placeholder="Or type any custom off-campus / Google Maps place..."
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#2A2E35]">
            <div className="flex flex-wrap gap-2">
              {(['walking', 'driving', 'bicycling', 'transit'] as TravelMode[]).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  onClick={() => setTravelMode(mode)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold capitalize cursor-pointer ${
                    travelMode === mode
                      ? 'bg-[#F5C518] text-[#0B0D11]'
                      : 'bg-[#0B0D11] border border-[#2A2E35] text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {liveRouteState.loading && (
                <span className="text-xs font-mono text-[#F5C518] bg-[#F5C518]/10 border border-[#F5C518]/20 px-3 py-1.5 rounded-lg">
                  Computing live Google route...
                </span>
              )}
              {liveRouteDetails && !liveRouteState.loading && (
                <div className="text-xs font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg">
                  Google Routes: {liveRouteDetails.distanceMeters < 1000
                    ? `${liveRouteDetails.distanceMeters} m`
                    : `${(liveRouteDetails.distanceMeters / 1000).toFixed(2)} km`}{' '}
                  (~{Math.max(1, Math.round(liveRouteDetails.durationMillis / 60000))} min {travelMode})
                </div>
              )}
              {!liveRouteDetails && routeMetrics && !liveRouteState.loading && (
                <div className="text-xs font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg">
                  Est. Haversine: {routeMetrics.meters} m (~{routeMetrics.minutes} min {travelMode})
                </div>
              )}
            </div>
          </div>

          {liveRouteState.error && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs">
              {liveRouteState.error} You can still launch turn-by-turn navigation directly in Google Maps below.
            </div>
          )}

          {/* Live Google Maps Interactive Route Preview */}
          <CampusGoogleMap
            centerLat={mapCenterLat}
            centerLng={mapCenterLng}
            defaultZoom={mapDefaultZoom}
            customPins={directionsPins}
            routeOrigin={routeOriginForMap}
            routeDestination={routeDestForMap}
            routeTravelMode={toRoutesTravelMode(travelMode)}
            onRouteSummary={setLiveRouteDetails}
            onRouteStateChange={setLiveRouteState}
            heightClassName="h-[340px] md:h-[400px]"
          />

          <div className="flex flex-wrap gap-3">
            <a
              href={googleDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleTrackDirectionsOpen}
              className="px-6 py-3 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] font-bold text-sm flex items-center gap-2"
            >
              <Navigation className="w-4 h-4" />
              Launch Turn-by-Turn in Google Maps
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </div>
      )}

      {/* TAB 3: TWO-WAY LOCATE A FRIEND */}
      {subTab === 'friends' && (
        <LocateFriendPanel user={user} university={university} onUserUpdate={onUserUpdate} />
      )}

      {/* TAB 4: ADMIN PLACE MANAGER */}
      {subTab === 'admin-map' && user.role === 'admin' && (
        <AdminCampusMapManager university={university} locations={locations} onRefresh={loadLocations} />
      )}
    </div>
  );
};
