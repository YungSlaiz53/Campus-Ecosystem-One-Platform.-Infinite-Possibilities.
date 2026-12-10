import React from 'react';
import {
  LayoutDashboard,
  GraduationCap,
  AlertTriangle,
  Map,
  Compass,
  Cpu,
  Gift,
  Database,
  Calendar,
  ShoppingBag,
  HelpCircle,
  X,
  Bot,
} from 'lucide-react';
import type { AiConfig, ModuleId, University, UserProfile } from '../types';

interface SidebarProps {
  user: UserProfile;
  university?: University | null;
  aiConfig?: AiConfig;
  activeModule: ModuleId;
  onSelectModule: (module: ModuleId) => void;
  onOpenAiStatus: () => void;
  onOpenRewards: () => void;
  onOpenKnowledgeSearch?: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  user,
  university,
  aiConfig,
  activeModule,
  onSelectModule,
  onOpenAiStatus,
  onOpenRewards,
  onOpenKnowledgeSearch,
  isMobileOpen = false,
  onCloseMobile,
}) => {
  const abbr = university?.abbreviation || 'Campus';

  const navItems: Array<{
    id: ModuleId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge: string | null;
    desc: string;
  }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, badge: null, desc: 'Overview & Stats' },
    { id: 'lte', label: 'Learn to Earn', icon: GraduationCap, badge: 'Study', desc: 'Notes, Tutor & Quizzes' },
    { id: 'pulse', label: 'Campus Pulse', icon: AlertTriangle, badge: 'Feed', desc: 'Announcements & Issues' },
    { id: 'navigator', label: 'Campus Navigator', icon: Map, badge: 'Maps', desc: 'Places & Locate Friend' },
    { id: 'advisor', label: 'Campus Advisor', icon: Compass, badge: 'Plan', desc: 'Career, CGPA & Policies' },
    { id: 'events', label: 'Events & Calendar', icon: Calendar, badge: null, desc: 'Schedules & Deadlines' },
    { id: 'marketplace', label: 'Marketplace', icon: ShoppingBag, badge: null, desc: 'Student Exchange' },
    { id: 'helpdesk', label: 'Help Desk', icon: HelpCircle, badge: 'Private', desc: 'Support & Mentorship' },
    ...(user?.role === 'admin'
      ? [{ id: 'admin' as ModuleId, label: 'Admin Portal', icon: Cpu, badge: 'Admin', desc: 'Universities, Maps & Logs' }]
      : []),
    ...(user?.role === 'maintenance'
      ? [{ id: 'maintenance' as ModuleId, label: 'Maintenance Portal', icon: Cpu, badge: 'Staff', desc: 'Estate & Repairs' }]
      : []),
  ];

  const handleSelect = (id: ModuleId) => {
    onSelectModule(id);
    onCloseMobile?.();
  };

  const renderContent = (forceExpanded: boolean) => (
    <div className="flex flex-col justify-between h-full">
      <div className="space-y-1.5 overflow-y-auto pr-0.5">
        <div className={`px-3 py-2 text-[10px] uppercase font-bold text-[#9CA3AF] tracking-[0.2em] flex items-center justify-between ${forceExpanded ? '' : 'hidden md:flex'}`}>
          <span>Navigation</span>
          {forceExpanded && (
            <button type="button" onClick={onCloseMobile} className="p-1 text-[#9CA3AF] hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeModule === item.id;
          return (
            <button
              type="button"
              key={item.id}
              id={`nav-${item.id}`}
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center gap-3 px-2.5 py-2.5 rounded-2xl transition-all duration-150 group text-left cursor-pointer ${
                isActive
                  ? 'bg-[#141821] text-white border border-[#F5C518]/40 shadow-lg shadow-[#F5C518]/5 font-semibold'
                  : 'text-[#9CA3AF] hover:text-white hover:bg-[#141821]/60 border border-transparent'
              }`}
            >
              <div
                className={`p-2 rounded-xl transition-colors shrink-0 ${
                  isActive
                    ? 'bg-[#F5C518] text-[#0B0D11]'
                    : 'bg-[#141821] text-[#9CA3AF] group-hover:text-[#F5C518] group-hover:bg-[#1C2230]'
                }`}
              >
                <Icon className="w-4 h-4" />
              </div>

              <div className={`${forceExpanded ? 'block' : 'hidden md:block'} flex-1 min-w-0`}>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate">{item.label}</span>
                  {item.badge && (
                    <span
                      className={`text-[9px] px-1.5 py-0.5 rounded-md font-mono font-bold uppercase shrink-0 ${
                        isActive
                          ? 'bg-[#F5C518]/20 text-[#F5C518] border border-[#F5C518]/30'
                          : 'bg-[#2A2E35] text-[#9CA3AF]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-[#9CA3AF] truncate leading-tight mt-0.5">{item.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      <div className="space-y-2 pt-3 border-t border-[#2A2E35] mt-2">
        <div className={`${forceExpanded ? 'block' : 'hidden md:block'} p-3.5 rounded-2xl bg-[#141821] border border-[#2A2E35]`}>
          <div className="flex items-center gap-2 mb-1">
            <Bot className="w-3.5 h-3.5 text-[#F5C518]" />
            <span className="text-xs font-bold text-white truncate">
              {aiConfig?.status || 'Offline mode'}
            </span>
          </div>
          <p className="text-[10px] text-[#9CA3AF] leading-relaxed">
            {aiConfig?.status === 'Connected and model loaded'
              ? 'Local LLM connected on your device.'
              : aiConfig?.status === 'Cloud provider connected'
              ? 'External cloud AI active (consent granted).'
              : aiConfig?.status === 'Connected but no model installed'
              ? 'Runtime reachable, no model installed yet.'
              : aiConfig?.status === 'Model downloading or loading'
              ? 'Local model loading into memory...'
              : aiConfig?.status === 'Inference failed' || aiConfig?.status === 'Model unavailable'
              ? 'Inference endpoint unavailable; local KB active.'
              : 'Deterministic offline knowledge mode active.'}
          </p>
          <button
            type="button"
            onClick={() => {
              onOpenAiStatus();
              onCloseMobile?.();
            }}
            className="mt-2.5 w-full py-1.5 rounded-xl bg-[#2A2E35] hover:bg-[#343A42] text-[10px] font-bold uppercase tracking-wider text-[#F5C518] transition-colors cursor-pointer"
          >
            AI & Consent Setup
          </button>
        </div>

        {onOpenKnowledgeSearch && (
          <button
            type="button"
            onClick={() => {
              onOpenKnowledgeSearch();
              onCloseMobile?.();
            }}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl bg-[#141821] hover:bg-[#181E2A] border border-[#2A2E35] text-white hover:text-[#F5C518] transition-all text-left cursor-pointer"
          >
            <Database className="w-4 h-4 text-[#F5C518] shrink-0" />
            <span className={`text-xs font-bold truncate ${forceExpanded ? 'inline' : 'hidden md:inline'}`}>
              {abbr} Knowledge Base
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onOpenRewards();
            onCloseMobile?.();
          }}
          className="w-full flex items-center gap-3 px-3 py-2.5 rounded-2xl bg-gradient-to-r from-[#F5C518]/10 to-amber-500/10 border border-[#F5C518]/20 text-[#F5C518] hover:bg-[#F5C518]/20 transition-all text-left cursor-pointer"
        >
          <Gift className="w-4 h-4 shrink-0" />
          <span className={`text-xs font-bold truncate ${forceExpanded ? 'inline' : 'hidden md:inline'}`}>
            Redeem Campus Perks
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside
        id="sidebar-navigation"
        className="w-16 md:w-64 bg-[#0B0D11] border-r border-[#2A2E35] flex flex-col justify-between p-3 shrink-0 select-none"
      >
        {renderContent(false)}
      </aside>

      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-black/70 backdrop-blur-sm flex"
          onClick={onCloseMobile}
        >
          <div
            className="w-72 bg-[#0B0D11] border-r border-[#2A2E35] p-4 h-full"
            onClick={(e) => e.stopPropagation()}
          >
            {renderContent(true)}
          </div>
        </div>
      )}
    </>
  );
};
