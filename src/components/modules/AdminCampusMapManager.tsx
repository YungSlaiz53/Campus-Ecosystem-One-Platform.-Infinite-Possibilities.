import React, { useState } from 'react';
import {
  MapPin,
  Plus,
  Trash2,
  CheckCircle2,
  Upload,
  Edit3,
  Save,
  X,
} from 'lucide-react';
import type { CampusLocation, CampusPlaceCategory, University } from '../../types';
import { apiFetch } from '../../services/apiClient';
import { saveCampusLocation, deleteCampusLocationLocal } from '../../services/db';

interface AdminCampusMapManagerProps {
  university?: University | null;
  locations: CampusLocation[];
  onRefresh: () => Promise<void>;
}

const CATEGORIES: CampusPlaceCategory[] = [
  'Lecture',
  'Hostel',
  'Food',
  'Admin',
  'Recreation',
  'Library',
  'Department',
  'Laboratory',
  'Clinic',
  'Gate',
];

export const AdminCampusMapManager: React.FC<AdminCampusMapManagerProps> = ({
  university,
  locations,
  onRefresh,
}) => {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [category, setCategory] = useState<CampusPlaceCategory>('Department');
  const [latitude, setLatitude] = useState(String(university?.mapConfig.centerLat ?? ''));
  const [longitude, setLongitude] = useState(String(university?.mapConfig.centerLng ?? ''));
  const [openingHours, setOpeningHours] = useState('8:00 AM - 6:00 PM');
  const [accessibility, setAccessibility] = useState('Step-free ground access');
  const [description, setDescription] = useState('');
  const [isLandmark, setIsLandmark] = useState(true);
  const [bulkJson, setBulkJson] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLat, setEditLat] = useState('');
  const [editLng, setEditLng] = useState('');
  const [status, setStatus] = useState('');

  const handleAddPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('');
    try {
      const res = await apiFetch<{ location: CampusLocation }>('/api/campus-locations', {
        method: 'POST',
        body: JSON.stringify({
          name,
          code,
          category,
          latitude: Number(latitude),
          longitude: Number(longitude),
          openingHours,
          accessibility,
          description,
          isLandmark,
          verifyNow: true,
        }),
      });
      await saveCampusLocation(res.location);
      setName('');
      setCode('');
      setDescription('');
      setStatus(`Added and verified "${res.location.name}".`);
      await onRefresh();
    } catch (err: any) {
      setStatus(err?.message || 'Failed to add campus location.');
    }
  };

  const handleVerify = async (loc: CampusLocation) => {
    try {
      const res = await apiFetch<{ location: CampusLocation }>(
        `/api/campus-locations/${encodeURIComponent(loc.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ verifyNow: true }),
        }
      );
      await saveCampusLocation(res.location);
      setStatus(`Verified coordinates for ${loc.name}.`);
      await onRefresh();
    } catch (err: any) {
      setStatus(err?.message || 'Failed to verify location.');
    }
  };

  const handleSaveCoords = async (loc: CampusLocation) => {
    try {
      const res = await apiFetch<{ location: CampusLocation }>(
        `/api/campus-locations/${encodeURIComponent(loc.id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            latitude: Number(editLat),
            longitude: Number(editLng),
            verifyNow: true,
          }),
        }
      );
      await saveCampusLocation(res.location);
      setEditingId(null);
      setStatus(`Updated coordinates for ${loc.name}.`);
      await onRefresh();
    } catch (err: any) {
      setStatus(err?.message || 'Coordinate update failed.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/campus-locations/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await deleteCampusLocationLocal(id);
      setStatus('Campus place removed.');
      await onRefresh();
    } catch (err: any) {
      setStatus(err?.message || 'Failed to delete place.');
    }
  };

  const handleBulkImport = async () => {
    try {
      const parsed = JSON.parse(bulkJson);
      const list = Array.isArray(parsed) ? parsed : parsed.locations || [];
      const res = await apiFetch<{ importedCount: number; locations: CampusLocation[] }>(
        '/api/campus-locations/bulk',
        {
          method: 'POST',
          body: JSON.stringify({ locations: list }),
        }
      );
      for (const l of res.locations) await saveCampusLocation(l);
      setBulkJson('');
      setShowBulk(false);
      setStatus(`Bulk imported ${res.importedCount} campus places.`);
      await onRefresh();
    } catch (err: any) {
      setStatus(err?.message || 'Invalid JSON array for bulk import.');
    }
  };

  return (
    <div className="space-y-5">
      {status && (
        <div className="p-3 rounded-xl bg-[#F5C518]/10 border border-[#F5C518]/30 text-[#F5C518] text-xs font-medium">
          {status}
        </div>
      )}

      <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#F5C518]" /> Add Campus Location ({university?.abbreviation})
          </h3>
          <button
            type="button"
            onClick={() => setShowBulk((b) => !b)}
            className="px-3 py-1.5 rounded-lg bg-[#0B0D11] border border-[#2A2E35] text-xs font-semibold text-[#F5C518] flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> {showBulk ? 'Hide Bulk Import' : 'Bulk JSON Import'}
          </button>
        </div>

        {showBulk && (
          <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2">
            <p className="text-[11px] text-[#9CA3AF]">
              Paste JSON array of places with <code className="text-[#F5C518]">name, code, category, latitude, longitude, openingHours</code>.
            </p>
            <textarea
              rows={4}
              value={bulkJson}
              onChange={(e) => setBulkJson(e.target.value)}
              placeholder='[{"name":"Main Library","code":"LIB","category":"Library","latitude":11.151,"longitude":7.649}]'
              className="w-full bg-[#141821] border border-[#2A2E35] rounded-lg p-2.5 text-xs font-mono text-white"
            />
            <button
              type="button"
              onClick={handleBulkImport}
              className="px-4 py-1.5 rounded-lg bg-[#F5C518] text-[#0B0D11] text-xs font-bold cursor-pointer"
            >
              Import Places
            </button>
          </div>
        )}

        <form onSubmit={handleAddPlace} className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Place Name *" className="sm:col-span-2 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Code (e.g. LIB)" className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white font-mono" />
          <select value={category} onChange={(e) => setCategory(e.target.value as CampusPlaceCategory)} className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white">
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input required value={latitude} onChange={(e) => setLatitude(e.target.value)} placeholder="Latitude *" className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white font-mono" />
          <input required value={longitude} onChange={(e) => setLongitude(e.target.value)} placeholder="Longitude *" className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white font-mono" />
          <input value={openingHours} onChange={(e) => setOpeningHours(e.target.value)} placeholder="Opening Hours" className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <input value={accessibility} onChange={(e) => setAccessibility(e.target.value)} placeholder="Accessibility notes" className="sm:col-span-2 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Description" className="sm:col-span-3 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <label className="flex items-center gap-2 text-[#D1D5DB] cursor-pointer">
            <input type="checkbox" checked={isLandmark} onChange={(e) => setIsLandmark(e.target.checked)} className="accent-[#F5C518]" />
            Mark as Campus Landmark
          </label>
          <div className="sm:col-span-2 flex justify-end">
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold flex items-center gap-1.5 cursor-pointer">
              <Plus className="w-4 h-4" /> Add Place
            </button>
          </div>
        </form>
      </div>

      {/* Places Table */}
      <div className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-2 max-h-[420px] overflow-y-auto">
        <h4 className="text-xs font-bold text-[#9CA3AF] uppercase tracking-wider">
          Managed Places ({locations.length})
        </h4>
        {locations.map((loc) => (
          <div key={loc.id} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div>
              <p className="font-bold text-white">
                {loc.name} <span className="font-mono text-[#F5C518]">[{loc.code}]</span>
              </p>
              {editingId === loc.id ? (
                <div className="flex gap-1.5 mt-1">
                  <input value={editLat} onChange={(e) => setEditLat(e.target.value)} className="w-28 px-2 py-1 rounded bg-[#141821] border border-[#2A2E35] font-mono text-white" />
                  <input value={editLng} onChange={(e) => setEditLng(e.target.value)} className="w-28 px-2 py-1 rounded bg-[#141821] border border-[#2A2E35] font-mono text-white" />
                  <button type="button" onClick={() => handleSaveCoords(loc)} className="px-2 py-1 rounded bg-emerald-500 text-[#0B0D11] font-bold cursor-pointer"><Save className="w-3 h-3" /></button>
                  <button type="button" onClick={() => setEditingId(null)} className="px-2 py-1 rounded border border-[#2A2E35] text-[#9CA3AF] cursor-pointer"><X className="w-3 h-3" /></button>
                </div>
              ) : (
                <p className="text-[11px] font-mono text-[#9CA3AF]">
                  {loc.category} • {loc.latitude.toFixed(5)}, {loc.longitude.toFixed(5)}
                  {loc.verifiedAt ? ' • Verified' : ' • Unverified'}
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setEditingId(loc.id);
                  setEditLat(String(loc.latitude));
                  setEditLng(String(loc.longitude));
                }}
                className="p-1.5 rounded-lg border border-[#2A2E35] text-[#9CA3AF] hover:text-white cursor-pointer"
                title="Edit Coordinates"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleVerify(loc)}
                className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3 h-3" /> Verify
              </button>
              <button
                type="button"
                onClick={() => handleDelete(loc.id)}
                className="p-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
