import React, { useState, useEffect } from 'react';
import {
  Shield,
  Users,
  Search,
  RotateCcw,
  Ban,
  Trash2,
  Download,
  Upload,
  Plus,
  Bell,
  Activity,
  FileText,
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Database,
  RefreshCw,
  LogOut,
  Trophy,
  Building2,
  MapPin,
  ShoppingBag,
  HelpCircle,
} from 'lucide-react';
import type {
  UserProfile,
  Announcement,
  SystemLog,
  University,
  CampusLocation,
  MarketplaceListing,
  HelpDeskRequest,
  UserActivityLog,
  AnnouncementCategory,
} from '../types';
import { AdminKnowledgeImporter } from './AdminKnowledgeImporter';
import { AdminCampusMapManager } from './modules/AdminCampusMapManager';
import { UniversityOnboardingModal } from './UniversityOnboardingModal';
import {
  getAllUsers,
  performFullSystemReset,
  resetUserProgress,
  resetCampusLeaderboard,
  toggleUserStatus,
  deleteUser,
  getAnnouncements,
  saveAnnouncement,
  deleteAnnouncement,
  getSystemLogs,
  exportDatabaseBackup,
  importDatabaseBackup,
  addSystemLog,
  resetStudentCgpa,
  resetStudentAllStats,
  adjustStudentPoints,
  awardStudentBadge,
  getCampusLocations,
  getMarketplaceListings,
  getHelpDeskRequests,
  getUserActivityLogs,
} from '../services/db';
import { apiFetch, getAuthToken } from '../services/apiClient';

interface AdminDashboardProps {
  currentAdmin: UserProfile;
  university?: University | null;
  universities?: University[];
  onUniversityChange?: (uniId: string) => void;
  onUniversitiesRefresh?: () => Promise<void>;
  onLogout: () => void;
}

