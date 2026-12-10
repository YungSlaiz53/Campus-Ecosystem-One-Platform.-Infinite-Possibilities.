import React from 'react';
import {
  Sparkles,
  Flame,
  Award,
  Search,
  Bot,
  Menu,
} from 'lucide-react';
import type { UserProfile, AiConfig, ModuleId, University } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';
import { NotificationCentre } from './NotificationCentre';

interface HeaderProps {
  user: UserProfile;
  university?: University | null;
  aiConfig: AiConfig;
  onOpenAiStatus: () => void;
  onOpenRewards: () => void;
  onOpenProfile: () => void;
  onOpenKnowledgeSearch?: (query?: string) => void;
  onUserUpdate: (updated: UserProfile) => void;
  onToggleMobileMenu?: () => void;
  activeModule: ModuleId;
  onSelectModule: (module: ModuleId) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  user,
  university,
  aiConfig,
  onOpenAiStatus,
  onOpenRewards,
  onOpenProfile,
  onOpenKnowledgeSearch,
  onUserUpdate,
  onToggleMobileMenu,
  onSelectModule,
  searchQuery,
  onSearchChange,
}) => {
  const abbr = university?.abbreviation || 'CE';
  const uniName = university?.name || 'Universal Campus Companion';

  const initials = user.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'U';

  const aiDotColor =
    aiConfig.status === 'Connected and model loaded'
      ? 'bg-emerald-400'
      : aiConfig.status === 'Cloud provider connected'
      ? 'bg-blue-400'
      : aiConfig.status === 'Inference failed' || aiConfig.status === 'Model unavailable'
      ? 'bg-red-400'
      : aiConfig.status === 'Simulated demonstration mode'
      ? 'bg-purple-400'
      : 'bg-amber-400';

  return (
    <header
      id="header-bar"
      className="h-20 border-b border-[#2A2E35] bg-[#0B0D11] px-4 md:px-6 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-30 shrink-0"
    >
      {/* Left: Mobile Drawer Trigger + Brand */}
      <div className="flex items-center gap-3 min-w-0">
        {onToggleMobileMenu && (
          <button
            type="button"
            onClick={onToggleMobileMenu}
            className="md:hidden p-2 rounded-lg bg-[#141821] border border-[#2A2E35] text-[#9CA3AF] hover:text-white cursor-pointer shrink-0"
            title="Open navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <div
          onClick={() => onSelectModule('dashboard')}
          className="flex items-center gap-2.5 cursor-pointer group min-w-0"
        >
          {university?.logo ? (
            <img
              src={university.logo}
              alt={abbr}
              className="w-10 h-10 rounded-xl object-contain bg-[#141821] border border-[#2A2E35] p-1 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 bg-[#F5C518] rounded-xl flex items-center justify-center text-[#0B0D11] font-black text-base shadow-lg shadow-[#F5C518]/20 shrink-0">
              {abbr.slice(0, 3)}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="text-base md:text-lg font-bold tracking-tight text-white truncate">
              Campus <span className="text-[#F5C518]">Ecosystem</span>
            </h1>
            <p className="text-[10px] text-[#9CA3AF] uppercase tracking-[0.14em] font-mono font-medium truncate max-w-[200px] sm:max-w-[260px]">
              {abbr} • {uniName}
            </p>
          </div>
        </div>
      </div>

      {/* Center: Global Knowledge Search */}
      <div className="hidden lg:flex items-center relative max-w-xs w-full">
        <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && onOpenKnowledgeSearch) {
              onOpenKnowledgeSearch(searchQuery);
            }
          }}
          placeholder={`Search ${abbr} knowledge, handbooks, maps...`}
          className="w-full bg-[#141821] border border-[#2A2E35] rounded-full pl-9 pr-20 py-2 text-xs text-white placeholder-[#9CA3AF] focus:outline-none focus:border-[#F5C518] transition-colors"
        />
        {onOpenKnowledgeSearch && (
          <button
            type="button"
            onClick={() => onOpenKnowledgeSearch(searchQuery)}
            className="absolute right-1.5 px-2.5 py-1 bg-[#F5C518] hover:bg-[#d9ae14] text-[#0B0D11] text-[10px] font-bold rounded-full transition-colors flex items-center gap-1 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3 h-3" />
            <span>Search</span>
          </button>
        )}
      </div>

      {/* Right: Sync, Install, AI Status, Notifications, Streak, Points, Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <OfflineIndicator />
        <PWAInstallButton />

        <button
          type="button"
          onClick={onOpenAiStatus}
          className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#141821] hover:bg-[#1E2330] border border-[#2A2E35] text-xs font-semibold text-[#D1D5DB] whitespace-nowrap shrink-0 cursor-pointer"
          title={`AI Status: ${aiConfig.status}`}
        >
          <span className={`w-2 h-2 rounded-full ${aiDotColor}`} />
          <Bot className="w-3.5 h-3.5 text-[#F5C518]" />
          <span className="hidden xl:inline">{aiConfig.status || 'Offline mode'}</span>
        </button>

        <NotificationCentre
          user={user}
          onUserUpdate={onUserUpdate}
          onNavigate={onSelectModule}
        />

        <div className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-bold whitespace-nowrap shrink-0">
          <Flame className="w-3.5 h-3.5" />
          <span>{user.streakDays}d</span>
        </div>

        <button
          type="button"
          id="reward-points-button"
          onClick={onOpenRewards}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5C518]/10 border border-[#F5C518]/30 hover:bg-[#F5C518]/20 text-[#F5C518] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Award className="w-3.5 h-3.5" />
          <span>{user.points.toLocaleString()} PTS</span>
        </button>

        <button
          type="button"
          onClick={onOpenProfile}
          className="flex items-center gap-2.5 pl-2 border-l border-[#2A2E35] cursor-pointer group shrink-0 text-left"
          title="View & edit profile and privacy settings"
        >
          <div className="text-right hidden xl:block">
            <div className="flex items-center justify-end gap-1.5">
              <p className="text-xs font-bold text-white leading-tight group-hover:text-[#F5C518] truncate max-w-[120px]">
                {user.name}
              </p>
              <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase bg-[#F5C518]/20 text-[#F5C518]">
                {user.role}
              </span>
            </div>
            <p className="text-[10px] text-[#9CA3AF] font-mono leading-tight">{user.regNumber || user.studentId}</p>
          </div>
          {user.avatar ? (
            <img
              src={user.avatar}
              alt={user.name}
              className="w-9 h-9 rounded-full bg-[#2A2E35] border-2 border-[#F5C518] object-cover shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-[#141821] border-2 border-[#F5C518] text-[#F5C518] flex items-center justify-center font-black text-xs shrink-0">
              {initials}
            </div>
          )}
        </button>
      </div>
    </header>
  );
};
