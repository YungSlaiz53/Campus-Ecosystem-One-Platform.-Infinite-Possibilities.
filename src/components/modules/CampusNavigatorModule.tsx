import React, { useState, useEffect } from 'react';
import {
  Map,
  MapPin,
  Search,
  Clock,
  Building2,
  Navigation,
  Compass,
  Footprints,
  Sparkles,
  Bot,
  Info,
  ChevronRight,
  ExternalLink
} from 'lucide-react';
import { Building, NavigationRoute, UserProfile } from '../../types';
import { CAMPUS_BUILDINGS } from '../../data/mockData';
import { askAi } from '../../services/aiService';
import { recordUserActivity } from '../../services/db';

interface CampusNavigatorModuleProps {
  user?: UserProfile;
  onUserUpdate?: (u: UserProfile) => void;
}

export const CampusNavigatorModule: React.FC<CampusNavigatorModuleProps> = ({ user, onUserUpdate }) => {
  const [buildings, setBuildings] = useState<Building[]>(CAMPUS_BUILDINGS);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(CAMPUS_BUILDINGS[0]);

  const handleSelectBuilding = async (bld: Building) => {
    setSelectedBuilding(bld);
    if (user && onUserUpdate) {
      const updated = await recordUserActivity(
        user.id,
        'Explored Campus Location',
        `Viewed details & directions for ${bld.name} (${bld.code})`,
        {
          buildingsVisitedCount: (user.buildingsVisitedCount || 0) + 1,
          mapInteractionsCount: (user.mapInteractionsCount || 0) + 1
        },
        5,
        10
      );
      if (updated) onUserUpdate(updated);
    }
  };

  // Route Directions
  const [routeOrigin, setRouteOrigin] = useState<string>(CAMPUS_BUILDINGS[3].name); // Hostel
  const [routeDestination, setRouteDestination] = useState<string>(CAMPUS_BUILDINGS[0].name); // Science
  const [calculatedRoute, setCalculatedRoute] = useState<NavigationRoute | null>(null);

  // AI Navigator Assistant Query
  const [aiNavQuery, setAiNavQuery] = useState('');
  const [aiNavResponse, setAiNavResponse] = useState<string | null>(null);
  const [isAiNavLoading, setIsAiNavLoading] = useState(false);

  // Leaflet initialization safeguard
  const [leafletMapReady, setLeafletMapReady] = useState(false);

  useEffect(() => {
    // Calculate initial route
    handleCalculateRoute();
  }, []);

  const handleCalculateRoute = async () => {
    const fromBld = buildings.find(b => b.name === routeOrigin) || buildings[3];
    const toBld = buildings.find(b => b.name === routeDestination) || buildings[0];

    const distMeters = Math.floor(250 + Math.random() * 450);
    const mins = Math.ceil(distMeters / 70); // avg 70m/min walking speed

    setCalculatedRoute({
      from: fromBld.name,
      to: toBld.name,
      distanceMeters: distMeters,
      walkingMinutes: mins,
      steps: [
        `Exit ${fromBld.name} through main entrance quadrangle.`,
        `Head north along Central Campus Canopy Path past the Library Fountain.`,
        `Turn right at Student Union Pavilion walkway.`,
        `Arrive at ${toBld.name} main reception.`
      ]
    });

    if (user && onUserUpdate) {
      const updated = await recordUserActivity(
        user.id,
        'Calculated Navigation Route',
        `Generated directions from ${fromBld.name} to ${toBld.name}`,
        {
          directionsRequestedCount: (user.directionsRequestedCount || 0) + 1,
          mapInteractionsCount: (user.mapInteractionsCount || 0) + 1
        },
        5,
        10
      );
      if (updated) onUserUpdate(updated);
    }
  };

  const handleAskAiNavigator = async () => {
    if (!aiNavQuery.trim()) return;
    setIsAiNavLoading(true);

    const prompt = `Student asks campus navigation question: "${aiNavQuery}"
Available Campus Buildings:
${buildings.map(b => `- ${b.name} (${b.category}): ${b.openingHours}. Facilities: ${b.facilities.join(', ')}. Departments: ${b.departments.join(', ')}`).join('\n')}

Provide a direct, helpful 2-sentence guide naming the exact building and why it fits.`;

    const res = await askAi(prompt, "You are Gemma 4, an interactive university campus guide.", false);
    setIsAiNavLoading(false);
    setAiNavResponse(res.text);
  };

  const filteredBuildings = buildings.filter(b => {
    const matchesCat = selectedCategory === 'All' || b.category === selectedCategory;
    const matchesSearch = b.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          b.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          b.departments.some(d => d.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  const getOccupancyBadge = (status: Building['occupancyStatus']) => {
    switch (status) {
      case 'Low': return 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30';
      case 'Moderate': return 'bg-blue-500/20 text-blue-400 border-blue-500/30';
      case 'Busy': return 'bg-amber-500/20 text-amber-400 border-amber-500/30';
      case 'Full': return 'bg-red-500/20 text-red-400 border-red-500/30';
    }
  };

  return (
    <div id="campus-navigator-module" className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto text-white">
      {/* Top Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 p-5 rounded-2xl bg-[#141821] border border-[#2A2E35]">
        <div className="flex items-center gap-3.5">
          <div className="p-3 rounded-xl bg-blue-500/15 text-blue-400 border border-blue-500/30">
            <Map className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-white">Campus AI Navigator</h2>
              <span className="text-[10px] bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full font-bold">
                Interactive Map & Routes
              </span>
            </div>
            <p className="text-xs text-[#9CA3AF]">
              Explore campus buildings, live room occupancy, department lookup, and walking directions.
            </p>
          </div>
        </div>
      </div>

      {/* AI Campus Guide Search Bar */}
      <div className="p-4 rounded-2xl bg-[#141821] border border-blue-500/30 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[#F5C518]">
          <Bot className="w-4 h-4" />
          <span>Ask Gemma 4 Campus Navigator</span>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={aiNavQuery}
            onChange={(e) => setAiNavQuery(e.target.value)}
            placeholder="e.g., Where is the quietest study room open after 8 PM near the food court?"
            className="flex-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={handleAskAiNavigator}
            disabled={isAiNavLoading || !aiNavQuery}
            className="px-4 py-2 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-bold text-xs flex items-center gap-1.5 transition-all disabled:opacity-50"
          >
            {isAiNavLoading ? 'Searching...' : 'Find Location'}
          </button>
        </div>

        {aiNavResponse && (
          <div className="p-3 rounded-xl bg-[#0B0D11] border border-blue-500/30 text-xs text-blue-300 leading-relaxed">
            {aiNavResponse}
          </div>
        )}
      </div>

      {/* Main Grid: Interactive Map + Building Directory */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Interactive Campus Map Stage (2 Cols) */}
        <div className="lg:col-span-2 space-y-4">
          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
            <div className="flex items-center justify-between border-b border-[#2A2E35] pb-3">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#F5C518]" />
                University Campus Map Stage
              </h3>
              <span className="text-[11px] font-mono text-[#9CA3AF]">Coordinates: 51.5074° N, 0.1278° W</span>
            </div>

            {/* Visual Hotspot Campus Map Display */}
            <div className="relative w-full h-[380px] bg-[#0B0D11] rounded-2xl border border-[#2A2E35] overflow-hidden p-4 flex flex-col justify-between">
              {/* Map Grid Pattern Background */}
              <div className="absolute inset-0 bg-[radial-gradient(#2A2E35_1px,transparent_1px)] [background-size:16px_16px] opacity-40 pointer-events-none" />

              {/* Campus Pathways (SVG overlay) */}
              <svg className="absolute inset-0 w-full h-full pointer-events-none stroke-[#2A2E35] stroke-2 fill-none">
                <path d="M 50 100 Q 200 150 400 120 T 700 200" strokeDasharray="4 4" />
                <path d="M 200 50 L 200 320" />
                <path d="M 100 250 L 600 250" />
              </svg>

              {/* Building Pin Hotspots */}
              <div className="relative z-10 grid grid-cols-3 gap-4 h-full items-center">
                {buildings.map((bld, idx) => {
                  const isSelected = selectedBuilding?.id === bld.id;
                  return (
                    <button
                      key={bld.id}
                      onClick={() => setSelectedBuilding(bld)}
                      className={`p-3 rounded-2xl border text-left transition-all relative group ${
                        isSelected
                          ? 'bg-[#141821] border-[#F5C518] shadow-lg shadow-[#F5C518]/20 scale-105'
                          : 'bg-[#141821]/80 border-[#2A2E35] hover:border-blue-400'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-mono font-bold bg-[#F5C518]/20 text-[#F5C518] px-1.5 py-0.2 rounded">
                          {bld.code}
                        </span>
                        <span className={`text-[9px] px-1.5 rounded-full border ${getOccupancyBadge(bld.occupancyStatus)}`}>
                          {bld.occupancyStatus}
                        </span>
                      </div>

                      <div className="text-xs font-bold text-white group-hover:text-[#F5C518] transition-colors truncate">
                        {bld.name}
                      </div>
                      <div className="text-[10px] text-[#9CA3AF] truncate mt-0.5">{bld.category}</div>
                    </button>
                  );
                })}
              </div>

              {/* Map Footer Control */}
              <div className="relative z-10 pt-2 border-t border-[#2A2E35] flex items-center justify-between text-[11px] text-[#9CA3AF]">
                <span>Click building hotspot to inspect facilities & departments</span>
                <span className="text-[#F5C518] font-bold">● Live GPS Calibration Active</span>
              </div>
            </div>

            {/* Walking Directions Route Planner */}
            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-3">
              <h4 className="text-xs font-bold text-[#F5C518] uppercase tracking-wider flex items-center gap-1.5">
                <Footprints className="w-4 h-4" />
                Walking Route Directions
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-[#9CA3AF] mb-1 font-semibold">Origin Building</label>
                  <select
                    value={routeOrigin}
                    onChange={(e) => setRouteOrigin(e.target.value)}
                    className="w-full bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-1.5 text-white focus:outline-none focus:border-blue-500"
                  >
                    {buildings.map(b => (
                      <option key={b.id} value={b.name}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[#9CA3AF] mb-1 font-semibold">Destination Building</label>
                  <select
                    value={routeDestination}
                    onChange={(e) => setRouteDestination(e.target.value)}
                    className="w-full bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-1.5 text-white focus:outline-none focus:border-blue-500"
                  >
                    {buildings.map(b => (
                      <option key={b.id} value={b.name}>{b.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                onClick={handleCalculateRoute}
                className="w-full py-2 rounded-xl bg-blue-500 hover:bg-blue-600 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all"
              >
                <Navigation className="w-4 h-4" />
                Calculate Walking Route
              </button>

              {calculatedRoute && (
                <div className="p-3 rounded-xl bg-[#141821] border border-blue-500/30 text-xs space-y-2">
                  <div className="flex items-center justify-between text-blue-300 font-bold border-b border-[#2A2E35] pb-2">
                    <span>{calculatedRoute.walkingMinutes} min walk ({calculatedRoute.distanceMeters}m)</span>
                    <span className="font-mono text-emerald-400">Paved Pedestrian Path</span>
                  </div>
                  <div className="space-y-1 text-[#9CA3AF] text-[11px]">
                    {calculatedRoute.steps.map((step, idx) => (
                      <div key={idx} className="flex items-start gap-2">
                        <span className="font-bold text-[#F5C518] shrink-0">{idx + 1}.</span>
                        <span>{step}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Building Detail & Directory Sidebar (1 Col) */}
        <div className="space-y-4">
          {/* Selected Building Details */}
          {selectedBuilding && (
            <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4 animate-in fade-in">
              {selectedBuilding.image && (
                <img
                  src={selectedBuilding.image}
                  alt={selectedBuilding.name}
                  className="w-full h-36 rounded-xl object-cover border border-[#2A2E35]"
                />
              )}

              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] bg-[#F5C518]/15 text-[#F5C518] px-2 py-0.5 rounded font-bold uppercase">
                    {selectedBuilding.category}
                  </span>
                  <span className={`text-[10px] px-2 py-0.5 rounded-full border ${getOccupancyBadge(selectedBuilding.occupancyStatus)}`}>
                    Occupancy: {selectedBuilding.occupancyStatus}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white mt-1.5">{selectedBuilding.name}</h3>
                <p className="text-xs text-[#9CA3AF] mt-1 leading-relaxed">{selectedBuilding.description}</p>
              </div>

              <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs space-y-2">
                <div className="flex items-center gap-2 text-[#F5C518]">
                  <Clock className="w-4 h-4 shrink-0" />
                  <span className="font-semibold">{selectedBuilding.openingHours}</span>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-[#9CA3AF] mb-2 uppercase tracking-wider">Departments Inside</h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedBuilding.departments.map((dept, i) => (
                    <span key={i} className="text-[11px] bg-[#0B0D11] text-white px-2.5 py-1 rounded-lg border border-[#2A2E35]">
                      {dept}
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold text-[#9CA3AF] mb-2 uppercase tracking-wider">Facilities</h4>
                <div className="flex flex-wrap gap-1.5">
                  {selectedBuilding.facilities.map((fac, i) => (
                    <span key={i} className="text-[11px] bg-[#2A2E35] text-[#F5C518] px-2.5 py-1 rounded-lg">
                      • {fac}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Directory Filter */}
          <div className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <h4 className="text-xs font-bold text-[#9CA3AF] uppercase tracking-wider">Directory Filter</h4>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {['All', 'Lecture', 'Library', 'Hostel', 'Food', 'Recreation'].map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    selectedCategory === cat
                      ? 'bg-[#F5C518] text-[#0B0D11] font-bold'
                      : 'bg-[#0B0D11] text-[#9CA3AF] hover:text-white border border-[#2A2E35]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
