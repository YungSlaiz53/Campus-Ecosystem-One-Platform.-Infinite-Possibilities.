import express, { type Request, type Response, type NextFunction } from 'express';
import crypto from 'crypto';
import { CampusStore } from './store';
import {
  hashPassword,
  verifyPassword,
  signSessionToken,
  verifySessionToken,
  sanitizeUser,
  sanitizePlainText,
  validatePasswordStrength,
  createRateLimiter,
  type StoredUserRecord,
} from './auth';
import {
  probeAiHealth,
  generateAiCompletion,
  generateLocalEmbeddings,
  resolveSafeInferenceUrl,
  runGroundedKnowledgeQuery,
} from './ai';
import { computeContentFingerprint } from '../packages/campus-ai-core/src/index.ts';
import { AGENT_TOOL_DESCRIPTORS, executeAgentTool } from '../src/agent/server';
import { applyLocationPrecision } from '../src/utils/maps';
import type {
  UserProfile,
  UserRole,
  University,
  CampusLocation,
  KnowledgeDocument,
  Announcement,
  CampusEvent,
  ComplaintTicket,
  MarketplaceListing,
  HelpDeskRequest,
  FriendConnection,
  LocationSharingSession,
  SharedLocation,
  LocationDescription,
  SharingDurationOption,
  PrivacySettings,
  NotificationPreferences,
} from '../src/types';

export interface AuthedRequest extends Request {
  authUser?: StoredUserRecord;
}

const DEFAULT_PRIVACY: PrivacySettings = {
  externalAiConsent: false,
  allowLocationRequests: true,
  locationPrecision: 'approximate',
  showEmailPublicly: false,
  showAcademicProgressPublicly: false,
};

const DEFAULT_NOTIF_PREFS: NotificationPreferences = {
  friendRequests: true,
  locationSharing: true,
  announcements: true,
  events: true,
  helpDesk: true,
  academicReminders: true,
};

function computeExpiryIso(option: SharingDurationOption): string | null {
  const now = Date.now();
  if (option === '15m') return new Date(now + 15 * 60 * 1000).toISOString();
  if (option === '30m') return new Date(now + 30 * 60 * 1000).toISOString();
  if (option === '1h') return new Date(now + 60 * 60 * 1000).toISOString();
  return null;
}

function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function createZeroUserProfile(params: {
  id: string;
  universityId: string;
  name: string;
  email?: string;
  regNumber: string;
  role: UserRole;
  faculty?: string;
  department?: string;
  major?: string;
  year?: string;
  status: 'active' | 'suspended' | 'pending_approval';
  passwordHash: string;
}): StoredUserRecord {
  const now = new Date().toISOString();
  return {
    id: params.id,
    universityId: params.universityId,
    name: params.name,
    email: params.email,
    studentId: params.regNumber,
    regNumber: params.regNumber,
    role: params.role,
    faculty: params.faculty || '',
    department: params.department || params.major || '',
    major: params.major || params.department || 'General Studies',
    year: params.year || (params.role === 'admin' ? 'System Administrator' : params.role === 'lecturer' ? 'Faculty Member' : 'Year 1'),
    bio: '',
    skills: [],
    interests: [],
    avatar: '',
    points: 0,
    streakDays: 0,
    lastActivityDate: now.split('T')[0],
    experience: 0,
    level: 1,
    quizzesCompleted: 0,
    quizzesAttempted: 0,
    quizCorrectAnswers: 0,
    quizWrongAnswers: 0,
    highestQuizScore: 0,
    lowestQuizScore: 0,
    quizAccuracy: 0,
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
    unlockedBadges: params.role === 'admin' ? ['University Administrator'] : [],
    rank: params.role === 'admin' ? 'Administrator' : 'Beginner',
    createdAt: now,
    lastLogin: now,
    updatedAt: now,
    status: params.status,
    notifications: [],
    privacySettings: { ...DEFAULT_PRIVACY },
    notificationPrefs: { ...DEFAULT_NOTIF_PREFS },
    passwordHash: params.passwordHash,
  };
}

