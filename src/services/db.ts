import { openDB, DBSchema, IDBPDatabase } from 'idb';
import type {
  UserProfile,
  LectureNote,
  QuizResult,
  ComplaintTicket,
  CVData,
  TherapyMessage,
  RewardPerk,
  Announcement,
  SystemLog,
  KnowledgeDocument,
  KnowledgeSearchResult,
  UserActivityLog,
  University,
  CampusLocation,
  CampusEvent,
  MarketplaceListing,
  HelpDeskRequest,
  NotificationItem,
  StudyGoal,
  RevisionSlot,
  SyncQueueItem,
  DocumentChunk,
  DocumentPageInput,
  RetrievalResult,
} from '../types';
import {
  chunkDocumentText,
  computeContentFingerprint,
  retrieveGroundedChunks,
} from '../../packages/campus-ai-core/src/index.ts';
import {
  DEFAULT_UNIVERSITIES,
  CAMPUS_BUILDINGS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_EVENTS,
  INITIAL_COMPLAINTS,
  INITIAL_MARKETPLACE,
  INITIAL_CV,
} from '../data/mockData';
import { INITIAL_ABU_KNOWLEDGE, ABU_UNIVERSITY_ID } from '../data/abuKnowledgeData';
import {
  apiFetch,
  getAuthToken,
  setAuthToken,
  getActiveUniversityId,
  setActiveUniversityId,
} from './apiClient';

interface SavedPlacesRecord {
  userId: string;
  favourites: string[];
  recentIds: string[];
}

interface CampusDBSchema extends DBSchema {
  userProfile: { key: string; value: UserProfile };
  users: { key: string; value: UserProfile };
  lectureNotes: { key: string; value: LectureNote };
  quizResults: { key: string; value: QuizResult };
  complaints: { key: string; value: ComplaintTicket };
  cvData: { key: string; value: CVData };
  therapyMessages: { key: string; value: TherapyMessage };
  redeemedPerks: { key: string; value: RewardPerk };
  announcements: { key: string; value: Announcement };
  systemLogs: { key: string; value: SystemLog };
  knowledgeBase: { key: string; value: KnowledgeDocument };
  knowledgeChunks: { key: string; value: DocumentChunk };
  activityLogs: { key: string; value: UserActivityLog };
  universities: { key: string; value: University };
  campusLocations: { key: string; value: CampusLocation };
  events: { key: string; value: CampusEvent };
  marketplace: { key: string; value: MarketplaceListing };
  helpDesk: { key: string; value: HelpDeskRequest };
  notifications: { key: string; value: NotificationItem };
  studyGoals: { key: string; value: StudyGoal };
  revisionSlots: { key: string; value: RevisionSlot };
  syncQueue: { key: string; value: SyncQueueItem };
  savedPlaces: { key: string; value: SavedPlacesRecord };
}

const DB_NAME = 'CampusEcosystemDB';
const DB_VERSION = 6;

let dbPromise: Promise<IDBPDatabase<CampusDBSchema>> | null = null;

export function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<CampusDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const keyPathStores: Array<keyof CampusDBSchema> = [
          'users',
          'lectureNotes',
          'quizResults',
          'complaints',
          'therapyMessages',
          'redeemedPerks',
          'announcements',
          'systemLogs',
          'knowledgeBase',
          'knowledgeChunks',
          'activityLogs',
          'universities',
          'campusLocations',
          'events',
          'marketplace',
          'helpDesk',
          'notifications',
          'studyGoals',
          'revisionSlots',
          'syncQueue',
        ];
        if (!db.objectStoreNames.contains('userProfile')) {
          db.createObjectStore('userProfile');
        }
        if (!db.objectStoreNames.contains('cvData')) {
          db.createObjectStore('cvData');
        }
        if (!db.objectStoreNames.contains('savedPlaces')) {
          db.createObjectStore('savedPlaces', { keyPath: 'userId' });
        }
        for (const name of keyPathStores) {
          if (!db.objectStoreNames.contains(name as any)) {
            db.createObjectStore(name as any, { keyPath: 'id' });
          }
        }
      },
    });
  }
  return dbPromise;
}

// =========================================================================
// OFFLINE SYNC QUEUE
// =========================================================================
export async function enqueueSync(item: Omit<SyncQueueItem, 'id' | 'attempts' | 'createdAt'>): Promise<void> {
  const db = await getDB();
  const entry: SyncQueueItem = {
    ...item,
    id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    attempts: 0,
    createdAt: new Date().toISOString(),
  };
  await db.put('syncQueue', entry);
}

export async function getPendingSyncCount(): Promise<number> {
  const db = await getDB();
  const all = await db.getAll('syncQueue');
  return all.length;
}

export async function processSyncQueue(): Promise<{ synced: number; failed: number }> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, failed: 0 };
  }
  const token = getAuthToken();
  if (!token) {
    return { synced: 0, failed: 0 };
  }
  const db = await getDB();
  const items = (await db.getAll('syncQueue')).sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  let synced = 0;
  let failed = 0;

  for (const item of items) {
    try {
      await apiFetch(item.endpoint, {
        method: item.method,
        body: item.body ? JSON.stringify(item.body) : undefined,
      });
      await db.delete('syncQueue', item.id);
      synced += 1;
    } catch (err: any) {
      item.attempts += 1;
      item.lastError = err?.message || 'Sync failed';
      if (item.attempts >= 5 || (err?.status >= 400 && err?.status < 500)) {
        // Drop permanent client errors or exhausted retries so queue does not wedge
        await db.delete('syncQueue', item.id);
      } else {
        await db.put('syncQueue', item);
      }
      failed += 1;
    }
  }

  return { synced, failed };
}

