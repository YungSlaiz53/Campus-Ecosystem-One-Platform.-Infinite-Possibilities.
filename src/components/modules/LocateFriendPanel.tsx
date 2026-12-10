import React, { useEffect, useState } from 'react';
import {
  Users,
  Search,
  UserPlus,
  Check,
  X,
  MapPin,
  Clock,
  Navigation,
  Copy,
  BellRing,
  Shield,
  Camera,
  AlertTriangle,
  StopCircle,
  Eye,
  Trash2,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import type {
  FriendConnection,
  FriendSearchCandidate,
  LocationDescription,
  LocationSharingSession,
  SharedLocation,
  SharingDurationOption,
  University,
  UserProfile,
} from '../../types';
import { apiFetch, getAuthToken } from '../../services/apiClient';
import { updateUserProfile } from '../../services/db';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
  calculateHaversineMeters,
} from '../../utils/maps';
import { CampusGoogleMap, type CustomMapPin } from '../maps/CampusGoogleMap';

interface LocateFriendPanelProps {
  user: UserProfile;
  university?: University | null;
  onUserUpdate: (u: UserProfile) => void;
}

type FriendTab = 'find' | 'requests' | 'active' | 'describe' | 'privacy';

export const LocateFriendPanel: React.FC<LocateFriendPanelProps> = ({
  user,
  university,
  onUserUpdate,
}) => {
  const [activeTab, setActiveTab] = useState<FriendTab>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [candidates, setCandidates] = useState<FriendSearchCandidate[]>([]);
  const [connections, setConnections] = useState<FriendConnection[]>([]);
  const [sessions, setSessions] = useState<LocationSharingSession[]>([]);
  const [sharedLocations, setSharedLocations] = useState<SharedLocation[]>([]);
  const [savedDescriptions, setSavedDescriptions] = useState<LocationDescription[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Selected friend/session for sharing
  const [selectedSessionId, setSelectedSessionId] = useState<string>('');
  const [newSessionDuration, setNewSessionDuration] = useState<SharingDurationOption>('30m');

  // 10-field Describe My Location Form
  const [locTitle, setLocTitle] = useState('');
  const [locCampus, setLocCampus] = useState(university?.name || 'Main Campus');
  const [locBuilding, setLocBuilding] = useState('');
  const [locSpecificArea, setLocSpecificArea] = useState('');
  const [locFloorOrRoom, setLocFloorOrRoom] = useState('');
  const [locLandmark, setLocLandmark] = useState('');
  const [locDirections, setLocDirections] = useState('');
  const [locCoords, setLocCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locPhotoDataUrl, setLocPhotoDataUrl] = useState<string>('');
  const [locDuration, setLocDuration] = useState<SharingDurationOption>('30m');
  const [showPreview, setShowPreview] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string>('');

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const loadAll = async () => {
    if (!getAuthToken()) return;
    setLoading(true);
    try {
      const [frRes, sesRes, descRes] = await Promise.all([
        apiFetch<{ connections: FriendConnection[] }>('/api/friends'),
        apiFetch<{ sessions: LocationSharingSession[]; sharedLocations: SharedLocation[] }>('/api/location-sessions'),
        apiFetch<{ descriptions: LocationDescription[] }>('/api/location-descriptions'),
      ]);
      setConnections(frRes.connections || []);
      setSessions(sesRes.sessions || []);
      setSharedLocations(sesRes.sharedLocations || []);
      setSavedDescriptions(descRes.descriptions || []);

      const activeList = (sesRes.sessions || []).filter((s) => s.status === 'active');
      if (activeList.length > 0 && !selectedSessionId) {
        setSelectedSessionId(activeList[0].id);
      }
    } catch (err: any) {
      // ignore if offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLocCampus(university?.name || 'Main Campus');
    loadAll();
  }, [user.id, university?.id]);

  const handleSearchFriends = async () => {
    try {
      const res = await apiFetch<{ candidates: FriendSearchCandidate[] }>(
        `/api/friends/search?q=${encodeURIComponent(searchQuery)}`
      );
      setCandidates(res.candidates || []);
    } catch (err: any) {
      notify('err', err?.message || 'Unable to search campus peers.');
    }
  };

  const handleSendFriendRequest = async (candidate: FriendSearchCandidate) => {
    try {
      await apiFetch('/api/friends/requests', {
        method: 'POST',
        body: JSON.stringify({ targetUserId: candidate.id, targetRegNumber: candidate.regNumber }),
      });
      notify('ok', `Friend request sent to ${candidate.name} (${candidate.regNumber}).`);
      await loadAll();
    } catch (err: any) {
      notify('err', err?.message || 'Could not send friend request.');
    }
  };

  const handleConnectionAction = async (connId: string, action: 'accept' | 'reject' | 'remove' | 'block') => {
    try {
      await apiFetch(`/api/friends/requests/${encodeURIComponent(connId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
      });
      notify('ok', `Connection updated (${action}).`);
      await loadAll();
    } catch (err: any) {
      notify('err', err?.message || 'Could not update connection.');
    }
  };

  const handleStartSession = async (friendUserId: string) => {
    try {
      const res = await apiFetch<{ session: LocationSharingSession }>('/api/location-sessions', {
        method: 'POST',
        body: JSON.stringify({ friendUserId, durationOption: newSessionDuration }),
      });
      setSelectedSessionId(res.session.id);
      setActiveTab('describe');
      notify('ok', `Opened ${newSessionDuration} two-way location session.`);
      await loadAll();
    } catch (err: any) {
      notify('err', err?.message || 'Could not start sharing session.');
    }
  };

  const handleStopSession = async (sessionId: string) => {
    try {
      await apiFetch(`/api/location-sessions/${encodeURIComponent(sessionId)}/stop`, { method: 'POST' });
      notify('ok', 'Location sharing stopped and shared coordinates purged.');
      await loadAll();
    } catch (err: any) {
      notify('err', err?.message || 'Failed to stop session.');
    }
  };

  const handlePingFriend = async (sessionId: string) => {
    try {
      await apiFetch(`/api/location-sessions/${encodeURIComponent(sessionId)}/ping`, { method: 'POST' });
      notify('ok', 'Location update request sent to your friend.');
    } catch (err: any) {
      notify('err', err?.message || 'Could not send update request.');
    }
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported in this browser. Enter landmarks above instead.');
      return;
    }
    setGpsStatus('Requesting your current device coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setGpsStatus(
          `Captured GPS pin (${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}). Privacy precision "${
            user.privacySettings?.locationPrecision || 'approximate'
          }" will be applied on share.`
        );
      },
      (err) => {
        setGpsStatus(
          err.code === 1
            ? 'GPS permission denied. Your typed landmark description still works without GPS.'
            : 'Unable to determine GPS position right now. Use building and landmark fields instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setLocPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePublishLocation = async () => {
    if (!locBuilding.trim() || !locSpecificArea.trim() || !locLandmark.trim()) {
      notify('err', 'Building/landmark, specific area, and nearby landmark are required.');
      return;
    }

    try {
      // Save standalone temporary description if user created one
      await apiFetch('/api/location-descriptions', {
        method: 'POST',
        body: JSON.stringify({
          title: locTitle.trim() || `${locBuilding.trim()} Meetup Spot`,
          campusOrUniversity: locCampus.trim(),
          building: locBuilding.trim(),
          specificArea: locSpecificArea.trim(),
          floorOrRoom: locFloorOrRoom.trim(),
          nearbyLandmark: locLandmark.trim(),
          directions: locDirections.trim(),
          optionalCoordinates: locCoords || undefined,
          photoDataUrl: locPhotoDataUrl || undefined,
          durationOption: locDuration,
        }),
      });

      // Publish into active session if selected
      if (selectedSessionId) {
        await apiFetch(`/api/location-sessions/${encodeURIComponent(selectedSessionId)}/share`, {
          method: 'POST',
          body: JSON.stringify({
            title: locTitle.trim() || `${locBuilding.trim()} Meetup Spot`,
            building: locBuilding.trim(),
            specificArea: locSpecificArea.trim(),
            floorOrRoom: locFloorOrRoom.trim(),
            nearbyLandmark: locLandmark.trim(),
            directions: locDirections.trim(),
            latitude: locCoords?.latitude,
            longitude: locCoords?.longitude,
            precision: user.privacySettings?.locationPrecision || 'approximate',
            photoDataUrl: locPhotoDataUrl || undefined,
          }),
        });
      }

      notify('ok', selectedSessionId ? 'Shared your meetup location in the active session!' : 'Temporary location card saved.');
      setShowPreview(false);
      setActiveTab('active');
      await loadAll();
    } catch (err: any) {
      notify('err', err?.message || 'Failed to publish location.');
    }
  };

  const handleCopyDetails = (loc: SharedLocation) => {
    const lines = [
      `${loc.displayName} — ${loc.title}`,
      `Building: ${loc.building}`,
      `Area: ${loc.specificArea}${loc.floorOrRoom ? ` (${loc.floorOrRoom})` : ''}`,
      `Near: ${loc.nearbyLandmark}`,
      loc.directions ? `Directions: ${loc.directions}` : '',
      loc.latitude != null && loc.longitude != null ? `Coordinates: ${loc.latitude}, ${loc.longitude}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    navigator.clipboard?.writeText(lines);
    notify('ok', 'Location details copied to clipboard.');
  };

  const handleDeleteDescription = async (id: string) => {
    try {
      await apiFetch(`/api/location-descriptions/${encodeURIComponent(id)}`, { method: 'DELETE' });
      setSavedDescriptions((prev) => prev.filter((d) => d.id !== id));
      notify('ok', 'Temporary location description deleted.');
    } catch (err: any) {
      notify('err', err?.message || 'Delete failed.');
    }
  };

  const acceptedFriends = connections.filter((c) => c.status === 'accepted');
  const incomingPending = connections.filter((c) => c.status === 'pending' && c.recipientId === user.id);
  const outgoingPending = connections.filter((c) => c.status === 'pending' && c.requesterId === user.id);
  const activeSessions = sessions.filter((s) => s.status === 'active');

  if (!getAuthToken()) {
    return (
      <div className="p-6 rounded-2xl bg-[#141821] border border-[#2A2E35] text-center space-y-2">
        <Shield className="w-8 h-8 text-[#F5C518] mx-auto" />
        <h3 className="text-sm font-bold text-white">Online Sign-In Required for Live Friend Locator</h3>
        <p className="text-xs text-[#9CA3AF] max-w-md mx-auto">
          Two-Way Locate a Friend enforces server-verified mutual consent, strict participant-only access, and automatic session expiration. Sign in online to use live friend coordination.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 bg-[#0B0D11] p-1 rounded-xl border border-[#2A2E35]">
          {(
            [
              ['active', `Active Sharing (${activeSessions.length})`, Navigation],
              ['describe', 'Share / Describe Location', MapPin],
              ['find', 'Find Friends', Search],
              ['requests', `Requests (${incomingPending.length})`, UserPlus],
              ['privacy', 'Privacy Controls', Shield],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              type="button"
              key={id}
              onClick={() => setActiveTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
                activeTab === id
                  ? 'bg-[#F5C518] text-[#0B0D11]'
                  : 'text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={loadAll}
          className="px-3 py-1.5 rounded-lg bg-[#141821] border border-[#2A2E35] text-xs font-semibold text-[#D1D5DB] hover:text-white flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 1. FIND FRIENDS */}
      {activeTab === 'find' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#F5C518]" /> Find Friends at {university?.abbreviation || 'Your University'}
            </h3>
            <p className="text-xs text-[#9CA3AF]">
              Search by name, registration number, or department. No coordinates or personal emails are ever shown in search results.
            </p>
            <div className="flex gap-2">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSearchFriends()}
                placeholder="Enter friend's name, reg number, or department..."
                className="flex-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3.5 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={handleSearchFriends}
                className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] text-xs font-bold cursor-pointer"
              >
                Search Peers
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {candidates.map((c) => {
              const existing = connections.find(
                (f) =>
                  (f.requesterId === c.id || f.recipientId === c.id) &&
                  (f.status === 'accepted' || f.status === 'pending')
              );
              return (
                <div key={c.id} className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-bold text-white">{c.name}</p>
                    <p className="text-xs font-mono text-[#F5C518]">{c.regNumber}</p>
                    <p className="text-[11px] text-[#9CA3AF]">{c.department || c.major} • {c.year}</p>
                  </div>
                  {existing?.status === 'accepted' ? (
                    <button
                      type="button"
                      onClick={() => handleStartSession(c.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold cursor-pointer"
                    >
                      Start Session
                    </button>
                  ) : existing?.status === 'pending' ? (
                    <span className="px-3 py-1.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-[11px] text-[#9CA3AF]">
                      Pending
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleSendFriendRequest(c)}
                      className="px-3 py-1.5 rounded-xl bg-[#F5C518] text-[#0B0D11] text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Connect
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. INCOMING REQUESTS & CONNECTED FRIENDS */}
      {activeTab === 'requests' && (
        <div className="space-y-5">
          <div className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#F5C518]">
              Incoming Friend Requests ({incomingPending.length})
            </h4>
            {incomingPending.length === 0 ? (
              <p className="text-xs text-[#9CA3AF]">No pending incoming requests.</p>
            ) : (
              incomingPending.map((req) => (
                <div key={req.id} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-white">{req.requesterName}</p>
                    <p className="text-[11px] font-mono text-[#9CA3AF]">{req.requesterReg}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleConnectionAction(req.id, 'accept')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-[#0B0D11] text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConnectionAction(req.id, 'reject')}
                      className="px-3 py-1.5 rounded-lg bg-red-500/15 text-red-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Decline
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-white">
                Connected Campus Friends ({acceptedFriends.length})
              </h4>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#9CA3AF]">Session Timer:</span>
                <select
                  value={newSessionDuration}
                  onChange={(e) => setNewSessionDuration(e.target.value as SharingDurationOption)}
                  className="bg-[#0B0D11] border border-[#2A2E35] rounded-lg px-2 py-1 text-white"
                >
                  <option value="15m">15 minutes</option>
                  <option value="30m">30 minutes (default)</option>
                  <option value="1h">1 hour</option>
                  <option value="until_stopped">Until stopped</option>
                </select>
              </div>
            </div>

            {acceptedFriends.length === 0 ? (
              <p className="text-xs text-[#9CA3AF]">
                No connected friends yet. Use "Find Friends" to connect with classmates first.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {acceptedFriends.map((f) => {
                  const friendId = f.requesterId === user.id ? f.recipientId : f.requesterId;
                  const friendName = f.requesterId === user.id ? f.recipientName : f.requesterName;
                  const friendReg = f.requesterId === user.id ? f.recipientReg : f.requesterReg;
                  return (
                    <div key={f.id} className="p-3.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-white">{friendName}</p>
                        <p className="text-[11px] font-mono text-[#F5C518]">{friendReg}</p>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleStartSession(friendId)}
                          className="px-3 py-1.5 rounded-lg bg-[#F5C518] text-[#0B0D11] text-xs font-bold cursor-pointer"
                        >
                          Share Location
                        </button>
                        <button
                          type="button"
                          onClick={() => handleConnectionAction(f.id, 'remove')}
                          className="p-1.5 rounded-lg border border-[#2A2E35] text-[#9CA3AF] hover:text-red-400 cursor-pointer"
                          title="Remove friend"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {outgoingPending.length > 0 && (
              <p className="text-[11px] text-[#9CA3AF]">
                {outgoingPending.length} outgoing friend request(s) awaiting acceptance.
              </p>
            )}
          </div>
        </div>
      )}

      {/* 3. ACTIVE TWO-WAY SHARING */}
      {activeTab === 'active' && (
        <div className="space-y-4">
          {activeSessions.length === 0 ? (
            <div className="p-8 rounded-2xl bg-[#141821] border border-[#2A2E35] text-center space-y-3">
              <Navigation className="w-8 h-8 text-[#F5C518] mx-auto" />
              <h4 className="text-sm font-bold text-white">No Active Location Sharing Sessions</h4>
              <p className="text-xs text-[#9CA3AF] max-w-md mx-auto">
                Location sharing is always mutual, temporary, and off by default. Open a session with an accepted friend from the Requests tab or create a temporary meetup card under Share / Describe Location.
              </p>
              <div className="flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('requests')}
                  className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] text-xs font-bold cursor-pointer"
                >
                  Open Friends List
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('describe')}
                  className="px-4 py-2 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-white text-xs font-bold cursor-pointer"
                >
                  Describe My Location
                </button>
              </div>
            </div>
          ) : (
            activeSessions.map((session) => {
              const otherId = session.participantIds.find((id) => id !== user.id) || '';
              const otherName = session.participantNames[otherId] || 'Campus Friend';
              const myShare = sharedLocations.find((l) => l.sessionId === session.id && l.userId === user.id);
              const friendShare = sharedLocations.find((l) => l.sessionId === session.id && l.userId === otherId);

              const distanceMeters =
                myShare?.latitude != null &&
                myShare?.longitude != null &&
                friendShare?.latitude != null &&
                friendShare?.longitude != null
                  ? calculateHaversineMeters(
                      { latitude: myShare.latitude, longitude: myShare.longitude },
                      { latitude: friendShare.latitude, longitude: friendShare.longitude }
                    )
                  : null;

              const renderSpotCard = (label: string, spot?: SharedLocation) => {
                if (!spot) {
                  return (
                    <div className="p-4 rounded-xl bg-[#0B0D11] border border-dashed border-[#2A2E35] text-xs text-[#9CA3AF]">
                      <p className="font-bold text-white mb-1">{label}</p>
                      <p>Waiting for location description or optional GPS pin.</p>
                    </div>
                  );
                }
                const ageMins = Math.round((Date.now() - new Date(spot.updatedAt).getTime()) / 60000);
                const isStale = ageMins >= 15;
                const gmapsDir = buildGoogleMapsDirectionsUrl({
                  destination:
                    spot.latitude != null && spot.longitude != null
                      ? { latitude: spot.latitude, longitude: spot.longitude }
                      : `${spot.building}, ${university?.name || ''}`,
                  origin:
                    myShare?.latitude != null && myShare?.longitude != null && spot.userId !== user.id
                      ? { latitude: myShare.latitude, longitude: myShare.longitude }
                      : undefined,
                  travelMode: 'walking',
                });
                const gmapsLandmark = buildGoogleMapsSearchUrl(
                  `${spot.nearbyLandmark}, ${university?.name || ''}`
                );

                return (
                  <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#F5C518]">{label}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          isStale
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {isStale ? `Stale (${ageMins}m ago)` : 'Live'}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-white">{spot.title}</p>
                    <p className="text-xs text-[#D1D5DB]">
                      <strong>Building:</strong> {spot.building} • <strong>Area:</strong> {spot.specificArea}
                      {spot.floorOrRoom ? ` (${spot.floorOrRoom})` : ''}
                    </p>
                    <p className="text-xs text-[#9CA3AF]">
                      <strong>Near Landmark:</strong> {spot.nearbyLandmark}
                    </p>
                    {spot.directions && <p className="text-xs text-[#9CA3AF] italic">"{spot.directions}"</p>}
                    {spot.latitude != null && spot.longitude != null && (
                      <p className="text-[11px] font-mono text-emerald-400">
                        GPS ({spot.precision}): {spot.latitude}, {spot.longitude}
                      </p>
                    )}
                    {spot.photoDataUrl && (
                      <img src={spot.photoDataUrl} alt="Meetup spot" className="w-full max-h-40 object-cover rounded-lg border border-[#2A2E35]" />
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      <a
                        href={gmapsDir}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-[#F5C518] text-[#0B0D11] text-[11px] font-bold flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" /> Get Directions (Google Maps)
                      </a>
                      <a
                        href={gmapsLandmark}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-[#141821] border border-[#2A2E35] text-[11px] text-white flex items-center gap-1"
                      >
                        Open Landmark
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyDetails(spot)}
                        className="px-3 py-1.5 rounded-lg bg-[#141821] border border-[#2A2E35] text-[11px] text-[#D1D5DB] flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    </div>
                  </div>
                );
              };

              return (
                <div key={session.id} className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center gap-2">
                        Two-Way Meetup with {otherName}
                        {distanceMeters !== null && (
                          <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 text-[11px] font-mono">
                            ~{distanceMeters}m apart
                          </span>
                        )}
                      </h4>
                      <p className="text-[11px] text-[#9CA3AF] flex items-center gap-1.5 mt-0.5">
                        <Clock className="w-3.5 h-3.5 text-[#F5C518]" />
                        {session.expiresAt
                          ? `Auto-expires: ${new Date(session.expiresAt).toLocaleTimeString()}`
                          : 'Active until stopped by either friend'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSessionId(session.id);
                          setActiveTab('describe');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#F5C518] text-[#0B0D11] text-xs font-bold cursor-pointer"
                      >
                        Update My Spot
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePingFriend(session.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-xs text-white flex items-center gap-1 cursor-pointer"
                      >
                        <BellRing className="w-3.5 h-3.5 text-[#F5C518]" /> Request Update
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStopSession(session.id)}
                        className="px-3 py-1.5 rounded-lg bg-red-500/15 border border-red-500/30 text-red-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <StopCircle className="w-3.5 h-3.5" /> Stop Sharing
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {renderSpotCard(`Your Shared Location (${user.name})`, myShare)}
                    {renderSpotCard(`${otherName}'s Shared Location`, friendShare)}
                  </div>

                  {(myShare?.latitude != null && myShare?.longitude != null) ||
                  (friendShare?.latitude != null && friendShare?.longitude != null) ? (
                    (() => {
                      const meetupPins: CustomMapPin[] = [];
                      if (myShare?.latitude != null && myShare?.longitude != null) {
                        meetupPins.push({
                          id: `my-share-${session.id}`,
                          label: `You (${myShare.building})`,
                          subtitle: myShare.nearbyLandmark,
                          lat: myShare.latitude,
                          lng: myShare.longitude,
                          background: '#10B981',
                          borderColor: '#065F46',
                          glyphColor: '#FFFFFF',
                          glyphText: 'YOU',
                        });
                      }
                      if (friendShare?.latitude != null && friendShare?.longitude != null) {
                        meetupPins.push({
                          id: `friend-share-${session.id}`,
                          label: `${otherName} (${friendShare.building})`,
                          subtitle: friendShare.nearbyLandmark,
                          lat: friendShare.latitude,
                          lng: friendShare.longitude,
                          background: '#F5C518',
                          borderColor: '#0B0D11',
                          glyphColor: '#0B0D11',
                          glyphText: 'FRD',
                        });
                      }
                      const centerLat =
                        friendShare?.latitude ?? myShare?.latitude ?? university?.mapConfig.centerLat ?? 11.1512;
                      const centerLng =
                        friendShare?.longitude ?? myShare?.longitude ?? university?.mapConfig.centerLng ?? 7.6485;
                      const bothHaveGps =
                        myShare?.latitude != null &&
                        myShare?.longitude != null &&
                        friendShare?.latitude != null &&
                        friendShare?.longitude != null;

                      return (
                        <CampusGoogleMap
                          centerLat={centerLat}
                          centerLng={centerLng}
                          defaultZoom={16}
                          customPins={meetupPins}
                          routeOrigin={
                            bothHaveGps
                              ? { lat: myShare!.latitude!, lng: myShare!.longitude! }
                              : null
                          }
                          routeDestination={
                            bothHaveGps
                              ? { lat: friendShare!.latitude!, lng: friendShare!.longitude! }
                              : null
                          }
                          routeTravelMode="WALKING"
                          heightClassName="h-[260px]"
                        />
                      );
                    })()
                  ) : null}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* 4. DESCRIBE MY LOCATION (10-FIELD FORM + PREVIEW) */}
      {activeTab === 'describe' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#F5C518]" /> Describe My Location
              </h3>
              <button
                type="button"
                onClick={() => setShowPreview((p) => !p)}
                className="px-3 py-1.5 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-xs font-semibold text-[#F5C518] flex items-center gap-1.5 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" /> {showPreview ? 'Hide Preview' : 'Preview Card'}
              </button>
            </div>

            {activeSessions.length > 0 && (
              <div>
                <label className="text-xs font-semibold text-[#D1D5DB]">Target Active Session</label>
                <select
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-xs text-white"
                >
                  <option value="">Save private temporary card only</option>
                  {activeSessions.map((s) => {
                    const otherId = s.participantIds.find((id) => id !== user.id) || '';
                    return (
                      <option key={s.id} value={s.id}>
                        Share with {s.participantNames[otherId]} ({s.durationOption})
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-[#9CA3AF]">1. Title *</label>
                <input value={locTitle} onChange={(e) => setLocTitle(e.target.value)} placeholder="e.g., Library Ground Floor Table" className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
              </div>
              <div>
                <label className="font-semibold text-[#9CA3AF]">2. University / Campus</label>
                <input value={locCampus} onChange={(e) => setLocCampus(e.target.value)} className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
              </div>
              <div>
                <label className="font-semibold text-[#9CA3AF]">3. Building / Landmark *</label>
                <input value={locBuilding} onChange={(e) => setLocBuilding(e.target.value)} placeholder="e.g., Kashim Ibrahim Library" className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
              </div>
              <div>
                <label className="font-semibold text-[#9CA3AF]">4. Specific Area *</label>
                <input value={locSpecificArea} onChange={(e) => setLocSpecificArea(e.target.value)} placeholder="e.g., Quiet Reading Hall" className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
              </div>
              <div>
                <label className="font-semibold text-[#9CA3AF]">5. Floor or Room (Optional)</label>
                <input value={locFloorOrRoom} onChange={(e) => setLocFloorOrRoom(e.target.value)} placeholder="e.g., 2nd Floor, Row B" className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
              </div>
              <div>
                <label className="font-semibold text-[#9CA3AF]">6. Nearby Landmark *</label>
                <input value={locLandmark} onChange={(e) => setLocLandmark(e.target.value)} placeholder="e.g., Beside Reference Desk" className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-[#9CA3AF]">7. Additional Directions</label>
                <textarea rows={2} value={locDirections} onChange={(e) => setLocDirections(e.target.value)} placeholder="Walk past the main staircase and turn left..." className="w-full mt-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
              </div>
            </div>

            {/* 8. Optional Live GPS Pin */}
            <div className="p-3.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-white">8. Optional Live GPS Pin</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleCaptureGps}
                    className="px-3 py-1.5 rounded-lg bg-[#141821] border border-[#F5C518]/40 text-[#F5C518] font-bold cursor-pointer"
                  >
                    Attach Current GPS
                  </button>
                  {locCoords && (
                    <button
                      type="button"
                      onClick={() => {
                        setLocCoords(null);
                        setGpsStatus('GPS pin removed.');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-[#2A2E35] text-[#9CA3AF] cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              {gpsStatus && <p className="text-[11px] text-[#9CA3AF]">{gpsStatus}</p>}
            </div>

            {/* 9. Optional Photo with Privacy Warning */}
            <div className="p-3.5 rounded-xl bg-[#0B0D11] border border-amber-500/25 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-amber-300 text-[11px]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  <strong>9. Optional Photo — Privacy Warning:</strong> Only photograph public landmarks. Avoid capturing faces, ID cards, hostel room keys, or private documents.
                </span>
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#141821] border border-[#2A2E35] text-[#D1D5DB] cursor-pointer">
                <Camera className="w-3.5 h-3.5 text-[#F5C518]" />
                <span>Choose Landmark Photo</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
              {locPhotoDataUrl && (
                <img src={locPhotoDataUrl} alt="Location preview" className="mt-2 max-h-36 rounded-lg border border-[#2A2E35]" />
              )}
            </div>

            {/* 10. Sharing Duration */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-[#9CA3AF]">10. Sharing Duration:</span>
                <select
                  value={locDuration}
                  onChange={(e) => setLocDuration(e.target.value as SharingDurationOption)}
                  className="bg-[#0B0D11] border border-[#2A2E35] rounded-lg px-2.5 py-1.5 text-white"
                >
                  <option value="15m">15 minutes</option>
                  <option value="30m">30 minutes (default)</option>
                  <option value="1h">1 hour</option>
                  <option value="until_stopped">Until stopped</option>
                </select>
              </div>

              <button
                type="button"
                onClick={handlePublishLocation}
                className="px-5 py-2.5 rounded-xl bg-[#F5C518] text-[#0B0D11] text-xs font-bold cursor-pointer"
              >
                {selectedSessionId ? 'Publish to Active Session' : 'Save Temporary Location'}
              </button>
            </div>
          </div>

          {/* Preview + Saved Temporary Cards */}
          <div className="space-y-4">
            {showPreview && (
              <div className="p-4 rounded-2xl bg-[#141821] border border-[#F5C518]/40 space-y-2 text-xs">
                <p className="text-[11px] font-bold uppercase text-[#F5C518]">Live Preview Before Sharing</p>
                <p className="text-sm font-bold text-white">{locTitle || 'Meetup Location'}</p>
                <p className="text-[#D1D5DB]">{locCampus}</p>
                <p className="text-[#9CA3AF]">
                  {locBuilding || 'Building'} • {locSpecificArea || 'Area'} {locFloorOrRoom ? `(${locFloorOrRoom})` : ''}
                </p>
                <p className="text-[#9CA3AF]">Near: {locLandmark || 'Landmark'}</p>
                {locDirections && <p className="italic text-[#D1D5DB]">"{locDirections}"</p>}
              </div>
            )}

            <div className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                My Temporary Descriptions ({savedDescriptions.length})
              </h4>
              {savedDescriptions.length === 0 ? (
                <p className="text-xs text-[#9CA3AF]">No saved location descriptions.</p>
              ) : (
                savedDescriptions.map((d) => (
                  <div key={d.id} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-white truncate">{d.title}</span>
                      <button
                        type="button"
                        onClick={() => handleDeleteDescription(d.id)}
                        className="text-red-400 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] text-[#9CA3AF]">{d.building} • {d.specificArea}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. PRIVACY CONTROLS */}
      {activeTab === 'privacy' && (
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#F5C518]" /> Location Privacy Controls
          </h3>
          <p className="text-xs text-[#9CA3AF]">
            Location sharing is never continuous background tracking. Only active mutual sessions hold coordinates, and stopping or expiry immediately purges them.
          </p>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] cursor-pointer">
              <span>Allow Friends to Send Location Requests</span>
              <input
                type="checkbox"
                checked={user.privacySettings?.allowLocationRequests !== false}
                onChange={async (e) => {
                  const updated = await updateUserProfile({
                    ...user,
                    privacySettings: {
                      externalAiConsent: user.privacySettings?.externalAiConsent ?? false,
                      locationPrecision: user.privacySettings?.locationPrecision ?? 'approximate',
                      showEmailPublicly: user.privacySettings?.showEmailPublicly ?? false,
                      showAcademicProgressPublicly: user.privacySettings?.showAcademicProgressPublicly ?? false,
                      allowLocationRequests: e.target.checked,
                    },
                  });
                  onUserUpdate(updated);
                  notify('ok', 'Friend request privacy preference updated.');
                }}
                className="accent-[#F5C518] w-4 h-4"
              />
            </label>

            <div className="flex items-center justify-between p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
              <span>Default Shared GPS Precision</span>
              <select
                value={user.privacySettings?.locationPrecision || 'approximate'}
                onChange={async (e) => {
                  const updated = await updateUserProfile({
                    ...user,
                    privacySettings: {
                      externalAiConsent: user.privacySettings?.externalAiConsent ?? false,
                      allowLocationRequests: user.privacySettings?.allowLocationRequests ?? true,
                      showEmailPublicly: user.privacySettings?.showEmailPublicly ?? false,
                      showAcademicProgressPublicly: user.privacySettings?.showAcademicProgressPublicly ?? false,
                      locationPrecision: e.target.value as 'precise' | 'approximate',
                    },
                  });
                  onUserUpdate(updated);
                  notify('ok', 'Location precision updated.');
                }}
                className="bg-[#141821] border border-[#2A2E35] rounded-lg px-2.5 py-1 text-white"
              >
                <option value="approximate">Approximate (~150m grid)</option>
                <option value="precise">Precise GPS Pin</option>
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
