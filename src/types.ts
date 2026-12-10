import type {
  AiEngineState,
  AiHealthReport,
  CitationReference,
  DocumentChunk,
  DocumentPageInput,
  InstitutionConfig,
  RetrievalMethod,
  RetrievalResult,
} from '../packages/campus-ai-core/src/index.ts';

export type {
  AiEngineState,
  AiHealthReport,
  CitationReference,
  DocumentChunk,
  DocumentPageInput,
  InstitutionConfig,
  RetrievalMethod,
  RetrievalResult,
};

export type ModuleId =
  | 'dashboard'
  | 'lte'
  | 'pulse'
  | 'navigator'
  | 'advisor'
  | 'events'
  | 'marketplace'
  | 'helpdesk'
  | 'admin'
  | 'maintenance';

export type AdvisorSubmodule =
  | 'cv'
  | 'cover-letter'
  | 'career-path'
  | 'industry'
  | 'cgpa'
  | 'therapy'
  | 'academic-plan'
  | 'scholarships'
  | 'policies';

export type UserRole = 'student' | 'lecturer' | 'admin' | 'maintenance';

export interface PrivacySettings {
  externalAiConsent: boolean;
  localOnlyMode?: boolean;
  allowLocationRequests: boolean;
  locationPrecision: 'precise' | 'approximate';
  showEmailPublicly: boolean;
  showAcademicProgressPublicly: boolean;
}

export interface NotificationPreferences {
  friendRequests: boolean;
  locationSharing: boolean;
  announcements: boolean;
  events: boolean;
  helpDesk: boolean;
  academicReminders: boolean;
}

export interface UserActivityLog {
  id: string;
  userId: string;
  action: string;
  details: string;
  timestamp: string;
}

export interface CgpaHistoryItem {
  semesterName: string;
  gpa: number;
  cgpa: number;
  credits: number;
  gradePoints: number;
  date: string;
}

export interface CourseGradeEntry {
  courseCode: string;
  courseTitle: string;
  creditUnits: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  gradePoint: number;
  semester: string;
}

export interface UserProfile {
  id: string;
  universityId: string;
  name: string;
  email?: string;
  studentId: string;
  regNumber: string;
  role: UserRole;
  faculty?: string;
  department?: string;
  major: string;
  year: string;
  bio?: string;
  skills?: string[];
  interests?: string[];
  avatar: string;
  points: number;
  streakDays: number;
  lastActivityDate?: string;
  experience: number;
  level: number;
  quizzesCompleted: number;
  quizzesAttempted?: number;
  quizCorrectAnswers?: number;
  quizWrongAnswers?: number;
  highestQuizScore?: number;
  lowestQuizScore?: number;
  quizAccuracy: number;
  totalUploads: number;
  pdfStudiedCount?: number;
  studySessionsCount?: number;
  aiStudySessionsCount?: number;
  complaintsFiled: number;
  complaintsResolved?: number;
  complaintsPending?: number;
  careerDocsGenerated: number;
  coverLettersGenerated?: number;
  roadmapsViewed?: number;
  therapySessionsCount?: number;
  cgpaSessions: number;
  buildingsVisitedCount?: number;
  directionsRequestedCount?: number;
  navigatorSearches?: number;
  mapInteractionsCount?: number;
  cgpa: number;
  targetCgpa: number;
  completedCredits: number;
  remainingCredits: number;
  completedSemesters?: number;
  completedCoursesCount?: number;
  totalCreditUnits?: number;
  totalGradePoints?: number;
  cgpaHistory?: CgpaHistoryItem[];
  academicProgress?: CourseGradeEntry[];
  unlockedBadges: string[];
  rank: string;
  createdAt: string;
  lastLogin: string;
  updatedAt?: string;
  status: 'active' | 'suspended' | 'pending_approval';
  notifications: string[];
  privacySettings?: PrivacySettings;
  notificationPrefs?: NotificationPreferences;
}

