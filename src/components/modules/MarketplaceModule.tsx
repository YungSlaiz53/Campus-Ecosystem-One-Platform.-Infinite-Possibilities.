import React, { useEffect, useState } from 'react';
import { ShoppingBag, Plus, Flag, ShieldAlert, Trash2 } from 'lucide-react';
import type { MarketplaceListing, University, UserProfile } from '../../types';
import { getMarketplaceListings, saveMarketplaceListing } from '../../services/db';
import { apiFetch, getAuthToken } from '../../services/apiClient';

interface MarketplaceModuleProps {
  user: UserProfile;
  university?: University | null;
}

export const MarketplaceModule: React.FC<MarketplaceModuleProps> = ({ user, university }) => {
  const [listings, setListings] = useState<MarketplaceListing[]>([]);
  const [category, setCategory] = useState<string>('All');
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [itemCat, setItemCat] = useState<MarketplaceListing['category']>('Books');
  const [priceLabel, setPriceLabel] = useState('');
  const [condition, setCondition] = useState<MarketplaceListing['condition']>('Good');
  const [contactNote, setContactNote] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    const list = await getMarketplaceListings(university?.id || user.universityId);
    setListings(list);
  };

  useEffect(() => {
    load();
  }, [university?.id, user.universityId]);

  const handlePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim() || !priceLabel.trim()) return;
    const item: MarketplaceListing = {
      id: `mkt-${Date.now()}`,
      universityId: university?.id || user.universityId,
      sellerId: user.id,
      sellerName: user.name,
      sellerReg: user.regNumber,
      title: title.trim(),
      description: description.trim(),
      category: itemCat,
      priceLabel: priceLabel.trim(),
      condition,
      contactNote: contactNote.trim() || 'Meet at daytime public campus library or registry courtyard.',
      status: 'active',
      reportsCount: 0,
      createdAt: new Date().toISOString(),
    };
    await saveMarketplaceListing(item);
    setTitle('');
    setDescription('');
    setPriceLabel('');
    setContactNote('');
    setShowForm(false);
    setNotice('Listing posted to campus marketplace.');
    setTimeout(() => setNotice(''), 3000);
    await load();
  };

  const handleReport = async (id: string) => {
    if (getAuthToken()) {
      await apiFetch(`/api/marketplace/${encodeURIComponent(id)}/report`, { method: 'POST' });
    }
    setNotice('Listing reported to campus moderators for review.');
    setTimeout(() => setNotice(''), 3000);
    await load();
  };

  const handleRemove = async (id: string) => {
    if (getAuthToken()) {
      await apiFetch(`/api/marketplace/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
    setListings((prev) => prev.filter((l) => l.id !== id));
  };

  const categories = ['All', 'Books', 'Study Materials', 'Services', 'Electronics', 'Accommodation', 'Opportunities'];
  const filtered = category === 'All' ? listings : listings.filter((l) => l.category === category);

  return (
    <div id="marketplace-module" className="p-6 md:p-8 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-white flex items-center gap-2.5">
            <ShoppingBag className="w-6 h-6 text-[#F5C518]" />
            Campus Student Marketplace
          </h2>
          <p className="text-xs text-[#9CA3AF] mt-1">
            Peer-to-peer books, tutoring services & study gear at {university?.abbreviation || 'Campus'} • Moderated noticeboard (no in-app payments)
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> {showForm ? 'Cancel' : 'Post Listing'}
        </button>
      </div>

      <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex items-start gap-2">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
        <span>
          <strong>Campus Safety Guidelines:</strong> Campus Ecosystem does not process payments or escrow. Always meet in well-lit daytime campus locations (library foyer, student union, faculty courtyard) and inspect items in person before any exchange.
        </span>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
          {notice}
        </div>
      )}

      {showForm && (
        <form onSubmit={handlePost} className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Item or Service Title *" className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <input required value={priceLabel} onChange={(e) => setPriceLabel(e.target.value)} placeholder={`Price / Exchange (e.g. ${university?.currency || 'NGN'} 2,500 or Free)`} className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <select value={itemCat} onChange={(e) => setItemCat(e.target.value as MarketplaceListing['category'])} className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white">
            {categories.filter((c) => c !== 'All').map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={condition} onChange={(e) => setCondition(e.target.value as MarketplaceListing['condition'])} className="bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white">
            {['New', 'Good', 'Used', 'Service', 'Free'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <textarea required rows={2} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Describe condition, course relevance, or service scope..." className="md:col-span-2 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <input value={contactNote} onChange={(e) => setContactNote(e.target.value)} placeholder="Safe public campus meetup spot / contact preference" className="md:col-span-2 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
          <div className="md:col-span-2 flex justify-end">
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold cursor-pointer">
              Publish Listing
            </button>
          </div>
        </form>
      )}

      <div className="flex flex-wrap gap-1.5">
        {categories.map((cat) => (
          <button
            type="button"
            key={cat}
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              category === cat ? 'bg-[#F5C518] text-[#0B0D11]' : 'bg-[#141821] border border-[#2A2E35] text-[#9CA3AF]'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((item) => (
          <div key={item.id} className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded bg-[#0B0D11] border border-[#2A2E35] text-[10px] font-bold text-[#F5C518]">
                  {item.category} • {item.condition}
                </span>
                <span className="text-sm font-black font-mono text-emerald-400">{item.priceLabel}</span>
              </div>
              <h3 className="text-sm font-bold text-white">{item.title}</h3>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">{item.description}</p>
              <p className="text-[11px] text-[#D1D5DB] bg-[#0B0D11] p-2 rounded-lg border border-[#2A2E35]">
                Meetup: {item.contactNote}
              </p>
              {item.status === 'flagged' && (
                <span className="inline-block px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                  Flagged for Admin Review
                </span>
              )}
            </div>

            <div className="pt-2 border-t border-[#2A2E35] flex items-center justify-between text-[11px] text-[#9CA3AF]">
              <span>{item.sellerName} ({item.sellerReg})</span>
              <div className="flex items-center gap-1.5">
                {(item.sellerId === user.id || user.role === 'admin') && (
                  <button
                    type="button"
                    onClick={() => handleRemove(item.id)}
                    className="p-1 text-red-400 hover:bg-red-500/10 rounded cursor-pointer"
                    title="Remove listing"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleReport(item.id)}
                  className="px-2 py-1 rounded bg-[#0B0D11] border border-[#2A2E35] hover:text-amber-300 flex items-center gap-1 cursor-pointer"
                >
                  <Flag className="w-3 h-3" /> Report
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