// =========================================================================
// INITIAL SEEDING & SERVER HYDRATION
// =========================================================================
export async function seedInitialData() {
  const db = await getDB();

  // Seed default pilot university (ABU Zaria) if none stored locally
  const existingUnis = await db.getAll('universities');
  if (existingUnis.length === 0) {
    for (const u of DEFAULT_UNIVERSITIES) {
      await db.put('universities', u);
    }
  }

  // Seed ABU campus locations locally if empty
  const existingLocs = await db.getAll('campusLocations');
  if (existingLocs.length === 0) {
    for (const b of CAMPUS_BUILDINGS) {
      await db.put('campusLocations', {
        ...b,
        universityId: b.universityId || ABU_UNIVERSITY_ID,
        latitude: b.latitude ?? b.coordinates[0],
        longitude: b.longitude ?? b.coordinates[1],
      });
    }
  }

  // Seed ABU knowledge base locally if empty
  const existingKB = await db.getAll('knowledgeBase');
  if (existingKB.length === 0) {
    for (const doc of INITIAL_ABU_KNOWLEDGE) {
      await db.put('knowledgeBase', doc);
    }
  }

  // Seed announcements/events/marketplace/complaints if empty
  if ((await db.getAll('announcements')).length === 0) {
    for (const a of INITIAL_ANNOUNCEMENTS) await db.put('announcements', a);
  }
  if ((await db.getAll('events')).length === 0) {
    for (const e of INITIAL_EVENTS) await db.put('events', e);
  }
  if ((await db.getAll('marketplace')).length === 0) {
    for (const m of INITIAL_MARKETPLACE) await db.put('marketplace', m);
  }
  if ((await db.getAll('complaints')).length === 0) {
    for (const c of INITIAL_COMPLAINTS) await db.put('complaints', c);
  }

  // Strip any legacy insecure plaintext password fields from cached IndexedDB users
  const allUsers = await db.getAll('users');
  for (const u of allUsers) {
    if ('password' in (u as any)) {
      const cleaned: any = { ...u };
      delete cleaned.password;
      await db.put('users', cleaned);
    }
  }

  // Background refresh from server when online
  if (typeof navigator === 'undefined' || navigator.onLine) {
    syncCampusDataFromServer().catch(() => {});
  }
}

export async function syncCampusDataFromServer(explicitUniId?: string): Promise<void> {
  const db = await getDB();
  const uniId = explicitUniId || getActiveUniversityId();

  try {
    const unisRes = await apiFetch<{ universities: University[] }>('/api/universities');
    if (Array.isArray(unisRes.universities) && unisRes.universities.length > 0) {
      for (const u of unisRes.universities) await db.put('universities', u);
    }
  } catch {
    // offline
  }

  const q = `?universityId=${encodeURIComponent(uniId)}`;
  await Promise.allSettled([
    apiFetch<{ locations: CampusLocation[] }>(`/api/campus-locations${q}`).then(async (r) => {
      if (Array.isArray(r.locations)) {
        for (const loc of r.locations) await db.put('campusLocations', loc);
      }
    }),
    apiFetch<{ documents: KnowledgeDocument[] }>(`/api/knowledge${q}`).then(async (r) => {
      if (Array.isArray(r.documents)) {
        for (const doc of r.documents) await db.put('knowledgeBase', doc);
      }
    }),
    apiFetch<{ announcements: Announcement[] }>(`/api/announcements${q}`).then(async (r) => {
      if (Array.isArray(r.announcements)) {
        for (const ann of r.announcements) await db.put('announcements', ann);
      }
    }),
    apiFetch<{ events: CampusEvent[] }>(`/api/events${q}`).then(async (r) => {
      if (Array.isArray(r.events)) {
        for (const evt of r.events) await db.put('events', evt);
      }
    }),
    apiFetch<{ complaints: ComplaintTicket[] }>(`/api/complaints${q}`).then(async (r) => {
      if (Array.isArray(r.complaints)) {
        for (const c of r.complaints) await db.put('complaints', c);
      }
    }),
    apiFetch<{ listings: MarketplaceListing[] }>(`/api/marketplace${q}`).then(async (r) => {
      if (Array.isArray(r.listings)) {
        for (const m of r.listings) await db.put('marketplace', m);
      }
    }),
  ]);
}

export async function performFullSystemReset(): Promise<void> {
  const db = await getDB();
  await db.clear('lectureNotes');
  await db.clear('quizResults');
  await db.clear('complaints');
  await db.clear('cvData');
  await db.clear('redeemedPerks');
  await db.clear('announcements');
  await db.clear('systemLogs');
  await db.clear('activityLogs');
  await db.clear('syncQueue');
  await seedInitialData();
}

// =========================================================================
// AUTH & USER PROFILE
// =========================================================================

export async function registerStudent(
  fullName: string,
  regNumber: string,
  password: string,
  extra?: {
    universityId?: string;
    email?: string;
    faculty?: string;
    department?: string;
    major?: string;
    year?: string;
    role?: 'student' | 'lecturer';
    externalAiConsent?: boolean;
  }
): Promise<UserProfile> {
  const universityId = extra?.universityId || getActiveUniversityId();
  const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      fullName,
      regNumber,
      password,
      universityId,
      email: extra?.email,
      faculty: extra?.faculty,
      department: extra?.department,
      major: extra?.major,
      year: extra?.year,
      role: extra?.role || 'student',
      externalAiConsent: extra?.externalAiConsent ?? false,
    }),
  });

  setAuthToken(res.token);
  setActiveUniversityId(res.user.universityId);

  const db = await getDB();
  await db.put('users', res.user);
  await db.put('userProfile', res.user, 'current');
  localStorage.setItem('campus_active_user_id', res.user.id);
  await recordUserActivity(res.user.id, 'Account Registered', `Registered at ${res.user.universityId} (${res.user.regNumber})`);
  await syncCampusDataFromServer(res.user.universityId);
  return res.user;
}

export async function loginUser(
  regNumber: string,
  password: string,
  universityId?: string
): Promise<UserProfile> {
  const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ regNumber, password, universityId }),
  });

  setAuthToken(res.token);
  setActiveUniversityId(res.user.universityId);

  const db = await getDB();
  await db.put('users', res.user);
  await db.put('userProfile', res.user, 'current');
  localStorage.setItem('campus_active_user_id', res.user.id);

  await recordUserActivity(res.user.id, 'Logged In', `Signed into ${res.user.universityId} as ${res.user.role}`);
  await processSyncQueue();
  await syncCampusDataFromServer(res.user.universityId);
  return res.user;
}

export async function registerStaff(
  fullName: string,
  staffId: string,
  password: string,
  universityId?: string,
  email?: string
): Promise<UserProfile> {
  const res = await apiFetch<{ user: UserProfile }>('/api/auth/register-staff', {
    method: 'POST',
    body: JSON.stringify({
      fullName,
      staffId,
      password,
      universityId: universityId || getActiveUniversityId(),
      email,
    }),
  });
  return res.user;
}

export async function logoutUser(): Promise<void> {
  setAuthToken(null);
  const db = await getDB();
  await db.delete('userProfile', 'current');
  localStorage.removeItem('campus_active_user_id');
}

export async function getUserProfile(): Promise<UserProfile | null> {
  const token = getAuthToken();
  const db = await getDB();

  if (token && (typeof navigator === 'undefined' || navigator.onLine)) {
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/auth/me');
      if (res.user) {
        await db.put('users', res.user);
        await db.put('userProfile', res.user, 'current');
        setActiveUniversityId(res.user.universityId);
        return res.user;
      }
    } catch (err: any) {
      if (err?.status === 401) {
        setAuthToken(null);
        await db.delete('userProfile', 'current');
        localStorage.removeItem('campus_active_user_id');
        return null;
      }
    }
  }

  const user = await db.get('userProfile', 'current');
  if (user) return user;

  const activeId = localStorage.getItem('campus_active_user_id');
  if (activeId) {
    const fetched = await db.get('users', activeId);
    if (fetched) return fetched;
  }
  return null;
}

