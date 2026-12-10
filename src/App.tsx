import React, { useState, useEffect, useCallback } from 'react';
import type { ModuleId, UserProfile, AiConfig, University } from './types';
import { INITIAL_USER } from './data/mockData';
import {
  seedInitialData,
  getUserProfile,
  logoutUser,
  updateUserProfile,
  getUniversities,
  syncCampusDataFromServer,
  processSyncQueue,
} from './services/db';
import { getActiveUniversityId, setActiveUniversityId } from './services/apiClient';
import { getAiConfig, checkAiHealth } from './services/aiService';

import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { LearnToEarnModule } from './components/modules/LearnToEarnModule';
import { CampusPulseModule } from './components/modules/CampusPulseModule';
import { CampusNavigatorModule } from './components/modules/CampusNavigatorModule';
import { CampusAdvisorModule } from './components/modules/CampusAdvisorModule';
import { EventsCalendarModule } from './components/modules/EventsCalendarModule';
import { MarketplaceModule } from './components/modules/MarketplaceModule';
import { HelpDeskModule } from './components/modules/HelpDeskModule';
import { AdminDashboard } from './components/AdminDashboard';
import { MaintenanceDashboard } from './components/MaintenanceDashboard';

import { AuthModal } from './components/AuthModal';
import { WelcomeHomepage } from './components/WelcomeHomepage';
import { ProfileModal } from './components/ProfileModal';
import { AiStatusModal } from './components/AiStatusModal';
import { RewardsModal } from './components/RewardsModal';
import { KnowledgeSearchModal } from './components/KnowledgeSearchModal';

