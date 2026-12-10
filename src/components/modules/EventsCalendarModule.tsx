import React, { useEffect, useState } from 'react';
import { Calendar, MapPin, Clock, Plus, ShieldCheck } from 'lucide-react';
import type { CampusEvent, University, UserProfile } from '../../types';
import { getCampusEvents, saveCampusEvent } from '../../services/db';

interface EventsCalendarModuleProps {
  user: UserProfile;
  university?: University | null;
}

export const EventsCalendarModule: React.FC<EventsCalendarModuleProps> = ({ user, university }) => {
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [filterCat, setFilterCat] = useState<string>('All');
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<CampusEvent['category']>('Workshop');
  const [location, setLocation] = useState('');
  const [startAt, setStartAt] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const load = async () => {
    const list = await getCampusEvents(university?.id || user.universityId);
    setEvents(list);
  };

  useEffect(() => {
    load();
  }, [university?.id, user.universityId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !location.trim() || !startAt) return;
    const evt: CampusEvent = {
      id: `evt-${Date.now()}`,
      universityId: university?.id || user.universityId,
      title: title.trim(),
      description: description.trim() || title.trim(),
      category,
      location: location.trim(),
      startAt: new Date(startAt).toISOString(),
      organizer: user.name,
      isOfficial: user.role === 'admin',
      createdAt: new Date().toISOString(),
    };
    await saveCampusEvent(evt);
    setTitle('');
    setDescription('');
    setLocation('');
    setStartAt('');
    setShowForm(false);
    setStatusMsg('Event added to campus calendar.');
    setTimeout(() => setStatusMsg(''), 3000);
    await load();
  };

  const categories = ['All', 'Academic', 'Examination', 'Workshop', 'Seminar', 'Career Fair', 'Student'];
  const filtered = filterCat === 'All' ? events : events.filter((e) => e.category === filterCat);

  return (
    <div id="events-calendar-module" className="p-6 md:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-white flex items-center gap-2.5">
            <Calendar className="w-6 h-6 text-[#F5C518]" />
            Campus Events & Academic Calendar
          </h2>
          <p className="text-xs text-[#9CA3AF] mt-1">
            {university?.name || 'University'} • {university?.academicCalendarSummary || 'Academic deadlines, workshops & student events'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> {showForm ? 'Cancel' : 'Add Campus Event'}
        </button>
      </div>

      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
          {statusMsg}
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Event Title *" className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <select value={category} onChange={(e) => setCategory(e.target.value as CampusEvent['category'])} className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white">
            {categories.filter((c) => c !== 'All').map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <input required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Venue / Campus Place *" className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <input required type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Event details..." className="md:col-span-2 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <div className="md:col-span-2 flex justify-end">
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold cursor-pointer">
              Publish Event
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-1.5">
        {categories.map((cat) => (
          <button
            type="button"
            key={cat}
            onClick={() => setFilterCat(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              filterCat === cat ? 'bg-[#F5C518] text-[#0B0D11]' : 'bg-[#141821] border border-[#2A2E35] text-[#9CA3AF]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 p-8 rounded-2xl bg-[#141821] border border-[#2A2E35] text-center text-xs text-[#9CA3AF]">
            No events found in this category.
          </div>
        ) : (
          filtered.map((evt) => (
            <div key={evt.id} className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded bg-[#0B0D11] border border-[#2A2E35] text-[10px] font-bold text-[#F5C518] uppercase">
                  {evt.category}
                </span>
                {evt.isOfficial && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" /> Official
                  </span>
                )}
              </div>
              <h3 className="text-base font-bold text-white">{evt.title}</h3>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">{evt.description}</p>
              <div className="pt-2 border-t border-[#2A2E35] flex flex-wrap gap-4 text-[11px] text-[#D1D5DB]">
                <span className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#F5C518]" /> {new Date(evt.startAt).toLocaleString()}
                </span>
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#F5C518]" /> {evt.location}
                </span>
              </div>
              <p className="text-[11px] text-[#6B7280]">Organizer: {evt.organizer}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