export async function updateUserProfile(user: UserProfile): Promise<UserProfile> {
  const db = await getDB();
  const sanitized = { ...user } as any;
  delete sanitized.password;

  await db.put('users', sanitized);
  await db.put('userProfile', sanitized, 'current');

  if (getAuthToken()) {
    const payload = {
      name: sanitized.name,
      email: sanitized.email,
      faculty: sanitized.faculty,
      department: sanitized.department,
      major: sanitized.major,
      year: sanitized.year,
      bio: sanitized.bio,
      skills: sanitized.skills,
      interests: sanitized.interests,
      privacySettings: sanitized.privacySettings,
      notificationPrefs: sanitized.notificationPrefs,
      points: sanitized.points,
      streakDays: sanitized.streakDays,
      experience: sanitized.experience,
      level: sanitized.level,
      quizzesCompleted: sanitized.quizzesCompleted,
      quizzesAttempted: sanitized.quizzesAttempted,
      quizCorrectAnswers: sanitized.quizCorrectAnswers,
      quizWrongAnswers: sanitized.quizWrongAnswers,
      highestQuizScore: sanitized.highestQuizScore,
      lowestQuizScore: sanitized.lowestQuizScore,
      quizAccuracy: sanitized.quizAccuracy,
      totalUploads: sanitized.totalUploads,
      pdfStudiedCount: sanitized.pdfStudiedCount,
      studySessionsCount: sanitized.studySessionsCount,
      aiStudySessionsCount: sanitized.aiStudySessionsCount,
      complaintsFiled: sanitized.complaintsFiled,
      complaintsResolved: sanitized.complaintsResolved,
      complaintsPending: sanitized.complaintsPending,
      careerDocsGenerated: sanitized.careerDocsGenerated,
      coverLettersGenerated: sanitized.coverLettersGenerated,
      roadmapsViewed: sanitized.roadmapsViewed,
      therapySessionsCount: sanitized.therapySessionsCount,
      cgpaSessions: sanitized.cgpaSessions,
      buildingsVisitedCount: sanitized.buildingsVisitedCount,
      directionsRequestedCount: sanitized.directionsRequestedCount,
      navigatorSearches: sanitized.navigatorSearches,
      mapInteractionsCount: sanitized.mapInteractionsCount,
      cgpa: sanitized.cgpa,
      targetCgpa: sanitized.targetCgpa,
      completedCredits: sanitized.completedCredits,
      remainingCredits: sanitized.remainingCredits,
      completedSemesters: sanitized.completedSemesters,
      completedCoursesCount: sanitized.completedCoursesCount,
      totalCreditUnits: sanitized.totalCreditUnits,
      totalGradePoints: sanitized.totalGradePoints,
      cgpaHistory: sanitized.cgpaHistory,
      academicProgress: sanitized.academicProgress,
      unlockedBadges: sanitized.unlockedBadges,
      rank: sanitized.rank,
      lastActivityDate: sanitized.lastActivityDate,
    };

    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/users/me', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      await db.put('users', res.user);
      await db.put('userProfile', res.user, 'current');
      return res.user;
    } catch {
      await enqueueSync({
        method: 'PATCH',
        endpoint: '/api/users/me',
        body: payload,
        entityType: 'user',
        entityId: sanitized.id,
        clientUpdatedAt: new Date().toISOString(),
      });
    }
  }

  return sanitized;
}

export async function getAllUsers(): Promise<UserProfile[]> {
  if (getAuthToken()) {
    try {
      const res = await apiFetch<{ users: UserProfile[] }>('/api/admin/users');
      const db = await getDB();
      for (const u of res.users) await db.put('users', u);
      return res.users;
    } catch {
      // Fallback to local tenant cache
    }
  }
  const db = await getDB();
  const uniId = getActiveUniversityId();
  return (await db.getAll('users')).filter((u) => !u.universityId || u.universityId === uniId);
}

export async function deleteUser(userId: string): Promise<void> {
  if (getAuthToken()) {
    await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
  }
  const db = await getDB();
  await db.delete('users', userId);
}

export async function toggleUserStatus(userId: string): Promise<UserProfile | null> {
  if (getAuthToken()) {
    const res = await apiFetch<{ user: UserProfile }>(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
    });
    const db = await getDB();
    await db.put('users', res.user);
    return res.user;
  }
  const db = await getDB();
  const user = await db.get('users', userId);
  if (!user) return null;
  user.status = user.status === 'pending_approval' ? 'active' : user.status === 'active' ? 'suspended' : 'active';
  await db.put('users', user);
  return user;
}

export async function resetUserProgress(userId: string): Promise<UserProfile | null> {
  return resetStudentAllStats(userId);
}

// =========================================================================
// LEVEL, STREAK, BADGES & ACTIVITY TRACKING
// =========================================================================
export function calculateLevelAndRank(xp: number): { level: number; rank: string } {
  if (xp >= 3500) return { level: 7, rank: 'Grandmaster Scholar' };
  if (xp >= 2000) return { level: 6, rank: 'Master Scholar' };
  if (xp >= 1000) return { level: 5, rank: 'Campus Expert' };
  if (xp >= 500) return { level: 4, rank: 'Academic Scholar' };
  if (xp >= 250) return { level: 3, rank: 'Campus Explorer' };
  if (xp >= 100) return { level: 2, rank: 'Active Learner' };
  return { level: 1, rank: 'Beginner' };
}

export function updateStreak(
  lastDateStr: string | undefined,
  currentStreak: number
): { streakDays: number; lastActivityDate: string } {
  const todayStr = new Date().toISOString().split('T')[0];
  if (!lastDateStr) return { streakDays: 1, lastActivityDate: todayStr };

  const lastDate = new Date(lastDateStr);
  const todayDate = new Date(todayStr);
  const diffDays = Math.round((todayDate.getTime() - lastDate.getTime()) / (1000 * 3600 * 24));

  if (diffDays === 0) return { streakDays: Math.max(1, currentStreak), lastActivityDate: todayStr };
  if (diffDays === 1) return { streakDays: Math.max(1, currentStreak) + 1, lastActivityDate: todayStr };
  return { streakDays: 1, lastActivityDate: todayStr };
}