export default function App() {
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [universities, setUniversities] = useState<University[]>([]);
  const [activeUniversityId, setActiveUniState] = useState<string>(getActiveUniversityId());
  const [aiConfig, setAiConfig] = useState<AiConfig>(getAiConfig());
  const [searchQuery, setSearchQuery] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  // Knowledge Base Search Modal State
  const [isKnowledgeSearchOpen, setIsKnowledgeSearchOpen] = useState(false);
  const [knowledgeSearchQuery, setKnowledgeSearchQuery] = useState('');

  // Authentication state
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authDefaultTab, setAuthDefaultTab] = useState<'login' | 'register' | 'maint'>('register');

  // Modals state
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isAiStatusOpen, setIsAiStatusOpen] = useState(false);
  const [isRewardsOpen, setIsRewardsOpen] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  const refreshUniversities = useCallback(async (targetUniId?: string) => {
    try {
      await syncCampusDataFromServer(targetUniId || activeUniversityId);
    } catch {
      // Offline fallback to IndexedDB cache
    }
    const list = await getUniversities();
    setUniversities(list);
  }, [activeUniversityId]);

  const initApp = useCallback(async () => {
    try {
      await seedInitialData();
      const [u, unis] = await Promise.all([getUserProfile(), getUniversities()]);
      setUniversities(unis);

      if (u) {
        setUser(u);
        setIsAuthenticated(true);
        setIsAuthModalOpen(false);
        const scopedUni = u.universityId || getActiveUniversityId();
        setActiveUniversityId(scopedUni);
        setActiveUniState(scopedUni);

        if (u.role === 'admin') {
          setActiveModule('admin');
        } else if (u.role === 'maintenance') {
          setActiveModule('maintenance');
        }
      } else {
        setUser(null);
        setIsAuthenticated(false);
        setIsAuthModalOpen(false);
      }

      await checkAiHealth();
      setAiConfig(getAiConfig());
    } catch (e) {
      console.error('Initialization error:', e);
    }
  }, []);

  useEffect(() => {
    initApp();
  }, [initApp]);

  useEffect(() => {
    const handleOnline = async () => {
      try {
        await processSyncQueue();
        await refreshUniversities();
        await checkAiHealth();
        setAiConfig(getAiConfig());
      } catch {
        // Ignore transient reconnect errors
      }
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [refreshUniversities]);

  const activeUniversity =
    universities.find((u) => u.id === (user?.role !== 'admin' && user?.universityId ? user.universityId : activeUniversityId)) ||
    universities.find((u) => u.id === user?.universityId) ||
    universities[0] ||
    null;

  const handleUserUpdate = async (updated: UserProfile) => {
    setUser(updated);
    const synced = await updateUserProfile(updated);
    setUser(synced);
  };

  const handleUniversityChange = async (uniId: string) => {
    setActiveUniversityId(uniId);
    setActiveUniState(uniId);
    await refreshUniversities(uniId);
  };

  const handleLoginSuccess = async (loggedInUser: UserProfile) => {
    setUser(loggedInUser);
    setIsAuthenticated(true);
    setIsAuthModalOpen(false);

    const uniId = loggedInUser.universityId || getActiveUniversityId();
    setActiveUniversityId(uniId);
    setActiveUniState(uniId);
    await refreshUniversities(uniId);
    await checkAiHealth();
    setAiConfig(getAiConfig());

    if (loggedInUser.role === 'admin') {
      setActiveModule('admin');
    } else if (loggedInUser.role === 'maintenance') {
      setActiveModule('maintenance');
    } else {
      setActiveModule('dashboard');
    }
  };

  const handleLogout = async () => {
    await logoutUser();
    setIsAuthenticated(false);
    setUser(null);
    setIsProfileOpen(false);
    setIsAuthModalOpen(false);
    setIsMobileMenuOpen(false);
  };

  const handleOpenKnowledgeSearch = (initialQ?: string) => {
    setKnowledgeSearchQuery(initialQ || searchQuery || '');
    setIsKnowledgeSearchOpen(true);
  };

  const gmpQuotaBanner = gmpQuotaExceeded ? (
    <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  if (!isAuthenticated) {
    return (
      <div id="campus-ecosystem-app" className="min-h-screen bg-[#0B0D11] text-white font-sans antialiased selection:bg-[#F5C518] selection:text-[#0B0D11]">
        {gmpQuotaBanner}
        <WelcomeHomepage
          aiConfig={aiConfig}
          onProceed={() => {
            setAuthDefaultTab('register');
            setIsAuthModalOpen(true);
          }}
        />

        <AuthModal
          isOpen={isAuthModalOpen}
          defaultTab={authDefaultTab}
          onClose={() => setIsAuthModalOpen(false)}
          onLoginSuccess={handleLoginSuccess}
        />
      </div>
    );
  }

  const currentUser = user || INITIAL_USER;

  return (
    <div id="campus-ecosystem-app" className="min-h-screen bg-[#0B0D11] text-white flex flex-col font-sans antialiased selection:bg-[#F5C518] selection:text-[#0B0D11]">
      {gmpQuotaBanner}
      {/* Top Bar Header */}
      <Header
        user={currentUser}
        university={activeUniversity}
        aiConfig={aiConfig}
        onOpenAiStatus={() => setIsAiStatusOpen(true)}
        onOpenRewards={() => setIsRewardsOpen(true)}
        onOpenProfile={() => setIsProfileOpen(true)}
        onOpenKnowledgeSearch={handleOpenKnowledgeSearch}
        onUserUpdate={handleUserUpdate}
        onToggleMobileMenu={() => setIsMobileMenuOpen((prev) => !prev)}
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      />

      {/* Main Container: Sidebar + Active View */}
      <div className="flex-1 flex overflow-hidden">
        {/* Navigation Sidebar */}
        <Sidebar
          user={currentUser}
          university={activeUniversity}
          aiConfig={aiConfig}
          activeModule={activeModule}
          onSelectModule={setActiveModule}
          onOpenAiStatus={() => setIsAiStatusOpen(true)}
          onOpenRewards={() => setIsRewardsOpen(true)}
          onOpenKnowledgeSearch={() => handleOpenKnowledgeSearch()}
          isMobileOpen={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        {/* Module View Content */}
        <main className="flex-1 overflow-y-auto bg-[#0B0D11]">
          {activeModule === 'dashboard' && (
            <Dashboard
              user={currentUser}
              university={activeUniversity}
              aiConfig={aiConfig}
              onSelectModule={setActiveModule}
              onOpenAiStatus={() => setIsAiStatusOpen(true)}
              onOpenRewards={() => setIsRewardsOpen(true)}
            />
          )}

          {activeModule === 'lte' && (
            <LearnToEarnModule
              user={currentUser}
              university={activeUniversity}
              onUserUpdate={handleUserUpdate}
            />
          )}

          {activeModule === 'pulse' && (
            <CampusPulseModule
              user={currentUser}
              university={activeUniversity}
              onUserUpdate={handleUserUpdate}
            />
          )}

          {activeModule === 'navigator' && (
            <CampusNavigatorModule
              user={currentUser}
              university={activeUniversity}
              onUserUpdate={handleUserUpdate}
            />
          )}

          {activeModule === 'advisor' && (
            <CampusAdvisorModule
              user={currentUser}
              university={activeUniversity}
              onUserUpdate={handleUserUpdate}
            />
          )}

          {activeModule === 'events' && (
            <EventsCalendarModule
              user={currentUser}
              university={activeUniversity}
            />
          )}

          {activeModule === 'marketplace' && (
            <MarketplaceModule
              user={currentUser}
              university={activeUniversity}
            />
          )}

          {activeModule === 'helpdesk' && (
            <HelpDeskModule
              user={currentUser}
              university={activeUniversity}
            />
          )}

          {activeModule === 'admin' && (
            <AdminDashboard
              currentAdmin={currentUser}
              university={activeUniversity}
              universities={universities}
              onUniversityChange={handleUniversityChange}
              onUniversitiesRefresh={() => refreshUniversities()}
              onLogout={handleLogout}
            />
          )}

          {activeModule === 'maintenance' && (
            <MaintenanceDashboard
              currentStaff={currentUser}
              university={activeUniversity}
              onLogout={handleLogout}
            />
          )}
        </main>
      </div>

      {/* Global Auth Modal */}
      <AuthModal
        isOpen={isAuthModalOpen}
        defaultTab={authDefaultTab}
        onClose={() => setIsAuthModalOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />

      {/* Student Profile Modal */}
      <ProfileModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        user={currentUser}
        onUserUpdate={handleUserUpdate}
        onLogout={handleLogout}
      />

      {/* AI Configuration Modal */}
      <AiStatusModal
        isOpen={isAiStatusOpen}
        onClose={() => setIsAiStatusOpen(false)}
        aiConfig={aiConfig}
        onConfigChange={(updatedConfig) => setAiConfig(updatedConfig)}
        user={currentUser}
        onUserUpdate={handleUserUpdate}
      />

      {/* Reward Perks Modal Store */}
      <RewardsModal
        isOpen={isRewardsOpen}
        onClose={() => setIsRewardsOpen(false)}
        user={currentUser}
        onUserUpdate={handleUserUpdate}
      />

      {/* University Offline Knowledge Base Search Modal */}
      <KnowledgeSearchModal
        isOpen={isKnowledgeSearchOpen}
        onClose={() => setIsKnowledgeSearchOpen(false)}
        initialQuery={knowledgeSearchQuery}
        university={activeUniversity}
      />
    </div>
  );
}