// Multi-University Models
export interface University {
  id: string;
  name: string;
  abbreviation: string;
  logo?: string;
  emailDomain?: string;
  country: string;
  region: string;
  city: string;
  address: string;
  timezone: string;
  currency: string;
  website?: string;
  contactEmail?: string;
  contactPhone?: string;
  faculties: string[];
  departments: string[];
  courses: string[];
  announcementSources: string[];
  academicCalendarSummary?: string;
  mapConfig: {
    centerLat: number;
    centerLng: number;
    defaultZoom: number;
    campusBoundsLabel?: string;
  };
  isActive: boolean;
  createdAt: string;
}

export type CampusPlaceCategory =
  | 'Lecture'
  | 'Hostel'
  | 'Food'
  | 'Admin'
  | 'Recreation'
  | 'Library'
  | 'Department'
  | 'Laboratory'
  | 'Clinic'
  | 'Gate';

export interface Building {
  id: string;
  universityId?: string;
  name: string;
  code: string;
  category: CampusPlaceCategory;
  coordinates: [number, number]; // [lat, lng]
  latitude?: number;
  longitude?: number;
  address?: string;
  building?: string;
  floorOrRoom?: string;
  accessibility?: string;
  contactInfo?: string;
  isLandmark?: boolean;
  coordinateAccuracy?: 'verified-coordinates' | 'campus-centroid' | 'unverified';
  verifiedAt?: string;
  description: string;
  openingHours: string;
  departments: string[];
  facilities: string[];
  occupancyStatus: 'Low' | 'Moderate' | 'Busy' | 'Full';
  image?: string;
}

export interface CampusLocation extends Building {
  universityId: string;
  latitude: number;
  longitude: number;
}

export interface NavigationRoute {
  from: string;
  to: string;
  distanceMeters: number;
  walkingMinutes: number;
  steps: string[];
  googleMapsUrl?: string;
}

// Two-Way Locate a Friend Models
export interface FriendSearchCandidate {
  id: string;
  universityId: string;
  name: string;
  regNumber: string;
  faculty?: string;
  department?: string;
  major: string;
  year: string;
  avatar: string;
  allowLocationRequests: boolean;
}

export interface FriendConnection {
  id: string;
  universityId: string;
  requesterId: string;
  recipientId: string;
  requesterName: string;
  recipientName: string;
  requesterReg: string;
  recipientReg: string;
  status: 'pending' | 'accepted' | 'rejected' | 'blocked';
  createdAt: string;
  updatedAt: string;
}

export type SharingDurationOption = '15m' | '30m' | '1h' | 'until_stopped';

export interface LocationSharingSession {
  id: string;
  universityId: string;
  participantIds: string[];
  participantNames: Record<string, string>;
  participantRegs: Record<string, string>;
  initiatorId: string;
  durationOption: SharingDurationOption;
  sharingPreferences: Record<
    string,
    {
      precision: 'precise' | 'approximate';
      shareGps: boolean;
    }
  >;
  expiresAt: string | null;
  status: 'pending' | 'active' | 'ended' | 'expired';
  pingRequestedBy?: string | null;
  pingRequestedAt?: string | null;
  createdAt: string;
  endedAt?: string | null;
}

export interface SharedLocation {
  id: string;
  sessionId: string;
  universityId: string;
  userId: string;
  displayName: string;
  latitude?: number | null;
  longitude?: number | null;
  precision: 'precise' | 'approximate';
  title: string;
  building: string;
  specificArea: string;
  floorOrRoom?: string;
  nearbyLandmark: string;
  directions: string;
  photoDataUrl?: string;
  updatedAt: string;
  expiresAt: string | null;
}

export interface LocationDescription {
  id: string;
  universityId: string;
  userId: string;
  title: string;
  campusOrUniversity: string;
  building: string;
  specificArea: string;
  floorOrRoom?: string;
  nearbyLandmark: string;
  directions: string;
  optionalCoordinates?: {
    latitude: number;
    longitude: number;
  };
  photoDataUrl?: string;
  durationOption: SharingDurationOption;
  expiresAt: string | null;
  createdAt: string;
}

// Announcements, Events, Marketplace & Help Desk
export type AnnouncementCategory =
  | 'Official'
  | 'Academic'
  | 'Exam'
  | 'Scholarship'
  | 'Internship'
  | 'Verified Alert'
  | 'Student Community';