export function checkBadgesToUnlock(user: UserProfile): string[] {
  const currentBadges = new Set(user.unlockedBadges || []);
  if (user.quizzesCompleted >= 1) currentBadges.add('First Quiz Completed');
  if (user.quizzesCompleted >= 5 && (user.quizAccuracy || 0) >= 80) currentBadges.add('Quiz Master');
  if (user.streakDays >= 7) currentBadges.add('7-Day Learning Streak');
  if (user.points >= 100) currentBadges.add('100 Reward Points Earned');
  if (user.complaintsFiled >= 1) currentBadges.add('Campus Protector');
  if (user.careerDocsGenerated >= 1) currentBadges.add('Career Ready');
  if ((user.aiStudySessionsCount || 0) >= 1 || (user.therapySessionsCount || 0) >= 1) currentBadges.add('AI Pioneer');
  if (user.navigatorSearches >= 5) currentBadges.add('Campus Explorer');
  if (user.level >= 3 || user.cgpa >= 3.5) currentBadges.add('Academic Achiever');
  if (user.experience >= 500) currentBadges.add('Research Scholar');
  return Array.from(currentBadges);
}

export async function recordUserActivity(
  userId: string,
  action: string,
  details: string,
  statUpdates?: Partial<UserProfile>,
  pointsDelta: number = 0,
  xpDelta: number = 0
): Promise<UserProfile | null> {
  const db = await getDB();
  let user = await db.get('users', userId);
  if (!user) {
    const current = await db.get('userProfile', 'current');
    if (current && current.id === userId) user = current;
  }
  if (!user) return null;

  const { streakDays, lastActivityDate } = updateStreak(user.lastActivityDate, user.streakDays || 0);
  const newXp = Math.max(0, (user.experience || 0) + xpDelta);
  const newPoints = Math.max(0, (user.points || 0) + pointsDelta);
  const { level, rank } = calculateLevelAndRank(newXp);

  const updatedUser: UserProfile = {
    ...user,
    ...statUpdates,
    points: newPoints,
    experience: newXp,
    level,
    rank,
    streakDays,
    lastActivityDate,
  };
  updatedUser.unlockedBadges = checkBadgesToUnlock(updatedUser);

  await db.put('users', updatedUser);
  const currentUser = await db.get('userProfile', 'current');
  if (currentUser && currentUser.id === userId) {
    await db.put('userProfile', updatedUser, 'current');
    // Best-effort sync to server for authenticated active user
    if (getAuthToken()) {
      updateUserProfile(updatedUser).catch(() => {});
    }
  }

  const log: UserActivityLog = {
    id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    userId,
    action,
    details,
    timestamp: new Date().toISOString(),
  };
  await db.put('activityLogs', log);

  return updatedUser;
}