type AdminTab =
  | 'students'
  | 'universities'
  | 'places'
  | 'knowledge'
  | 'announcements'
  | 'moderation'
  | 'logs'
  | 'database';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  currentAdmin,
  university,
  universities = [],
  onUniversityChange,
  onUniversitiesRefresh,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('students');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [locations, setLocations] = useState<CampusLocation[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [marketplaceItems, setMarketplaceItems] = useState<MarketplaceListing[]>([]);
  const [helpDeskItems, setHelpDeskItems] = useState<HelpDeskRequest[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  // Onboarding modal
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);

  // New Announcement Form
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newType, setNewType] = useState<'info' | 'warning' | 'urgent'>('info');
  const [newCategory, setNewCategory] = useState<AnnouncementCategory>('Official');

  // Selected User Modal + Admin adjustments
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [selectedUserLogs, setSelectedUserLogs] = useState<UserActivityLog[]>([]);
  const [pointsDelta, setPointsDelta] = useState(50);
  const [pointsReason, setPointsReason] = useState('Academic merit');
  const [badgeInput, setBadgeInput] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);

  // Help desk reply draft
  const [hdReplyDraft, setHdReplyDraft] = useState<Record<string, string>>({});

  // Inline feedback & confirmations (no window.confirm / window.alert)
  const [actionSuccess, setActionSuccess] = useState('');
  const [actionError, setActionError] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState<{
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const activeUniId = university?.id || currentAdmin.universityId;

  useEffect(() => {
    loadAdminData();
  }, [activeUniId]);

  const showSuccess = (msg: string) => {
    setActionError('');
    setActionSuccess(msg);
    setTimeout(() => setActionSuccess(''), 3000);
  };

  const loadAdminData = async () => {
    setIsLoading(true);
    try {
      const [uList, annList, logList, locList, mktList, hdList] = await Promise.all([
        getAllUsers(),
        getAnnouncements(),
        getSystemLogs(),
        getCampusLocations(activeUniId),
        getMarketplaceListings(activeUniId),
        getHelpDeskRequests(currentAdmin.id),
      ]);
      setUsers(uList);
      setAnnouncements(annList);
      setLogs(logList);
      setLocations(locList);
      setMarketplaceItems(mktList);
      setHelpDeskItems(hdList);
    } catch (e) {
      console.error('Failed to load admin data:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const openUserDetail = async (u: UserProfile) => {
    setSelectedUser(u);
    const logsForUser = await getUserActivityLogs(u.id);
    setSelectedUserLogs(logsForUser);
  };

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.regNumber.toLowerCase().includes(q) ||
      u.studentId.toLowerCase().includes(q) ||
      u.major.toLowerCase().includes(q)
    );
  });

  const handleResetProgress = (u: UserProfile) => {
    setPendingConfirm({
      message: `Reset ALL progress for ${u.name} (${u.regNumber}) back to zero?`,
      onConfirm: async () => {
        const updated = await resetUserProgress(u.id);
        if (updated) showSuccess(`Progress reset for ${u.name}.`);
        await loadAdminData();
      },
    });
  };

  const handleToggleStatus = async (u: UserProfile) => {
    const updated = await toggleUserStatus(u.id);
    if (updated) {
      showSuccess(`Status for ${u.name} set to ${updated.status}.`);
      await loadAdminData();
    }
  };

  const handleDeleteUser = (u: UserProfile) => {
    setPendingConfirm({
      message: `Permanently delete user account ${u.name} (${u.regNumber})?`,
      onConfirm: async () => {
        await deleteUser(u.id);
        showSuccess(`User ${u.name} deleted.`);
        await loadAdminData();
      },
    });
  };

  const handleBatchResetSelectedCgpa = () => {
    if (selectedStudentIds.length === 0) return;
    setPendingConfirm({
      message: `Reset CGPA to 0.00 for ${selectedStudentIds.length} selected student(s)?`,
      onConfirm: async () => {
        for (const id of selectedStudentIds) {
          await resetStudentCgpa(id, currentAdmin.name);
        }
        setSelectedStudentIds([]);
        showSuccess('Selected students CGPA reset to 0.00.');
        await loadAdminData();
      },
    });
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    const ann: Announcement = {
      id: `ann-${Date.now()}`,
      universityId: activeUniId,
      title: newTitle.trim(),
      content: newContent.trim(),
      type: newType,
      category: newCategory,
      isOfficial: true,
      createdAt: new Date().toISOString(),
      author: currentAdmin.name,
      authorRole: 'admin',
    };
    await saveAnnouncement(ann);
    await addSystemLog('ANNOUNCEMENT_CREATED', `Official announcement: ${newTitle}`, currentAdmin.regNumber);
    setNewTitle('');
    setNewContent('');
    showSuccess('Official announcement published.');
    await loadAdminData();
  };

  const handleDeleteAnnouncement = async (id: string) => {
    await deleteAnnouncement(id);
    await addSystemLog('ANNOUNCEMENT_DELETED', `Deleted announcement ${id}`, currentAdmin.regNumber);
    await loadAdminData();
  };

  const handleExportBackup = async () => {
    const backupJson = await exportDatabaseBackup();
    const blob = new Blob([backupJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campus_ecosystem_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = async () => {
      const success = await importDatabaseBackup(reader.result as string);
      if (success) {
        showSuccess('Database restored successfully.');
        await loadAdminData();
      } else {
        setActionError('Failed to parse or restore backup file.');
      }
    };
    reader.readAsText(file);
  };

  const handleModerateListing = async (id: string, status: 'active' | 'flagged' | 'removed') => {
    if (!getAuthToken()) return;
    await apiFetch(`/api/marketplace/${encodeURIComponent(id)}/moderate`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    showSuccess(`Marketplace listing marked ${status}.`);
    await loadAdminData();
  };

  const handleReplyHelpDesk = async (reqId: string, resolve: boolean) => {
    const text = (hdReplyDraft[reqId] || '').trim();
    if (!text || !getAuthToken()) return;
    await apiFetch(`/api/helpdesk/${encodeURIComponent(reqId)}/respond`, {
      method: 'POST',
      body: JSON.stringify({ text, status: resolve ? 'Resolved' : 'In Progress' }),
    });
    setHdReplyDraft((prev) => ({ ...prev, [reqId]: '' }));
    showSuccess('Help Desk reply sent.');
    await loadAdminData();
  };

  const totalStudents = users.filter((u) => u.role === 'student').length;
  const totalPoints = users.reduce((acc, u) => acc + (u.points || 0), 0);
  const totalQuizzes = users.reduce((acc, u) => acc + (u.quizzesCompleted || 0), 0);
  const totalComplaints = users.reduce((acc, u) => acc + (u.complaintsFiled || 0), 0);

  return (
    <div id="admin-dashboard-view" className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto text-white">
      {/* Header Banner */}
      <div className="p-6 md:p-8 rounded-[24px] bg-gradient-to-r from-purple-950 via-[#141821] to-[#0B0D11] border border-purple-500/30 shadow-2xl">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-3 py-1 bg-purple-500/20 text-purple-300 text-[10px] font-mono font-bold uppercase rounded-full border border-purple-500/40 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5" />
                ADMINISTRATOR GOVERNANCE PORTAL
              </span>
              <span className="text-xs text-[#9CA3AF] font-mono">{university?.name || 'Active University'}</span>
            </div>
            <h1 className="text-2xl font-black text-white">System Controller & Multi-Campus Admin</h1>
            <p className="text-xs text-[#9CA3AF]">
              Signed in as <strong className="text-white">{currentAdmin.name}</strong> ({currentAdmin.regNumber}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setIsOnboardingOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-[#F5C518] hover:bg-[#D4A017] text-[#0B0D11] text-xs font-bold flex items-center gap-2"
            >
              <Building2 className="w-4 h-4" />
              <span>Onboard University</span>
            </button>
            <button
              onClick={loadAdminData}
              className="px-4 py-2.5 rounded-xl bg-[#2A2E35] hover:bg-[#343A42] text-xs font-bold text-white flex items-center gap-2"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              onClick={onLogout}
              className="px-4 py-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold flex items-center gap-2"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Confirmation Dialog */}
      {pendingConfirm && (
        <div className="p-4 rounded-xl bg-amber-500/15 border border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <span className="text-amber-200 font-semibold">{pendingConfirm.message}</span>
          <div className="flex items-center gap-2">
            <button
              onClick={async () => {
                const fn = pendingConfirm.onConfirm;
                setPendingConfirm(null);
                await fn();
              }}
              className="px-3.5 py-1.5 rounded-lg bg-red-600 text-white font-bold"
            >
              Confirm Action
            </button>
            <button
              onClick={() => setPendingConfirm(null)}
              className="px-3.5 py-1.5 rounded-lg bg-[#2A2E35] text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {actionError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-bold">
          {actionError}
        </div>
      )}

      {/* Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35]">
          <div className="flex items-center justify-between mb-2 text-xs text-[#9CA3AF]">
            <span>Students</span>
            <Users className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black font-mono">{totalStudents}</div>
        </div>
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35]">
          <div className="flex items-center justify-between mb-2 text-xs text-[#9CA3AF]">
            <span>Reward Points Issued</span>
            <Award className="w-4 h-4 text-[#F5C518]" />
          </div>
          <div className="text-2xl font-black font-mono text-[#F5C518]">{totalPoints.toLocaleString()}</div>
        </div>
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35]">
          <div className="flex items-center justify-between mb-2 text-xs text-[#9CA3AF]">
            <span>Quizzes Passed</span>
            <BookOpen className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black font-mono">{totalQuizzes}</div>
        </div>
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35]">
          <div className="flex items-center justify-between mb-2 text-xs text-[#9CA3AF]">
            <span>Campus Tickets</span>
            <AlertTriangle className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-black font-mono">{totalComplaints}</div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-[#2A2E35] pb-3 overflow-x-auto">
        {[
          { id: 'students' as AdminTab, label: `Directory (${filteredUsers.length})`, icon: Users },
          { id: 'universities' as AdminTab, label: `Universities (${universities.length})`, icon: Building2 },
          { id: 'places' as AdminTab, label: `Campus Places (${locations.length})`, icon: MapPin },
          { id: 'knowledge' as AdminTab, label: 'Knowledge Base', icon: Database },
          { id: 'announcements' as AdminTab, label: `Notices (${announcements.length})`, icon: Bell },
          { id: 'moderation' as AdminTab, label: 'Moderation & Help Desk', icon: ShoppingBag },
          { id: 'logs' as AdminTab, label: `Logs (${logs.length})`, icon: Activity },
          { id: 'database' as AdminTab, label: 'Backup & Resets', icon: Database },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl font-bold text-xs flex items-center gap-2 whitespace-nowrap ${
                active ? 'bg-[#F5C518] text-[#0B0D11]' : 'bg-[#141821] text-[#9CA3AF] hover:text-white border border-[#2A2E35]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB: STUDENTS */}
      {activeTab === 'students' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-3">
            <div className="relative max-w-md w-full">
              <Search className="w-4 h-4 text-[#9CA3AF] absolute left-3.5 top-3" />
              <input
                type="text"
                placeholder="Search by Name or Registration Number..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-[#141821] border border-[#2A2E35] rounded-xl pl-10 pr-4 py-2.5 text-xs text-white"
              />
            </div>

            {selectedStudentIds.length > 0 && (
              <button
                onClick={handleBatchResetSelectedCgpa}
                className="px-4 py-2 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-bold flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset CGPA for Selected ({selectedStudentIds.length})
              </button>
            )}
          </div>

          <div className="rounded-2xl bg-[#141821] border border-[#2A2E35] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-[#9CA3AF]">
                <thead className="bg-[#0B0D11] uppercase font-mono border-b border-[#2A2E35]">
                  <tr>
                    <th className="px-4 py-3">Sel</th>
                    <th className="px-4 py-3">User Info</th>
                    <th className="px-4 py-3">ID Number</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Points / CGPA</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A2E35]">
                  {filteredUsers.map((u) => {
                    const initials = u.name
                      .split(' ')
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase())
                      .join('');
                    const checked = selectedStudentIds.includes(u.id);

                    return (
                      <tr key={u.id} className="hover:bg-[#1C2230]/50">
                        <td className="px-4 py-3">
                          {u.role === 'student' && (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedStudentIds((prev) =>
                                  e.target.checked ? [...prev, u.id] : prev.filter((id) => id !== u.id)
                                )
                              }
                            />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {u.avatar ? (
                              <img src={u.avatar} alt={u.name} className="w-8 h-8 rounded-full object-cover border border-[#2A2E35]" />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-[#F5C518]/15 border border-[#F5C518]/30 text-[#F5C518] flex items-center justify-center font-bold text-xs">
                                {initials || 'U'}
                              </div>
                            )}
                            <div>
                              <div className="font-bold text-white">{u.name}</div>
                              <div className="text-[10px]">
                                {u.major} • {u.year}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-white font-bold">{u.regNumber}</td>
                        <td className="px-4 py-3 font-mono">{u.role.toUpperCase()}</td>
                        <td className="px-4 py-3 font-mono">
                          <div className="text-[#F5C518] font-bold">{u.points.toLocaleString()} PTS</div>
                          <div className="text-[10px]">CGPA: {(u.cgpa || 0).toFixed(2)}</div>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              u.status === 'pending_approval'
                                ? 'bg-amber-500/20 text-amber-300'
                                : u.status === 'suspended'
                                ? 'bg-red-500/20 text-red-400'
                                : 'bg-emerald-500/20 text-emerald-400'
                            }`}
                          >
                            {u.status.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {u.status === 'pending_approval' && (
                              <button
                                onClick={() => handleToggleStatus(u)}
                                className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 font-bold"
                              >
                                Approve
                              </button>
                            )}
                            <button onClick={() => openUserDetail(u)} className="p-1.5 rounded bg-[#2A2E35] text-white" title="Inspect User">
                              <FileText className="w-3.5 h-3.5" />
                            </button>
                            {u.role !== 'admin' && (
                              <>
                                <button
                                  onClick={() => handleResetProgress(u)}
                                  className="p-1.5 rounded bg-amber-500/10 text-amber-400"
                                  title="Reset Stats"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleToggleStatus(u)}
                                  className="p-1.5 rounded bg-orange-500/10 text-orange-400"
                                  title="Suspend/Activate"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteUser(u)}
                                  className="p-1.5 rounded bg-red-500/10 text-red-400"
                                  title="Delete User"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB: UNIVERSITIES */}
      {activeTab === 'universities' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Configured University Tenants ({universities.length})</h3>
            <button
              onClick={() => setIsOnboardingOpen(true)}
              className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold text-xs flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Launch University Onboarding Wizard
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {universities.map((u) => {
              const isActive = u.id === activeUniId;
              return (
                <div
                  key={u.id}
                  className={`p-5 rounded-2xl bg-[#141821] border ${isActive ? 'border-[#F5C518]' : 'border-[#2A2E35]'} space-y-2 text-xs`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-bold text-white text-sm">{u.name}</div>
                      <div className="text-[#9CA3AF]">
                        {u.abbreviation} • {u.city}, {u.country} • {u.timezone}
                      </div>
                    </div>
                    {isActive ? (
                      <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-bold text-[10px]">
                        Active Workspace
                      </span>
                    ) : (
                      onUniversityChange && (
                        <button
                          onClick={() => onUniversityChange(u.id)}
                          className="px-3 py-1.5 rounded-lg bg-[#0B0D11] border border-[#2A2E35] hover:border-[#F5C518]/50 text-white font-semibold"
                        >
                          Switch Context
                        </button>
                      )
                    )}
                  </div>
                  <div className="text-[11px] text-[#9CA3AF]">
                    Faculties: {u.faculties.length} • Departments: {u.departments.length} • Courses: {u.courses.length}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB: CAMPUS PLACES */}
      {activeTab === 'places' && (
        <AdminCampusMapManager university={university} locations={locations} onRefresh={loadAdminData} />
      )}

      {/* TAB: KNOWLEDGE BASE */}
      {activeTab === 'knowledge' && <AdminKnowledgeImporter university={university} />}

      {/* TAB: ANNOUNCEMENTS */}
      {activeTab === 'announcements' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#F5C518]" /> Publish Official Announcement
            </h3>
            <form onSubmit={handleCreateAnnouncement} className="space-y-3 text-xs">
              <input
                type="text"
                required
                placeholder="Official Notice Title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              />
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value as AnnouncementCategory)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              >
                <option value="Official">Official</option>
                <option value="Academic">Academic</option>
                <option value="Exam">Exam</option>
                <option value="Verified Alert">Verified Alert</option>
                <option value="Scholarship">Scholarship</option>
              </select>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as any)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-2 text-white"
              >
                <option value="info">Info Notice</option>
                <option value="warning">Warning</option>
                <option value="urgent">Urgent Alert</option>
              </select>
              <textarea
                rows={4}
                required
                placeholder="Official announcement details..."
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                className="w-full bg-[#0B0D11] border border-[#2A2E35] rounded-xl p-3 text-white"
              />
              <button type="submit" className="w-full py-2.5 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold">
                Publish Official Notice
              </button>
            </form>
          </div>

          <div className="md:col-span-2 space-y-3">
            {announcements.map((ann) => (
              <div key={ann.id} className="p-4 rounded-2xl bg-[#141821] border border-[#2A2E35] flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-[10px]">
                    <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">
                      {ann.isOfficial ? 'OFFICIAL' : 'COMMUNITY'}
                    </span>
                    <span className="text-[#9CA3AF]">
                      {ann.author} • {new Date(ann.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <h4 className="text-sm font-bold text-white">{ann.title}</h4>
                  <p className="text-xs text-[#9CA3AF]">{ann.content}</p>
                </div>
                <button onClick={() => handleDeleteAnnouncement(ann.id)} className="p-2 text-[#9CA3AF] hover:text-red-400">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: MODERATION & HELP DESK */}
      {activeTab === 'moderation' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#F5C518]" /> Marketplace Moderation Queue
            </h3>
            <div className="space-y-2 max-h-[420px] overflow-y-auto">
              {marketplaceItems.map((m) => (
                <div key={m.id} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">{m.title}</span>
                    <span className="text-[10px] font-mono text-amber-300">
                      {m.status.toUpperCase()} ({m.reportsCount} reports)
                    </span>
                  </div>
                  <div className="text-[#9CA3AF]">
                    Seller: {m.sellerName} ({m.sellerReg}) • {m.priceLabel}
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => handleModerateListing(m.id, 'active')} className="px-2.5 py-1 rounded bg-emerald-500/20 text-emerald-300">
                      Approve
                    </button>
                    <button onClick={() => handleModerateListing(m.id, 'flagged')} className="px-2.5 py-1 rounded bg-amber-500/20 text-amber-300">
                      Flag
                    </button>
                    <button onClick={() => handleModerateListing(m.id, 'removed')} className="px-2.5 py-1 rounded bg-red-500/20 text-red-300">
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#F5C518]" /> Private Help Desk Queue
            </h3>
            <div className="space-y-3 max-h-[420px] overflow-y-auto">
              {helpDeskItems.length === 0 ? (
                <p className="text-xs text-[#9CA3AF]">No student support requests in queue.</p>
              ) : (
                helpDeskItems.map((h) => (
                  <div key={h.id} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{h.subject}</span>
                      <span className="text-[10px] text-[#F5C518]">{h.status}</span>
                    </div>
                    <div className="text-[11px] text-[#9CA3AF]">
                      From: {h.userName} ({h.userReg}) • {h.department}
                    </div>
                    <p className="text-gray-200">{h.details}</p>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={hdReplyDraft[h.id] || ''}
                        onChange={(e) => setHdReplyDraft((prev) => ({ ...prev, [h.id]: e.target.value }))}
                        placeholder="Write official reply..."
                        className="flex-1 bg-[#141821] border border-[#2A2E35] rounded-lg px-2.5 py-1.5 text-white"
                      />
                      <button onClick={() => handleReplyHelpDesk(h.id, false)} className="px-3 py-1 rounded-lg bg-[#2A2E35] text-white font-semibold">
                        Reply
                      </button>
                      <button onClick={() => handleReplyHelpDesk(h.id, true)} className="px-3 py-1 rounded-lg bg-emerald-600 text-white font-bold">
                        Resolve
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: LOGS */}
      {activeTab === 'logs' && (
        <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
          <h3 className="text-sm font-bold text-white">Audit Event Logs ({logs.length})</h3>
          <div className="space-y-2 font-mono text-xs max-h-[500px] overflow-y-auto">
            {logs.map((log) => (
              <div key={log.id} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex items-center justify-between gap-3">
                <div>
                  <span className="text-[#F5C518] font-bold">{log.action}: </span>
                  <span className="text-white">{log.details}</span>
                </div>
                <span className="text-[10px] text-[#9CA3AF] shrink-0">{new Date(log.timestamp).toLocaleString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: DATABASE */}
      {activeTab === 'database' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="p-5 rounded-2xl bg-[#141821] border border-[#F5C518]/30 space-y-3">
            <Trophy className="w-6 h-6 text-[#F5C518]" />
            <h3 className="text-sm font-bold">Reset Campus Leaderboard</h3>
            <p className="text-xs text-[#9CA3AF]">Reset student points, streaks & quiz totals while keeping accounts.</p>
            <button
              onClick={() =>
                setPendingConfirm({
                  message: 'Reset Campus Leaderboard points, streaks & quiz counts to zero?',
                  onConfirm: async () => {
                    await resetCampusLeaderboard(currentAdmin.name);
                    showSuccess('Leaderboard reset to zero.');
                    await loadAdminData();
                  },
                })
              }
              className="px-4 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold text-xs"
            >
              Reset Leaderboard
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <Download className="w-6 h-6 text-blue-400" />
            <h3 className="text-sm font-bold">Export JSON Snapshot</h3>
            <p className="text-xs text-[#9CA3AF]">Download universities, campus places, notes, and knowledge documents.</p>
            <button onClick={handleExportBackup} className="px-4 py-2 rounded-xl bg-[#2A2E35] text-white font-bold text-xs">
              Export JSON
            </button>
          </div>

          <div className="p-5 rounded-2xl bg-[#141821] border border-[#2A2E35] space-y-3">
            <Upload className="w-6 h-6 text-purple-400" />
            <h3 className="text-sm font-bold">Restore Backup</h3>
            <p className="text-xs text-[#9CA3AF]">Restore local records from an exported JSON backup file.</p>
            <label className="inline-block px-4 py-2 rounded-xl bg-purple-600 text-white font-bold text-xs cursor-pointer">
              Select Backup File
              <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
            </label>
          </div>

          <div className="p-5 rounded-2xl bg-[#141821] border border-red-500/30 space-y-3">
            <RotateCcw className="w-6 h-6 text-red-400" />
            <h3 className="text-sm font-bold">Reset Local Cache</h3>
            <p className="text-xs text-[#9CA3AF]">Clear student browser cache & sessions back to clean Day One state.</p>
            <button
              onClick={() =>
                setPendingConfirm({
                  message: 'Reset local browser storage cache and sign out?',
                  onConfirm: async () => {
                    await performFullSystemReset();
                    onLogout();
                  },
                })
              }
              className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold text-xs"
            >
              Reset Local Store
            </button>
          </div>
        </div>
      )}

      {/* Selected Student Detail Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="w-full max-w-lg bg-[#141821] border border-[#2A2E35] rounded-2xl p-6 space-y-4 text-white max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#2A2E35] pb-3">
              <h3 className="text-base font-bold">Student Progress & Governance</h3>
              <button onClick={() => setSelectedUser(null)} className="text-[#9CA3AF] hover:text-white">
                ✕
              </button>
            </div>

            <div>
              <h4 className="font-bold text-base">{selectedUser.name}</h4>
              <p className="text-xs text-[#F5C518] font-mono">
                {selectedUser.regNumber} • {selectedUser.major} ({selectedUser.year})
              </p>
            </div>

            <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#9CA3AF]">Current CGPA:</span>
                <span className="font-bold font-mono text-[#F5C518]">{(selectedUser.cgpa || 0).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9CA3AF]">Reward Points / XP / Streak:</span>
                <span className="font-bold">
                  {selectedUser.points} PTS • {selectedUser.experience} XP • {selectedUser.streakDays}d
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#9CA3AF]">Quizzes / Uploads / Complaints:</span>
                <span className="font-bold">
                  {selectedUser.quizzesCompleted} / {selectedUser.totalUploads} / {selectedUser.complaintsFiled}
                </span>
              </div>
            </div>

            {/* Points Adjustment */}
            <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] space-y-2 text-xs">
              <div className="font-bold text-[#F5C518]">Adjust Reward Points</div>
              <div className="flex gap-2">
                <input
                  type="number"
                  value={pointsDelta}
                  onChange={(e) => setPointsDelta(Number(e.target.value) || 0)}
                  className="w-24 bg-[#141821] border border-[#2A2E35] rounded-lg px-2 py-1 text-white"
                />
                <input
                  type="text"
                  value={pointsReason}
                  onChange={(e) => setPointsReason(e.target.value)}
                  placeholder="Reason"
                  className="flex-1 bg-[#141821] border border-[#2A2E35] rounded-lg px-2 py-1 text-white"
                />
                <button
                  onClick={async () => {
                    const updated = await adjustStudentPoints(selectedUser.id, pointsDelta, pointsReason, currentAdmin.name);
                    if (updated) {
                      setSelectedUser(updated);
                      showSuccess(`Adjusted points by ${pointsDelta} for ${updated.name}.`);
                      await loadAdminData();
                    }
                  }}
                  className="px-3 py-1 rounded-lg bg-[#F5C518] text-[#0B0D11] font-bold"
                >
                  Apply
                </button>
              </div>
            </div>

            {/* Award Achievement */}
            <div className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex gap-2 text-xs">
              <input
                type="text"
                value={badgeInput}
                onChange={(e) => setBadgeInput(e.target.value)}
                placeholder="Award achievement badge name..."
                className="flex-1 bg-[#141821] border border-[#2A2E35] rounded-lg px-2.5 py-1.5 text-white"
              />
              <button
                onClick={async () => {
                  if (!badgeInput.trim()) return;
                  const updated = await awardStudentBadge(selectedUser.id, badgeInput.trim(), currentAdmin.name);
                  if (updated) {
                    setSelectedUser(updated);
                    setBadgeInput('');
                    showSuccess('Achievement awarded.');
                    await loadAdminData();
                  }
                }}
                className="px-3 py-1 rounded-lg bg-emerald-500 text-[#0B0D11] font-bold"
              >
                Award
              </button>
            </div>

            {/* Activity Timeline */}
            {selectedUserLogs.length > 0 && (
              <div className="space-y-1.5 text-xs">
                <div className="font-bold text-[#9CA3AF]">Recent Activity Timeline</div>
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {selectedUserLogs.slice(0, 8).map((l) => (
                    <div key={l.id} className="p-2 rounded bg-[#0B0D11] border border-[#2A2E35]">
                      <span className="font-bold text-white">{l.action}:</span> {l.details}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-2">
              <button
                onClick={async () => {
                  const updated = await resetStudentCgpa(selectedUser.id, currentAdmin.name);
                  if (updated) {
                    setSelectedUser(updated);
                    showSuccess(`CGPA reset to 0.00 for ${selectedUser.name}.`);
                    await loadAdminData();
                  }
                }}
                className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-bold"
              >
                Reset CGPA to 0.00
              </button>
              <button
                onClick={async () => {
                  const updated = await resetStudentAllStats(selectedUser.id, currentAdmin.name);
                  if (updated) {
                    setSelectedUser(updated);
                    showSuccess(`All stats reset for ${selectedUser.name}.`);
                    await loadAdminData();
                  }
                }}
                className="px-3 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs font-bold"
              >
                Reset All Stats
              </button>
            </div>
          </div>
        </div>
      )}

      {/* University Onboarding Wizard Modal */}
      <UniversityOnboardingModal
        isOpen={isOnboardingOpen}
        onClose={() => setIsOnboardingOpen(false)}
        onOnboarded={async (newUni) => {
          setIsOnboardingOpen(false);
          if (onUniversitiesRefresh) await onUniversitiesRefresh();
          if (onUniversityChange) onUniversityChange(newUni.id);
          showSuccess(`Onboarded ${newUni.name} (${newUni.abbreviation}).`);
          await loadAdminData();
        }}
      />
    </div>
  );
};
