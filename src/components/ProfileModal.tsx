import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  GraduationCap,
  Award,
  Flame,
  BookOpen,
  Calculator,
  Shield,
  Upload,
  LogOut,
  Save,
  Check,
  Calendar,
  Clock,
  History,
  TrendingUp,
  CheckCircle2,
  Download,
  Trash2,
  AlertTriangle,
} from 'lucide-react';
import type { UserProfile, UserActivityLog, PrivacySettings, University } from '../types';
import {
  updateUserProfile,
  getUserActivityLogs,
  getUniversities,
  logoutUser,
  clearLocalClientData,
} from '../services/db';
import { apiFetch, getAuthToken } from '../services/apiClient';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserProfile;
  onUserUpdate: (user: UserProfile) => void;
  onLogout: () => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  isOpen,
  onClose,
  user,
  onUserUpdate,
  onLogout,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'timeline' | 'cgpa' | 'privacy'>('overview');
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email || '');
  const [faculty, setFaculty] = useState(user.faculty || '');
  const [department, setDepartment] = useState(user.department || '');
  const [major, setMajor] = useState(user.major);
  const [year, setYear] = useState(user.year);
  const [bio, setBio] = useState(user.bio || '');
  const [skillsText, setSkillsText] = useState((user.skills || []).join(', '));
  const [interestsText, setInterestsText] = useState((user.interests || []).join(', '));
  const [avatar, setAvatar] = useState(user.avatar);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [activityLogs, setActivityLogs] = useState<UserActivityLog[]>([]);
  const [universityName, setUniversityName] = useState(user.universityId);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [confirmClearLocal, setConfirmClearLocal] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  const privacy: PrivacySettings = {
    externalAiConsent: false,
    localOnlyMode: false,
    allowLocationRequests: true,
    locationPrecision: 'approximate',
    showEmailPublicly: false,
    showAcademicProgressPublicly: false,
    ...(user.privacySettings || {}),
  };

  useEffect(() => {
    if (!isOpen) return;
    setName(user.name);
    setEmail(user.email || '');
    setFaculty(user.faculty || '');
    setDepartment(user.department || '');
    setMajor(user.major);
    setYear(user.year);
    setBio(user.bio || '');
    setSkillsText((user.skills || []).join(', '));
    setInterestsText((user.interests || []).join(', '));
    setAvatar(user.avatar);
    getUserActivityLogs(user.id).then(setActivityLogs).catch(() => {});
    getUniversities().then((unis: University[]) => {
      const match = unis.find((u) => u.id === user.universityId);
      if (match) setUniversityName(`${match.name} (${match.abbreviation})`);
    });
  }, [isOpen, user]);

  if (!isOpen) return null;

  const initials = user.name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'CE';

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') setAvatar(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async () => {
    const updated: UserProfile = {
      ...user,
      name: name.trim() || user.name,
      email: email.trim() || undefined,
      faculty: faculty.trim() || undefined,
      department: department.trim() || undefined,
      major: major.trim() || user.major,
      year: year.trim() || user.year,
      bio: bio.trim(),
      skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
      interests: interestsText.split(',').map((s) => s.trim()).filter(Boolean),
      avatar,
    };
    const saved = await updateUserProfile(updated);
    onUserUpdate(saved);
    setSavedSuccess(true);
    setTimeout(() => {
      setSavedSuccess(false);
      setIsEditing(false);
    }, 1000);
  };

  const updatePrivacy = async (patch: Partial<PrivacySettings>) => {
    const saved = await updateUserProfile({
      ...user,
      privacySettings: { ...privacy, ...patch },
    });
    onUserUpdate(saved);
    setStatusMessage('Privacy preference saved.');
    setTimeout(() => setStatusMessage(''), 2000);
  };

  const handleExportData = async () => {
    let payload: any = {
      exportedAt: new Date().toISOString(),
      profile: user,
      activityLogs,
    };
    if (getAuthToken()) {
      try {
        const serverExport = await apiFetch('/api/users/me/export');
        payload = { ...serverExport, localActivityLogs: activityLogs };
      } catch {
        // use local
      }
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campus-ecosystem-data-${user.regNumber}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleClearLocalData = async () => {
    await clearLocalClientData();
    setConfirmClearLocal(false);
    setStatusMessage('Locally stored notes, quiz cache, and session preferences were cleared from this browser.');
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    if (getAuthToken()) {
      await apiFetch('/api/users/me', { method: 'DELETE' });
    }
    await clearLocalClientData();
    await logoutUser();
    onLogout();
    onClose();
  };

  const calculateXpProgress = (xp: number) => {
    const thresholds = [0, 100, 250, 500, 1000, 2000, 3500];
    let currentThreshold = 0;
    let nextThreshold = 100;
    for (let i = 0; i < thresholds.length - 1; i++) {
      if (xp >= thresholds[i]) {
        currentThreshold = thresholds[i];
        nextThreshold = thresholds[i + 1];
      }
    }
    const progressPct = Math.min(
      100,
      Math.max(0, Math.round(((xp - currentThreshold) / Math.max(1, nextThreshold - currentThreshold)) * 100))
    );
    return { progressPct, nextThreshold };
  };

  const { progressPct, nextThreshold } = calculateXpProgress(user.experience || 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
      <div className="w-full max-w-3xl bg-[#141821] border border-[#2A2E35] rounded-[24px] shadow-2xl overflow-hidden text-white relative max-h-[90vh] flex flex-col">
        <div className="p-5 bg-[#0B0D11] border-b border-[#2A2E35] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#F5C518]/10 text-[#F5C518] border border-[#F5C518]/20">
              <User className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">Campus Profile & Privacy</h2>
              <p className="text-xs text-[#9CA3AF] font-mono">
                {universityName} • {user.regNumber}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#9CA3AF] hover:text-white rounded-xl hover:bg-[#1A1F29] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-1 px-5 pt-3 bg-[#0B0D11] border-b border-[#2A2E35] shrink-0 text-xs font-bold overflow-x-auto">
          {(
            [
              ['overview', 'Overview', User],
              ['cgpa', 'Academic CGPA', Calculator],
              ['timeline', `Timeline (${activityLogs.length})`, History],
              ['privacy', 'Privacy & Data', Shield],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              type="button"
              key={id}
              onClick={() => setActiveTab(id)}
              className={`px-3.5 py-2.5 rounded-t-xl border-b-2 transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                activeTab === id
                  ? 'border-[#F5C518] text-[#F5C518] bg-[#141821]'
                  : 'border-transparent text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {activeTab === 'overview' && (
            <>
              <div className="p-5 rounded-2xl bg-[#0B0D11] border border-[#2A2E35] flex flex-col md:flex-row items-center justify-between gap-5">
                <div className="flex items-center gap-4">
                  <div className="relative">
                    {avatar ? (
                      <img src={avatar} alt={user.name} className="w-18 h-18 rounded-full object-cover border-2 border-[#F5C518]" />
                    ) : (
                      <div className="w-18 h-18 rounded-full bg-[#F5C518]/15 border-2 border-[#F5C518] text-[#F5C518] flex items-center justify-center font-black text-xl">
                        {initials}
                      </div>
                    )}
                    <label className="absolute -bottom-1 -right-1 p-1.5 rounded-full bg-[#F5C518] text-[#0B0D11] cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <input type="file" accept="image/*" onChange={handleAvatarChange} className="hidden" />
                    </label>
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-black text-white">{user.name}</h3>
                      <span className="px-2 py-0.5 rounded-md bg-[#F5C518]/15 text-[#F5C518] border border-[#F5C518]/30 text-[10px] font-mono font-bold uppercase">
                        Lv.{user.level || 1} • {user.rank || 'Beginner'}
                      </span>
                    </div>
                    <p className="text-xs text-[#9CA3AF] mt-1">
                      {[user.faculty, user.department || user.major, user.year].filter(Boolean).join(' • ')}
                    </p>
                    {user.bio && <p className="text-xs text-[#D1D5DB] mt-1.5">{user.bio}</p>}
                  </div>
                </div>

                <div className="flex md:flex-col gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsEditing(!isEditing)}
                    className="px-4 py-2 rounded-xl bg-[#2A2E35] hover:bg-[#343A42] text-xs font-bold text-white cursor-pointer"
                  >
                    {isEditing ? 'Cancel Edit' : 'Edit Profile'}
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="px-4 py-2 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Logout
                  </button>
                </div>
              </div>

              {isEditing && (
                <div className="p-5 rounded-2xl bg-[#0B0D11] border border-[#F5C518]/30 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full Name" className="bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                    <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email Address" className="bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                    <input value={faculty} onChange={(e) => setFaculty(e.target.value)} placeholder="Faculty" className="bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                    <input value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="Department" className="bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                    <input value={major} onChange={(e) => setMajor(e.target.value)} placeholder="Major / Programme" className="bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                    <input value={year} onChange={(e) => setYear(e.target.value)} placeholder="Level / Year" className="bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                    <input value={skillsText} onChange={(e) => setSkillsText(e.target.value)} placeholder="Skills (comma-separated)" className="md:col-span-2 bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                    <input value={interestsText} onChange={(e) => setInterestsText(e.target.value)} placeholder="Interests (comma-separated)" className="md:col-span-2 bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                    <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={2} placeholder="Short academic bio" className="md:col-span-2 bg-[#141821] border border-[#2A2E35] rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveProfile}
                      className="px-5 py-2 rounded-xl bg-[#F5C518] text-[#0B0D11] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                    >
                      {savedSuccess ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                      {savedSuccess ? 'Saved!' : 'Save Profile'}
                    </button>
                  </div>
                </div>
              )}

              {/* XP Bar */}
              <div className="p-4 rounded-2xl bg-[#0B0D11] border border-[#2A2E35] space-y-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-[#F5C518] flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4" /> Level {user.level || 1} • {user.rank || 'Beginner'}
                  </span>
                  <span className="text-[#9CA3AF] font-mono">
                    {user.experience || 0} / {nextThreshold} XP ({progressPct}%)
                  </span>
                </div>
                <div className="w-full h-2.5 bg-[#141821] rounded-full overflow-hidden border border-[#2A2E35]">
                  <div className="h-full bg-[#F5C518] rounded-full" style={{ width: `${progressPct}%` }} />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
                  <Award className="w-4 h-4 text-[#F5C518] mb-1" />
                  <div className="text-lg font-black font-mono">{user.points.toLocaleString()} PTS</div>
                  <div className="text-[10px] text-[#9CA3AF]">Reward Points</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
                  <Flame className="w-4 h-4 text-orange-400 mb-1" />
                  <div className="text-lg font-black font-mono">{user.streakDays || 0} Days</div>
                  <div className="text-[10px] text-[#9CA3AF]">Active Streak</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
                  <BookOpen className="w-4 h-4 text-emerald-400 mb-1" />
                  <div className="text-lg font-black font-mono">{user.quizzesCompleted || 0}</div>
                  <div className="text-[10px] text-[#9CA3AF]">Quizzes ({user.quizAccuracy || 0}%)</div>
                </div>
                <div className="p-3.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
                  <GraduationCap className="w-4 h-4 text-blue-400 mb-1" />
                  <div className="text-lg font-black font-mono">{(user.cgpa || 0).toFixed(2)}</div>
                  <div className="text-[10px] text-[#9CA3AF]">Current CGPA</div>
                </div>
              </div>

              {(user.skills?.length || user.unlockedBadges?.length) ? (
                <div className="p-4 rounded-2xl bg-[#0B0D11] border border-[#2A2E35] space-y-3">
                  {user.skills && user.skills.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {user.skills.map((s) => (
                        <span key={s} className="px-2.5 py-1 rounded-md bg-[#141821] border border-[#2A2E35] text-[11px] text-[#D1D5DB]">
                          {s}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {(user.unlockedBadges || []).map((badge, i) => (
                      <span key={i} className="px-2.5 py-1 rounded-lg bg-[#141821] border border-[#F5C518]/30 text-[11px] font-bold text-[#F5C518] flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> {badge}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          )}

          {activeTab === 'cgpa' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
                  <span className="text-[10px] text-[#9CA3AF] uppercase font-bold">Current CGPA</span>
                  <div className="text-2xl font-black text-[#F5C518] font-mono mt-1">{(user.cgpa || 0).toFixed(2)}</div>
                </div>
                <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
                  <span className="text-[10px] text-[#9CA3AF] uppercase font-bold">Target Goal</span>
                  <div className="text-2xl font-black text-white font-mono mt-1">{(user.targetCgpa || 0).toFixed(2)}</div>
                </div>
                <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
                  <span className="text-[10px] text-[#9CA3AF] uppercase font-bold">Completed Units</span>
                  <div className="text-2xl font-black text-blue-400 font-mono mt-1">{user.completedCredits || 0}</div>
                </div>
                <div className="p-4 rounded-xl bg-[#0B0D11] border border-[#2A2E35]">
                  <span className="text-[10px] text-[#9CA3AF] uppercase font-bold">Grade Points</span>
                  <div className="text-2xl font-black text-purple-400 font-mono mt-1">{user.totalGradePoints || 0}</div>
                </div>
              </div>
              {(!user.academicProgress || user.academicProgress.length === 0) ? (
                <div className="p-6 text-center text-xs text-[#9CA3AF] bg-[#0B0D11] rounded-xl border border-[#2A2E35]">
                  No courses recorded yet. Current CGPA starts at 0.00 until you calculate courses in Campus Advisor.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#2A2E35] bg-[#0B0D11]">
                  <table className="w-full text-left text-xs text-[#9CA3AF]">
                    <thead className="bg-[#141821] text-white text-[11px] uppercase border-b border-[#2A2E35]">
                      <tr>
                        <th className="p-2.5">Code</th>
                        <th className="p-2.5">Title</th>
                        <th className="p-2.5">Units</th>
                        <th className="p-2.5">Grade</th>
                        <th className="p-2.5">Semester</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#2A2E35]">
                      {user.academicProgress.map((c, i) => (
                        <tr key={i}>
                          <td className="p-2.5 font-mono text-white font-bold">{c.courseCode}</td>
                          <td className="p-2.5">{c.courseTitle}</td>
                          <td className="p-2.5 font-mono">{c.creditUnits}</td>
                          <td className="p-2.5 font-mono font-bold text-[#F5C518]">{c.grade}</td>
                          <td className="p-2.5">{c.semester}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'timeline' && (
            <div className="space-y-2.5">
              {activityLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#9CA3AF] bg-[#0B0D11] rounded-xl border border-[#2A2E35]">
                  No activity logged yet.
                </div>
              ) : (
                activityLogs.map((log) => (
                  <div key={log.id} className="p-3 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex items-start gap-3">
                    <History className="w-4 h-4 text-[#F5C518] shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{log.action}</span>
                        <span className="text-[10px] font-mono text-[#9CA3AF]">
                          {new Date(log.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-[#9CA3AF] mt-0.5">{log.details}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {activeTab === 'privacy' && (
            <div className="space-y-4">
              {statusMessage && (
                <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
                  {statusMessage}
                </div>
              )}

              <div className="p-4 rounded-2xl bg-[#0B0D11] border border-[#2A2E35] space-y-3">
                <h4 className="text-xs font-bold text-[#F5C518] uppercase tracking-wider">Privacy Controls</h4>

                <label className="flex items-center justify-between text-xs cursor-pointer gap-3">
                  <span>Strict Local-Only AI Mode (blocks all external cloud requests)</span>
                  <input
                    type="checkbox"
                    checked={Boolean(privacy.localOnlyMode)}
                    onChange={(e) =>
                      updatePrivacy({
                        localOnlyMode: e.target.checked,
                        externalAiConsent: e.target.checked ? false : privacy.externalAiConsent,
                      })
                    }
                    className="accent-[#F5C518] w-4 h-4"
                  />
                </label>

                <label className="flex items-center justify-between text-xs cursor-pointer gap-3">
                  <span>Allow External AI Cloud (Gemini) when Local AI is offline</span>
                  <input
                    type="checkbox"
                    disabled={Boolean(privacy.localOnlyMode)}
                    checked={!privacy.localOnlyMode && privacy.externalAiConsent}
                    onChange={(e) => updatePrivacy({ externalAiConsent: e.target.checked })}
                    className="accent-[#F5C518] w-4 h-4 disabled:opacity-40"
                  />
                </label>

                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span>Allow Friends to Send Locate-a-Friend Requests</span>
                  <input
                    type="checkbox"
                    checked={privacy.allowLocationRequests}
                    onChange={(e) => updatePrivacy({ allowLocationRequests: e.target.checked })}
                    className="accent-[#F5C518] w-4 h-4"
                  />
                </label>

                <div className="flex items-center justify-between text-xs">
                  <span>Default Location Sharing Precision</span>
                  <select
                    value={privacy.locationPrecision}
                    onChange={(e) => updatePrivacy({ locationPrecision: e.target.value as 'precise' | 'approximate' })}
                    className="bg-[#141821] border border-[#2A2E35] rounded-lg px-2.5 py-1 text-white text-xs"
                  >
                    <option value="approximate">Approximate (~150m area)</option>
                    <option value="precise">Precise Pin</option>
                  </select>
                </div>

                <label className="flex items-center justify-between text-xs cursor-pointer">
                  <span>Show Email on Campus Directory</span>
                  <input
                    type="checkbox"
                    checked={privacy.showEmailPublicly}
                    onChange={(e) => updatePrivacy({ showEmailPublicly: e.target.checked })}
                    className="accent-[#F5C518] w-4 h-4"
                  />
                </label>
              </div>

              <div className="p-4 rounded-2xl bg-[#0B0D11] border border-[#2A2E35] space-y-2 text-[11px] text-[#9CA3AF]">
                <div className="font-bold text-white text-xs">Local Data Retention & Cloud Disclosure</div>
                <p className="leading-relaxed">
                  Uploaded study notes, quiz progress, therapy messages, and AI engine settings are stored locally in browser IndexedDB for offline access. Auth tokens remain strictly in page memory and are never written to browser storage. Prompts never leave your device unless External AI Consent is explicitly enabled and Local-Only Mode is off.
                </p>
              </div>

              <div className="p-4 rounded-2xl bg-[#0B0D11] border border-[#2A2E35] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-white">Export My Personal Data</h4>
                  <p className="text-[11px] text-[#9CA3AF]">
                    Download a portable JSON archive of your profile, complaints, help desk threads, and activity history.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportData}
                  className="px-4 py-2 rounded-xl bg-[#1E2330] border border-[#2A2E35] hover:border-[#F5C518] text-xs font-bold text-[#F5C518] flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export JSON
                </button>
              </div>

              <div className="p-4 rounded-2xl bg-[#0B0D11] border border-[#2A2E35] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-white">Clear Locally Stored Data</h4>
                  <p className="text-[11px] text-[#9CA3AF]">
                    Purges local IndexedDB study notes, quiz cache, therapy chats, and AI preferences on this device.
                  </p>
                </div>
                {confirmClearLocal ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClearLocalData}
                      className="px-3 py-1.5 rounded-xl bg-amber-500 text-[#0B0D11] text-xs font-bold cursor-pointer"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearLocal(false)}
                      className="px-3 py-1.5 rounded-xl bg-[#2A2E35] text-white text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearLocal(true)}
                    className="px-4 py-2 rounded-xl bg-[#1E2330] border border-[#2A2E35] hover:border-amber-400 text-xs font-bold text-amber-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Clear Local Data
                  </button>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-red-500/5 border border-red-500/25 space-y-2.5">
                <div className="flex items-center gap-2 text-red-400 text-xs font-bold">
                  <AlertTriangle className="w-4 h-4" />
                  Delete Account & Location Data
                </div>
                <p className="text-[11px] text-[#9CA3AF]">
                  Type <strong className="text-white font-mono">DELETE</strong> below to permanently remove your account, terminate all active Locate-a-Friend sessions, and purge saved location descriptions.
                </p>
                <div className="flex gap-2">
                  <input
                    value={deleteConfirmText}
                    onChange={(e) => setDeleteConfirmText(e.target.value)}
                    placeholder="Type DELETE to confirm"
                    className="flex-1 bg-[#0B0D11] border border-[#2A2E35] rounded-xl px-3 py-1.5 text-xs text-white font-mono"
                  />
                  <button
                    type="button"
                    disabled={deleteConfirmText !== 'DELETE'}
                    onClick={handleDeleteAccount}
                    className="px-4 py-1.5 rounded-xl bg-red-600 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="p-3.5 rounded-xl bg-[#0B0D11] border border-[#2A2E35] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF]">
            <span className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#F5C518]" />
              Registered: <strong className="text-white">{new Date(user.createdAt || Date.now()).toLocaleDateString()}</strong>
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#F5C518]" />
              Last Login: <strong className="text-white">{new Date(user.lastLogin || Date.now()).toLocaleString()}</strong>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