export function createCampusApp(options?: { storePath?: string; disableRateLimit?: boolean }) {
  const app = express();
  const store = new CampusStore(options?.storePath);

  // Provision unique administrator account via scrypt hash when no admin exists
  (() => {
    const data = store.getData();
    const adminId = sanitizePlainText(process.env.ADMIN_ID || 'CAMPAD01', 40).toUpperCase();
    const adminPass = process.env.ADMIN_PASSWORD || '1234567890';
    const hasAdmin = data.users.some((u) => u.role === 'admin');
    if (!hasAdmin && adminId && adminPass) {
      const uniId = data.universities[0]?.id || 'univ-abu-zaria';
      const adminUser = createZeroUserProfile({
        id: 'admin-campad01',
        universityId: uniId,
        name: 'Campus Administrator',
        regNumber: adminId,
        role: 'admin',
        faculty: 'Administration',
        department: 'System Governance',
        major: 'University Administration',
        year: 'System Administrator',
        status: 'active',
        passwordHash: hashPassword(adminPass),
      });
      data.users.push(adminUser);
      data.adminClaimed = true;
      store.addLog('ADMIN_PROVISIONED', `Unique administrator login provisioned (${adminId})`, uniId, adminId);
      store.save();
    }
  })();

  app.use(express.json({ limit: '15mb' }));

  // Security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  if (!options?.disableRateLimit) {
    app.use('/api', createRateLimiter({ windowMs: 60_000, max: 240 }));
    app.use('/api/auth', createRateLimiter({ windowMs: 60_000, max: 35, message: 'Too many authentication attempts. Please wait a minute.' }));
  }

  // Auth helpers
  const extractUserFromRequest = (req: Request): StoredUserRecord | undefined => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return undefined;
    const token = authHeader.slice(7).trim();
    const payload = verifySessionToken(token);
    if (!payload) return undefined;
    const data = store.getData();
    return data.users.find((u) => u.id === payload.userId);
  };

  const requireAuth = (req: AuthedRequest, res: Response, next: NextFunction) => {
    const user = extractUserFromRequest(req);
    if (!user) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'This account is currently suspended.' });
      return;
    }
    if (user.status === 'pending_approval') {
      res.status(403).json({ error: 'Account is pending administrator approval.' });
      return;
    }
    req.authUser = user;
    next();
  };

  const requireRole = (...roles: UserRole[]) => {
    return (req: AuthedRequest, res: Response, next: NextFunction) => {
      if (!req.authUser) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      if (!roles.includes(req.authUser.role)) {
        res.status(403).json({ error: `Insufficient permissions. Required role: ${roles.join(' or ')}.` });
        return;
      }
      next();
    };
  };

  const resolveScopedUniversityId = (req: AuthedRequest): string => {
    const data = store.getData();
    const authUser = req.authUser || extractUserFromRequest(req);
    const queryUni = typeof req.query.universityId === 'string' ? req.query.universityId.trim() : '';
    const headerUni = typeof req.headers['x-university-id'] === 'string' ? req.headers['x-university-id'].trim() : '';
    if (authUser) {
      // Tenant isolation: non-admin users are strictly locked to their own university
      if (authUser.role !== 'admin') {
        return authUser.universityId;
      }
      if (queryUni && data.universities.some((u) => u.id === queryUni)) return queryUni;
      if (headerUni && data.universities.some((u) => u.id === headerUni)) return headerUni;
      return authUser.universityId;
    }
    const requested = queryUni || headerUni;
    if (requested && data.universities.some((u) => u.id === requested)) {
      return requested;
    }
    return data.universities[0]?.id || 'univ-abu-zaria';
  };

  // =========================================================================
  // 1. AUTH & ACCOUNT LIFECYCLE
  // =========================================================================
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    const data = store.getData();
    const hasAdmin = data.adminClaimed || data.users.some((u) => u.role === 'admin');
    res.json({
      adminClaimed: hasAdmin,
      needsInitialAdmin: false,
      requiresPasscode: false,
      totalUsers: data.users.length,
      universitiesCount: data.universities.length,
    });
  });

  app.post('/api/auth/claim-admin', (_req, res) => {
    res.status(403).json({
      error: 'Administrator registration on the portal is disabled. Sign in with the provisioned administrator ID.',
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const data = store.getData();
    const fullName = sanitizePlainText(req.body?.fullName, 120);
    const regNumber = sanitizePlainText(req.body?.regNumber, 40).toUpperCase();
    const email = sanitizePlainText(req.body?.email, 160);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const universityId = sanitizePlainText(req.body?.universityId, 80) || data.universities[0]?.id || 'univ-abu-zaria';
    const faculty = sanitizePlainText(req.body?.faculty, 100);
    const department = sanitizePlainText(req.body?.department, 100);
    const major = sanitizePlainText(req.body?.major, 100) || department || 'Computer Science';
    const year = sanitizePlainText(req.body?.year, 50) || 'Year 1';
    const requestedRole = req.body?.role === 'lecturer' ? 'lecturer' : 'student';

    if (!fullName || !regNumber) {
      res.status(400).json({ error: 'Full name and registration/staff number are required.' });
      return;
    }
    const pwdErr = validatePasswordStrength(password);
    if (pwdErr) {
      res.status(400).json({ error: pwdErr });
      return;
    }
    if (!data.universities.some((u) => u.id === universityId)) {
      res.status(400).json({ error: 'Invalid university selected.' });
      return;
    }

    const exists = data.users.some(
      (u) =>
        (u.universityId === universityId || u.role === 'admin') &&
        u.regNumber.toUpperCase() === regNumber
    );
    if (exists) {
      res.status(409).json({ error: `ID ${regNumber} is already registered or reserved.` });
      return;
    }

    const newUser = createZeroUserProfile({
      id: `${requestedRole === 'lecturer' ? 'lec' : 'std'}-${crypto.randomUUID().slice(0, 8)}`,
      universityId,
      name: fullName,
      email: email || undefined,
      regNumber,
      role: requestedRole,
      faculty,
      department,
      major,
      year,
      status: 'active',
      passwordHash: hashPassword(password),
    });

    if (typeof req.body?.externalAiConsent === 'boolean' && newUser.privacySettings) {
      newUser.privacySettings.externalAiConsent = req.body.externalAiConsent;
    }

    data.users.push(newUser);
    store.addLog('USER_REGISTERED', `${requestedRole} registered: ${fullName} (${regNumber})`, universityId, regNumber);
    store.save();

    const token = signSessionToken({
      userId: newUser.id,
      universityId: newUser.universityId,
      role: newUser.role,
      regNumber: newUser.regNumber,
    });

    res.status(201).json({ token, user: sanitizeUser(newUser) });
  });

  app.post('/api/auth/register-staff', (req, res) => {
    const data = store.getData();
    const fullName = sanitizePlainText(req.body?.fullName, 120);
    const staffId = sanitizePlainText(req.body?.staffId || req.body?.regNumber, 40).toUpperCase();
    const email = sanitizePlainText(req.body?.email, 160);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const universityId = sanitizePlainText(req.body?.universityId, 80) || data.universities[0]?.id || 'univ-abu-zaria';

    if (!fullName || !staffId) {
      res.status(400).json({ error: 'Full name and Staff ID are required.' });
      return;
    }
    const pwdErr = validatePasswordStrength(password);
    if (pwdErr) {
      res.status(400).json({ error: pwdErr });
      return;
    }
    if (
      data.users.some(
        (u) =>
          (u.universityId === universityId || u.role === 'admin') &&
          u.regNumber.toUpperCase() === staffId
      )
    ) {
      res.status(409).json({ error: `Staff ID ${staffId} is already registered or reserved.` });
      return;
    }

    const staff = createZeroUserProfile({
      id: `maint-${crypto.randomUUID().slice(0, 8)}`,
      universityId,
      name: fullName,
      email: email || undefined,
      regNumber: staffId,
      role: 'maintenance',
      faculty: 'Estates & Facilities',
      department: 'Campus Maintenance',
      major: 'Infrastructure Maintenance',
      year: 'Staff Member',
      status: 'pending_approval',
      passwordHash: hashPassword(password),
    });

    data.users.push(staff);
    store.addLog('STAFF_REGISTERED', `Maintenance staff registered (pending approval): ${fullName} (${staffId})`, universityId, staffId);
    store.save();

    res.status(201).json({ user: sanitizeUser(staff), pendingApproval: true });
  });

  app.post('/api/auth/login', (req, res) => {
    const data = store.getData();
    const regNumber = sanitizePlainText(req.body?.regNumber, 40).toUpperCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const universityId = sanitizePlainText(req.body?.universityId, 80);

    if (!regNumber || !password) {
      res.status(400).json({ error: 'Registration/ID number and password are required.' });
      return;
    }

    const user = data.users.find((u) => {
      const matchesReg = u.regNumber.toUpperCase() === regNumber || u.studentId.toUpperCase() === regNumber;
      if (!matchesReg) return false;
      if (u.role === 'admin') return true;
      if (universityId) return u.universityId === universityId;
      return true;
    });

    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    if (user.status === 'pending_approval') {
      res.status(403).json({ error: 'Your staff account is pending administrator approval.' });
      return;
    }
    if (user.status === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended by the administrator.' });
      return;
    }

    user.lastLogin = new Date().toISOString();
    store.addLog('USER_LOGIN', `Signed in: ${user.name} (${user.role})`, user.universityId, user.regNumber);
    store.save();

    const token = signSessionToken({
      userId: user.id,
      universityId: user.universityId,
      role: user.role,
      regNumber: user.regNumber,
    });

    res.json({ token, user: sanitizeUser(user) });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: sanitizeUser(req.authUser!) });
  });

  app.patch('/api/users/me', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const user = data.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const body = req.body || {};
    if (typeof body.name === 'string' && body.name.trim()) user.name = sanitizePlainText(body.name, 120);
    if (typeof body.email === 'string') user.email = sanitizePlainText(body.email, 160);
    if (typeof body.faculty === 'string') user.faculty = sanitizePlainText(body.faculty, 100);
    if (typeof body.department === 'string') user.department = sanitizePlainText(body.department, 100);
    if (typeof body.major === 'string') user.major = sanitizePlainText(body.major, 100);
    if (typeof body.year === 'string') user.year = sanitizePlainText(body.year, 50);
    if (typeof body.bio === 'string') user.bio = sanitizePlainText(body.bio, 600);
    if (Array.isArray(body.skills)) {
      user.skills = body.skills.slice(0, 20).map((s: unknown) => sanitizePlainText(s, 40)).filter(Boolean);
    }
    if (Array.isArray(body.interests)) {
      user.interests = body.interests.slice(0, 20).map((s: unknown) => sanitizePlainText(s, 40)).filter(Boolean);
    }
    if (body.privacySettings && typeof body.privacySettings === 'object') {
      user.privacySettings = {
        ...DEFAULT_PRIVACY,
        ...user.privacySettings,
        externalAiConsent: Boolean(body.privacySettings.externalAiConsent ?? user.privacySettings?.externalAiConsent),
        allowLocationRequests: Boolean(body.privacySettings.allowLocationRequests ?? user.privacySettings?.allowLocationRequests ?? true),
        locationPrecision: body.privacySettings.locationPrecision === 'precise' ? 'precise' : 'approximate',
        showEmailPublicly: Boolean(body.privacySettings.showEmailPublicly ?? user.privacySettings?.showEmailPublicly),
        showAcademicProgressPublicly: Boolean(body.privacySettings.showAcademicProgressPublicly ?? user.privacySettings?.showAcademicProgressPublicly),
      };
    }
    if (body.notificationPrefs && typeof body.notificationPrefs === 'object') {
      user.notificationPrefs = {
        ...DEFAULT_NOTIF_PREFS,
        ...user.notificationPrefs,
        ...Object.fromEntries(
          (['friendRequests', 'locationSharing', 'announcements', 'events', 'helpDesk', 'academicReminders'] as const)
            .filter((k) => typeof body.notificationPrefs[k] === 'boolean')
            .map((k) => [k, body.notificationPrefs[k]])
        ),
      };
    }

    // Allow syncing safe client-earned progress fields (never role/status/universityId)
    const numericFields: Array<keyof UserProfile> = [
      'points', 'streakDays', 'experience', 'level', 'quizzesCompleted', 'quizzesAttempted',
      'quizCorrectAnswers', 'quizWrongAnswers', 'highestQuizScore', 'lowestQuizScore',
      'quizAccuracy', 'totalUploads', 'pdfStudiedCount', 'studySessionsCount', 'aiStudySessionsCount',
      'complaintsFiled', 'complaintsResolved', 'complaintsPending', 'careerDocsGenerated',
      'coverLettersGenerated', 'roadmapsViewed', 'therapySessionsCount', 'cgpaSessions',
      'buildingsVisitedCount', 'directionsRequestedCount', 'navigatorSearches', 'mapInteractionsCount',
      'cgpa', 'targetCgpa', 'completedCredits', 'remainingCredits', 'completedSemesters',
      'completedCoursesCount', 'totalCreditUnits', 'totalGradePoints',
    ];
    for (const key of numericFields) {
      if (typeof body[key] === 'number' && Number.isFinite(body[key])) {
        (user as any)[key] = body[key];
      }
    }
    if (Array.isArray(body.cgpaHistory)) user.cgpaHistory = body.cgpaHistory.slice(0, 50);
    if (Array.isArray(body.academicProgress)) user.academicProgress = body.academicProgress.slice(0, 200);
    if (Array.isArray(body.unlockedBadges)) {
      user.unlockedBadges = body.unlockedBadges.slice(0, 40).map((b: unknown) => sanitizePlainText(b, 60)).filter(Boolean);
    }
    if (typeof body.rank === 'string') user.rank = sanitizePlainText(body.rank, 50);
    if (typeof body.lastActivityDate === 'string') user.lastActivityDate = sanitizePlainText(body.lastActivityDate, 20);

    user.updatedAt = new Date().toISOString();
    store.save();

    res.json({ user: sanitizeUser(user) });
  });

  app.get('/api/users/me/export', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const uid = req.authUser!.id;
    const reg = req.authUser!.regNumber;

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      profile: sanitizeUser(req.authUser!),
      complaints: data.complaints.filter((c) => c.reportedByUserId === uid || c.reportedBy === reg),
      helpDeskRequests: data.helpDesk.filter((h) => h.userId === uid),
      marketplaceListings: data.marketplace.filter((m) => m.sellerId === uid),
      friendConnections: data.friendConnections.filter((f) => f.requesterId === uid || f.recipientId === uid),
      locationDescriptions: data.locationDescriptions.filter((d) => d.userId === uid),
      notifications: data.notifications.filter((n) => n.userId === uid),
    };

    res.json(exportPayload);
  });

  app.delete('/api/users/me', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const uid = req.authUser!.id;
    const reg = req.authUser!.regNumber;
    const uniId = req.authUser!.universityId;

    data.users = data.users.filter((u) => u.id !== uid);
    data.friendConnections = data.friendConnections.filter((f) => f.requesterId !== uid && f.recipientId !== uid);
    data.sharedLocations = data.sharedLocations.filter((l) => l.userId !== uid);
    data.locationDescriptions = data.locationDescriptions.filter((d) => d.userId !== uid);
    for (const s of data.locationSessions) {
      if (s.participantIds.includes(uid) && s.status === 'active') {
        s.status = 'ended';
        s.endedAt = new Date().toISOString();
        data.sharedLocations = data.sharedLocations.filter((l) => l.sessionId !== s.id);
      }
    }
    data.notifications = data.notifications.filter((n) => n.userId !== uid);

    store.addLog('ACCOUNT_DELETED', `User deleted account and purged personal location data: ${reg}`, uniId, reg);
    store.save();

    res.json({ deleted: true });
  });

  // =========================================================================
  // 2. AI ENGINE (TRUTHFUL HEALTH + SSRF GUARD + CONSENT-GATED GENERATION)
  // =========================================================================
  const handleHealth = async (req: AuthedRequest, res: Response) => {
    const authedUser = extractUserFromRequest(req);
    const ollamaUrl = typeof req.query.url === 'string' ? req.query.url : undefined;
    const localGemmaUrl = typeof req.query.localUrl === 'string' ? req.query.localUrl : undefined;

    if (ollamaUrl) {
      const check = resolveSafeInferenceUrl(ollamaUrl, 'http://localhost:11434');
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
    }
    if (localGemmaUrl) {
      const check = resolveSafeInferenceUrl(localGemmaUrl, 'http://localhost:8000');
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
    }

    const consentQuery = req.query.consent === 'true';
    const localOnlyQuery = req.query.localOnly === 'true';
    const report = await probeAiHealth({
      ollamaUrl,
      localGemmaUrl,
      externalAiConsent: authedUser?.privacySettings?.externalAiConsent ?? consentQuery,
      localOnly: Boolean(authedUser?.privacySettings?.localOnlyMode || localOnlyQuery),
    });
    res.json(report);
  };

  app.get('/api/ai/health', handleHealth);
  app.get('/api/ollama/health', handleHealth);

  app.post('/api/ai/generate', async (req: Request, res: Response) => {
    const authedUser = extractUserFromRequest(req);
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.slice(0, 12000) : '';
    if (!prompt.trim()) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const systemInstruction =
      typeof req.body?.systemInstruction === 'string' ? req.body.systemInstruction.slice(0, 4000) : undefined;
    const preferredProvider = req.body?.preferredProvider;
    const ollamaUrl = typeof req.body?.ollamaUrl === 'string' ? req.body.ollamaUrl : undefined;
    const localGemmaUrl = typeof req.body?.localGemmaUrl === 'string' ? req.body.localGemmaUrl : undefined;

    if (ollamaUrl) {
      const check = resolveSafeInferenceUrl(ollamaUrl, 'http://localhost:11434');
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
    }
    if (localGemmaUrl) {
      const check = resolveSafeInferenceUrl(localGemmaUrl, 'http://localhost:8000');
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
    }

    const model = typeof req.body?.model === 'string' ? req.body.model : 'gemma4';
    const jsonMode = Boolean(req.body?.jsonMode);
    const localOnly = Boolean(authedUser?.privacySettings?.localOnlyMode || req.body?.localOnly === true);

    // Explicit opt-in consent check: authenticated user's saved consent OR explicit per-request opt-in
    const externalAiConsent =
      !localOnly &&
      (Boolean(authedUser?.privacySettings?.externalAiConsent === true && req.body?.externalAiConsent !== false) ||
        Boolean(!authedUser && req.body?.externalAiConsent === true));

    const data = store.getData();
    const universityId =
      authedUser?.universityId || sanitizePlainText(req.body?.universityId, 80) || data.universities[0]?.id;

    // Grounded knowledge docs from active tenant
    const words = prompt.toLowerCase().split(/\W+/).filter((w) => w.length > 3);
    const knowledgeContext = data.knowledgeBase
      .filter((doc) => doc.universityId === universityId)
      .map((doc) => {
        const text = `${doc.title} ${doc.summary} ${doc.content} ${doc.keyTerms.join(' ')}`.toLowerCase();
        const score = words.reduce((acc, w) => (text.includes(w) ? acc + 1 : acc), 0);
        return { doc, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 4)
      .map((x) => x.doc);

    const result = await generateAiCompletion({
      prompt,
      systemInstruction,
      preferredProvider,
      ollamaUrl,
      localGemmaUrl,
      model,
      jsonMode,
      externalAiConsent,
      localOnly,
      knowledgeContext,
    });

    res.json(result);
  });

  app.post('/api/ai/embed', async (req: Request, res: Response) => {
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!text) {
      res.status(400).json({ error: 'Text is required for embeddings.' });
      return;
    }
    const ollamaUrl = typeof req.body?.ollamaUrl === 'string' ? req.body.ollamaUrl : undefined;
    if (ollamaUrl) {
      const check = resolveSafeInferenceUrl(ollamaUrl, 'http://localhost:11434');
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
    }
    const embedding = await generateLocalEmbeddings({
      text,
      ollamaUrl,
      embeddingModel: typeof req.body?.embeddingModel === 'string' ? req.body.embeddingModel : undefined,
    });
    res.json({
      available: Boolean(embedding),
      dimensions: embedding?.length || 0,
      embedding,
    });
  });

  app.post('/api/rag/query', async (req: Request, res: Response) => {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!query) {
      res.status(400).json({ error: 'Query is required.' });
      return;
    }
    const ollamaUrl = typeof req.body?.ollamaUrl === 'string' ? req.body.ollamaUrl : undefined;
    if (ollamaUrl) {
      const check = resolveSafeInferenceUrl(ollamaUrl, 'http://localhost:11434');
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
    }
    const uniId = resolveScopedUniversityId(req as AuthedRequest);
    const docs = store.getData().knowledgeBase.filter((d) => d.universityId === uniId);
    const retrieval = await runGroundedKnowledgeQuery({
      query,
      documents: docs,
      ollamaUrl,
      topK: typeof req.body?.topK === 'number' ? Math.min(10, Math.max(1, req.body.topK)) : 5,
    });
    res.json(retrieval);
  });

  // Read-only MCP Agent HTTP discovery & invocation bridge
  app.get('/api/mcp/tools', (_req, res) => {
    res.json({
      protocol: 'model-context-protocol',
      transport: ['stdio', 'http-json'],
      readOnly: true,
      tools: AGENT_TOOL_DESCRIPTORS,
    });
  });

  app.post('/api/mcp/call', async (req: Request, res: Response) => {
    const rawName = typeof req.body?.name === 'string' ? req.body.name : typeof req.body?.tool === 'string' ? req.body.tool : '';
    const toolName = rawName.trim();
    if (!toolName) {
      res.status(400).json({ error: 'Tool name is required.' });
      return;
    }
    const toolArgs = req.body?.arguments ?? req.body?.args ?? {};
    const outcome = await executeAgentTool(store, toolName, toolArgs);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json({ tool: toolName, readOnly: true, result: outcome.data });
  });

  // =========================================================================
  // 3. MULTI-UNIVERSITY MANAGEMENT & ONBOARDING WIZARD
  // =========================================================================
  app.get('/api/universities', (_req, res) => {
    const data = store.getData();
    res.json({ universities: data.universities.filter((u) => u.isActive) });
  });

  app.post('/api/universities/onboard', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const body = req.body || {};

    const name = sanitizePlainText(body.name, 160);
    const abbreviation = sanitizePlainText(body.abbreviation, 20).toUpperCase();
    const country = sanitizePlainText(body.country, 80);
    const city = sanitizePlainText(body.city, 80);

    if (!name || !abbreviation || !country || !city) {
      res.status(400).json({ error: 'University name, abbreviation, country, and city are required.' });
      return;
    }

    const uniId = `univ-${abbreviation.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomUUID().slice(0, 4)}`;
    const centerLat = typeof body.mapConfig?.centerLat === 'number' && Number.isFinite(body.mapConfig.centerLat)
      ? body.mapConfig.centerLat
      : 0;
    const centerLng = typeof body.mapConfig?.centerLng === 'number' && Number.isFinite(body.mapConfig.centerLng)
      ? body.mapConfig.centerLng
      : 0;

    const newUni: University = {
      id: uniId,
      name,
      abbreviation,
      logo: typeof body.logo === 'string' && body.logo.startsWith('data:image/') ? body.logo : undefined,
      emailDomain: sanitizePlainText(body.emailDomain, 100) || undefined,
      country,
      region: sanitizePlainText(body.region, 80) || city,
      city,
      address: sanitizePlainText(body.address, 240) || `${name}, ${city}, ${country}`,
      timezone: sanitizePlainText(body.timezone, 60) || 'UTC',
      currency: sanitizePlainText(body.currency, 12) || 'USD',
      website: sanitizePlainText(body.website, 200) || undefined,
      contactEmail: sanitizePlainText(body.contactEmail, 160) || undefined,
      contactPhone: sanitizePlainText(body.contactPhone, 60) || undefined,
      faculties: Array.isArray(body.faculties) ? body.faculties.map((f: unknown) => sanitizePlainText(f, 80)).filter(Boolean) : [],
      departments: Array.isArray(body.departments) ? body.departments.map((d: unknown) => sanitizePlainText(d, 80)).filter(Boolean) : [],
      courses: Array.isArray(body.courses) ? body.courses.map((c: unknown) => sanitizePlainText(c, 40)).filter(Boolean) : [],
      announcementSources: Array.isArray(body.announcementSources)
        ? body.announcementSources.map((s: unknown) => sanitizePlainText(s, 80)).filter(Boolean)
        : [`${abbreviation} Registry`],
      academicCalendarSummary: sanitizePlainText(body.academicCalendarSummary, 500) || 'Standard two-semester academic calendar.',
      mapConfig: {
        centerLat,
        centerLng,
        defaultZoom: typeof body.mapConfig?.defaultZoom === 'number' ? body.mapConfig.defaultZoom : 15,
        campusBoundsLabel: sanitizePlainText(body.mapConfig?.campusBoundsLabel, 120) || `${name} Main Campus`,
      },
      isActive: true,
      createdAt: new Date().toISOString(),
    };

    data.universities.push(newUni);

    // Optional initial campus places
    const createdLocations: CampusLocation[] = [];
    if (Array.isArray(body.initialLocations)) {
      for (const rawLoc of body.initialLocations.slice(0, 50)) {
        const locName = sanitizePlainText(rawLoc?.name, 120);
        const lat = Number(rawLoc?.latitude);
        const lng = Number(rawLoc?.longitude);
        if (!locName || !isValidCoordinate(lat, lng)) continue;
        const loc: CampusLocation = {
          id: `loc-${crypto.randomUUID().slice(0, 8)}`,
          universityId: uniId,
          name: locName,
          code: sanitizePlainText(rawLoc?.code, 20) || abbreviation,
          category: rawLoc?.category || 'Admin',
          coordinates: [lat, lng],
          latitude: lat,
          longitude: lng,
          address: sanitizePlainText(rawLoc?.address, 200) || newUni.address,
          accessibility: sanitizePlainText(rawLoc?.accessibility, 200) || 'Step-free entrance',
          description: sanitizePlainText(rawLoc?.description, 500) || `${locName} at ${name}`,
          openingHours: sanitizePlainText(rawLoc?.openingHours, 80) || '8:00 AM - 6:00 PM',
          departments: Array.isArray(rawLoc?.departments) ? rawLoc.departments : [],
          facilities: Array.isArray(rawLoc?.facilities) ? rawLoc.facilities : [],
          occupancyStatus: 'Low',
          isLandmark: Boolean(rawLoc?.isLandmark ?? true),
          verifiedAt: new Date().toISOString(),
        };
        data.campusLocations.push(loc);
        createdLocations.push(loc);
      }
    }

    // Optional initial knowledge documents
    if (Array.isArray(body.initialKnowledge)) {
      const today = new Date().toISOString().split('T')[0];
      for (const rawDoc of body.initialKnowledge.slice(0, 20)) {
        const title = sanitizePlainText(rawDoc?.title, 180);
        const content = sanitizePlainText(rawDoc?.content, 10000);
        if (!title || !content) continue;
        data.knowledgeBase.push({
          id: `kb-${crypto.randomUUID().slice(0, 8)}`,
          universityId: uniId,
          institution: name,
          title,
          category: rawDoc?.category || 'Student Handbook',
          fileType: 'TEXT',
          content,
          summary: sanitizePlainText(rawDoc?.summary, 400) || content.slice(0, 180),
          keyTerms: Array.isArray(rawDoc?.keyTerms) ? rawDoc.keyTerms : [abbreviation.toLowerCase(), 'campus'],
          source: sanitizePlainText(rawDoc?.source, 120) || `${abbreviation} Administration`,
          publishedAt: today,
          lastVerifiedAt: today,
          academicSession: sanitizePlainText(rawDoc?.academicSession, 40) || 'Current Session',
          reviewStatus: 'Verified',
          version: '1.0',
          fileSize: `${Math.max(1, Math.round(content.length / 1024))} KB`,
          uploadedAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          indexingStatus: 'Indexed',
        });
      }
    }

    // Optional university-scoped admin account creation
    let createdAdmin: UserProfile | null = null;
    if (body.initialAdmin?.regNumber && body.initialAdmin?.password && body.initialAdmin?.fullName) {
      const adminReg = sanitizePlainText(body.initialAdmin.regNumber, 40).toUpperCase();
      const adminPwd = String(body.initialAdmin.password);
      if (!validatePasswordStrength(adminPwd)) {
        const adm = createZeroUserProfile({
          id: `admin-${crypto.randomUUID().slice(0, 8)}`,
          universityId: uniId,
          name: sanitizePlainText(body.initialAdmin.fullName, 120),
          email: sanitizePlainText(body.initialAdmin.email, 160) || undefined,
          regNumber: adminReg,
          role: 'admin',
          faculty: 'Administration',
          department: 'Registry',
          major: 'University Administration',
          year: 'Administrator',
          status: 'active',
          passwordHash: hashPassword(adminPwd),
        });
        data.users.push(adm);
        createdAdmin = sanitizeUser(adm);
      }
    }

    store.addLog('UNIVERSITY_ONBOARDED', `Onboarded university ${name} (${abbreviation}) by ${req.authUser!.regNumber}`, uniId, req.authUser!.regNumber);
    store.save();

    res.status(201).json({ university: newUni, createdLocations, createdAdmin });
  });

  app.patch('/api/universities/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uni = data.universities.find((u) => u.id === req.params.id);
    if (!uni) {
      res.status(404).json({ error: 'University not found.' });
      return;
    }

    const body = req.body || {};
    if (typeof body.name === 'string') uni.name = sanitizePlainText(body.name, 160);
    if (typeof body.abbreviation === 'string') uni.abbreviation = sanitizePlainText(body.abbreviation, 20).toUpperCase();
    if (typeof body.academicCalendarSummary === 'string') uni.academicCalendarSummary = sanitizePlainText(body.academicCalendarSummary, 600);
    if (Array.isArray(body.faculties)) uni.faculties = body.faculties.map((f: unknown) => sanitizePlainText(f, 80)).filter(Boolean);
    if (Array.isArray(body.departments)) uni.departments = body.departments.map((d: unknown) => sanitizePlainText(d, 80)).filter(Boolean);
    if (Array.isArray(body.courses)) uni.courses = body.courses.map((c: unknown) => sanitizePlainText(c, 40)).filter(Boolean);
    if (body.mapConfig && typeof body.mapConfig === 'object') {
      if (isValidCoordinate(body.mapConfig.centerLat, body.mapConfig.centerLng)) {
        uni.mapConfig.centerLat = body.mapConfig.centerLat;
        uni.mapConfig.centerLng = body.mapConfig.centerLng;
      }
      if (typeof body.mapConfig.defaultZoom === 'number') {
        uni.mapConfig.defaultZoom = body.mapConfig.defaultZoom;
      }
    }

    store.addLog('UNIVERSITY_UPDATED', `Updated configuration for ${uni.name}`, uni.id, req.authUser!.regNumber);
    store.save();
    res.json({ university: uni });
  });

  // =========================================================================
  // 4. ADMIN USER GOVERNANCE & LOGS (TENANT-SCOPED)
  // =========================================================================
  app.get('/api/admin/users', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const users = data.users.filter((u) => u.universityId === uniId).map(sanitizeUser);
    res.json({ users });
  });

  app.post('/api/admin/users/create-admin', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = sanitizePlainText(req.body?.universityId, 80) || req.authUser!.universityId;
    const fullName = sanitizePlainText(req.body?.fullName, 120);
    const regNumber = sanitizePlainText(req.body?.regNumber, 40).toUpperCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const pwdErr = validatePasswordStrength(password);
    if (!fullName || !regNumber || pwdErr) {
      res.status(400).json({ error: pwdErr || 'Full name and Administrator ID are required.' });
      return;
    }
    if (data.users.some((u) => u.universityId === uniId && u.regNumber.toUpperCase() === regNumber)) {
      res.status(409).json({ error: `ID ${regNumber} already exists in this university.` });
      return;
    }
    const newAdmin = createZeroUserProfile({
      id: `admin-${crypto.randomUUID().slice(0, 8)}`,
      universityId: uniId,
      name: fullName,
      email: sanitizePlainText(req.body?.email, 160) || undefined,
      regNumber,
      role: 'admin',
      faculty: 'Administration',
      department: 'Governance',
      major: 'University Administration',
      year: 'Administrator',
      status: 'active',
      passwordHash: hashPassword(password),
    });
    data.users.push(newAdmin);
    store.addLog('ADMIN_CREATED', `Admin ${regNumber} created by ${req.authUser!.regNumber}`, uniId, req.authUser!.regNumber);
    store.save();
    res.status(201).json({ user: sanitizeUser(newAdmin) });
  });

  app.patch('/api/admin/users/:id/status', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const target = data.users.find((u) => u.id === req.params.id && u.universityId === uniId);
    if (!target) {
      res.status(404).json({ error: 'User not found in your university scope.' });
      return;
    }
    if (target.id === req.authUser!.id) {
      res.status(400).json({ error: 'Cannot suspend your own active admin account.' });
      return;
    }
    if (target.status === 'pending_approval') {
      target.status = 'active';
    } else {
      target.status = target.status === 'active' ? 'suspended' : 'active';
    }
    store.addLog('USER_STATUS_CHANGE', `Set ${target.regNumber} status to ${target.status}`, uniId, req.authUser!.regNumber);
    store.save();
    res.json({ user: sanitizeUser(target) });
  });

  app.post('/api/admin/users/:id/reset-cgpa', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const target = data.users.find((u) => u.id === req.params.id && u.universityId === uniId);
    if (!target) {
      res.status(404).json({ error: 'Student not found in university scope.' });
      return;
    }
    target.cgpa = 0;
    target.targetCgpa = 0;
    target.completedSemesters = 0;
    target.completedCoursesCount = 0;
    target.totalCreditUnits = 0;
    target.totalGradePoints = 0;
    target.completedCredits = 0;
    target.remainingCredits = 120;
    target.cgpaHistory = [];
    target.academicProgress = [];
    store.addLog('CGPA_RESET', `CGPA reset to 0.00 for ${target.regNumber}`, uniId, req.authUser!.regNumber);
    store.save();
    res.json({ user: sanitizeUser(target) });
  });

  app.post('/api/admin/users/:id/points', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const target = data.users.find((u) => u.id === req.params.id && u.universityId === uniId);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const delta = Number(req.body?.pointsDelta);
    const reason = sanitizePlainText(req.body?.reason, 200) || 'Admin adjustment';
    if (!Number.isFinite(delta)) {
      res.status(400).json({ error: 'Invalid points delta.' });
      return;
    }
    target.points = Math.max(0, (target.points || 0) + delta);
    store.addLog('POINTS_ADJUSTMENT', `Adjusted ${target.regNumber} points by ${delta} (${reason})`, uniId, req.authUser!.regNumber);
    store.save();
    res.json({ user: sanitizeUser(target) });
  });

  app.delete('/api/admin/users/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const idx = data.users.findIndex((u) => u.id === req.params.id && u.universityId === uniId);
    if (idx === -1) {
      res.status(404).json({ error: 'User not found in university scope.' });
      return;
    }
    if (data.users[idx].id === req.authUser!.id) {
      res.status(400).json({ error: 'Use /api/users/me DELETE to remove your own account.' });
      return;
    }
    const removed = data.users.splice(idx, 1)[0];
    store.addLog('USER_DELETED', `Deleted user ${removed.regNumber}`, uniId, req.authUser!.regNumber);
    store.save();
    res.json({ deleted: true });
  });

  app.get('/api/admin/logs', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const logs = data.systemLogs.filter((l) => !l.universityId || l.universityId === uniId);
    res.json({ logs });
  });

  // =========================================================================
  // 5. CAMPUS LOCATIONS & ADMIN MAP MANAGEMENT
  // =========================================================================
  app.get('/api/campus-locations', (req, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req as AuthedRequest);
    const locations = data.campusLocations.filter((l) => l.universityId === uniId);
    res.json({ locations });
  });

  app.post('/api/campus-locations', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const b = req.body || {};
    const name = sanitizePlainText(b.name, 140);
    const lat = Number(b.latitude ?? b.coordinates?.[0]);
    const lng = Number(b.longitude ?? b.coordinates?.[1]);
    if (!name || !isValidCoordinate(lat, lng)) {
      res.status(400).json({ error: 'Valid place name, latitude (-90..90), and longitude (-180..180) are required.' });
      return;
    }
    const loc: CampusLocation = {
      id: `loc-${crypto.randomUUID().slice(0, 8)}`,
      universityId: uniId,
      name,
      code: sanitizePlainText(b.code, 20) || 'LOC',
      category: b.category || 'Department',
      coordinates: [lat, lng],
      latitude: lat,
      longitude: lng,
      address: sanitizePlainText(b.address, 220),
      building: sanitizePlainText(b.building, 120),
      floorOrRoom: sanitizePlainText(b.floorOrRoom, 80),
      accessibility: sanitizePlainText(b.accessibility, 200),
      contactInfo: sanitizePlainText(b.contactInfo, 120),
      isLandmark: Boolean(b.isLandmark),
      verifiedAt: b.verifyNow ? new Date().toISOString() : undefined,
      description: sanitizePlainText(b.description, 800) || name,
      openingHours: sanitizePlainText(b.openingHours, 80) || '8:00 AM - 6:00 PM',
      departments: Array.isArray(b.departments) ? b.departments.map((d: unknown) => sanitizePlainText(d, 80)).filter(Boolean) : [],
      facilities: Array.isArray(b.facilities) ? b.facilities.map((f: unknown) => sanitizePlainText(f, 80)).filter(Boolean) : [],
      occupancyStatus: b.occupancyStatus || 'Low',
    };
    data.campusLocations.push(loc);
    store.addLog('LOCATION_CREATED', `Added campus location: ${loc.name}`, uniId, req.authUser!.regNumber);
    store.save();
    res.status(201).json({ location: loc });
  });

  app.post('/api/campus-locations/bulk', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const items = Array.isArray(req.body?.locations) ? req.body.locations : [];
    const imported: CampusLocation[] = [];

    for (const raw of items.slice(0, 200)) {
      const name = sanitizePlainText(raw?.name, 140);
      const lat = Number(raw?.latitude ?? raw?.coordinates?.[0]);
      const lng = Number(raw?.longitude ?? raw?.coordinates?.[1]);
      if (!name || !isValidCoordinate(lat, lng)) continue;

      const loc: CampusLocation = {
        id: `loc-${crypto.randomUUID().slice(0, 8)}`,
        universityId: uniId,
        name,
        code: sanitizePlainText(raw?.code, 20) || 'LOC',
        category: raw?.category || 'Department',
        coordinates: [lat, lng],
        latitude: lat,
        longitude: lng,
        address: sanitizePlainText(raw?.address, 220),
        accessibility: sanitizePlainText(raw?.accessibility, 200),
        description: sanitizePlainText(raw?.description, 800) || name,
        openingHours: sanitizePlainText(raw?.openingHours, 80) || '8:00 AM - 6:00 PM',
        departments: Array.isArray(raw?.departments) ? raw.departments : [],
        facilities: Array.isArray(raw?.facilities) ? raw.facilities : [],
        occupancyStatus: 'Low',
        isLandmark: Boolean(raw?.isLandmark),
        verifiedAt: new Date().toISOString(),
      };
      data.campusLocations.push(loc);
      imported.push(loc);
    }

    store.addLog('LOCATIONS_BULK_IMPORTED', `Bulk imported ${imported.length} campus places`, uniId, req.authUser!.regNumber);
    store.save();
    res.status(201).json({ importedCount: imported.length, locations: imported });
  });

  app.patch('/api/campus-locations/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const loc = data.campusLocations.find((l) => l.id === req.params.id && l.universityId === uniId);
    if (!loc) {
      res.status(404).json({ error: 'Campus location not found.' });
      return;
    }
    const b = req.body || {};
    if (typeof b.name === 'string' && b.name.trim()) loc.name = sanitizePlainText(b.name, 140);
    if (typeof b.code === 'string') loc.code = sanitizePlainText(b.code, 20);
    if (typeof b.category === 'string') loc.category = b.category;
    if (typeof b.description === 'string') loc.description = sanitizePlainText(b.description, 800);
    if (typeof b.openingHours === 'string') loc.openingHours = sanitizePlainText(b.openingHours, 80);
    if (typeof b.address === 'string') loc.address = sanitizePlainText(b.address, 220);
    if (typeof b.accessibility === 'string') loc.accessibility = sanitizePlainText(b.accessibility, 200);
    if (typeof b.isLandmark === 'boolean') loc.isLandmark = b.isLandmark;
    if (b.verifyNow === true) loc.verifiedAt = new Date().toISOString();
    const lat = b.latitude !== undefined ? Number(b.latitude) : undefined;
    const lng = b.longitude !== undefined ? Number(b.longitude) : undefined;
    if (lat !== undefined && lng !== undefined) {
      if (!isValidCoordinate(lat, lng)) {
        res.status(400).json({ error: 'Invalid latitude or longitude.' });
        return;
      }
      loc.latitude = lat;
      loc.longitude = lng;
      loc.coordinates = [lat, lng];
    }
    store.addLog('LOCATION_UPDATED', `Updated campus place: ${loc.name}`, uniId, req.authUser!.regNumber);
    store.save();
    res.json({ location: loc });
  });

  app.delete('/api/campus-locations/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const idx = data.campusLocations.findIndex((l) => l.id === req.params.id && l.universityId === uniId);
    if (idx === -1) {
      res.status(404).json({ error: 'Campus location not found.' });
      return;
    }
    const removed = data.campusLocations.splice(idx, 1)[0];
    store.addLog('LOCATION_DELETED', `Removed campus place: ${removed.name}`, uniId, req.authUser!.regNumber);
    store.save();
    res.json({ deleted: true });
  });

  // =========================================================================
  // 6. TWO-WAY LOCATE A FRIEND (CONSENT-BASED, REVOCABLE, TIME-LIMITED)
  // =========================================================================
  app.get('/api/friends/search', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const q = sanitizePlainText(req.query.q, 80).toLowerCase();

    // Privacy: strictly same university, excludes self, respects allowLocationRequests, NEVER returns coordinates or email
    const candidates = data.users
      .filter((u) => {
        if (u.id === me.id) return false;
        if (u.universityId !== me.universityId) return false;
        if (u.status !== 'active') return false;
        if (u.privacySettings?.allowLocationRequests === false) return false;
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.regNumber.toLowerCase().includes(q) ||
          (u.department || '').toLowerCase().includes(q)
        );
      })
      .slice(0, 25)
      .map((u) => ({
        id: u.id,
        universityId: u.universityId,
        name: u.name,
        regNumber: u.regNumber,
        faculty: u.faculty,
        department: u.department,
        major: u.major,
        year: u.year,
        avatar: u.avatar,
        allowLocationRequests: u.privacySettings?.allowLocationRequests !== false,
      }));

    res.json({ candidates });
  });

  app.get('/api/friends', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const uid = req.authUser!.id;
    const connections = data.friendConnections.filter(
      (f) => f.universityId === req.authUser!.universityId && (f.requesterId === uid || f.recipientId === uid)
    );
    res.json({ connections });
  });

  app.post('/api/friends/requests', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const targetReg = sanitizePlainText(req.body?.targetRegNumber, 40).toUpperCase();
    const targetUserId = sanitizePlainText(req.body?.targetUserId, 80);

    const target = data.users.find(
      (u) =>
        u.universityId === me.universityId &&
        u.status === 'active' &&
        (targetUserId ? u.id === targetUserId : u.regNumber.toUpperCase() === targetReg)
    );

    if (!target) {
      res.status(404).json({ error: 'Peer not found at your university.' });
      return;
    }
    if (target.id === me.id) {
      res.status(400).json({ error: 'Cannot send a friend request to yourself.' });
      return;
    }
    if (target.privacySettings?.allowLocationRequests === false) {
      res.status(403).json({ error: 'This user has disabled incoming friend & location requests.' });
      return;
    }

    const existing = data.friendConnections.find(
      (f) =>
        (f.requesterId === me.id && f.recipientId === target.id) ||
        (f.requesterId === target.id && f.recipientId === me.id)
    );
    if (existing && (existing.status === 'accepted' || existing.status === 'pending')) {
      res.json({ connection: existing, alreadyExists: true });
      return;
    }
    if (existing && existing.status === 'blocked') {
      res.status(403).json({ error: 'Unable to connect with this user.' });
      return;
    }

    const now = new Date().toISOString();
    const conn: FriendConnection = {
      id: `fr-${crypto.randomUUID().slice(0, 8)}`,
      universityId: me.universityId,
      requesterId: me.id,
      recipientId: target.id,
      requesterName: me.name,
      recipientName: target.name,
      requesterReg: me.regNumber,
      recipientReg: target.regNumber,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };
    data.friendConnections.unshift(conn);
    store.pushNotification({
      universityId: me.universityId,
      userId: target.id,
      type: 'friend_request',
      title: 'New Campus Friend Request',
      message: `${me.name} (${me.regNumber}) wants to connect for Locate a Friend.`,
      actionModule: 'navigator',
    });
    store.save();
    res.status(201).json({ connection: conn });
  });

  app.patch('/api/friends/requests/:id', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const conn = data.friendConnections.find((f) => f.id === req.params.id);
    if (!conn) {
      res.status(404).json({ error: 'Friend request not found.' });
      return;
    }
    if (conn.recipientId !== me.id && conn.requesterId !== me.id) {
      res.status(403).json({ error: 'You are not authorized to update this connection.' });
      return;
    }

    const action = req.body?.action;
    if (action === 'accept') {
      if (conn.recipientId !== me.id) {
        res.status(403).json({ error: 'Only the recipient can accept a friend request.' });
        return;
      }
      conn.status = 'accepted';
      conn.updatedAt = new Date().toISOString();
      store.pushNotification({
        universityId: conn.universityId,
        userId: conn.requesterId,
        type: 'friend_request',
        title: 'Friend Request Accepted',
        message: `${me.name} (${me.regNumber}) accepted your Locate a Friend connection.`,
        actionModule: 'navigator',
      });
    } else if (action === 'reject' || action === 'remove' || action === 'block') {
      conn.status = action === 'block' ? 'blocked' : 'rejected';
      conn.updatedAt = new Date().toISOString();
      // Terminate any active location session between these users
      for (const s of data.locationSessions) {
        if (s.status === 'active' && s.participantIds.includes(conn.requesterId) && s.participantIds.includes(conn.recipientId)) {
          s.status = 'ended';
          s.endedAt = new Date().toISOString();
          data.sharedLocations = data.sharedLocations.filter((l) => l.sessionId !== s.id);
        }
      }
    } else {
      res.status(400).json({ error: 'Invalid friend action.' });
      return;
    }

    store.save();
    res.json({ connection: conn });
  });

  app.get('/api/location-sessions', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;

    const sessions = data.locationSessions.filter(
      (s) => s.universityId === me.universityId && s.participantIds.includes(me.id)
    );
    const sessionIds = new Set(sessions.filter((s) => s.status === 'active').map((s) => s.id));
    const sharedLocations = data.sharedLocations.filter((l) => sessionIds.has(l.sessionId));

    res.json({ sessions, sharedLocations });
  });

  app.post('/api/location-sessions', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const friendUserId = sanitizePlainText(req.body?.friendUserId, 80);
    const durationOption: SharingDurationOption = (
      ['15m', '30m', '1h', 'until_stopped'].includes(req.body?.durationOption)
        ? req.body.durationOption
        : '30m'
    ) as SharingDurationOption;

    if (!friendUserId || friendUserId === me.id) {
      res.status(400).json({ error: 'Valid friendUserId is required.' });
      return;
    }

    const friend = data.users.find((u) => u.id === friendUserId && u.universityId === me.universityId);
    if (!friend) {
      res.status(404).json({ error: 'Peer not found in your university.' });
      return;
    }

    const acceptedConnection = data.friendConnections.find(
      (f) =>
        f.status === 'accepted' &&
        ((f.requesterId === me.id && f.recipientId === friend.id) ||
          (f.requesterId === friend.id && f.recipientId === me.id))
    );
    if (!acceptedConnection) {
      res.status(403).json({ error: 'Mutual friend acceptance is required before starting a location-sharing session.' });
      return;
    }

    // Reuse active session if already open between these two
    const existingActive = data.locationSessions.find(
      (s) => s.status === 'active' && s.participantIds.includes(me.id) && s.participantIds.includes(friend.id)
    );
    if (existingActive) {
      res.json({ session: existingActive, reused: true });
      return;
    }

    const now = new Date().toISOString();
    const session: LocationSharingSession = {
      id: `lses-${crypto.randomUUID().slice(0, 8)}`,
      universityId: me.universityId,
      participantIds: [me.id, friend.id],
      participantNames: { [me.id]: me.name, [friend.id]: friend.name },
      participantRegs: { [me.id]: me.regNumber, [friend.id]: friend.regNumber },
      initiatorId: me.id,
      durationOption,
      sharingPreferences: {
        [me.id]: { precision: me.privacySettings?.locationPrecision || 'approximate', shareGps: true },
        [friend.id]: { precision: friend.privacySettings?.locationPrecision || 'approximate', shareGps: true },
      },
      expiresAt: computeExpiryIso(durationOption),
      status: 'active',
      createdAt: now,
    };

    data.locationSessions.unshift(session);
    store.pushNotification({
      universityId: me.universityId,
      userId: friend.id,
      type: 'location_request',
      title: 'Two-Way Location Session Started',
      message: `${me.name} opened a timed (${durationOption}) Locate a Friend meetup session. Share your spot or stop anytime.`,
      actionModule: 'navigator',
    });
    store.save();
    res.status(201).json({ session });
  });

  app.post('/api/location-sessions/:id/share', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const session = data.locationSessions.find((s) => s.id === req.params.id);

    if (!session || !session.participantIds.includes(me.id)) {
      res.status(403).json({ error: 'Access denied: you are not a participant in this sharing session.' });
      return;
    }
    if (session.status !== 'active') {
      res.status(410).json({ error: 'This location sharing session has ended or expired.' });
      return;
    }

    const b = req.body || {};
    const title = sanitizePlainText(b.title, 120) || `${me.name}'s Current Spot`;
    const building = sanitizePlainText(b.building, 140);
    const specificArea = sanitizePlainText(b.specificArea, 140);
    const floorOrRoom = sanitizePlainText(b.floorOrRoom, 80);
    const nearbyLandmark = sanitizePlainText(b.nearbyLandmark, 140);
    const directions = sanitizePlainText(b.directions, 500);

    if (!building || !specificArea || !nearbyLandmark) {
      res.status(400).json({ error: 'Building/landmark, specific area, and nearby landmark are required.' });
      return;
    }

    const precision: 'precise' | 'approximate' =
      b.precision === 'precise' || b.precision === 'approximate'
        ? b.precision
        : me.privacySettings?.locationPrecision || 'approximate';

    let latitude: number | null = null;
    let longitude: number | null = null;
    if (b.latitude !== undefined && b.longitude !== undefined && b.latitude !== null && b.longitude !== null) {
      const rawLat = Number(b.latitude);
      const rawLng = Number(b.longitude);
      if (!isValidCoordinate(rawLat, rawLng)) {
        res.status(400).json({ error: 'Invalid GPS coordinates provided.' });
        return;
      }
      const adjusted = applyLocationPrecision({ latitude: rawLat, longitude: rawLng }, precision);
      latitude = adjusted.latitude;
      longitude = adjusted.longitude;
    }

    const photoDataUrl =
      typeof b.photoDataUrl === 'string' && b.photoDataUrl.startsWith('data:image/') && b.photoDataUrl.length < 3_500_000
        ? b.photoDataUrl
        : undefined;

    const now = new Date().toISOString();
    const shared: SharedLocation = {
      id: `sloc-${me.id}-${session.id}`,
      sessionId: session.id,
      universityId: me.universityId,
      userId: me.id,
      displayName: me.name,
      latitude,
      longitude,
      precision,
      title,
      building,
      specificArea,
      floorOrRoom: floorOrRoom || undefined,
      nearbyLandmark,
      directions,
      photoDataUrl,
      updatedAt: now,
      expiresAt: session.expiresAt,
    };

    const idx = data.sharedLocations.findIndex((l) => l.sessionId === session.id && l.userId === me.id);
    if (idx >= 0) {
      data.sharedLocations[idx] = shared;
    } else {
      data.sharedLocations.push(shared);
    }

    const otherId = session.participantIds.find((id) => id !== me.id);
    if (otherId) {
      store.pushNotification({
        universityId: me.universityId,
        userId: otherId,
        type: 'location_request',
        title: `${me.name} Updated Their Meetup Location`,
        message: `${building} • ${specificArea} (near ${nearbyLandmark})`,
        actionModule: 'navigator',
      });
    }

    store.save();
    res.json({ sharedLocation: shared });
  });

  app.post('/api/location-sessions/:id/ping', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const session = data.locationSessions.find((s) => s.id === req.params.id);
    if (!session || !session.participantIds.includes(me.id)) {
      res.status(403).json({ error: 'Access denied to this location session.' });
      return;
    }
    if (session.status !== 'active') {
      res.status(410).json({ error: 'Session is no longer active.' });
      return;
    }
    session.pingRequestedBy = me.id;
    session.pingRequestedAt = new Date().toISOString();
    const otherId = session.participantIds.find((id) => id !== me.id);
    if (otherId) {
      store.pushNotification({
        universityId: me.universityId,
        userId: otherId,
        type: 'location_request',
        title: 'Location Update Requested',
        message: `${me.name} requested a fresh location update in your meetup session.`,
        actionModule: 'navigator',
      });
    }
    store.save();
    res.json({ session });
  });

  const stopSessionHandler = (req: AuthedRequest, res: Response) => {
    const data = store.getData();
    const me = req.authUser!;
    const session = data.locationSessions.find((s) => s.id === req.params.id);
    if (!session || !session.participantIds.includes(me.id)) {
      res.status(403).json({ error: 'Access denied to this location session.' });
      return;
    }
    session.status = 'ended';
    session.endedAt = new Date().toISOString();
    data.sharedLocations = data.sharedLocations.filter((l) => l.sessionId !== session.id);

    const otherId = session.participantIds.find((id) => id !== me.id);
    if (otherId) {
      store.pushNotification({
        universityId: me.universityId,
        userId: otherId,
        type: 'location_expired',
        title: 'Location Sharing Stopped',
        message: `${me.name} ended the location sharing session. Shared location data has been cleared.`,
        actionModule: 'navigator',
      });
    }
    store.save();
    res.json({ stopped: true, session });
  };

  app.post('/api/location-sessions/:id/stop', requireAuth, stopSessionHandler);
  app.delete('/api/location-sessions/:id', requireAuth, stopSessionHandler);

  // User's own temporary location descriptions
  app.get('/api/location-descriptions', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const descriptions = data.locationDescriptions.filter((d) => d.userId === req.authUser!.id);
    res.json({ descriptions });
  });

  app.post('/api/location-descriptions', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const b = req.body || {};
    const title = sanitizePlainText(b.title, 120);
    const building = sanitizePlainText(b.building, 140);
    const specificArea = sanitizePlainText(b.specificArea, 140);
    const nearbyLandmark = sanitizePlainText(b.nearbyLandmark, 140);
    const directions = sanitizePlainText(b.directions, 500);
    const durationOption: SharingDurationOption = (
      ['15m', '30m', '1h', 'until_stopped'].includes(b.durationOption) ? b.durationOption : '30m'
    ) as SharingDurationOption;

    if (!title || !building || !specificArea || !nearbyLandmark) {
      res.status(400).json({ error: 'Title, building, specific area, and nearby landmark are required.' });
      return;
    }

    const uni = data.universities.find((u) => u.id === me.universityId);
    const desc: LocationDescription = {
      id: `ldesc-${crypto.randomUUID().slice(0, 8)}`,
      universityId: me.universityId,
      userId: me.id,
      title,
      campusOrUniversity: sanitizePlainText(b.campusOrUniversity, 140) || uni?.name || 'University Campus',
      building,
      specificArea,
      floorOrRoom: sanitizePlainText(b.floorOrRoom, 80) || undefined,
      nearbyLandmark,
      directions,
      optionalCoordinates:
        isValidCoordinate(b.optionalCoordinates?.latitude, b.optionalCoordinates?.longitude)
          ? { latitude: Number(b.optionalCoordinates.latitude), longitude: Number(b.optionalCoordinates.longitude) }
          : undefined,
      photoDataUrl:
        typeof b.photoDataUrl === 'string' && b.photoDataUrl.startsWith('data:image/') && b.photoDataUrl.length < 3_500_000
          ? b.photoDataUrl
          : undefined,
      durationOption,
      expiresAt: computeExpiryIso(durationOption),
      createdAt: new Date().toISOString(),
    };

    data.locationDescriptions.unshift(desc);
    store.save();
    res.status(201).json({ description: desc });
  });

  app.delete('/api/location-descriptions/:id', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const idx = data.locationDescriptions.findIndex((d) => d.id === req.params.id && d.userId === req.authUser!.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Location description not found.' });
      return;
    }
    data.locationDescriptions.splice(idx, 1);
    store.save();
    res.json({ deleted: true });
  });

  // =========================================================================
  // 7. KNOWLEDGE BASE (UNIVERSITY-SCOPED + PROVENANCE)
  // =========================================================================
  app.get('/api/knowledge', (req, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req as AuthedRequest);
    res.json({ documents: data.knowledgeBase.filter((d) => d.universityId === uniId) });
  });

  app.post('/api/knowledge', requireAuth, requireRole('admin', 'lecturer'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const uni = data.universities.find((u) => u.id === uniId);
    const b = req.body || {};
    const title = sanitizePlainText(b.title, 200);
    const content = sanitizePlainText(b.content, 50000);
    if (!title || !content) {
      res.status(400).json({ error: 'Document title and content are required.' });
      return;
    }
    const contentHash = sanitizePlainText(b.contentHash, 80) || computeContentFingerprint(content);
    const duplicate = data.knowledgeBase.find(
      (d) =>
        d.universityId === uniId &&
        (d.contentHash === contentHash || computeContentFingerprint(d.content) === contentHash)
    );
    if (duplicate && !b.allowDuplicateUpdate) {
      res.status(409).json({
        error: `Duplicate document detected: identical content already exists under "${duplicate.title}".`,
        duplicateId: duplicate.id,
      });
      return;
    }

    const today = new Date().toISOString().split('T')[0];
    const now = new Date().toISOString();
    const doc: KnowledgeDocument = {
      id: `kb-${crypto.randomUUID().slice(0, 8)}`,
      universityId: uniId,
      institution: sanitizePlainText(b.institution, 160) || uni?.name || 'University',
      title,
      category: b.category || 'Academic PDFs',
      fileType: b.fileType || 'TEXT',
      content,
      summary: sanitizePlainText(b.summary, 600) || content.slice(0, 200),
      keyTerms: Array.isArray(b.keyTerms) ? b.keyTerms.map((t: unknown) => sanitizePlainText(t, 40)).filter(Boolean) : [],
      source: sanitizePlainText(b.source, 140) || `${req.authUser!.name} (${req.authUser!.role})`,
      publishedAt: sanitizePlainText(b.publishedAt, 30) || today,
      lastVerifiedAt: sanitizePlainText(b.lastVerifiedAt, 30) || today,
      academicSession: sanitizePlainText(b.academicSession, 40) || 'Current Session',
      reviewStatus: ['Verified', 'Needs Review', 'Outdated'].includes(b.reviewStatus) ? b.reviewStatus : 'Verified',
      version: sanitizePlainText(b.version, 20) || '1.0',
      fileSize: sanitizePlainText(b.fileSize, 30) || `${Math.max(1, Math.round(content.length / 1024))} KB`,
      uploadedAt: now,
      updatedAt: now,
      indexingStatus: 'Indexed',
      contentHash,
      pageCount: typeof b.pageCount === 'number' && b.pageCount > 0 ? b.pageCount : 1,
    };
    data.knowledgeBase.unshift(doc);
    store.addLog('KNOWLEDGE_ADDED', `Added KB doc: ${doc.title} (${doc.reviewStatus})`, uniId, req.authUser!.regNumber);
    store.save();
    res.status(201).json({ document: doc });
  });

  app.patch('/api/knowledge/:id', requireAuth, requireRole('admin', 'lecturer'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const doc = data.knowledgeBase.find((d) => d.id === req.params.id && d.universityId === uniId);
    if (!doc) {
      res.status(404).json({ error: 'Knowledge document not found.' });
      return;
    }
    const b = req.body || {};
    if (typeof b.title === 'string') doc.title = sanitizePlainText(b.title, 200);
    if (typeof b.summary === 'string') doc.summary = sanitizePlainText(b.summary, 600);
    if (typeof b.academicSession === 'string') doc.academicSession = sanitizePlainText(b.academicSession, 40);
    if (typeof b.version === 'string') doc.version = sanitizePlainText(b.version, 20);
    if (['Verified', 'Needs Review', 'Outdated'].includes(b.reviewStatus)) {
      doc.reviewStatus = b.reviewStatus;
      if (b.reviewStatus === 'Verified') {
        doc.lastVerifiedAt = new Date().toISOString().split('T')[0];
      }
    }
    doc.updatedAt = new Date().toISOString();
    store.save();
    res.json({ document: doc });
  });

  app.delete('/api/knowledge/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const idx = data.knowledgeBase.findIndex((d) => d.id === req.params.id && d.universityId === uniId);
    if (idx === -1) {
      res.status(404).json({ error: 'Knowledge document not found.' });
      return;
    }
    data.knowledgeBase.splice(idx, 1);
    store.save();
    res.json({ deleted: true });
  });

  // =========================================================================
  // 8. ANNOUNCEMENTS (OFFICIAL ADMIN-ONLY VS COMMUNITY), COMPLAINTS, EVENTS, MARKETPLACE, HELPDESK
  // =========================================================================
  app.get('/api/announcements', (req, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req as AuthedRequest);
    const list = data.announcements
      .filter((a) => !a.universityId || a.universityId === uniId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json({ announcements: list });
  });

  app.post('/api/announcements', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const b = req.body || {};
    const title = sanitizePlainText(b.title, 180);
    const content = sanitizePlainText(b.content, 4000);
    if (!title || !content) {
      res.status(400).json({ error: 'Announcement title and content are required.' });
      return;
    }

    // Only admins can publish Official / Exam / Verified Alert notices
    const requestedOfficial = Boolean(b.isOfficial);
    const requestedCat = b.category || (me.role === 'admin' ? 'Official' : 'Student Community');
    const isAdminRestrictedCat = ['Official', 'Exam', 'Verified Alert'].includes(requestedCat);
    if ((requestedOfficial || isAdminRestrictedCat) && me.role !== 'admin') {
      res.status(403).json({ error: 'Only verified University Administrators can publish Official or Verified Alert announcements.' });
      return;
    }

    const ann: Announcement = {
      id: `ann-${crypto.randomUUID().slice(0, 8)}`,
      universityId: me.universityId,
      title,
      content,
      type: ['info', 'warning', 'urgent'].includes(b.type) ? b.type : 'info',
      category: requestedCat,
      isOfficial: me.role === 'admin' ? requestedOfficial || isAdminRestrictedCat : false,
      aiSummary: sanitizePlainText(b.aiSummary, 400) || undefined,
      createdAt: new Date().toISOString(),
      author: me.name,
      authorRole: me.role,
    };

    data.announcements.unshift(ann);
    for (const u of data.users) {
      if (u.universityId === me.universityId && u.id !== me.id) {
        store.pushNotification({
          universityId: me.universityId,
          userId: u.id,
          type: 'announcement',
          title: ann.isOfficial ? `Official: ${ann.title}` : `Campus Update: ${ann.title}`,
          message: ann.content.slice(0, 140),
          actionModule: 'pulse',
        });
      }
    }
    store.addLog('ANNOUNCEMENT_PUBLISHED', `${ann.isOfficial ? 'Official' : 'Community'} announcement: ${ann.title}`, me.universityId, me.regNumber);
    store.save();
    res.status(201).json({ announcement: ann });
  });

  app.delete('/api/announcements/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const idx = data.announcements.findIndex((a) => a.id === req.params.id && (!a.universityId || a.universityId === uniId));
    if (idx === -1) {
      res.status(404).json({ error: 'Announcement not found.' });
      return;
    }
    data.announcements.splice(idx, 1);
    store.save();
    res.json({ deleted: true });
  });

  // Complaints
  app.get('/api/complaints', (req, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req as AuthedRequest);
    const list = data.complaints
      .filter((c) => !c.universityId || c.universityId === uniId)
      .sort((a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime());
    res.json({ complaints: list });
  });

  app.post('/api/complaints', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const b = req.body || {};
    const title = sanitizePlainText(b.title, 180);
    const description = sanitizePlainText(b.description, 3000);
    const location = sanitizePlainText(b.location, 180);
    if (!title || !description || !location) {
      res.status(400).json({ error: 'Title, description, and location are required.' });
      return;
    }
    const ticket: ComplaintTicket = {
      id: `tkt-${crypto.randomUUID().slice(0, 8)}`,
      universityId: me.universityId,
      title,
      description,
      category: b.category || 'Facilities',
      urgency: b.urgency || 'Medium',
      location,
      imageEvidence: typeof b.imageEvidence === 'string' && b.imageEvidence.startsWith('data:image/') ? b.imageEvidence : undefined,
      reportedBy: me.name,
      reportedByUserId: me.id,
      reportedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'Submitted',
      aiSuggestedDepartment: sanitizePlainText(b.aiSuggestedDepartment, 120) || undefined,
      aiEstimatedTurnaround: sanitizePlainText(b.aiEstimatedTurnaround, 60) || undefined,
      aiActionPlan: sanitizePlainText(b.aiActionPlan, 800) || undefined,
      upvotes: 1,
    };
    data.complaints.unshift(ticket);
    store.addLog('COMPLAINT_FILED', `Ticket ${ticket.id} filed: ${ticket.title}`, me.universityId, me.regNumber);
    store.save();
    res.status(201).json({ complaint: ticket });
  });

  app.patch('/api/complaints/:id/status', requireAuth, requireRole('admin', 'maintenance'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const ticket = data.complaints.find((c) => c.id === req.params.id && (!c.universityId || c.universityId === uniId));
    if (!ticket) {
      res.status(404).json({ error: 'Complaint ticket not found.' });
      return;
    }
    const status = req.body?.status;
    if (!['Submitted', 'Under Review', 'Technician Dispatched', 'Resolved'].includes(status)) {
      res.status(400).json({ error: 'Invalid ticket status.' });
      return;
    }
    ticket.status = status;
    ticket.updatedAt = new Date().toISOString();
    if (typeof req.body?.adminNotes === 'string') {
      ticket.adminNotes = sanitizePlainText(req.body.adminNotes, 500);
    }
    store.addLog('COMPLAINT_UPDATED', `Ticket ${ticket.id} -> ${status}`, uniId, req.authUser!.regNumber);
    store.save();
    res.json({ complaint: ticket });
  });

  app.post('/api/complaints/:id/upvote', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const ticket = data.complaints.find((c) => c.id === req.params.id && (!c.universityId || c.universityId === req.authUser!.universityId));
    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found.' });
      return;
    }
    ticket.upvotes += req.body?.delta === -1 ? -1 : 1;
    ticket.upvotes = Math.max(0, ticket.upvotes);
    store.save();
    res.json({ complaint: ticket });
  });

  // Campus Events
  app.get('/api/events', (req, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req as AuthedRequest);
    const events = data.events
      .filter((e) => e.universityId === uniId)
      .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    res.json({ events });
  });

  app.post('/api/events', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const b = req.body || {};
    const title = sanitizePlainText(b.title, 180);
    const location = sanitizePlainText(b.location, 160);
    const startAt = sanitizePlainText(b.startAt, 40);
    if (!title || !location || !startAt) {
      res.status(400).json({ error: 'Event title, location, and start time are required.' });
      return;
    }
    const evt: CampusEvent = {
      id: `evt-${crypto.randomUUID().slice(0, 8)}`,
      universityId: me.universityId,
      title,
      description: sanitizePlainText(b.description, 1500) || title,
      category: b.category || 'Student',
      location,
      startAt,
      endAt: sanitizePlainText(b.endAt, 40) || undefined,
      organizer: sanitizePlainText(b.organizer, 120) || me.name,
      isOfficial: me.role === 'admin' ? Boolean(b.isOfficial) : false,
      createdAt: new Date().toISOString(),
    };
    data.events.push(evt);
    store.save();
    res.status(201).json({ event: evt });
  });

  app.delete('/api/events/:id', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const idx = data.events.findIndex((e) => e.id === req.params.id && e.universityId === uniId);
    if (idx === -1) {
      res.status(404).json({ error: 'Event not found.' });
      return;
    }
    data.events.splice(idx, 1);
    store.save();
    res.json({ deleted: true });
  });

  // Marketplace (moderated peer listings, no in-app payments)
  app.get('/api/marketplace', (req, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req as AuthedRequest);
    const includeRemoved = extractUserFromRequest(req)?.role === 'admin';
    const listings = data.marketplace.filter(
      (m) => m.universityId === uniId && (includeRemoved || m.status !== 'removed')
    );
    res.json({ listings });
  });

  app.post('/api/marketplace', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const b = req.body || {};
    const title = sanitizePlainText(b.title, 160);
    const description = sanitizePlainText(b.description, 2000);
    const priceLabel = sanitizePlainText(b.priceLabel, 60);
    if (!title || !description || !priceLabel) {
      res.status(400).json({ error: 'Title, description, and price/exchange label are required.' });
      return;
    }
    const listing: MarketplaceListing = {
      id: `mkt-${crypto.randomUUID().slice(0, 8)}`,
      universityId: me.universityId,
      sellerId: me.id,
      sellerName: me.name,
      sellerReg: me.regNumber,
      title,
      description,
      category: b.category || 'Books',
      priceLabel,
      condition: b.condition || 'Good',
      contactNote: sanitizePlainText(b.contactNote, 200) || 'Meet at daytime public campus landmark.',
      status: 'active',
      reportsCount: 0,
      createdAt: new Date().toISOString(),
    };
    data.marketplace.unshift(listing);
    store.save();
    res.status(201).json({ listing });
  });

  app.post('/api/marketplace/:id/report', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const listing = data.marketplace.find((m) => m.id === req.params.id && m.universityId === req.authUser!.universityId);
    if (!listing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    listing.reportsCount += 1;
    if (listing.reportsCount >= 2 && listing.status === 'active') {
      listing.status = 'flagged';
    }
    store.addLog('MARKETPLACE_REPORTED', `Listing ${listing.id} reported (${listing.reportsCount} reports)`, listing.universityId, req.authUser!.regNumber);
    store.save();
    res.json({ listing });
  });

  app.patch('/api/marketplace/:id/moderate', requireAuth, requireRole('admin'), (req: AuthedRequest, res) => {
    const data = store.getData();
    const uniId = resolveScopedUniversityId(req);
    const listing = data.marketplace.find((m) => m.id === req.params.id && m.universityId === uniId);
    if (!listing) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    if (['active', 'flagged', 'removed'].includes(req.body?.status)) {
      listing.status = req.body.status;
    }
    store.addLog('MARKETPLACE_MODERATED', `Listing ${listing.id} -> ${listing.status}`, uniId, req.authUser!.regNumber);
    store.save();
    res.json({ listing });
  });

  app.delete('/api/marketplace/:id', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const idx = data.marketplace.findIndex(
      (m) => m.id === req.params.id && m.universityId === me.universityId && (m.sellerId === me.id || me.role === 'admin')
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Listing not found or unauthorized.' });
      return;
    }
    data.marketplace.splice(idx, 1);
    store.save();
    res.json({ deleted: true });
  });

  // Private Help Desk & Mentorship Support
  app.get('/api/helpdesk', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const list = data.helpDesk.filter((h) => {
      if (h.universityId !== me.universityId) return false;
      if (me.role === 'admin' || me.role === 'maintenance') return true;
      return h.userId === me.id;
    });
    res.json({ requests: list });
  });

  app.post('/api/helpdesk', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const b = req.body || {};
    const subject = sanitizePlainText(b.subject, 180);
    const details = sanitizePlainText(b.details, 3000);
    const department = sanitizePlainText(b.department, 100) || 'Student Affairs';
    if (!subject || !details) {
      res.status(400).json({ error: 'Subject and details are required.' });
      return;
    }
    const now = new Date().toISOString();
    const item: HelpDeskRequest = {
      id: `hd-${crypto.randomUUID().slice(0, 8)}`,
      universityId: me.universityId,
      userId: me.id,
      userName: me.name,
      userReg: me.regNumber,
      department,
      subject,
      details,
      isPrivate: b.isPrivate !== false,
      status: 'Open',
      responses: [],
      createdAt: now,
      updatedAt: now,
    };
    data.helpDesk.unshift(item);
    store.save();
    res.status(201).json({ request: item });
  });

  app.post('/api/helpdesk/:id/respond', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const me = req.authUser!;
    const item = data.helpDesk.find((h) => h.id === req.params.id && h.universityId === me.universityId);
    if (!item) {
      res.status(404).json({ error: 'Help desk request not found.' });
      return;
    }
    if (item.userId !== me.id && me.role !== 'admin' && me.role !== 'maintenance') {
      res.status(403).json({ error: 'You cannot access another student private support request.' });
      return;
    }
    const text = sanitizePlainText(req.body?.text, 2000);
    if (!text) {
      res.status(400).json({ error: 'Response text is required.' });
      return;
    }
    item.responses.push({
      id: `hdr-${crypto.randomUUID().slice(0, 8)}`,
      author: me.name,
      role: me.role,
      text,
      createdAt: new Date().toISOString(),
    });
    if (me.role === 'admin' || me.role === 'maintenance') {
      item.status = req.body?.status === 'Resolved' ? 'Resolved' : 'In Progress';
      store.pushNotification({
        universityId: me.universityId,
        userId: item.userId,
        type: 'helpdesk',
        title: `Help Desk Reply: ${item.subject}`,
        message: text.slice(0, 140),
        actionModule: 'helpdesk',
      });
    }
    item.updatedAt = new Date().toISOString();
    store.save();
    res.json({ request: item });
  });

  // Notifications
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const items = data.notifications
      .filter((n) => n.userId === req.authUser!.id)
      .slice(0, 100);
    res.json({ notifications: items });
  });

  app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    const item = data.notifications.find((n) => n.id === req.params.id && n.userId === req.authUser!.id);
    if (!item) {
      res.status(404).json({ error: 'Notification not found.' });
      return;
    }
    item.read = true;
    store.save();
    res.json({ notification: item });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const data = store.getData();
    for (const n of data.notifications) {
      if (n.userId === req.authUser!.id) n.read = true;
    }
    store.save();
    res.json({ ok: true });
  });

  // Offline Sync Queue Endpoint
  app.post('/api/sync', requireAuth, (req: AuthedRequest, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const results = items.map((item: any) => ({
      id: item.id,
      status: 'acknowledged',
      serverTimestamp: new Date().toISOString(),
    }));
    res.json({ synced: results.length, results });
  });

  return { app, store };
}