export async function getUserActivityLogs(userId: string): Promise<UserActivityLog[]> {
  const db = await getDB();
  const logs = await db.getAll('activityLogs');
  return logs
    .filter((l) => l.userId === userId)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

// =========================================================================
// CGPA & ADMIN RESET FUNCTIONS
// =========================================================================
export async function resetStudentCgpa(userId: string, adminName: string = 'Administrator'): Promise<UserProfile | null> {
  if (getAuthToken()) {
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/reset-cgpa`, { method: 'POST' });
    } catch {
      // continue local update
    }
  }
  const db = await getDB();
  const user = await db.get('users', userId);
  if (!user) return null;

  user.cgpa = 0.0;
  user.targetCgpa = 0.0;
  user.completedSemesters = 0;
  user.completedCoursesCount = 0;
  user.totalCreditUnits = 0;
  user.totalGradePoints = 0;
  user.completedCredits = 0;
  user.remainingCredits = 120;
  user.cgpaHistory = [];
  user.academicProgress = [];

  await db.put('users', user);
  const currentUser = await db.get('userProfile', 'current');
  if (currentUser && currentUser.id === userId) {
    await db.put('userProfile', user, 'current');
  }

  await addSystemLog('CGPA_RESET', `CGPA reset to 0.00 for ${user.name} (${user.regNumber}) by ${adminName}`, adminName);
  await recordUserActivity(userId, 'CGPA Data Reset', `Academic CGPA history reset by ${adminName}`);
  return user;
}

export async function resetMultipleStudentsCgpa(userIds: string[], adminName: string = 'Administrator'): Promise<void> {
  for (const id of userIds) {
    await resetStudentCgpa(id, adminName);
  }
}

export async function resetAllStudentsCgpa(adminName: string = 'Administrator'): Promise<void> {
  const allUsers = await getAllUsers();
  for (const u of allUsers) {
    if (u.role === 'student' || !u.role) {
      await resetStudentCgpa(u.id, adminName);
    }
  }
}

export async function resetCampusLeaderboard(adminName: string = 'Administrator'): Promise<void> {
  const db = await getDB();
  const users = await getAllUsers();
  for (const u of users) {
    if (u.role === 'student' || !u.role) {
      u.points = 0;
      u.experience = 0;
      u.level = 1;
      u.streakDays = 0;
      u.quizzesCompleted = 0;
      u.quizAccuracy = 0;
      u.totalUploads = 0;
      u.complaintsFiled = 0;
      u.careerDocsGenerated = 0;
      u.navigatorSearches = 0;
      u.rank = 'Beginner';
      await db.put('users', u);
    }
  }
  await addSystemLog('LEADERBOARD_RESET', `Campus Leaderboard reset by ${adminName}.`);
}

export async function resetStudentAllStats(userId: string, adminName: string = 'Administrator'): Promise<UserProfile | null> {
  const db = await getDB();
  const user = await db.get('users', userId);
  if (!user) return null;

  Object.assign(user, {
    points: 0,
    experience: 0,
    level: 1,
    streakDays: 0,
    quizzesCompleted: 0,
    quizzesAttempted: 0,
    quizCorrectAnswers: 0,
    quizWrongAnswers: 0,
    quizAccuracy: 0,
    highestQuizScore: 0,
    lowestQuizScore: 0,
    totalUploads: 0,
    pdfStudiedCount: 0,
    studySessionsCount: 0,
    aiStudySessionsCount: 0,
    complaintsFiled: 0,
    complaintsResolved: 0,
    complaintsPending: 0,
    careerDocsGenerated: 0,
    coverLettersGenerated: 0,
    roadmapsViewed: 0,
    therapySessionsCount: 0,
    cgpaSessions: 0,
    buildingsVisitedCount: 0,
    directionsRequestedCount: 0,
    navigatorSearches: 0,
    mapInteractionsCount: 0,
    cgpa: 0.0,
    targetCgpa: 0.0,
    completedCredits: 0,
    remainingCredits: 120,
    completedSemesters: 0,
    completedCoursesCount: 0,
    totalCreditUnits: 0,
    totalGradePoints: 0,
    cgpaHistory: [],
    academicProgress: [],
    unlockedBadges: [],
    rank: 'Beginner',
  });

  await db.put('users', user);
  const currentUser = await db.get('userProfile', 'current');
  if (currentUser && currentUser.id === userId) {
    await db.put('userProfile', user, 'current');
  }
  await addSystemLog('STUDENT_STATS_RESET', `Full statistics reset for ${user.name} (${user.regNumber}) by ${adminName}`, adminName);
  return user;
}

export async function adjustStudentPoints(
  userId: string,
  pointsDelta: number,
  reason: string,
  adminName: string = 'Administrator'
): Promise<UserProfile | null> {
  if (getAuthToken()) {
    try {
      await apiFetch(`/api/admin/users/${encodeURIComponent(userId)}/points`, {
        method: 'POST',
        body: JSON.stringify({ pointsDelta, reason }),
      });
    } catch {
      // continue local update
    }
  }
  const actionText = pointsDelta >= 0 ? `Awarded +${pointsDelta} Points` : `Deducted ${Math.abs(pointsDelta)} Points`;
  const updated = await recordUserActivity(userId, 'Admin Point Adjustment', `${actionText} by ${adminName}. Reason: ${reason}`, {}, pointsDelta, 0);
  if (updated) {
    await addSystemLog('POINTS_ADJUSTMENT', `${actionText} for ${updated.name} (${updated.regNumber}). Reason: ${reason}`, adminName);
  }
  return updated;
}

export async function awardStudentBadge(
  userId: string,
  badgeName: string,
  adminName: string = 'Administrator'
): Promise<UserProfile | null> {
  const db = await getDB();
  const user = await db.get('users', userId);
  if (!user) return null;
  const currentBadges = new Set(user.unlockedBadges || []);
  currentBadges.add(badgeName);
  const updated = await recordUserActivity(
    userId,
    'Badge Awarded',
    `Received badge "${badgeName}" from ${adminName}`,
    { unlockedBadges: Array.from(currentBadges) },
    25,
    50
  );
  if (updated) {
    await addSystemLog('BADGE_AWARDED', `Badge "${badgeName}" awarded to ${updated.name} by ${adminName}`, adminName);
  }
  return updated;
}

export async function incrementUserStat(
  userId: string,
  statKey: keyof UserProfile,
  amount: number = 1,
  bonusPoints: number = 0
): Promise<UserProfile> {
  const db = await getDB();
  let user = (await db.get('users', userId)) || (await getUserProfile());
  if (user) {
    const currentValue = (user[statKey] as number) || 0;
    const xpGain = statKey === 'quizzesCompleted' ? 100 : 25;
    const updated = await recordUserActivity(
      user.id,
      `Stat Updated (${String(statKey)})`,
      `Incremented ${String(statKey)} by ${amount}`,
      { [statKey]: currentValue + amount } as Partial<UserProfile>,
      bonusPoints,
      xpGain
    );
    if (updated) return updated;
  }
  return (await getUserProfile()) as UserProfile;
}

export async function addRewardPoints(pointsToAdd: number): Promise<UserProfile> {
  const user = await getUserProfile();
  if (!user) throw new Error('No active user');
  const updated = await recordUserActivity(user.id, 'Points Earned', `Earned ${pointsToAdd} reward points`, {}, pointsToAdd, pointsToAdd);
  return updated || user;
}

// =========================================================================
// LEARN TO EARN: LECTURE NOTES, QUIZZES, STUDY GOALS & REVISION TIMETABLE
// =========================================================================
export async function getAllLectureNotes(): Promise<LectureNote[]> {
  const db = await getDB();
  return db.getAll('lectureNotes');
}

export async function saveLectureNote(note: LectureNote): Promise<void> {
  const db = await getDB();
  await db.put('lectureNotes', { ...note, universityId: note.universityId || getActiveUniversityId() });
  const currentUser = await getUserProfile();
  if (currentUser) {
    await incrementUserStat(currentUser.id, 'totalUploads', 1);
  }
}

export async function saveQuizResult(result: QuizResult): Promise<void> {
  const db = await getDB();
  await db.put('quizResults', result);
  const user = await getUserProfile();
  if (!user) return;
  const allResults = await getAllQuizResults();
  const totalScorePct = allResults.reduce((acc, r) => acc + (r.score / Math.max(1, r.totalQuestions)) * 100, 0);
  const avgAccuracy = Math.round(totalScorePct / (allResults.length || 1));

  await recordUserActivity(
    user.id,
    'Completed Quiz',
    `Completed "${result.quizTitle}" (${result.score}/${result.totalQuestions})`,
    {
      quizzesCompleted: (user.quizzesCompleted || 0) + 1,
      quizAccuracy: avgAccuracy,
    },
    result.pointsEarned,
    100
  );
}

export async function getAllQuizResults(): Promise<QuizResult[]> {
  const db = await getDB();
  return db.getAll('quizResults');
}

export async function getStudyGoals(): Promise<StudyGoal[]> {
  const db = await getDB();
  return db.getAll('studyGoals');
}

export async function saveStudyGoal(goal: StudyGoal): Promise<void> {
  const db = await getDB();
  await db.put('studyGoals', goal);
}

export async function deleteStudyGoal(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('studyGoals', id);
}

export async function getRevisionSlots(): Promise<RevisionSlot[]> {
  const db = await getDB();
  return db.getAll('revisionSlots');
}

export async function saveRevisionSlot(slot: RevisionSlot): Promise<void> {
  const db = await getDB();
  await db.put('revisionSlots', slot);
}

export async function deleteRevisionSlot(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('revisionSlots', id);
}

// =========================================================================
// COMPLAINTS (CAMPUS PULSE)
// =========================================================================
export async function getAllComplaints(): Promise<ComplaintTicket[]> {
  const db = await getDB();
  const uniId = getActiveUniversityId();
  const list = (await db.getAll('complaints')).filter((c) => !c.universityId || c.universityId === uniId);
  return list.sort((a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime());
}

export async function saveComplaintTicket(ticket: ComplaintTicket): Promise<void> {
  const db = await getDB();
  const uniId = ticket.universityId || getActiveUniversityId();
  let saved: ComplaintTicket = { ...ticket, universityId: uniId };

  if (getAuthToken()) {
    try {
      const res = await apiFetch<{ complaint: ComplaintTicket }>('/api/complaints', {
        method: 'POST',
        body: JSON.stringify(saved),
      });
      saved = res.complaint;
    } catch {
      await enqueueSync({
        method: 'POST',
        endpoint: '/api/complaints',
        body: saved,
        entityType: 'complaint',
        entityId: saved.id,
        clientUpdatedAt: new Date().toISOString(),
      });
    }
  }
  await db.put('complaints', saved);
}

export async function updateComplaintStatus(
  id: string,
  status: ComplaintTicket['status'],
  adminNotes?: string
): Promise<void> {
  if (getAuthToken()) {
    try {
      await apiFetch(`/api/complaints/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminNotes }),
      });
    } catch {
      // queued or local fallback
    }
  }
  const db = await getDB();
  const ticket = await db.get('complaints', id);
  if (ticket) {
    ticket.status = status;
    ticket.updatedAt = new Date().toISOString();
    if (adminNotes) ticket.adminNotes = adminNotes;
    await db.put('complaints', ticket);
  }
}