export interface Announcement {
  id: string;
  universityId?: string;
  title: string;
  content: string;
  type: 'info' | 'warning' | 'urgent';
  category?: AnnouncementCategory;
  isOfficial?: boolean;
  aiSummary?: string;
  createdAt: string;
  author: string;
  authorRole?: UserRole;
  isDemoSeed?: boolean;
}

export interface CampusEvent {
  id: string;
  universityId: string;
  title: string;
  description: string;
  category: 'Academic' | 'Student' | 'Workshop' | 'Seminar' | 'Career Fair' | 'Examination';
  location: string;
  startAt: string;
  endAt?: string;
  organizer: string;
  isOfficial: boolean;
  createdAt: string;
}

export interface MarketplaceListing {
  id: string;
  universityId: string;
  sellerId: string;
  sellerName: string;
  sellerReg: string;
  title: string;
  description: string;
  category: 'Books' | 'Study Materials' | 'Services' | 'Electronics' | 'Accommodation' | 'Opportunities';
  priceLabel: string;
  condition: 'New' | 'Good' | 'Used' | 'Service' | 'Free';
  contactNote: string;
  status: 'active' | 'flagged' | 'removed';
  reportsCount: number;
  createdAt: string;
  isDemoSeed?: boolean;
}

export interface HelpDeskRequest {
  id: string;
  universityId: string;
  userId: string;
  userName: string;
  userReg: string;
  department: string;
  subject: string;
  details: string;
  isPrivate: boolean;
  status: 'Open' | 'In Progress' | 'Resolved';
  responses: Array<{
    id: string;
    author: string;
    role: UserRole;
    text: string;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  universityId: string;
  userId: string;
  type:
    | 'friend_request'
    | 'location_request'
    | 'location_expired'
    | 'announcement'
    | 'event'
    | 'helpdesk'
    | 'academic_reminder'
    | 'study_reminder';
  title: string;
  message: string;
  read: boolean;
  actionModule?: ModuleId;
  createdAt: string;
}

export interface SystemLog {
  id: string;
  universityId?: string;
  timestamp: string;
  action: string;
  details: string;
  userRegNumber?: string;
}

export interface RewardPerk {
  id: string;
  title: string;
  description: string;
  pointsCost: number;
  category: 'library' | 'food' | 'printing' | 'recreation';
  icon: string;
  code: string;
  redeemed?: boolean;
}

// Learn to Earn Types
export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
}

export interface Quiz {
  id: string;
  noteId: string;
  universityId?: string;
  title: string;
  subject: string;
  questions: QuizQuestion[];
  pointsValue: number;
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  isPracticeExam?: boolean;
  timeLimitMinutes?: number;
  createdAt: string;
}

export interface Flashcard {
  id: string;
  front: string;
  back: string;
  mastered?: boolean;
}

export interface StudyGoal {
  id: string;
  title: string;
  targetHours: number;
  completedHours: number;
  deadline: string;
  completed: boolean;
}

export interface RevisionSlot {
  id: string;
  day: string;
  timeRange: string;
  course: string;
  topic: string;
}

export interface LectureNote {
  id: string;
  universityId?: string;
  title: string;
  subject: string;
  content: string;
  summary?: string;
  keyConcepts?: string[];
  flashcards?: Flashcard[];
  difficulty?: 'Easy' | 'Medium' | 'Hard';
  quizzes?: Quiz[];
  uploadedAt: string;
  fileSize?: string;
  fileName?: string;
}

export interface QuizResult {
  id: string;
  quizId: string;
  quizTitle: string;
  subject: string;
  score: number;
  totalQuestions: number;
  pointsEarned: number;
  completedAt: string;
  userAnswers: number[];
}

// Campus Pulse Types
export type ComplaintCategory = 'Facilities' | 'IT & Tech' | 'Hostel Admin' | 'Sanitation' | 'Security';
export type ComplaintUrgency = 'Low' | 'Medium' | 'High' | 'Critical';
export type TicketStatus = 'Submitted' | 'Under Review' | 'Technician Dispatched' | 'Resolved';

export interface ComplaintTicket {
  id: string;
  universityId?: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  urgency: ComplaintUrgency;
  location: string;
  buildingId?: string;
  imageEvidence?: string;
  reportedBy: string;
  reportedByUserId?: string;
  reportedAt: string;
  updatedAt?: string;
  status: TicketStatus;
  aiSuggestedDepartment?: string;
  aiEstimatedTurnaround?: string;
  aiActionPlan?: string;
  adminNotes?: string;
  upvotes: number;
  hasUpvoted?: boolean;
  isDemoSeed?: boolean;
}