export async function toggleUpvoteComplaint(id: string): Promise<ComplaintTicket | null> {
  const db = await getDB();
  const ticket = await db.get('complaints', id);
  if (!ticket) return null;
  ticket.hasUpvoted = !ticket.hasUpvoted;
  const delta = ticket.hasUpvoted ? 1 : -1;
  ticket.upvotes = Math.max(0, ticket.upvotes + delta);
  await db.put('complaints', ticket);

  if (getAuthToken()) {
    apiFetch(`/api/complaints/${encodeURIComponent(id)}/upvote`, {
      method: 'POST',
      body: JSON.stringify({ delta }),
    }).catch(() => {});
  }
  return ticket;
}

// =========================================================================
// CV, THERAPY & PERKS
// =========================================================================
export async function getCVData(): Promise<CVData> {
  const db = await getDB();
  const cv = await db.get('cvData', 'current');
  return cv || INITIAL_CV;
}

export async function saveCVData(cv: CVData): Promise<void> {
  const db = await getDB();
  await db.put('cvData', cv, 'current');
  const currentUser = await getUserProfile();
  if (currentUser) {
    await incrementUserStat(currentUser.id, 'careerDocsGenerated', 1);
  }
}

export async function getTherapyMessages(): Promise<TherapyMessage[]> {
  const db = await getDB();
  const list = await db.getAll('therapyMessages');
  if (list.length === 0) {
    const welcome: TherapyMessage = {
      id: 'welcome-1',
      sender: 'ai',
      text: "Hello! I'm Therapy Talks, your supportive campus wellness companion. How are you feeling about your studies or campus life today?",
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      sentiment: 'encouraging',
    };
    await db.put('therapyMessages', welcome);
    return [welcome];
  }
  return list;
}

export async function saveTherapyMessage(msg: TherapyMessage): Promise<void> {
  const db = await getDB();
  await db.put('therapyMessages', msg);
}

export async function getRedeemedPerks(): Promise<RewardPerk[]> {
  const db = await getDB();
  return db.getAll('redeemedPerks');
}

export async function redeemPerk(perk: RewardPerk): Promise<boolean> {
  const user = await getUserProfile();
  if (!user || user.points < perk.pointsCost) return false;

  const db = await getDB();
  await db.put('redeemedPerks', { ...perk, redeemed: true });
  await recordUserActivity(user.id, 'Redeemed Perk', `Redeemed "${perk.title}" (${perk.pointsCost} PTS)`, {}, -perk.pointsCost, 0);
  await addSystemLog('PERK_REDEEMED', `Redeemed perk: ${perk.title}`, user.regNumber);
  return true;
}

// =========================================================================
// ANNOUNCEMENTS, LOGS, BACKUP
// =========================================================================
export async function getAnnouncements(): Promise<Announcement[]> {
  const db = await getDB();
  const uniId = getActiveUniversityId();
  return (await db.getAll('announcements'))
    .filter((a) => !a.universityId || a.universityId === uniId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function saveAnnouncement(ann: Announcement): Promise<void> {
  const db = await getDB();
  let saved: Announcement = { ...ann, universityId: ann.universityId || getActiveUniversityId() };
  if (getAuthToken()) {
    const res = await apiFetch<{ announcement: Announcement }>('/api/announcements', {
      method: 'POST',
      body: JSON.stringify(saved),
    });
    saved = res.announcement;
  }
  await db.put('announcements', saved);
}

export async function deleteAnnouncement(id: string): Promise<void> {
  if (getAuthToken()) {
    await apiFetch(`/api/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }
  const db = await getDB();
  await db.delete('announcements', id);
}

export async function getSystemLogs(): Promise<SystemLog[]> {
  if (getAuthToken()) {
    try {
      const res = await apiFetch<{ logs: SystemLog[] }>('/api/admin/logs');
      return res.logs;
    } catch {
      // fallback
    }
  }
  const db = await getDB();
  const logs = await db.getAll('systemLogs');
  return logs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

export async function addSystemLog(action: string, details: string, userRegNumber?: string): Promise<void> {
  const db = await getDB();
  const log: SystemLog = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    universityId: getActiveUniversityId(),
    timestamp: new Date().toISOString(),
    action,
    details,
    userRegNumber,
  };
  await db.put('systemLogs', log);
}

export async function exportDatabaseBackup(): Promise<string> {
  const db = await getDB();
  const backup = {
    version: DB_VERSION,
    exportedAt: new Date().toISOString(),
    universities: await db.getAll('universities'),
    campusLocations: await db.getAll('campusLocations'),
    lectureNotes: await db.getAll('lectureNotes'),
    quizResults: await db.getAll('quizResults'),
    complaints: await db.getAll('complaints'),
    announcements: await db.getAll('announcements'),
    events: await db.getAll('events'),
    knowledgeBase: await db.getAll('knowledgeBase'),
  };
  return JSON.stringify(backup, null, 2);
}

export async function importDatabaseBackup(jsonString: string): Promise<boolean> {
  try {
    const data = JSON.parse(jsonString);
    const db = await getDB();
    if (Array.isArray(data.universities)) for (const u of data.universities) await db.put('universities', u);
    if (Array.isArray(data.campusLocations)) for (const l of data.campusLocations) await db.put('campusLocations', l);
    if (Array.isArray(data.lectureNotes)) for (const n of data.lectureNotes) await db.put('lectureNotes', n);
    if (Array.isArray(data.complaints)) for (const c of data.complaints) await db.put('complaints', c);
    if (Array.isArray(data.announcements)) for (const a of data.announcements) await db.put('announcements', a);
    if (Array.isArray(data.events)) for (const e of data.events) await db.put('events', e);
    if (Array.isArray(data.knowledgeBase)) for (const k of data.knowledgeBase) await db.put('knowledgeBase', k);
    await addSystemLog('DATABASE_RESTORED', 'Workspace data restored from JSON backup file.');
    return true;
  } catch (e) {
    console.error('Failed to import backup:', e);
    return false;
  }
}

// =========================================================================
// KNOWLEDGE BASE (TENANT-SCOPED + PROVENANCE)
// =========================================================================
export async function getAllKnowledgeDocs(universityId?: string): Promise<KnowledgeDocument[]> {
  const db = await getDB();
  const uniId = universityId || getActiveUniversityId();
  return (await db.getAll('knowledgeBase')).filter((d) => !d.universityId || d.universityId === uniId);
}

export async function getKnowledgeDocById(id: string): Promise<KnowledgeDocument | undefined> {
  const db = await getDB();
  return db.get('knowledgeBase', id);
}

export async function indexKnowledgeDocumentChunks(
  doc: KnowledgeDocument,
  pages?: DocumentPageInput[]
): Promise<DocumentChunk[]> {
  const db = await getDB();
  const existingChunks = await db.getAll('knowledgeChunks');
  for (const chunk of existingChunks) {
    if (chunk.documentId === doc.id) {
      await db.delete('knowledgeChunks', chunk.id);
    }
  }

  const chunks = chunkDocumentText(doc.content, {
    documentId: doc.id,
    universityId: doc.universityId || getActiveUniversityId(),
    title: doc.title,
    source: doc.source,
    institution: doc.institution,
    academicSession: doc.academicSession,
    reviewStatus: doc.reviewStatus,
    updatedAt: doc.updatedAt,
    pages,
  });

  for (const chunk of chunks) {
    await db.put('knowledgeChunks', chunk);
  }
  return chunks;
}

export async function saveKnowledgeDoc(
  doc: KnowledgeDocument,
  options?: { pages?: DocumentPageInput[]; allowDuplicateUpdate?: boolean }
): Promise<KnowledgeDocument & { duplicateDetected?: boolean }> {
  const db = await getDB();
  const uniId = doc.universityId || getActiveUniversityId();
  const contentHash = doc.contentHash || computeContentFingerprint(doc.content);

  // Duplicate detection across university repository when creating a brand-new record
  const existingDocs = await getAllKnowledgeDocs(uniId);
  const duplicate = existingDocs.find(
    (d) => d.id !== doc.id && (d.contentHash === contentHash || computeContentFingerprint(d.content) === contentHash)
  );
  if (duplicate && !options?.allowDuplicateUpdate) {
    return { ...duplicate, duplicateDetected: true };
  }

  let saved: KnowledgeDocument = {
    ...doc,
    universityId: uniId,
    contentHash,
    pageCount: options?.pages?.length || doc.pageCount || 1,
  };

  if (getAuthToken()) {
    try {
      const res = await apiFetch<{ document: KnowledgeDocument }>('/api/knowledge', {
        method: 'POST',
        body: JSON.stringify(saved),
      });
      saved = { ...res.document, contentHash, pageCount: saved.pageCount };
    } catch {
      // store locally
    }
  }

  const chunks = await indexKnowledgeDocumentChunks(saved, options?.pages);
  saved.chunkCount = chunks.length;
  await db.put('knowledgeBase', saved);
  return saved;
}

export async function updateKnowledgeDocStatus(
  id: string,
  reviewStatus: KnowledgeDocument['reviewStatus']
): Promise<KnowledgeDocument | null> {
  if (getAuthToken()) {
    try {
      const res = await apiFetch<{ document: KnowledgeDocument }>(`/api/knowledge/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ reviewStatus }),
      });
      const db = await getDB();
      await db.put('knowledgeBase', res.document);
      await indexKnowledgeDocumentChunks(res.document);
      return res.document;
    } catch {
      // fall through
    }
  }
  const db = await getDB();
  const doc = await db.get('knowledgeBase', id);
  if (!doc) return null;
  doc.reviewStatus = reviewStatus;
  if (reviewStatus === 'Verified') doc.lastVerifiedAt = new Date().toISOString().split('T')[0];
  doc.updatedAt = new Date().toISOString();
  await db.put('knowledgeBase', doc);
  await indexKnowledgeDocumentChunks(doc);
  return doc;
}

export async function deleteKnowledgeDoc(id: string): Promise<void> {
  if (getAuthToken()) {
    try {
      await apiFetch(`/api/knowledge/${encodeURIComponent(id)}`, { method: 'DELETE' });
    } catch {
      // fall through
    }
  }
  const db = await getDB();
  await db.delete('knowledgeBase', id);
  const existingChunks = await db.getAll('knowledgeChunks');
  for (const chunk of existingChunks) {
    if (chunk.documentId === id) {
      await db.delete('knowledgeChunks', chunk.id);
    }
  }
}

export async function resetKnowledgeBaseToPreset(): Promise<KnowledgeDocument[]> {
  const db = await getDB();
  const all = await db.getAll('knowledgeBase');
  for (const d of all) {
    if (d.universityId === ABU_UNIVERSITY_ID) {
      await db.delete('knowledgeBase', d.id);
    }
  }
  const allChunks = await db.getAll('knowledgeChunks');
  for (const c of allChunks) {
    if (c.universityId === ABU_UNIVERSITY_ID) {
      await db.delete('knowledgeChunks', c.id);
    }
  }
  for (const doc of INITIAL_ABU_KNOWLEDGE) {
    const withHash: KnowledgeDocument = {
      ...doc,
      contentHash: doc.contentHash || computeContentFingerprint(doc.content),
    };
    const chunks = await indexKnowledgeDocumentChunks(withHash);
    withHash.chunkCount = chunks.length;
    await db.put('knowledgeBase', withHash);
  }
  return INITIAL_ABU_KNOWLEDGE;
}

export async function searchKnowledgeDocsWithRag(
  query: string,
  universityId?: string
): Promise<{ results: KnowledgeSearchResult[]; retrieval: RetrievalResult }> {
  const uniId = universityId || getActiveUniversityId();
  const allDocs = await getAllKnowledgeDocs(uniId);
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return {
      results: [],
      retrieval: {
        query: '',
        chunks: [],
        citations: [],
        hasCoverage: false,
        outdatedDocuments: [],
        retrievalMethod: 'none',
      },
    };
  }

  const db = await getDB();
  let chunks = (await db.getAll('knowledgeChunks')).filter((c) => !c.universityId || c.universityId === uniId);

  // Ensure preset or synced documents are indexed into chunks on first search
  const indexedDocIds = new Set(chunks.map((c) => c.documentId));
  for (const doc of allDocs) {
    if (!indexedDocIds.has(doc.id)) {
      const created = await indexKnowledgeDocumentChunks(doc);
      chunks.push(...created);
    }
  }

  const retrieval = retrieveGroundedChunks(cleanQuery, chunks, { topK: 6 });
  const docMap = new Map(allDocs.map((d) => [d.id, d]));

  const seenDocs = new Set<string>();
  const results: KnowledgeSearchResult[] = [];

  for (const citation of retrieval.citations) {
    const doc = docMap.get(citation.documentId);
    if (!doc || seenDocs.has(doc.id)) continue;
    seenDocs.add(doc.id);
    const docCitations = retrieval.citations.filter((c) => c.documentId === doc.id);
    results.push({
      document: doc,
      relevanceScore: citation.score,
      matchingExcerpt: citation.excerpt,
      citations: docCitations,
      retrievalMethod: retrieval.retrievalMethod,
      pageNumber: citation.pageNumber,
    });
  }

  return { results, retrieval };
}