// Campus Advisor Types
export interface CVData {
  fullName: string;
  email: string;
  phone: string;
  linkedin: string;
  github: string;
  education: {
    institution: string;
    degree: string;
    graduationYear: string;
    gpa: string;
  }[];
  experience: {
    title: string;
    company: string;
    duration: string;
    bullets: string[];
  }[];
  projects: {
    title: string;
    techStack: string;
    description: string;
  }[];
  skills: string[];
  aiSuggestions?: string[];
}

export interface CoverLetterData {
  companyName: string;
  jobTitle: string;
  jobDescription: string;
  keySkillsToHighlight: string;
  generatedLetter?: string;
}

export interface CareerQuizAnswer {
  interests: string[];
  workStyle: string;
  favoriteSubjects: string[];
  skillStrengths: string[];
}

export interface CareerRecommendation {
  roleTitle: string;
  matchScore: number;
  industry: string;
  averageSalary: string;
  requiredSkills: string[];
  description: string;
  roadmap: string[];
}

export interface TherapyMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  sentiment?: 'stressed' | 'neutral' | 'calm' | 'encouraging';
}

// AI Configuration
export interface AiConfig {
  provider: 'local_python' | 'ollama' | 'gemini' | 'offline';
  ollamaUrl: string;
  localGemmaUrl?: string;
  modelName: string;
  selectedModel?: string;
  embeddingModel?: string;
  isConnected: boolean;
  activeProviderName: string;
  status: AiEngineState;
  externalAiConsent: boolean;
  localOnly?: boolean;
  modelLoaded?: boolean;
  lastCheckedAt?: string;
  lastError?: string;
}

export interface AiGenerationResponse {
  text: string;
  source: string;
  sourceType: 'local-llm' | 'external-llm' | 'offline-knowledge' | 'unavailable';
  status: AiEngineState;
  isSimulatedFallback: boolean;
  modelUsed?: string | null;
  latencyMs?: number;
  citations?: CitationReference[];
  retrievalMethod?: RetrievalMethod;
  error?: string;
}

// Knowledge Base Types
export type KnowledgeCategory =
  | 'Academic PDFs'
  | 'Student Handbook'
  | 'Academic Calendar'
  | 'Campus Maps'
  | 'Buildings'
  | 'Faculties'
  | 'Departments'
  | 'Courses'
  | 'Regulations'
  | 'Notices'
  | 'FAQs'
  | 'Hostel Information'
  | 'Career Resources'
  | 'Emergency Contacts'
  | 'Campus Services'
  | 'Staff Directory';

export type KnowledgeReviewStatus = 'Verified' | 'Needs Review' | 'Outdated';

export interface KnowledgeDocument {
  id: string;
  universityId: string;
  institution: string;
  title: string;
  category: KnowledgeCategory;
  fileType: 'PDF' | 'DOCX' | 'XLSX' | 'CSV' | 'JSON' | 'IMAGE' | 'TEXT';
  content: string;
  summary: string;
  keyTerms: string[];
  source: string;
  publishedAt: string;
  lastVerifiedAt: string;
  academicSession: string;
  reviewStatus: KnowledgeReviewStatus;
  version: string;
  fileSize: string;
  uploadedAt: string;
  updatedAt: string;
  indexingStatus: 'Indexed' | 'Processing' | 'Pending';
  isPreset?: boolean;
  contentHash?: string;
  pageCount?: number;
  chunkCount?: number;
}

export interface KnowledgeSearchResult {
  document: KnowledgeDocument;
  relevanceScore: number;
  matchingExcerpt: string;
  aiExplanation?: string;
  citations?: CitationReference[];
  retrievalMethod?: RetrievalMethod;
  pageNumber?: number;
}

// Offline Sync Queue
export interface SyncQueueItem {
  id: string;
  method: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  endpoint: string;
  body: any;
  entityType: string;
  entityId: string;
  clientUpdatedAt: string;
  attempts: number;
  lastError?: string;
  createdAt: string;
}