export async function searchKnowledgeDocs(query: string, universityId?: string): Promise<KnowledgeSearchResult[]> {
  const { results } = await searchKnowledgeDocsWithRag(query, universityId);
  return results;
}

export async function clearLocalClientData(): Promise<void> {
  const db = await getDB();
  const storesToClear: Array<keyof CampusDBSchema> = [
    'userProfile',
    'lectureNotes',
    'quizResults',
    'cvData',
    'therapyMessages',
    'redeemedPerks',
    'activityLogs',
    'studyGoals',
    'revisionSlots',
    'syncQueue',
    'savedPlaces',
    'notifications',
  ];
  for (const storeName of storesToClear) {
    await db.clear(storeName as any);
  }
  try {
    localStorage.removeItem('campus_ai_config');
  } catch {
    // ignore
  }
}

// =========================================================================
// UNIVERSITIES, CAMPUS LOCATIONS, SAVED PLACES, EVENTS, MARKETPLACE, HELPDESK, NOTIFICATIONS
// =========================================================================
export async function getUniversities(): Promise<University[]> {
  const db = await getDB();
  const list = await db.getAll('universities');
  return list.length > 0 ? list : DEFAULT_UNIVERSITIES;
}

export async function saveUniversityLocally(uni: University): Promise<void> {
  const db = await getDB();
  await db.put('universities', uni);
}

export async function getCampusLocations(universityId?: string): Promise<CampusLocation[]> {
  const db = await getDB();
  const uniId = universityId || getActiveUniversityId();
  return (await db.getAll('campusLocations')).filter((l) => l.universityId === uniId);
}

export async function saveCampusLocation(loc: CampusLocation): Promise<CampusLocation> {
  const db = await getDB();
  await db.put('campusLocations', loc);
  return loc;
}

export async function deleteCampusLocationLocal(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('campusLocations', id);
}

export async function getSavedPlaceMeta(userId: string): Promise<SavedPlacesRecord> {
  const db = await getDB();
  return (await db.get('savedPlaces', userId)) || { userId, favourites: [], recentIds: [] };
}

export async function toggleFavouritePlace(userId: string, placeId: string): Promise<SavedPlacesRecord> {
  const db = await getDB();
  const current = await getSavedPlaceMeta(userId);
  const exists = current.favourites.includes(placeId);
  const updated: SavedPlacesRecord = {
    ...current,
    favourites: exists
      ? current.favourites.filter((id) => id !== placeId)
      : [placeId, ...current.favourites].slice(0, 30),
  };
  await db.put('savedPlaces', updated);
  return updated;
}

export async function recordRecentPlace(userId: string, placeId: string): Promise<SavedPlacesRecord> {
  const db = await getDB();
  const current = await getSavedPlaceMeta(userId);
  const updated: SavedPlacesRecord = {
    ...current,
    recentIds: [placeId, ...current.recentIds.filter((id) => id !== placeId)].slice(0, 10),
  };
  await db.put('savedPlaces', updated);
  return updated;
}

export async function getCampusEvents(universityId?: string): Promise<CampusEvent[]> {
  const db = await getDB();
  const uniId = universityId || getActiveUniversityId();
  return (await db.getAll('events'))
    .filter((e) => e.universityId === uniId)
    .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
}

export async function saveCampusEvent(evt: CampusEvent): Promise<CampusEvent> {
  let saved = evt;
  if (getAuthToken()) {
    try {
      const res = await apiFetch<{ event: CampusEvent }>('/api/events', {
        method: 'POST',
        body: JSON.stringify(evt),
      });
      saved = res.event;
    } catch {
      await enqueueSync({
        method: 'POST',
        endpoint: '/api/events',
        body: evt,
        entityType: 'event',
        entityId: evt.id,
        clientUpdatedAt: new Date().toISOString(),
      });
    }
  }
  const db = await getDB();
  await db.put('events', saved);
  return saved;
}

export async function getMarketplaceListings(universityId?: string): Promise<MarketplaceListing[]> {
  const db = await getDB();
  const uniId = universityId || getActiveUniversityId();
  return (await db.getAll('marketplace')).filter((m) => m.universityId === uniId && m.status !== 'removed');
}

export async function saveMarketplaceListing(listing: MarketplaceListing): Promise<MarketplaceListing> {
  let saved = listing;
  if (getAuthToken()) {
    try {
      const res = await apiFetch<{ listing: MarketplaceListing }>('/api/marketplace', {
        method: 'POST',
        body: JSON.stringify(listing),
      });
      saved = res.listing;
    } catch {
      await enqueueSync({
        method: 'POST',
        endpoint: '/api/marketplace',
        body: listing,
        entityType: 'marketplace',
        entityId: listing.id,
        clientUpdatedAt: new Date().toISOString(),
      });
    }
  }
  const db = await getDB();
  await db.put('marketplace', saved);
  return saved;
}

export async function getHelpDeskRequests(userId: string): Promise<HelpDeskRequest[]> {
  if (getAuthToken()) {
    try {
      const res = await apiFetch<{ requests: HelpDeskRequest[] }>('/api/helpdesk');
      const db = await getDB();
      for (const r of res.requests) await db.put('helpDesk', r);
      return res.requests;
    } catch {
      // offline fallback
    }
  }
  const db = await getDB();
  const uniId = getActiveUniversityId();
  return (await db.getAll('helpDesk')).filter((h) => h.universityId === uniId && h.userId === userId);
}

export async function getUserNotifications(userId: string): Promise<NotificationItem[]> {
  if (getAuthToken()) {
    try {
      const res = await apiFetch<{ notifications: NotificationItem[] }>('/api/notifications');
      const db = await getDB();
      for (const n of res.notifications) await db.put('notifications', n);
      return res.notifications;
    } catch {
      // offline fallback
    }
  }
  const db = await getDB();
  return (await db.getAll('notifications'))
    .filter((n) => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}
